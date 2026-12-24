//! OpenConnect for the Mac (and Windows/Linux).
//!
//! The app holds no copy of the web app. On first launch it shows a small server picker
//! (../ui); after that the window opens the chosen OpenConnect server's own dashboard, so the
//! desktop app is always the same version as the server it talks to, and stays a few MB.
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
    server: Option<String>,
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

fn load_saved(app: &AppHandle) -> Option<Url> {
    let text = fs::read_to_string(saved_path(app)?).ok()?;
    let saved: Saved = serde_json::from_str(&text).ok()?;
    let url = Url::parse(&saved.server?).ok()?;
    matches!(url.scheme(), "http" | "https").then_some(url)
}

fn store_saved(app: &AppHandle, url: &Url) -> Result<(), String> {
    let path = saved_path(app).ok_or("No settings folder for this user")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let saved = Saved { server: Some(url.to_string()) };
    fs::write(&path, serde_json::to_string_pretty(&saved).unwrap()).map_err(|e| e.to_string())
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
    current.set(url.clone());
    let window = app.get_webview_window(MAIN).ok_or("The window is gone")?;
    window.navigate(url).map_err(|e| e.to_string())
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
    let pop_current = current.clone();
    let pop_browser = browser.clone();
    let pop_app = app.clone();

    builder
        .on_permission_request(deny_device_permissions)
        .on_navigation(move |url| {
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
    let change = MenuItem::with_id(app, "change-server", "Change Server…", true, None::<&str>)?;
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
            &change,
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

fn open_main(app: &AppHandle, current: &Current) -> tauri::Result<WebviewWindow> {
    let start = match current.get() {
        Some(server) => WebviewUrl::External(server),
        None => WebviewUrl::App("index.html".into()),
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
        .invoke_handler(tauri::generate_handler![check_server, connect, saved_server])
        .on_menu_event(|app, event| on_menu(app, event.id().as_ref()))
        .setup(|app| {
            let handle = app.handle().clone();
            let current = app.state::<Current>().inner().clone();
            if let Some(saved) = load_saved(&handle) {
                current.set(saved);
            }
            open_main(&handle, &current)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running OpenConnect");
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
