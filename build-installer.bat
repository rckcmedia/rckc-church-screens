@echo off
title Building the Church Screens installer
cd /d "%~dp0"
echo.
echo  Building the Church Screens installer. This takes a minute or two
echo  (the first time it also downloads the installer tools).
echo.

rem --- Install the build tool (electron-builder) if this folder doesn't have it yet.
if not exist "node_modules\electron-updater\package.json" goto needinstall
if exist "node_modules\.bin\electron-builder.cmd" goto havebuilder
:needinstall
echo  Installing the build tools. This happens only once and needs internet...
echo.
call npm.cmd install --no-audit --no-fund
if not exist "node_modules\electron-updater\package.json" goto installfailed
if exist "node_modules\.bin\electron-builder.cmd" goto havebuilder
:installfailed
echo.
echo  Couldn't install the build tools. Check the internet connection and try again,
echo  or send the messages above.
pause
exit /b 1
:havebuilder

rem --- Newer npm versions block Electron's setup step, which downloads electron.exe. Run it ourselves.
if exist "node_modules\electron\dist\electron.exe" goto haveelectron
echo  Downloading Electron. This happens only once and needs internet...
echo.
call node "node_modules\electron\install.js"
if exist "node_modules\electron\dist\electron.exe" goto haveelectron
echo.
echo  Couldn't download Electron. Check the internet connection and try again,
echo  or send the messages above.
pause
exit /b 1
:haveelectron
if exist "dist\win-unpacked" rmdir /s /q "dist\win-unpacked"

rem --- Prepare the Windows build tools ourselves. Their download contains Mac-only
rem --- links that Windows refuses to create without Developer Mode, which stops the build.
set "WCS=%LOCALAPPDATA%\electron-builder\Cache\winCodeSign"
set "WCD=%WCS%\winCodeSign-2.6.0"
set "ZIP7=%~dp0node_modules\7zip-bin\win\x64\7za.exe"
if exist "%WCD%\rcedit-x64.exe" goto build
if not exist "%WCS%" mkdir "%WCS%"
echo  Getting the Windows build tools...
if not exist "%WCS%\winCodeSign-2.6.0.7z" curl.exe -L -s -o "%WCS%\winCodeSign-2.6.0.7z" "https://github.com/electron-userland/electron-builder-binaries/releases/download/winCodeSign-2.6.0/winCodeSign-2.6.0.7z"
"%ZIP7%" x -y -bd -snl- "%WCS%\winCodeSign-2.6.0.7z" "-o%WCD%" >nul 2>&1
if not exist "%WCD%\rcedit-x64.exe" "%ZIP7%" x -y -bd "%WCS%\winCodeSign-2.6.0.7z" "-o%WCD%" >nul 2>&1
if not exist "%WCD%\rcedit-x64.exe" (
  echo.
  echo  Couldn't prepare the build tools. Check the internet connection, or turn on
  echo  Developer Mode in Windows Settings, then run this again.
  pause
  exit /b 1
)

:build
call npm.cmd run dist
if errorlevel 1 (
  echo.
  echo  The build did not finish. Copy the messages above and send them over.
  pause
  exit /b 1
)
echo.
echo  Done! The installer is in the "dist" folder.
echo.
echo  To publish this version as an update on GitHub, create a new release and
echo  upload these 3 files from the dist folder:
echo     Church-Screens-Setup-[version].exe
echo     Church-Screens-Setup-[version].exe.blockmap
echo     latest.yml
start "" "%~dp0dist"
pause
