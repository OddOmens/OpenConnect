//! OpenConnect on this Mac: runs the bundled dashboard and screenshot-studio renderer (Node, in
//! Contents/Resources/server, made by scripts/prepare-bundle.mjs) as child processes and keeps
//! them running: starts them, restarts one that stops unexpectedly (with a back-off, giving up
//! after five crashes in two minutes), watches their health, and stops them cleanly.
//!
//! Security, in short:
//! - Both listen on 127.0.0.1 only. The dashboard's window signs in with a random secret made at
//!   every launch (OPENCONNECT_DESKTOP_TOKEN, /api/auth/desktop); there is no password to guess.
//! - The renderer answers only requests carrying another random secret (OPENCONNECT_STUDIO_KEY),
//!   which the dashboard's proxy adds, so other accounts on the Mac can't use it either.
//! - Data lives in this account's Application Support folder, readable by this account only.
//! - A clean stop closes each child's stdin (OPENCONNECT_STOP_ON_STDIN_CLOSE=1); if this app is
//!   killed the pipes close as well, so the servers never outlive it.

use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const LOG_LIMIT: u64 = 10 * 1024 * 1024;
const STOP_TIMEOUT: Duration = Duration::from_secs(10);
const CRASH_WINDOW: Duration = Duration::from_secs(120);
const MAX_CRASHES: usize = 5;
/// Ports tried first, so the window's address (and what the web view stores for it) stays the
/// same from launch to launch. Any free port is used when one is taken.
pub const DASHBOARD_PORT: u16 = 47380;
pub const STUDIO_PORT: u16 = 47381;
const STUDIO_KEY_HEADER: &str = "x-openconnect-studio-key";

#[derive(Clone, Copy, Serialize, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Starting,
    Running,
    Error,
    Stopped,
}

#[derive(Clone, Serialize, Debug)]
pub struct Status {
    pub state: State,
    pub message: String,
}

/// Where the bundled programs are (read-only, inside the app) and where this account's data goes.
#[derive(Clone)]
pub struct Paths {
    pub resources: PathBuf,
    pub data_dir: PathBuf,
    pub log_dir: PathBuf,
}

impl Paths {
    fn node(&self) -> PathBuf {
        self.resources.join("node").join("node")
    }
    fn dashboard(&self) -> PathBuf {
        self.resources.join("dashboard")
    }
    fn studio(&self) -> PathBuf {
        self.resources.join("studio")
    }
}

/// Whether this copy of the app carries the bundled servers (release builds do; a development
/// build without `npm run bundle` only connects to servers).
pub fn available(resources: &Path) -> bool {
    resources.join("bundle.json").is_file()
}

/// The secrets and ports of one launch.
#[derive(Clone)]
pub struct Launch {
    pub dashboard_port: u16,
    pub studio_port: u16,
    pub token: String,
    studio_key: String,
}

impl Launch {
    pub fn new() -> Result<Launch, String> {
        let dashboard_port = free_port(DASHBOARD_PORT, None)?;
        let studio_port = free_port(STUDIO_PORT, Some(dashboard_port))?;
        Ok(Launch { dashboard_port, studio_port, token: random_hex(32)?, studio_key: random_hex(32)? })
    }

    pub fn base_url(&self) -> String {
        format!("http://127.0.0.1:{}/", self.dashboard_port)
    }

    /// The address that signs the window in (see app/api/auth/desktop).
    pub fn sign_in_url(&self) -> String {
        format!("http://127.0.0.1:{}/api/auth/desktop?t={}", self.dashboard_port, self.token)
    }
}

fn random_hex(bytes: usize) -> Result<String, String> {
    let mut buf = vec![0u8; bytes];
    fs::File::open("/dev/urandom")
        .and_then(|mut f| f.read_exact(&mut buf))
        .map_err(|e| format!("No random source on this computer: {e}"))?;
    Ok(buf.iter().map(|b| format!("{b:02x}")).collect())
}

fn free_port(preferred: u16, not: Option<u16>) -> Result<u16, String> {
    if Some(preferred) != not && TcpListener::bind((Ipv4Addr::LOCALHOST, preferred)).is_ok() {
        return Ok(preferred);
    }
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|e| format!("No free port: {e}"))?;
    listener.local_addr().map(|a| a.port()).map_err(|e| e.to_string())
}

#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Dashboard,
    Studio,
}

impl Kind {
    fn name(self) -> &'static str {
        match self {
            Kind::Dashboard => "OpenConnect",
            Kind::Studio => "the screenshot studio",
        }
    }
    fn log(self) -> &'static str {
        match self {
            Kind::Dashboard => "openconnect.log",
            Kind::Studio => "studio.log",
        }
    }
}

struct Service {
    kind: Kind,
    child: Option<Child>,
    crashes: Vec<Instant>,
    next_start: Option<Instant>,
    healthy: bool,
    last_check: Instant,
    failed: Option<String>,
}

enum Control {
    Restart,
    Shutdown(mpsc::Sender<()>),
}

pub struct LocalServer {
    tx: Mutex<mpsc::Sender<Control>>,
    status: Arc<Mutex<Status>>,
    pub launch: Launch,
}

impl LocalServer {
    pub fn start(paths: Paths, launch: Launch) -> LocalServer {
        let (tx, rx) = mpsc::channel();
        let status = Arc::new(Mutex::new(Status { state: State::Starting, message: String::new() }));
        let shared = status.clone();
        let l = launch.clone();
        thread::Builder::new()
            .name("openconnect-supervisor".into())
            .spawn(move || supervise(paths, l, rx, shared))
            .expect("could not start the supervisor thread");
        LocalServer { tx: Mutex::new(tx), status, launch }
    }

    pub fn status(&self) -> Status {
        self.status.lock().unwrap().clone()
    }

    pub fn restart(&self) {
        let _ = self.tx.lock().unwrap().send(Control::Restart);
    }

    /// Stops both servers and waits (a little longer than STOP_TIMEOUT at most) until they're gone.
    pub fn shutdown(&self) {
        let (done_tx, done_rx) = mpsc::channel();
        if self.tx.lock().unwrap().send(Control::Shutdown(done_tx)).is_ok() {
            let _ = done_rx.recv_timeout(STOP_TIMEOUT + Duration::from_secs(5));
        }
    }
}

fn set(status: &Arc<Mutex<Status>>, state: State, message: impl Into<String>) {
    let mut s = status.lock().unwrap();
    s.state = state;
    s.message = message.into();
}

fn supervise(paths: Paths, launch: Launch, rx: mpsc::Receiver<Control>, status: Arc<Mutex<Status>>) {
    let now = Instant::now();
    let fresh = |kind| Service { kind, child: None, crashes: vec![], next_start: Some(now), healthy: false, last_check: now, failed: None };
    let mut services = [fresh(Kind::Dashboard), fresh(Kind::Studio)];

    loop {
        match rx.recv_timeout(Duration::from_millis(250)) {
            Ok(Control::Restart) => {
                set(&status, State::Starting, "");
                for s in services.iter_mut() {
                    stop(&mut s.child);
                    *s = fresh(s.kind);
                    s.next_start = Some(Instant::now());
                }
            }
            Ok(Control::Shutdown(done)) => {
                for s in services.iter_mut() {
                    stop(&mut s.child);
                }
                set(&status, State::Stopped, "");
                let _ = done.send(());
                return;
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => {
                for s in services.iter_mut() {
                    stop(&mut s.child);
                }
                return;
            }
        }

        let now = Instant::now();
        for s in services.iter_mut() {
            // Did it stop by itself?
            let exited = s.child.as_mut().and_then(|c| c.try_wait().ok().flatten());
            if let Some(code) = exited {
                s.child = None;
                s.healthy = false;
                s.crashes.push(now);
                s.crashes.retain(|t| now.duration_since(*t) < CRASH_WINDOW);
                log_line(&paths, s.kind, &format!("{} stopped unexpectedly ({code})", s.kind.name()));
                if s.crashes.len() >= MAX_CRASHES {
                    s.failed = Some(format!("{} keeps stopping. Open the logs to see why, then choose Try Again.", s.kind.name()));
                    s.next_start = None;
                } else {
                    s.next_start = Some(now + Duration::from_secs(1 << s.crashes.len().min(5)));
                }
            }

            if s.child.is_none() && s.next_start.is_some_and(|at| now >= at) {
                s.next_start = None;
                match spawn(&paths, &launch, s.kind) {
                    Ok(c) => {
                        s.child = Some(c);
                        s.last_check = now;
                    }
                    Err(message) => {
                        log_line(&paths, s.kind, &message);
                        s.failed = Some(message);
                    }
                }
            }

            if s.child.is_some() {
                let every = if s.healthy { Duration::from_secs(10) } else { Duration::from_millis(500) };
                if now.duration_since(s.last_check) >= every {
                    s.last_check = now;
                    s.healthy = healthy(&launch, s.kind);
                }
            }
        }

        // The window needs the dashboard; the studio only matters for exporting screenshots, and
        // its trouble shows up there (and in its log), not as a blocked window.
        let dash = &services[0];
        let (state, message) = if let Some(failed) = &dash.failed {
            (State::Error, failed.clone())
        } else if dash.healthy {
            (State::Running, String::new())
        } else if dash.crashes.is_empty() {
            (State::Starting, String::new())
        } else {
            (State::Starting, "OpenConnect stopped. Starting it again…".to_string())
        };
        let current = status.lock().unwrap().clone();
        if current.state != state || current.message != message {
            set(&status, state, message);
        }
    }
}

fn stop(child: &mut Option<Child>) {
    let Some(mut c) = child.take() else { return };
    // Closing stdin asks the server to stop (see the module comment).
    drop(c.stdin.take());
    let deadline = Instant::now() + STOP_TIMEOUT;
    while Instant::now() < deadline {
        if let Ok(Some(_)) = c.try_wait() {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
    let _ = c.kill();
    let _ = c.wait();
}

fn timestamp() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn log_line(paths: &Paths, kind: Kind, line: &str) {
    let _ = fs::create_dir_all(&paths.log_dir);
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(paths.log_dir.join(kind.log())) {
        let _ = writeln!(f, "[openconnect-app {}] {}", timestamp(), line);
    }
}

/// A folder only this account can open.
fn private_dir(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(dir, fs::Permissions::from_mode(0o700)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn spawn(paths: &Paths, launch: &Launch, kind: Kind) -> Result<Child, String> {
    let node = paths.node();
    let (cwd, entry) = match kind {
        Kind::Dashboard => (paths.dashboard(), paths.dashboard().join("server.js")),
        Kind::Studio => (paths.studio(), paths.studio().join("server").join("index.ts")),
    };
    if !node.is_file() || !entry.is_file() {
        return Err("This copy of OpenConnect is incomplete. Download it again.".into());
    }
    private_dir(&paths.data_dir)?;
    private_dir(&paths.log_dir)?;
    let studio_data = paths.data_dir.join("studio");
    private_dir(&studio_data)?;

    let log = paths.log_dir.join(kind.log());
    if fs::metadata(&log).map(|m| m.len() > LOG_LIMIT).unwrap_or(false) {
        let _ = fs::rename(&log, paths.log_dir.join(format!("{}.1", kind.log())));
    }
    let mut out = OpenOptions::new().create(true).append(true).open(&log).map_err(|e| format!("Could not open the log: {e}"))?;
    let _ = writeln!(out, "\n[openconnect-app {}] Starting {}", timestamp(), kind.name());
    let err = out.try_clone().map_err(|e| format!("Could not open the log: {e}"))?;

    let mut cmd = Command::new(&node);
    // Only what the servers need: nothing from the environment the app was started with that
    // could change them (OPENCONNECT_*, NODE_OPTIONS and the like).
    cmd.env_clear()
        .env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin")
        .env("HOME", std::env::var_os("HOME").unwrap_or_default())
        .env("TMPDIR", std::env::temp_dir())
        .env("LANG", "en_US.UTF-8")
        .env("NODE_ENV", "production")
        .env("OPENCONNECT_STOP_ON_STDIN_CLOSE", "1")
        .env("OPENCONNECT_STUDIO_KEY", &launch.studio_key)
        .env("APPSHOT_DATA", &studio_data)
        .current_dir(&cwd)
        .stdin(Stdio::piped())
        .stdout(Stdio::from(out))
        .stderr(Stdio::from(err));
    match kind {
        Kind::Dashboard => {
            cmd.arg(&entry)
                .env("PORT", launch.dashboard_port.to_string())
                .env("HOSTNAME", "127.0.0.1")
                .env("DATA_DIR", &paths.data_dir)
                .env("NEXT_TELEMETRY_DISABLED", "1")
                .env("OPENCONNECT_DESKTOP_TOKEN", &launch.token)
                .env("OPENCONNECT_STUDIO_URL", format!("http://127.0.0.1:{}", launch.studio_port))
                .env("FFMPEG_PATH", paths.resources.join("tools").join("ffmpeg"));
        }
        Kind::Studio => {
            cmd.args(["--import", "tsx"])
                .arg(&entry)
                .env("PORT", launch.studio_port.to_string())
                .env("HOST", "127.0.0.1")
                .env("BASE_PATH", "/studio")
                .env("PLAYWRIGHT_BROWSERS_PATH", paths.resources.join("browsers"));
        }
    }
    cmd.spawn().map_err(|e| format!("Could not start {}: {e}", kind.name()))
}

/// True when the server answers its health check on this computer.
fn healthy(launch: &Launch, kind: Kind) -> bool {
    let (port, request, needle) = match kind {
        Kind::Dashboard => (
            launch.dashboard_port,
            "GET /api/health HTTP/1.0\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n".to_string(),
            "\"app\":\"OpenConnect\"",
        ),
        Kind::Studio => (
            launch.studio_port,
            format!("GET /studio/api/health HTTP/1.0\r\nHost: 127.0.0.1\r\n{STUDIO_KEY_HEADER}: {}\r\nConnection: close\r\n\r\n", launch.studio_key),
            "",
        ),
    };
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_secs(1)) else { return false };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }
    let mut body = String::new();
    let _ = stream.take(64 * 1024).read_to_string(&mut body);
    body.starts_with("HTTP/1.1 200") && body.contains(needle)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launch_secrets_are_long_and_different() {
        let a = Launch::new().unwrap();
        let b = Launch::new().unwrap();
        assert_eq!(a.token.len(), 64);
        assert_ne!(a.token, b.token);
        assert_ne!(a.token, a.studio_key);
        assert_ne!(a.dashboard_port, a.studio_port);
        assert!(a.sign_in_url().starts_with("http://127.0.0.1:"));
    }

    #[test]
    fn taken_port_falls_back_to_a_free_one() {
        let hold = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let taken = hold.local_addr().unwrap().port();
        let got = free_port(taken, None).unwrap();
        assert_ne!(got, taken);
        assert_ne!(free_port(got, Some(got)).unwrap(), got);
    }
}
