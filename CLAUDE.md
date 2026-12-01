# Church Screens

Presentation software for worship services (songs, scripture, slides, media, themes) that drives the
congregation screens and feeds OBS: the output window goes to OBS over an HDMI capture card, and the
lower third is an OBS Browser Source. Windows desktop app built with Electron. It replaced EasyWorship / ProPresenter for this church.

## Working with the owner
- The owner is not a programmer. Explain changes in plain language, without code jargon, and keep the steps short.
- Every change gets a version bump in `package.json`: fixes raise the last number (1.2.0 → 1.2.1), features the middle (1.2.0 → 1.3.0).
- Every new version comes with a **"What's New" write-up** in Markdown, ready to paste into the GitHub release description. Installed copies show it in Settings → Updates.
- Keep Settings → Shortcuts and Settings → About (in `public/operator.html`) up to date when features change.
- Avoid confirm/alert popups in the UI; use toasts with Undo instead.

## Running and building
- `npm start` runs the app from source (or `start.bat`).
- `build-installer.bat` builds the Windows installer into `dist/` (`npm run dist` = `electron-builder --win nsis --publish never`).
  The script installs electron-builder if missing, and runs Electron's `install.js` itself because newer npm blocks Electron's postinstall step.
- Releases: create a GitHub release tagged `v<version>` and upload 3 files from `dist/`: `Church-Screens-Setup-<v>.exe`,
  `Church-Screens-Setup-<v>.exe.blockmap` and `latest.yml`. Installed copies update from it through electron-updater (Settings → Updates).
  The repository must stay public for updates to work without a token.
- User data lives in `%APPDATA%\church-presenter` (pinned in `main.js` so it survives reinstalls): `presenter-state.json`, `media/`,
  `bibles/`, `backups/` (hourly auto backups), `remote.json`.

## Architecture
- `main.js`: Electron main process. Starts the server, opens the operator window (`/`) and the output window (`/output`, full screen
  on the screen chosen in Settings → Output screen). Also handles a single-instance lock, the window icon (`public/logo.png`), and the updater.
- `server.js`: local HTTP server on port 3000. Holds the whole app **state** (one JSON object) and saves it (debounced) to disk.
  - Clients get state over server-sent events at `/events`. The output, lower third and remote use `/events?lite=1`, which leaves out `songs` and `services`.
  - The operator POSTs the whole state to `/api/state` with an `x-client` header; it ignores its own echo.
  - Endpoints that change things are **local-only** (non-loopback requests get 403). The phone remote uses `/api/cmd` with a PIN in the `x-pin` header.
  - On start it switches to a blank unsaved "scratch" service and removes temporary media that nothing references.
- `public/operator.html`: the whole operator UI in one file.
  - Render loop: `commit()` → `syncFavs()` + `recordUndo()` + POST + `scheduleRender()`. `setHTML` skips DOM writes when nothing changed.
  - `wire()` connects the seg / range / colour controls.
- `public/shared.js`: rendering shared by every page.
  - Slides and output: `slideHTML`, `fgHTML`, `bgHTML`, `liveSlide`, `fitSlides`.
  - Theme overlays (logos): `overlayHTML` / `restyleOverlays`.
  - Transitions: `makeLayerPair` (it waits for new pictures and videos to load before fading, max 1.5 s) and `TRANSITIONS`.
  - Alert strip: `makeAlert`. Imported fonts: `applyFonts`.
- `public/output.html` (congregation screen), `public/lower.html` (OBS lower third, `?preview=1`), `public/remote.html` (phone remote).
- `public/importers.js`: song importers.
  - EasyWorship, using a small built-in read-only SQLite reader and an RTF stripper.
  - OpenLP `.sqlite`, Quelea `.qsp`, OpenSong / `.osb`, OpenLyrics, and plain-text or SongSelect files.
  - Zip reading uses `DecompressionStream`.
- `public/qr.js`: QR code generator for the remote. `public/bible.js`: book names. `build/`: installer icons.

## Data-model notes
- Songs: `lyrics` text with section labels; `arrs` / `defArr` hold arrangements; `songSlides(song, arr)` builds a song's slides.
- A slide's `text` is always plain. `html` is an optional formatted copy: bold, italic, underline, colour, font and size, made in the
  Slide tab's toolbar. It's used only while `richText(html) === text` (`richOK`); `richClean` sanitises it.
- Favourites come in two kinds: single slides, linked to a source slide by `src`, and `kind:'item'` (a whole song, slide set or media item).
  A whole-item favourite plays through `S.temp` (id `'temp'`, with `favId`), the same mechanism scripture uses when shown from the Bible tab.
- Media with `temp:true` came from dragging files straight into a service. They're hidden from the library and cleaned up at start
  when nothing references them.
- Themes come in three categories: song, scripture and slides. Per-slide `theme` / `style` override the item theme.

## Testing
There is no automated test suite in the repo. Changes were checked with Playwright scripts that run `server.js` with a temporary data
folder and drive `/` and `/output` in Chromium. Before handing over a change, check the operator page and the output page in a browser,
and look for console errors.
