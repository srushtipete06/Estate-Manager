const {
  app,
  BrowserWindow,
  shell,
} = require('electron');
const childProcess = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = childProcess;

// Postgres ships real .exe files. Electron also keeps a copy inside app.asar,
// and Windows cannot run a program from inside that archive.
function unpackAsarPath(command) {
  if (typeof command !== 'string' || !command.includes('app.asar')) return command;
  const unpacked = command
    .replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`)
    .replace('/app.asar/', '/app.asar.unpacked/');
  return fs.existsSync(unpacked) ? unpacked : command;
}

const originalSpawn = childProcess.spawn;
function spawn(command, args, options) {
  const child = originalSpawn(unpackAsarPath(command), args, options);
  if (child && typeof child.on === 'function') {
    child.on('error', () => {});
  }
  return child;
}
childProcess.spawn = spawn;

const { deployMigrations, ensureEstateDatabase } = require('./migrate.cjs');

const WEB_PORT = 47320;
const API_PORT = 47321;
const PG_PORT = 54329;
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;
const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;

let mainWindow = null;
let webServer = null;
let apiChild = null;
let pg = null;
let cleaned = false;
let stopping = false;
let logFile = null;

function appendLog(source, message) {
  const line = `[${new Date().toISOString()}] ${source}: ${message}\n`;
  if (!logFile) return;
  fs.appendFile(logFile, line, () => {});
}

function secretFile(dir, name) {
  const file = path.join(dir, name);
  if (fs.existsSync(file)) {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing) return existing;
  }
  const value = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(file, value, { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* windows */
  }
  return value;
}

function resolveNode() {
  if (app.isPackaged) {
    const bundled = path.join(
      process.resourcesPath,
      process.platform === 'win32' ? 'node.exe' : 'node',
    );
    if (fs.existsSync(bundled)) return bundled;
    throw new Error(`Bundled Node was not found at ${bundled}`);
  }
  if (process.env.ESTATE_NODE && fs.existsSync(process.env.ESTATE_NODE)) {
    return process.env.ESTATE_NODE;
  }
  try {
    const found = execFileSync('/usr/bin/which', ['node'], {
      encoding: 'utf8',
      env: process.env,
    }).trim();
    if (found) return found;
  } catch {
    /* launched without a shell PATH */
  }
  const home = process.env.HOME || '';
  const candidates = [
    '/opt/homebrew/bin/node',
    '/usr/local/bin/node',
    path.join(home, '.nvm/versions/node/v20.19.0/bin/node'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'node';
}

function paths() {
  const userData = app.getPath('userData');
  const repoRoot = path.join(__dirname, '..');
  const apiRoot = app.isPackaged
    ? path.join(process.resourcesPath, 'api')
    : path.join(repoRoot, 'backend', 'estate-manager-api');
  const webRoot = app.isPackaged
    ? path.join(process.resourcesPath, 'web')
    : path.join(__dirname, 'web-dist');
  return {
    userData,
    apiRoot,
    webRoot,
    pgDir: path.join(userData, 'pg'),
    uploadsDir: path.join(userData, 'uploads'),
    logDir: path.join(userData, 'logs'),
  };
}

function contentType(filePath) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.map': 'application/json',
    '.txt': 'text/plain; charset=utf-8',
  };
  return types[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function startWebServer(webRoot) {
  const root = path.resolve(webRoot);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.resolve(root, `.${urlPath}`);
      if (filePath !== root && !filePath.startsWith(root + path.sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(root, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Estate Manager files are missing. Rebuild the desktop app.');
        return;
      }
      res.writeHead(200, { 'Content-Type': contentType(filePath) });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    });
    server.once('error', reject);
    server.listen(WEB_PORT, '127.0.0.1', () => resolve(server));
  });
}

// Polls `url` until it answers. `hasFailed` lets the caller stop early, for
// example when the process that should answer has already exited.
function waitForOk(url, timeoutMs, hasFailed = () => false) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (hasFailed()) {
        reject(new Error('The local server stopped while starting. See the log for details.'));
        return;
      }
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) resolve();
        else retry();
      });
      req.on('error', retry);
      req.setTimeout(2000, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(attempt, 400);
    };
    attempt();
  });
}

function databaseUrl(password) {
  return `postgresql://estate:${password}@127.0.0.1:${PG_PORT}/estate`;
}

async function startPostgres(pgDir, password) {
  fs.mkdirSync(pgDir, { recursive: true });
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const cluster = new EmbeddedPostgres({
    databaseDir: pgDir,
    user: 'estate',
    password,
    port: PG_PORT,
    persistent: true,
    authMethod: 'scram-sha-256',
    autoRehydrateSymlinks: true,
    initdbFlags: ['--encoding=UTF8', '--no-locale'],
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
    onLog: (message) => appendLog('postgres', String(message).trim()),
    onError: (message) => appendLog('postgres', String(message).trim()),
  });
  if (!fs.existsSync(path.join(pgDir, 'PG_VERSION'))) {
    await cluster.initialise();
  }
  await cluster.start();
  await ensureEstateDatabase(cluster, (message) => appendLog('migrate', message));
  return cluster;
}

function startApi(apiRoot, nodeBin, env) {
  const child = spawn(nodeBin, ['dist/main.js'], {
    cwd: apiRoot,
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => appendLog('api', chunk.toString().trim()));
  child.stderr.on('data', (chunk) => appendLog('api', chunk.toString().trim()));
  child.on('exit', (code) => {
    appendLog('api', `exited ${code}`);
    if (!stopping && !cleaned && mainWindow && !mainWindow.isDestroyed()) {
      showError(`The local server stopped (exit ${code}). See the log for details.`);
    }
  });
  return child;
}

function apiEnv(dirs, password, jwtSecret) {
  return {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(API_PORT),
    HOST: '127.0.0.1',
    DESKTOP: '1',
    DATABASE_URL: databaseUrl(password),
    JWT_SECRET: jwtSecret,
    // Stay signed in across app restarts for a month on this computer.
    JWT_EXPIRES_IN_SECONDS: String(30 * 24 * 60 * 60),
    UPLOADS_DIR: dirs.uploadsDir,
    CORS_ORIGIN: WEB_ORIGIN,
    PUBLIC_APP_URL: API_ORIGIN,
    ELECTRON_RUN_AS_NODE: '',
  };
}

async function boot() {
  const dirs = paths();
  fs.mkdirSync(dirs.uploadsDir, { recursive: true });
  fs.mkdirSync(dirs.logDir, { recursive: true });
  logFile = path.join(dirs.logDir, 'desktop.log');

  if (!fs.existsSync(path.join(dirs.webRoot, 'index.html'))) {
    throw new Error('The desktop screens have not been built. Run npm run desktop from the desktop folder.');
  }
  if (!fs.existsSync(path.join(dirs.apiRoot, 'dist', 'main.js'))) {
    throw new Error('The local server has not been built. Run npm run desktop from the desktop folder.');
  }

  const password = secretFile(dirs.userData, 'db.secret');
  const jwtSecret = secretFile(dirs.userData, 'jwt.secret');
  const nodeBin = resolveNode();
  appendLog('desktop', `node ${nodeBin}`);

  stopLeftoverWindowsProcesses(dirs.userData);
  pg = await startPostgres(dirs.pgDir, password);

  await deployMigrations({
    nodeBin,
    apiRoot: dirs.apiRoot,
    env: apiEnv(dirs, password, jwtSecret),
    cluster: pg,
    log: (message) => appendLog('migrate', message),
  });

  webServer = await startWebServer(dirs.webRoot);
  apiChild = startApi(dirs.apiRoot, nodeBin, apiEnv(dirs, password, jwtSecret));
  // On some Windows PCs (antivirus scanning the server's files) the API needs
  // well over a minute to load, so allow up to 5 minutes, but stop at once if
  // the server process exits.
  const api = apiChild;
  await waitForOk(`${API_ORIGIN}/health`, 5 * 60 * 1000, () => api.exitCode !== null);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function showError(message) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const logHint = logFile ? `<p>Log: ${escapeHtml(logFile)}</p>` : '';
  const html = `<!doctype html><html><body style="margin:0;background:#efece5;color:#1c1915;font-family:Georgia,serif">
    <main style="padding:64px;max-width:640px">
      <h1>Estate Manager could not start</h1>
      <p style="font-family:sans-serif;white-space:pre-wrap">${escapeHtml(message)}</p>
      ${logHint}
    </main></body></html>`;
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'Estate Manager',
    backgroundColor: '#efece5',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const allowed = (url) => url.startsWith(WEB_ORIGIN) || url.startsWith(API_ORIGIN);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (allowed(url)) return { action: 'allow' };
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('data:') || allowed(url)) return;
    event.preventDefault();
  });
  return win;
}

function taskkillTree(pid) {
  if (process.platform !== 'win32' || !pid) return;
  try {
    execFileSync('taskkill', ['/pid', String(pid), '/f', '/t'], {
      windowsHide: true,
      stdio: 'ignore',
    });
  } catch {
    /* the process had already exited */
  }
}

function stopLeftoverWindowsProcesses(userData) {
  if (process.platform !== 'win32') return;
  const dataDir = userData.replace(/'/g, "''");
  const command = [
    'Get-CimInstance Win32_Process | Where-Object {',
    `  $_.ProcessId -ne ${process.pid} -and $_.CommandLine -and (`,
    `    ($_.Name -eq 'postgres.exe' -and $_.CommandLine -like '*${dataDir}*') -or`,
    `    ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*Estate Manager*dist\\main.js*')`,
    '  )',
    '} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }',
  ].join(' ');
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command],
      { windowsHide: true, stdio: 'ignore' },
    );
  } catch (err) {
    appendLog('desktop', err instanceof Error ? err.message : String(err));
  }
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) {
      resolve();
      return;
    }
    if (process.platform === 'win32') {
      taskkillTree(child.pid);
    } else {
      child.kill('SIGTERM');
    }
    const timer = setTimeout(() => {
      if (process.platform !== 'win32') child.kill('SIGKILL');
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function shutdown() {
  stopping = true;
  const child = apiChild;
  const postgresPid = pg && pg.process && pg.process.pid;
  apiChild = null;
  await stopChild(child);
  if (webServer) {
    await new Promise((resolve) => webServer.close(resolve));
    webServer = null;
  }
  if (pg) {
    try {
      await Promise.race([
        pg.stop(),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } catch (err) {
      appendLog('postgres', err instanceof Error ? err.message : String(err));
    }
    taskkillTree(postgresPid);
    pg = null;
  }
}

app.setName('Estate Manager');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    mainWindow = createWindow();
    await mainWindow.loadFile(path.join(__dirname, 'loading.html'));
    try {
      await boot();
      await mainWindow.loadURL(WEB_ORIGIN);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      appendLog('desktop', message);
      showError(message);
    }
  });

  app.on('before-quit', (event) => {
    if (cleaned) return;
    event.preventDefault();
    shutdown()
      .catch((err) => appendLog('desktop', err instanceof Error ? err.message : String(err)))
      .finally(() => {
        cleaned = true;
        app.quit();
      });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
