# Releasing OpenConnect for Mac

GitHub Actions builds the Mac app (`.github/workflows/desktop.yml`). This is everything GitHub
needs for a signed, notarized DMG that opens without warnings.

Without any of it the workflow still runs: the DMG is then signed ad hoc, and people have to
right-click → **Open** the first time (or System Settings → Privacy & Security → **Open Anyway**).

## What you need

- An Apple Developer Program membership for the team that publishes the app.
- A **Developer ID Application** certificate (an "Apple Distribution" or "Mac App Store"
  certificate can't sign apps downloaded from the web).
- An **App Store Connect API key** for notarization.
- Admin access to the GitHub repository.

These are the same five secrets the Plinthio repository uses. GitHub never shows a secret's value
again once saved, so they can't be copied across. Add them again from the files you kept.

## 1. The Developer ID certificate (`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`)

If you already have a Developer ID Application certificate in your Mac's keychain, skip to step 4.

1. On a Mac, open **Keychain Access** → menu **Keychain Access** → **Certificate Assistant** →
   **Request a Certificate From a Certificate Authority…**. Enter your email, choose **Saved to
   disk**, and save the `.certSigningRequest` file.
2. At [developer.apple.com/account](https://developer.apple.com/account) → **Certificates, IDs &
   Profiles** → **Certificates** → **+**, choose **Developer ID Application**, and upload that file.
   (Only the team's Account Holder can create one.)
3. Download the certificate and double-click it, so it lands in your login keychain next to its
   private key.
4. In Keychain Access → **My Certificates**, right-click **Developer ID Application: … (TEAMID)** →
   **Export…** → format **Personal Information Exchange (.p12)**. Choose a strong password: that
   password is `APPLE_CERTIFICATE_PASSWORD`.
5. Turn the `.p12` into one line of base64 and copy it:
   ```sh
   base64 -i Certificates.p12 | pbcopy
   ```
   That clipboard is `APPLE_CERTIFICATE`.

## 2. The notarization key (`APPLE_API_ISSUER`, `APPLE_API_KEY_ID`, `APPLE_API_KEY_P8`)

1. [App Store Connect](https://appstoreconnect.apple.com) → **Users and Access** → **Integrations**
   → **App Store Connect API** → **Team Keys** → **+**.
2. Name it (e.g. "GitHub notarization"), role **Developer**, then **Generate**.
3. **Download** the `AuthKey_XXXXXXXXXX.p8` file. Apple lets you download it only once.
4. Note the **Key ID** (shown in the list) and the **Issuer ID** (above the list).

Use a key made for this, not the one OpenConnect itself reads sales with: each can then be
revoked on its own.

- `APPLE_API_ISSUER` = the Issuer ID
- `APPLE_API_KEY_ID` = the Key ID
- `APPLE_API_KEY_P8` = the whole contents of the `.p8` file, including the `-----BEGIN PRIVATE KEY-----`
  and `-----END PRIVATE KEY-----` lines (`pbcopy < AuthKey_XXXXXXXXXX.p8`)

No Apple ID or app-specific password is used. The signing identity and team come from the
certificate, so they need no secret of their own.

## 3. Add the secrets to GitHub

GitHub → the **OpenConnect** repository → **Settings** → **Secrets and variables** → **Actions**
→ **New repository secret**, once for each:

| Name | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | base64 of the `.p12` (step 1.5) |
| `APPLE_CERTIFICATE_PASSWORD` | the `.p12` export password (step 1.4) |
| `APPLE_API_ISSUER` | Issuer ID (step 2.4) |
| `APPLE_API_KEY_ID` | Key ID (step 2.4) |
| `APPLE_API_KEY_P8` | contents of the `.p8` (step 2.3) |

Or from a terminal with the GitHub CLI (each command asks for the value, so nothing ends up in
your shell history):

```sh
gh secret set APPLE_CERTIFICATE -R OddOmens/OpenConnect < <(base64 -i Certificates.p12)
gh secret set APPLE_CERTIFICATE_PASSWORD -R OddOmens/OpenConnect
gh secret set APPLE_API_ISSUER -R OddOmens/OpenConnect
gh secret set APPLE_API_KEY_ID -R OddOmens/OpenConnect
gh secret set APPLE_API_KEY_P8 -R OddOmens/OpenConnect < AuthKey_XXXXXXXXXX.p8
```

Afterwards delete the `.p12` and the base64 copy from Downloads, and keep the `.p8` and the `.p12`
in your password manager.

## 4. Build

- **A test build:** GitHub → **Actions** → **Desktop** → **Run workflow** (pick the branch). When it
  finishes, the run's **Artifacts** hold `OpenConnect-macOS.dmg`.
- **A release:** bump `version` in `desktop/package.json`, merge, then tag:
  ```sh
  git tag -a desktop-v0.2.0 -m "OpenConnect for Mac 0.2.0"
  git push origin desktop-v0.2.0
  ```
  The workflow builds, signs, notarizes, smoke-tests and publishes a GitHub Release
  **OpenConnect for Mac 0.2.0** with `OpenConnect-macOS.dmg` (also under its versioned name) and
  `OpenConnect-macOS-SHA256SUMS.txt`. A stable download link:
  `https://github.com/OddOmens/OpenConnect/releases/latest/download/OpenConnect-macOS.dmg` only
  points at it while it is the newest release, so link the versioned release page if server
  releases (`v*`) come out in between.

The repository has no tag rules today (only `main` is protected). If you add a ruleset for `v*`
tags, add `desktop-v*` to it as well.

## 5. Check the result

In the run, **Install it and run the smoke test** must pass, and with the secrets set it runs
`spctl --assess` (Gatekeeper accepts it) and `xcrun stapler validate` (the notarization ticket is
attached). On a Mac:

```sh
spctl --assess --type execute --verbose=4 /Applications/OpenConnect.app
# → accepted, source=Notarized Developer ID
```

## When something fails

- **"APPLE_CERTIFICATE is not a Developer ID Application certificate"**: the `.p12` holds another
  kind of certificate, or no private key. Export again from **My Certificates** (with the key).
- **Notarization "Invalid" with "The binary is not signed" or "hardened runtime"**: a program in
  the bundle wasn't signed. The **Sign the bundled programs** step signs every Mach-O file in
  `desktop/bundle`; a new kind of file (say `.so`) may need adding to its `find`.
- **Notarization 401**: the API key was revoked or `APPLE_API_ISSUER` / `APPLE_API_KEY_ID` don't
  belong to the `.p8`.
- **The certificate expired** (Developer ID certificates last five years): make a new one (step 1)
  and replace the two certificate secrets. Apps signed before keep working.
