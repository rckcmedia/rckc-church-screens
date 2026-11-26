# Church Screens 1.1

Presentation software for worship services: songs, scripture, slides, pictures and videos on the screens, plus a lower third for OBS.

## Building the Windows installer
1. In this folder, run `npm install` once (if you haven't already).
2. Double-click **build-installer.bat** (or run `npm run dist`). It needs internet the first time.
3. The installer appears in `dist\Church-Screens-Setup-1.0.0.exe`. Copy it to any church PC and run it.

The installer adds a desktop and Start-menu shortcut, lets you choose the install folder, and can be removed from Windows Settings → Apps. Your songs, services, themes and media are kept in `%APPDATA%\church-presenter`, so they survive reinstalling and uninstalling.

Windows may show "Windows protected your PC" because the app isn't signed: click **More info → Run anyway**.

If the build stops with "Cannot create symbolic link", turn on Windows Developer Mode (Settings → System → For developers) or run build-installer.bat as administrator, then build again.

## Publishing an update (so installed copies can update themselves)
1. Raise `"version"` in `package.json` (for example 1.0.0 → 1.0.1). Every release needs a higher number.
2. Double-click **build-installer.bat**.
3. On GitHub, open this repository → **Releases** → **Draft a new release**.
4. **Choose a tag** → type `v` plus the version (for example `v1.0.1`) → **Create new tag**. Give it a title and, if you like, notes about what changed (these show in the app).
5. Drag these 3 files from the `dist` folder into the release: `Church-Screens-Setup-<version>.exe`, `Church-Screens-Setup-<version>.exe.blockmap` and `latest.yml`.
6. Click **Publish release**.

On each church PC: Settings → Updates → **Check for updates**, then **Restart and install now** (or it installs the next time the app is closed). The repository must be public, and Settings → Updates must have the GitHub username and repository name.

## Running without installing (for development)
`npm start`

## Useful addresses
- Output: http://localhost:3000/output
- Lower third for OBS (Browser Source): http://localhost:3000/lower
- Phone remote: see Settings → Remote

Choose which screen shows the output in Settings → Output screen. Keyboard shortcuts and a full guide are in Settings → Shortcuts and About.
