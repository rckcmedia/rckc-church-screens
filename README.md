# Church Screens

Presentation software for worship services: songs, scripture, slides, pictures and videos on the screens, plus a lower third for OBS.

### Content
- **Songs:** a searchable library (by title or lyrics) with verse and chorus sections and arrangements, which set the order the sections play in. Import from EasyWorship, OpenLP, Quelea, OpenSong, OpenLyrics, plain text or CCLI SongSelect files.
- **Scripture:** Bibles imported from CSV, with a book, chapter and verse picker and keyword search. The scripture panel also has a strip of nearby verses for jumping through a passage.
- **Slides:** your own slides, with text, pictures or video, kept in a reusable Slides library.
- **Media:** pictures and videos you can show live, use as slide or theme backgrounds, resize, reposition and rename. You can also drag a file from your computer straight into one service without adding it to the library.

### Running a service
- The service order runs down the left, the slides of the open item in the middle, and Live and Next previews at the top.
- **Services:** each launch starts on a blank service; you can name and save services in All services and reopen past ones.
- **Favourites:** a one-click bar (also on keys 1–9) that holds single slides or whole songs, slide sets and videos.
- **Screen controls:** Clear Text, Black, Lower Third and scrolling Alerts.
- **Video play bar:** shows time played, time remaining and total length, with a slider to jump anywhere, plus pause, loop and mute.
- **Phone remote:** connect by scanning a QR code; it has a PIN and controls Next and Previous, favourites, clearing and black.

### Look and feel
- **Themes:** separate themes for songs, scripture and slides, with fonts, colours, shadows, logo overlays, and picture or motion-video backgrounds.
- **Transitions:** separate transitions for backgrounds and for text.
- **Settings:** light or dark mode, your church's name and icon, font import, choosing which screen shows the output, and keyboard shortcuts.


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
- Choose which screen shows the output in Settings → Output screen. Keyboard shortcuts and a full guide are in Settings → Shortcuts and About.
