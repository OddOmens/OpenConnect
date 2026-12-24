//! OpenConnect for the Mac.
//!
//! Two ways to run, chosen in the OpenConnect menu:
//! - **This Mac** (the default when the app carries the bundled servers): OpenConnect itself runs
//!   inside the app (local.rs), on this Mac's loopback address, and the window opens it signed in.
//!   No server, Docker or Tailscale needed.
//! - **A server**: the window opens an OpenConnect server you run elsewhere, picked in a small
//!   server picker (../ui), so it is always the same version as that server.
//!
//! Security model, in short:
//! - The server's pages are a remote origin to Tauri and can't call anything in the app: the
//!   app's commands are declared in build.rs and granted only to the bundled picker
//!   (capabilities/default.json, no `remote` entry, no core or plugin permissions).
//! - The window only ever shows the picker or the chosen server. Anything else (other sites,
//!   `data:` pages, `file:` URLs) is blocked; ordinary web links go to the system browser.
//! - Camera, microphone, screen capture, location, notifications and the rest are denied
//!   without asking: OpenConnect uses none of them.
//! - Popups from the server (card exports, downloads) open in another guarded app window.
//! - Onboarding: `connect` only opens a server that `check_server` has just found answering as
//!   OpenConnect, and plain http across the internet needs a second, explicit "Connect anyway".
//!   A bare name like `openconnect.example.com` or a `*.ts.net` name is tried over https first.

use std::{
    fs,
    net::{IpAddr, Ipv4Addr, Ipv6Addr},
    path::PathBuf,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    webview::{NewWindowResponse, PermissionKind, PermissionResponse},
    AppHandle, Manager, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Wry,
};
use tauri_plugin_opener::OpenerExt;

mod local;
use local::{LocalServer, State as LocalState};

const MAIN: &str = "main";
/// OpenConnect's default port, tried when an address without one doesn't answer.
const DEFAULT_PORT: u16 = 3000;
/// At most one link handed to the system browser per this long, so a page can't flood it.
const BROWSER_GAP: Duration = Duration::from_millis(800);

/// The server the window is pointed at, shared with the navigation guard.
#[derive(Default, Clone)]
struct Current(Arc<Mutex<Option<Url>>>);

/// The server `check_server` found last, and whether it was safe. `connect` accepts only this
/// one, so nothing can save an address that wasn't checked as a real OpenConnect server.
#[derive(Default)]
struct Checked(Mutex<Option<(Url, bool)>>);

impl Current {
    fn get(&self) -> Option<Url> {
        self.0.lock().unwrap().clone()
    }
    fn set(&self, url: Url) {
        *self.0.lock().unwrap() = Some(url);
    }
}

#[derive(Serialize, Deserialize, Default)]
struct Saved {
    /// "local" (this Mac) or "remote" (`server`). Missing in files from before this Mac mode
    /// existed: then a saved server means remote.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    mode: Option<String>,
    server: Option<String>,
}

/// OpenConnect running inside the app, when it is.
#[derive(Default)]
struct Local {
    server: Mutex<Option<Arc<LocalServer>>>,
    /// When the window was last signed in again, so a refused sign-in can't loop.
    last_sign_in: Mutex<Option<Instant>>,
}

#[derive(Deserialize)]
struct Health {
    app: Option<String>,
    version: Option<String>,
}

#[derive(Serialize)]
struct ServerInfo {
    url: String,
    version: Option<String>,
    /// False for plain http to an address that isn't on this network or the tailnet: the
    /// picker then warns before connecting, since the sign-in would cross the internet unencrypted.
    safe: bool,
}

fn saved_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("server.json"))
}

fn load_file(app: &AppHandle) -> Saved {
    saved_path(app)
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

fn load_saved(app: &AppHandle) -> Option<Url> {
    let url = Url::parse(&load_file(app).server?).ok()?;
    matches!(url.scheme(), "http" | "https").then_some(url)
}

/// Whether to start on this Mac: chosen, or nothing chosen yet and the app can.
fn wants_local(app: &AppHandle) -> bool {
    let saved = load_file(app);
    match saved.mode.as_deref() {
        Some("local") => true,
        Some(_) => false,
        None => saved.server.is_none(),
    }
}

fn write_saved(app: &AppHandle, saved: &Saved) -> Result<(), String> {
    let path = saved_path(app).ok_or("No settings folder for this user")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    fs::write(&path, serde_json::to_string_pretty(saved).unwrap()).map_err(|e| e.to_string())
}

fn store_saved(app: &AppHandle, url: &Url) -> Result<(), String> {
    write_saved(app, &Saved { mode: Some("remote".into()), server: Some(url.to_string()) })
}

/// Remembers "this Mac", keeping the last server for the picker.
fn store_local(app: &AppHandle) -> Result<(), String> {
    let previous = load_file(app);
    write_saved(app, &Saved { mode: Some("local".into()), server: previous.server })
}

fn resources(app: &AppHandle) -> Option<PathBuf> {
    app.path().resource_dir().ok().map(|d| d.join("server"))
}

fn local_paths(app: &AppHandle) -> Option<local::Paths> {
    let resources = resources(app)?;
    if !local::available(&resources) {
        return None;
    }
    Some(local::Paths {
        resources,
        data_dir: app.path().app_data_dir().ok()?.join("data"),
        log_dir: app.path().app_log_dir().ok()?,
    })
}

/// The bundled "starting" page, shown while OpenConnect starts on this Mac.
fn starting_url() -> Url {
    picker_url().join("starting.html").unwrap()
}

/// Starts OpenConnect on this Mac (if it isn't running) and points the window at it: the
/// starting page first, then the signed-in dashboard once it answers.
fn start_local(app: &AppHandle) -> Result<(), String> {
    let paths = local_paths(app).ok_or("This copy of OpenConnect can only connect to a server.")?;
    let state = app.state::<Local>();
    let server = {
        let mut slot = state.server.lock().unwrap();
        match slot.as_ref() {
            Some(s) => s.clone(),
            None => {
                let s = Arc::new(LocalServer::start(paths, local::Launch::new()?));
                *slot = Some(s.clone());
                s
            }
        }
    };
    app.state::<Current>().set(Url::parse(&server.launch.base_url()).unwrap());
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.navigate(starting_url());
    }
    // Opens the dashboard once it answers; the starting page shows trouble meanwhile.
    let handle = app.clone();
    std::thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(180);
        while Instant::now() < deadline {
            match server.status().state {
                LocalState::Running => {
                    sign_in(&handle, &server);
                    return;
                }
                LocalState::Error | LocalState::Stopped => return,
                LocalState::Starting => std::thread::sleep(Duration::from_millis(250)),
            }
        }
    });
    Ok(())
}

fn sign_in(app: &AppHandle, server: &LocalServer) {
    *app.state::<Local>().last_sign_in.lock().unwrap() = Some(Instant::now());
    if let (Some(window), Ok(url)) = (app.get_webview_window(MAIN), Url::parse(&server.launch.sign_in_url())) {
        let _ = window.navigate(url);
    }
}

fn stop_local(app: &AppHandle) {
    let server = app.state::<Local>().server.lock().unwrap().take();
    if let Some(server) = server {
        server.shutdown();
    }
}

fn local_running(app: &AppHandle) -> bool {
    app.state::<Local>().server.lock().unwrap().is_some()
}

/// The bundled picker's own address: tauri://localhost on macOS and Linux, http://tauri.localhost on Windows.
fn picker_url() -> Url {
    let base = if cfg!(windows) { "http://tauri.localhost/" } else { "tauri://localhost/" };
    Url::parse(base).unwrap()
}

fn is_picker(url: &Url) -> bool {
    // Compared by hand: `tauri:` isn't a web scheme, so Url::origin() is opaque for it and
    // never equal to anything.
    let picker = picker_url();
    url.scheme() == picker.scheme() && url.host_str() == picker.host_str() && url.port() == picker.port()
}

/// What someone typed, as candidate server addresses. Without a scheme: a name that isn't
/// LAN-only (a public domain or a `*.ts.net` name) tries https first; then http on
/// OpenConnect's default port 3000 when no port was given, then plain http. A trailing "/" or a
/// pasted page path goes.
fn candidates(input: &str) -> Result<Vec<Url>, String> {
    let input = input.trim();
    if input.is_empty() {
        return Err("Enter your server's address".into());
    }
    let with_scheme = if input.contains("://") { input.to_string() } else { format!("http://{input}") };
    let url = Url::parse(&with_scheme).map_err(|_| "That doesn't look like an address".to_string())?;
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() {
        return Err("Use an http:// or https:// address".into());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("Leave the user name and password out of the address".into());
    }
    let url = server_root(&url);

    let mut list = vec![url.clone()];
    if !input.contains("://") && url.port().is_none() {
        let mut alt = url.clone();
        let _ = alt.set_port(Some(DEFAULT_PORT));
        list.insert(0, alt);
        if wants_https_first(&url) {
            let mut secure = url.clone();
            let _ = secure.set_scheme("https");
            list.insert(0, secure);
        }
    }
    Ok(list)
}

/// Dotted names that aren't LAN-only: public domains and Tailscale's `*.ts.net` names (which
/// `tailscale serve` publishes over https). IP addresses and `.local` style names stay http-first.
fn wants_https_first(url: &Url) -> bool {
    let Some(url::Host::Domain(name)) = url.host() else { return false };
    let name = name.trim_end_matches('.').to_ascii_lowercase();
    name.contains('.') && (name.ends_with(".ts.net") || !is_private_host(url))
}

fn server_root(url: &Url) -> Url {
    let mut root = url.clone();
    root.set_path("/");
    root.set_query(None);
    root.set_fragment(None);
    root
}

/// Whether plain http to this address stays off the open internet: this computer, the local
/// network, or the tailnet (Tailscale's 100.64.0.0/10 and fd7a:115c:a1e0::/48, *.ts.net names,
/// which travel inside its encrypted tunnel).
fn is_private_host(url: &Url) -> bool {
    match url.host() {
        Some(url::Host::Ipv4(ip)) => private_ip(IpAddr::V4(ip)),
        Some(url::Host::Ipv6(ip)) => private_ip(IpAddr::V6(ip)),
        Some(url::Host::Domain(name)) => {
            let name = name.trim_end_matches('.').to_ascii_lowercase();
            !name.contains('.')
                || [".local", ".lan", ".home", ".home.arpa", ".internal", ".localdomain", ".ts.net", ".localhost"]
                    .iter()
                    .any(|suffix| name.ends_with(suffix))
        }
        None => false,
    }
}

fn private_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            v4.is_private() || v4.is_loopback() || v4.is_link_local() || in_v4(v4, Ipv4Addr::new(100, 64, 0, 0), 10)
        }
        IpAddr::V6(v6) => {
            v6.is_loopback()
                || (v6.segments()[0] & 0xfe00) == 0xfc00 // unique local, includes Tailscale's
                || (v6.segments()[0] & 0xffc0) == 0xfe80 // link-local
                || v6.to_ipv4_mapped().is_some_and(|v4| private_ip(IpAddr::V4(v4)))
                || v6 == Ipv6Addr::UNSPECIFIED
        }
    }
}

fn in_v4(ip: Ipv4Addr, net: Ipv4Addr, bits: u32) -> bool {
    let mask = u32::MAX << (32 - bits);
    (u32::from(ip) & mask) == (u32::from(net) & mask)
}

fn probe(url: &Url) -> Result<ServerInfo, String> {
    let tls = native_tls::TlsConnector::new().map_err(|e| e.to_string())?;
    let agent = ureq::AgentBuilder::new()
        .tls_connector(Arc::new(tls))
        .timeout(Duration::from_secs(6))
        .redirects(3)
        .user_agent(concat!("OpenConnect-Desktop/", env!("CARGO_PKG_VERSION")))
        .build();
    let response = agent.get(url.join("api/health").unwrap().as_str()).call().map_err(|e| match e {
        ureq::Error::Status(code, _) => format!("The server answered with error {code}"),
        ureq::Error::Transport(t) => t.to_string(),
    })?;
    // Follow where the server sent us (for example http → https), so the window opens the
    // address that actually answered instead of one the navigation guard would then refuse.
    let landed = Url::parse(response.get_url()).map_err(|e| e.to_string())?;
    if !matches!(landed.scheme(), "http" | "https") {
        return Err("The server redirected somewhere unexpected".into());
    }
    // An https address that redirects to plain http is a downgrade: refuse it.
    if url.scheme() == "https" && landed.scheme() != "https" {
        return Err("The server redirected from https to an unencrypted address".into());
    }
    let health: Health =
        response.into_json().map_err(|_| "Something answered, but it isn't an OpenConnect server".to_string())?;
    if health.app.as_deref() != Some("OpenConnect") {
        return Err("Something answered, but it isn't an OpenConnect server".into());
    }
    let root = server_root(&landed);
    let safe = root.scheme() == "https" || is_private_host(&root);
    Ok(ServerInfo { url: root.to_string(), version: health.version, safe })
}

/// Finds an OpenConnect server at the address typed into the picker.
#[tauri::command]
async fn check_server(checked: State<'_, Checked>, url: String) -> Result<ServerInfo, String> {
    #[cfg(debug_assertions)]
    eprintln!("[openconnect] check_server called");
    *checked.0.lock().unwrap() = None;
    let found = tauri::async_runtime::spawn_blocking(move || {
        let mut last = String::new();
        for candidate in candidates(&url)? {
            match probe(&candidate) {
                Ok(info) => return Ok(info),
                Err(e) => last = e,
            }
        }
        Err(format!("Couldn't reach OpenConnect there: {last}"))
    })
    .await
    .map_err(|e| e.to_string())??;
    if let Ok(url) = Url::parse(&found.url) {
        *checked.0.lock().unwrap() = Some((url, found.safe));
    }
    Ok(found)
}

/// The saved server, for the picker to show when you come back to change it.
#[tauri::command]
fn saved_server(current: State<Current>) -> Option<String> {
    #[cfg(debug_assertions)]
    eprintln!("[openconnect] saved_server called");
    current.get().map(|u| u.to_string())
}

/// Saves the server `check_server` found and opens it in the window. `insecure` is the
/// picker's "Connect anyway" for plain http outside this network and the tailnet.
#[tauri::command]
fn connect(app: AppHandle, current: State<Current>, checked: State<Checked>, url: String, insecure: Option<bool>) -> Result<(), String> {
    #[cfg(debug_assertions)]
    eprintln!("[openconnect] connect called");
    let url = Url::parse(&url).map_err(|e| e.to_string())?;
    let url = may_connect(checked.0.lock().unwrap().as_ref(), &url, insecure.unwrap_or(false))?;
    store_saved(&app, &url)?;
    // A server elsewhere: OpenConnect on this Mac isn't needed any more.
    stop_local(&app);
    current.set(url.clone());
    let window = app.get_webview_window(MAIN).ok_or("The window is gone")?;
    window.navigate(url).map_err(|e| e.to_string())
}

/// Whether OpenConnect can run on this Mac (the bundled servers are in the app).
#[tauri::command]
fn local_available(app: AppHandle) -> bool {
    #[cfg(debug_assertions)]
    eprintln!("[openconnect] local_available called");
    local_paths(&app).is_some()
}

/// Runs OpenConnect on this Mac from now on.
#[tauri::command]
fn use_local(app: AppHandle) -> Result<(), String> {
    #[cfg(debug_assertions)]
    eprintln!("[openconnect] use_local called");
    local_paths(&app).ok_or("This copy of OpenConnect can only connect to a server.")?;
    store_local(&app)?;
    start_local(&app)
}

/// How OpenConnect on this Mac is doing, for the starting page.
#[tauri::command]
fn local_status(app: AppHandle) -> Option<local::Status> {
    #[cfg(debug_assertions)]
    eprintln!("[openconnect] local_status called");
    app.state::<Local>().server.lock().unwrap().as_ref().map(|s| s.status())
}

/// Starts OpenConnect on this Mac again after it failed.
#[tauri::command]
fn local_restart(app: AppHandle) -> Result<(), String> {
    #[cfg(debug_assertions)]
    eprintln!("[openconnect] local_restart called");
    let server = app.state::<Local>().server.lock().unwrap().clone();
    match server {
        Some(s) => {
            s.restart();
            start_local(&app)
        }
        None => start_local(&app),
    }
}

/// The server to save, if `url` is the one `check_server` just found (and, when that wasn't
/// safe, the person confirmed it).
fn may_connect(checked: Option<&(Url, bool)>, url: &Url, insecure: bool) -> Result<Url, String> {
    let url = server_root(url);
    match checked {
        Some((found, safe)) if *found == url => {
            if *safe || insecure {
                Ok(url)
            } else {
                Err("That server isn't encrypted: confirm with Connect anyway".into())
            }
        }
        _ => Err("Check the server first".into()),
    }
}

/// What the window may show: the picker, the chosen server (including its blob: URLs), or a
/// blank page. Everything else is refused, so nothing can put its own page in an app window
/// that has no address bar to give it away.
fn may_show(url: &Url, server: Option<&Url>) -> bool {
    if is_picker(url) {
        return true;
    }
    if url.scheme() == "about" {
        return matches!(url.path(), "blank" | "srcdoc");
    }
    match server {
        // Url::origin looks inside blob: URLs, so a blob made by the server's own page passes
        // and one from anywhere else doesn't. data: and file: URLs have opaque origins: refused.
        Some(server) => url.origin().is_tuple() && url.origin() == server.origin(),
        None => false,
    }
}

/// Links the system browser may be given: web pages and mail, never file:, smb: or other
/// schemes that would hand a page's choice of program or file to the operating system.
fn for_browser(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto")
}

struct Browser {
    app: AppHandle,
    last: Mutex<Option<Instant>>,
}

impl Browser {
    fn open(&self, url: &Url) {
        if !for_browser(url) {
            return;
        }
        let mut last = self.last.lock().unwrap();
        if last.is_some_and(|t| t.elapsed() < BROWSER_GAP) {
            return;
        }
        *last = Some(Instant::now());
        let _ = self.app.opener().open_url(url.as_str(), None::<&str>);
    }
}

/// Whether `url` is OpenConnect running on this Mac.
fn is_local_server(app: &AppHandle, url: &Url) -> bool {
    let server = app.state::<Local>().server.lock().unwrap().clone();
    server.is_some_and(|s| Url::parse(&s.launch.base_url()).is_ok_and(|base| base.origin() == url.origin()))
}

fn deny_device_permissions(_: tauri::Webview<Wry>, kind: PermissionKind) -> PermissionResponse {
    match kind {
        // Card video previews in Marketing play muted on their own; no device or data behind it.
        PermissionKind::Autoplay => PermissionResponse::Allow,
        // Camera, microphone, screen capture, location, notifications, clipboard reading, MIDI,
        // sensors, file system access and anything new: OpenConnect uses none of them.
        _ => PermissionResponse::Deny,
    }
}

static POPUPS: AtomicUsize = AtomicUsize::new(0);

/// The guards every app window gets: what it may show, where other links go, popups,
/// and device permissions.
fn guarded<'a>(
    builder: WebviewWindowBuilder<'a, Wry, AppHandle>,
    app: &AppHandle,
    current: &Current,
    browser: &Arc<Browser>,
) -> WebviewWindowBuilder<'a, Wry, AppHandle> {
    let nav_current = current.clone();
    let nav_browser = browser.clone();
    let nav_app = app.clone();
    let pop_current = current.clone();
    let pop_browser = browser.clone();
    let pop_app = app.clone();

    builder
        .on_permission_request(deny_device_permissions)
        .on_navigation(move |url| {
            // On this Mac there is no password: a sign-in page means the session ran out, so
            // the window signs in again (at most every 10 seconds, so a refusal can't loop).
            if url.path() == "/login" && is_local_server(&nav_app, url) {
                let local = nav_app.state::<Local>();
                let recent = local.last_sign_in.lock().unwrap().is_some_and(|t| t.elapsed() < Duration::from_secs(10));
                let server = local.server.lock().unwrap().clone();
                if let (false, Some(server)) = (recent, server) {
                    let app = nav_app.clone();
                    tauri::async_runtime::spawn(async move { sign_in(&app, &server) });
                    return false;
                }
            }
            if may_show(url, nav_current.get().as_ref()) {
                return true;
            }
            nav_browser.open(url);
            false
        })
        .on_new_window(move |url, _features| {
            let server = pop_current.get();
            if server.as_ref().is_some_and(|s| may_show(&url, Some(s))) && url.scheme() != "about" {
                // A file or page from the server itself (a card PNG or MP4, a share link): another
                // app window, guarded the same way, so the signed-in session stays in the app.
                let app = pop_app.clone();
                let current = pop_current.clone();
                let browser = pop_browser.clone();
                tauri::async_runtime::spawn(async move {
                    let label = format!("popup-{}", POPUPS.fetch_add(1, Ordering::Relaxed));
                    let builder = WebviewWindowBuilder::new(&app, label, WebviewUrl::External(url))
                        .title("OpenConnect")
                        .inner_size(1000.0, 760.0);
                    let _ = guarded(builder, &app, &current, &browser).build();
                });
            } else {
                pop_browser.open(&url);
            }
            NewWindowResponse::Deny
        })
}

fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let change = MenuItem::with_id(app, "change-server", "Connect to a Server…", true, None::<&str>)?;
    let this_mac = MenuItem::with_id(app, "use-local", "Use OpenConnect on This Mac", local_paths(app).is_some(), None::<&str>)?;
    let logs = MenuItem::with_id(app, "show-logs", "Show Logs", true, None::<&str>)?;
    let reload = MenuItem::with_id(app, "reload", "Reload", true, Some("CmdOrCtrl+R"))?;
    let fullscreen = MenuItem::with_id(
        app,
        "fullscreen",
        "Full Screen",
        true,
        Some(if cfg!(target_os = "macos") { "Ctrl+Cmd+F" } else { "F11" }),
    )?;
    let sep = || PredefinedMenuItem::separator(app);
    let main = Submenu::with_items(
        app,
        "OpenConnect",
        true,
        &[
            &PredefinedMenuItem::about(app, Some("About OpenConnect"), None)?,
            &sep()?,
            &this_mac,
            &change,
            &logs,
            &sep()?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &sep()?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;
    // Without an Edit menu, ⌘C / ⌘V / ⌘A do nothing in a macOS web view.
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &sep()?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;
    let view = Submenu::with_items(app, "View", true, &[&reload, &fullscreen])?;
    let window = Submenu::with_items(
        app,
        "Window",
        true,
        &[&PredefinedMenuItem::minimize(app, None)?, &PredefinedMenuItem::maximize(app, None)?, &sep()?, &PredefinedMenuItem::close_window(app, None)?],
    )?;
    Menu::with_items(app, &[&main, &edit, &view, &window])
}

fn on_menu(app: &AppHandle, id: &str) {
    let Some(window) = app.get_webview_window(MAIN) else { return };
    match id {
        "use-local" => {
            let _ = store_local(app);
            let _ = start_local(app);
        }
        "show-logs" => {
            if let Ok(dir) = app.path().app_log_dir() {
                let _ = fs::create_dir_all(&dir);
                let _ = app.opener().open_path(dir.to_string_lossy(), None::<&str>);
            }
        }
        "change-server" => {
            let mut url = picker_url();
            url.set_query(Some("change=1"));
            let _ = window.navigate(url);
        }
        "reload" => {
            let _ = window.reload();
        }
        "fullscreen" => {
            let on = window.is_fullscreen().unwrap_or(false);
            let _ = window.set_fullscreen(!on);
        }
        _ => {}
    }
}

fn open_main(app: &AppHandle, current: &Current, local: bool) -> tauri::Result<WebviewWindow> {
    let start = if local {
        WebviewUrl::App("starting.html".into())
    } else {
        match current.get() {
            Some(server) => WebviewUrl::External(server),
            None => WebviewUrl::App("index.html".into()),
        }
    };
    let browser = Arc::new(Browser { app: app.clone(), last: Mutex::new(None) });
    let builder = WebviewWindowBuilder::new(app, MAIN, start)
        .title("OpenConnect")
        .inner_size(1360.0, 860.0)
        .min_inner_size(420.0, 520.0)
        .menu(build_menu(app)?);
    guarded(builder, app, current, &browser).build()
}

pub fn run() {
    tauri::Builder::default()
        // A second launch brings the open window forward instead of starting another app.
        // Its command-line arguments are ignored, so nothing can be passed in that way.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window(MAIN) {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(Current::default())
        .manage(Checked::default())
        .manage(Local::default())
        .invoke_handler(tauri::generate_handler![check_server, connect, saved_server, local_available, use_local, local_status, local_restart])
        .on_menu_event(|app, event| on_menu(app, event.id().as_ref()))
        .setup(|app| {
            let handle = app.handle().clone();
            let current = app.state::<Current>().inner().clone();
            let local = wants_local(&handle) && local_paths(&handle).is_some();
            if !local {
                if let Some(saved) = load_saved(&handle) {
                    current.set(saved);
                }
            }
            open_main(&handle, &current, local)?;
            if local {
                start_local(&handle).map_err(|e| -> Box<dyn std::error::Error> { e.into() })?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // While OpenConnect runs on this Mac, closing the window keeps it (and its syncs)
            // running, like other Mac apps; the Dock icon brings the window back and ⌘Q quits.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == MAIN && local_running(window.app_handle()) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while starting OpenConnect")
        .run(|app, event| match event {
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => {
                if let Some(window) = app.get_webview_window(MAIN) {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            tauri::RunEvent::Exit => stop_local(app),
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn bare_host_tries_default_port_first() {
        let list = candidates("nas.local").unwrap();
        assert_eq!(list[0].as_str(), "http://nas.local:3000/");
        assert_eq!(list[1].as_str(), "http://nas.local/");
    }

    #[test]
    fn named_servers_try_https_first() {
        let list = candidates("openconnect.tail1234.ts.net").unwrap();
        let list: Vec<&str> = list.iter().map(|u| u.as_str()).collect();
        assert_eq!(list, ["https://openconnect.tail1234.ts.net/", "http://openconnect.tail1234.ts.net:3000/", "http://openconnect.tail1234.ts.net/"]);
        assert_eq!(candidates("openconnect.example.com").unwrap()[0].as_str(), "https://openconnect.example.com/");
        // LAN-only names and IP addresses rarely have certificates: http first.
        assert_eq!(candidates("192.168.1.20").unwrap()[0].as_str(), "http://192.168.1.20:3000/");
        assert_eq!(candidates("openconnect.home.arpa").unwrap()[0].as_str(), "http://openconnect.home.arpa:3000/");
        // A typed scheme is kept.
        assert_eq!(candidates("http://openconnect.example.com").unwrap().len(), 1);
    }

    #[test]
    fn connect_takes_only_the_checked_server() {
        let found = (u("https://oc.example.com/"), true);
        assert_eq!(may_connect(Some(&found), &u("https://oc.example.com/"), false).unwrap().as_str(), "https://oc.example.com/");
        assert_eq!(may_connect(Some(&found), &u("https://oc.example.com/settings"), false).unwrap().as_str(), "https://oc.example.com/");
        assert!(may_connect(Some(&found), &u("https://evil.example/"), false).is_err());
        assert!(may_connect(Some(&found), &u("http://oc.example.com/"), true).is_err());
        assert!(may_connect(None, &u("https://oc.example.com/"), true).is_err());
        let open = (u("http://oc.example.com/"), false);
        assert!(may_connect(Some(&open), &u("http://oc.example.com/"), false).is_err());
        assert!(may_connect(Some(&open), &u("http://oc.example.com/"), true).is_ok());
    }

    #[test]
    fn full_address_is_used_as_given() {
        let list = candidates("https://media.example.com/library/page?x=1").unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].as_str(), "https://media.example.com/");
    }

    #[test]
    fn host_with_port_is_used_as_given() {
        let list = candidates("10.0.0.5:9000").unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].as_str(), "http://10.0.0.5:9000/");
    }

    #[test]
    fn rejects_other_schemes_blanks_and_credentials() {
        assert!(candidates("").is_err());
        assert!(candidates("ftp://nas.local").is_err());
        assert!(candidates("file:///etc/passwd").is_err());
        assert!(candidates("http://user:pw@nas.local").is_err());
    }

    #[test]
    fn window_shows_only_the_picker_and_the_server() {
        let server = u("http://nas.local:8088/");
        let s = Some(&server);
        assert!(may_show(&picker_url(), s));
        assert!(may_show(&u("http://nas.local:8088/marketing?app=1"), s));
        assert!(may_show(&u("blob:http://nas.local:8088/5b1c-uuid"), s));
        assert!(may_show(&u("about:blank"), s));
        assert!(!may_show(&u("http://nas.local:9000/"), s));
        assert!(!may_show(&u("https://nas.local:8088/"), s));
        assert!(!may_show(&u("https://apps.apple.com/"), s));
        assert!(!may_show(&u("data:text/html,<h1>Sign in</h1>"), s));
        assert!(!may_show(&u("blob:https://evil.example/uuid"), s));
        assert!(!may_show(&u("file:///etc/passwd"), s));
        assert!(!may_show(&u("javascript:alert(1)"), s));
        // Before a server is chosen, only the picker.
        assert!(may_show(&picker_url(), None));
        assert!(!may_show(&u("http://nas.local:8088/"), None));
    }

    #[test]
    fn picker_is_only_the_bundled_origin() {
        assert!(is_picker(&picker_url()));
        let other = if cfg!(windows) { "http://tauri.localhost.evil.example/" } else { "tauri://localhost.evil/" };
        assert!(!is_picker(&u(other)));
    }

    #[test]
    fn only_web_and_mail_links_reach_the_browser() {
        assert!(for_browser(&u("https://apps.apple.com/app/id1")));
        assert!(for_browser(&u("mailto:someone@example.com")));
        assert!(!for_browser(&u("file:///C:/Windows/System32/calc.exe")));
        assert!(!for_browser(&u("smb://10.0.0.1/share")));
        assert!(!for_browser(&u("ms-msdt:/id")));
        assert!(!for_browser(&u("javascript:alert(1)")));
    }

    #[test]
    fn private_addresses() {
        for ok in [
            "http://192.168.1.20:3000/", "http://10.0.0.5/", "http://172.16.4.1/", "http://127.0.0.1/",
            "http://100.101.102.103/", "http://[fd7a:115c:a1e0::1]/", "http://[::1]/", "http://nas.local/",
            "http://openconnect.tail1234.ts.net/", "http://nas/", "http://openconnect.home.arpa/",
        ] {
            assert!(is_private_host(&u(ok)), "{ok} should count as private");
        }
        for public in ["http://openconnect.example.com/", "http://8.8.8.8/", "http://[2606:4700::1]/", "http://100.128.0.1/"] {
            assert!(!is_private_host(&u(public)), "{public} should count as public");
        }
    }
}
