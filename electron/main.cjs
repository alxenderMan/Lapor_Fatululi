const { app, BrowserWindow, Menu, shell } = require('electron');

const APP_URL = (process.env.SIPEMAS_APP_URL || 'https://lapor-fatululi.vercel.app').trim();
const APP_ORIGIN = new URL(APP_URL).origin;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;

function buildOfflinePage(targetUrl) {
  const safeUrl = targetUrl.replace(/"/g, '&quot;');
  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>SIPEMAS Fatululi — Tidak Terhubung</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: #111113; color: #f5f5f5; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 460px; background: #1c1c20; border: 1px solid #2e2e34; border-top: 4px solid #e11d2e; padding: 28px; }
    h1 { font-size: 18px; margin: 0 0 10px; }
    p { font-size: 13px; line-height: 1.6; color: #d4d4d8; margin: 0 0 18px; }
    button { background: #e11d2e; color: #fff; border: none; padding: 10px 18px; font-weight: 700; font-size: 13px; cursor: pointer; }
    button:hover { background: #b91c1c; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Tidak Dapat Terhubung ke Server SIPEMAS Fatululi</h1>
    <p>Pastikan komputer Anda terhubung ke internet agar aplikasi dapat mengakses database pengaduan Kelurahan Fatululi.</p>
    <button onclick="window.location.href='${safeUrl}'">Coba Muat Ulang</button>
  </div>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function isAllowedInApp(urlString) {
  try {
    const parsed = new URL(urlString);
    return (
      parsed.origin === APP_ORIGIN ||
      parsed.hostname.endsWith('.google.com') ||
      parsed.hostname.endsWith('.firebaseapp.com')
    );
  } catch {
    return false;
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'SIPEMAS Fatululi — Layanan Pengaduan Masyarakat',
    backgroundColor: '#0B0B0C',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const menuTemplate = [
    {
      label: 'Aplikasi',
      submenu: [
        {
          label: 'Beranda SIPEMAS',
          click: () => mainWindow && mainWindow.loadURL(APP_URL),
        },
        {
          label: 'Muat Ulang',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow && mainWindow.reload(),
        },
        {
          label: 'Buka di Browser',
          click: () => shell.openExternal(APP_URL),
        },
        { type: 'separator' },
        { label: 'Keluar', role: 'quit' },
      ],
    },
    {
      label: 'Tampilan',
      submenu: [
        { label: 'Perbesar', role: 'zoomIn' },
        { label: 'Perkecil', role: 'zoomOut' },
        { label: 'Ukuran Normal', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Layar Penuh', role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      if (isAllowedInApp(url) && !url.startsWith(APP_ORIGIN)) {
        return { action: 'allow' };
      }
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('data:text/html')) return;
    if (!isAllowedInApp(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (!validatedURL.startsWith('data:')) {
      mainWindow.loadURL(buildOfflinePage(APP_URL));
    }
  });

  mainWindow.loadURL(APP_URL);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
