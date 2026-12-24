export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Files the app creates (database, WAL) are readable by its own user only.
    process.umask(0o077);
    // Warn if the password is off or weak; print the first-run setup code if none is chosen yet.
    const { logAuthStatus } = await import('./lib/auth');
    logAuthStatus();
    const { startScheduler } = await import('./lib/scheduler');
    startScheduler();
    // Marketing's listings, images and cards, ready before the page is opened.
    const { scheduleWarm } = await import('./lib/marketing-warm');
    scheduleWarm(20_000);
    // The Mac app stops this server by closing its stdin; if the app is killed the pipe closes
    // too, so the server never outlives it.
    if (process.env.OPENCONNECT_STOP_ON_STDIN_CLOSE === '1') {
      process.stdin.on('close', () => process.exit(0));
      process.stdin.on('end', () => process.exit(0));
      process.stdin.resume();
    }
  }
}
