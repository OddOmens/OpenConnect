fn main() {
    // Declaring the app's commands puts them under the same permission system as plugin
    // commands: a window can only call the ones a capability grants it, and
    // capabilities/default.json grants them to the bundled picker alone, never to the server's
    // pages. Without this, Tauri would allow every app command by default.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["check_server", "connect", "saved_server", "local_available", "use_local", "local_status", "local_restart"]),
    ))
    .expect("failed to run tauri-build");
}
