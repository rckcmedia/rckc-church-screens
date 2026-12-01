const {app,BrowserWindow,screen,globalShortcut,nativeImage}=require('electron');
const path=require('path');
const server=require('./server');

// Keep using the same data folder the app has always used (%APPDATA%\church-presenter),
// so songs, services and settings carry over to the installed version.
app.setPath('userData',path.join(app.getPath('appData'),'church-presenter'));

// Only one copy can run (two would fight over the same port and files); a second launch brings this one forward.
const gotLock=app.requestSingleInstanceLock();
if(!gotLock)app.quit();
app.on('second-instance',()=>{if(op&&!op.isDestroyed()){if(op.isMinimized())op.restore();op.focus()}});

let out,op,lastIcon=null,lastTarget=null;
const LOGO=path.join(__dirname,'public','logo.png');   // the standard icon, used unless a picture icon is chosen in Settings
const WEB={autoplayPolicy:'no-user-gesture-required',backgroundThrottling:false};

function displays(){
  const prim=screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d,i)=>({id:String(d.id),label:d.label||('Screen '+(i+1)),primary:d.id===prim,
    width:Math.round(d.size.width*d.scaleFactor),height:Math.round(d.size.height*d.scaleFactor)}));
}
// Where the output goes: a chosen screen, 'auto' (first screen that isn't the main one) or 'window' (for testing)
function outputTarget(){
  const want=String(((server.getState()||{}).settings||{}).outputDisplay||'auto');
  if(want==='window')return null;
  const all=screen.getAllDisplays(),prim=screen.getPrimaryDisplay().id;
  return all.find(d=>String(d.id)===want)||all.find(d=>d.id!==prim)||null;
}
function openOutput(){
  const d=outputTarget();lastTarget=d?String(d.id):'window';
  out=new BrowserWindow(d?{x:d.bounds.x,y:d.bounds.y,width:d.bounds.width,height:d.bounds.height,fullscreen:true,frame:false,backgroundColor:'#000',title:'Output',webPreferences:WEB}
                         :{width:960,height:540,title:'Output',backgroundColor:'#000',autoHideMenuBar:true,webPreferences:WEB});
  out.loadURL('http://localhost:3000/output');
  try{const ni=nativeImage.createFromPath(lastIcon?server.mediaPath(lastIcon):LOGO);if(!ni.isEmpty())out.setIcon(ni)}catch{}
  out.on('closed',()=>out=null);
}
// Move the output when the chosen screen changes (or a screen is plugged in / unplugged)
function placeOutput(){
  const d=outputTarget(),t=d?String(d.id):'window';
  if(t===lastTarget)return;
  if(out&&!out.isDestroyed())out.destroy();
  openOutput();
}
function refreshDisplays(){server.setDisplays(displays());if(out)placeOutput()}

/* ---------- updates from GitHub Releases (Settings → Updates) ---------- */
let updater=null;try{updater=require('electron-updater').autoUpdater}catch(e){console.warn('electron-updater not installed')}
const upd=o=>server.setUpdate(o);
function updSource(){const u=(((server.getState()||{}).settings||{}).updates)||{};return {owner:String(u.owner||'').trim(),repo:String(u.repo||'').trim(),auto:u.auto!==false}}
function checkUpdates(manual){
  if(!app.isPackaged)return upd({state:'dev'});
  if(!updater)return upd({state:'error',error:'The update component is missing from this build.'});
  const src=updSource();if(!src.owner||!src.repo)return upd({state:'nosource'});
  try{updater.setFeedURL({provider:'github',owner:src.owner,repo:src.repo});
    updater.checkForUpdates().catch(e=>upd({state:'error',error:friendlyErr(e)}))}catch(e){upd({state:'error',error:friendlyErr(e)})}
}
function friendlyErr(e){const m=String(e&&e.message||e);
  if(/404|Not Found|Cannot find latest/i.test(m))return 'No published release was found. Check the GitHub username and repository name, that the repository is public, and that the release includes latest.yml.';
  if(/ENOTFOUND|ENETUNREACH|ETIMEDOUT|ECONNREFUSED|net::/i.test(m))return 'Couldn’t reach GitHub. Check the internet connection.';
  return m.split('\n')[0].slice(0,300)}
if(updater){
  updater.autoDownload=true;updater.autoInstallOnAppQuit=true;updater.allowPrerelease=false;
  const notes=i=>{const n=i&&i.releaseNotes;return (Array.isArray(n)?n.map(x=>x.note).join('\n'):String(n||'')).replace(/<[^>]+>/g,'').trim().slice(0,2000)};
  updater.on('checking-for-update',()=>upd({state:'checking'}));
  updater.on('update-not-available',()=>upd({state:'none'}));
  updater.on('update-available',i=>upd({state:'downloading',version:i.version,notes:notes(i),percent:0}));
  updater.on('download-progress',p=>upd({state:'downloading',percent:Math.round(p.percent||0)}));
  updater.on('update-downloaded',i=>upd({state:'ready',version:i.version,notes:notes(i)}));
  updater.on('error',e=>upd({state:'error',error:friendlyErr(e)}));
}

app.whenReady().then(async()=>{
  if(!gotLock)return;
  await server.start(3000,app.getPath('userData'));
  server.setDisplays(displays());
  op=new BrowserWindow({width:1500,height:900,minWidth:1100,minHeight:700,autoHideMenuBar:true,backgroundColor:'#0d0f13',title:'Church Screens',icon:LOGO,webPreferences:{autoplayPolicy:'no-user-gesture-required'}});
  op.maximize();
  op.loadURL('http://localhost:3000/');
  op.on('closed',()=>{op=null;app.quit()});   // closing the main window closes the output too
  openOutput();
  // Settings that need the main process: interface size (window zoom), a picture icon for the taskbar, and the output screen.
  const applyCfg=st=>{
    const c=(st&&st.settings)||{};
    const z=Math.min(1.5,Math.max(0.75,+c.scale||1));
    if(op&&!op.isDestroyed()&&Math.abs(op.webContents.getZoomFactor()-z)>0.001)op.webContents.setZoomFactor(z);
    const img=c.icon&&c.icon.type==='image'?c.icon.image:'';
    if(img!==lastIcon){lastIcon=img;try{
      const ni=nativeImage.createFromPath(img?server.mediaPath(img):LOGO);
      if(ni&&!ni.isEmpty()){if(op)op.setIcon(ni);if(out)out.setIcon(ni)}
    }catch(e){console.error(e)}}
    if(out)placeOutput();
  };
  server.onState=applyCfg;
  server.onOpenOutput=()=>{if(!out)openOutput();else{out.show();out.focus()}};
  server.onUpdate=cmd=>{if(cmd==='check')checkUpdates(true);if(cmd==='install'&&updater)setImmediate(()=>updater.quitAndInstall(true,true))};
  server.setUpdate({state:app.isPackaged?'idle':'dev',current:app.getVersion()});
  setTimeout(()=>{const s=updSource();if(app.isPackaged&&s.auto&&s.owner&&s.repo)checkUpdates(false)},20000);   // quiet check after start-up
  op.webContents.on('did-finish-load',()=>applyCfg(server.getState()));
  screen.on('display-added',refreshDisplays);
  screen.on('display-removed',refreshDisplays);
  screen.on('display-metrics-changed',()=>server.setDisplays(displays()));
  globalShortcut.register('CommandOrControl+Shift+O',()=>{ if(!out) openOutput(); });
});
app.on('will-quit',()=>{globalShortcut.unregisterAll();try{server.flush()}catch{}});   // save any last change before closing
app.on('window-all-closed',()=>app.quit());
