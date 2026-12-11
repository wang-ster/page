/* SOC Command for Windows.
   A small Electron shell around the live site, so the app always shows the
   latest version you push to GitHub. You only rebuild it to change the shell
   itself (window, icon, menu), never for site or lab changes. */
const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('path');

const SITE = 'https://wang-ster.github.io/page/';
const SITE_ORIGIN = new URL(SITE).origin;
const onSite = url => { try { const u = new URL(url); return u.origin === SITE_ORIGIN && u.pathname.startsWith('/page/'); } catch { return false; } };
const external = url => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); };

const OFFLINE = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!DOCTYPE html><title>SOC Command</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#02060d;color:#3df0ff;font:20px monospace;text-align:center">
<div><div style="font-size:42px;margin-bottom:12px">LINK DOWN_</div>
<div style="color:#7fa3bf">SOC Command needs an internet connection.</div>
<button onclick="location.href='${SITE}'" style="margin-top:24px;padding:10px 22px;background:#0f2640;color:#3df0ff;border:2px solid #3df0ff;font:18px monospace;cursor:pointer">RETRY</button></div>`);

if (!app.requestSingleInstanceLock()) app.quit();

let win;
function harden(w) {
  // Links to other sites (Intel news, lab references) open in the normal browser.
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (url === '' || url === 'about:blank') {          // print windows (Character Chart, logins list)
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#ffffff' } };
    }
    if (onSite(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#02060d', icon: path.join(__dirname, 'build/icon.png') } };
    external(url);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => {
    if (onSite(url) || url.startsWith('data:')) return;
    e.preventDefault(); external(url);
  });
  w.webContents.on('did-create-window', harden);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 600,
    title: 'SOC Command',
    backgroundColor: '#02060d',
    icon: path.join(__dirname, 'build/icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  harden(win);
  win.once('ready-to-show', () => win.show());
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3 && !url.startsWith('data:')) win.loadURL(OFFLINE);
  });
  win.loadURL(SITE);
}

// Hidden menu (press Alt to show it). Its keyboard shortcuts always work.
Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'View', submenu: [
    { label: 'Main Menu', accelerator: 'CmdOrCtrl+H', click: () => win && win.loadURL(SITE) },
    { role: 'reload' }, { role: 'forceReload' },
    { label: 'Back', accelerator: 'Alt+Left', click: () => win && win.webContents.navigationHistory.canGoBack() && win.webContents.navigationHistory.goBack() },
    { type: 'separator' },
    { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
    { type: 'separator' },
    { role: 'togglefullscreen' }, { role: 'toggleDevTools' }
  ]},
  { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }
]));

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  // Lets the site tell it's running inside the app (hides the download link).
  session.defaultSession.setUserAgent(session.defaultSession.getUserAgent() + ' SOCCommandApp/' + app.getVersion());
  createWindow();
});
app.on('window-all-closed', () => app.quit());
