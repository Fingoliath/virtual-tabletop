import { app, BrowserWindow } from 'electron';
import path from 'path';
import electronIsDev from 'electron-is-dev';

// Start the Express & Socket.IO server silently in the background
import './index';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'Foundry VTT Clone',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    // We can add an icon here later
  });

  // The server starts on process.env.PORT or 3000
  const port = process.env.PORT || 3000;
  const url = `http://localhost:${port}`;
  
  // Give the express server a tiny bit of time to start listening before loading
  setTimeout(() => {
    mainWindow?.loadURL(url);
  }, 1000);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('ready', createWindow);

app.on('window-all-closed', () => {
  // On macOS it is common for applications to stay open until the user explicitly quits
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
