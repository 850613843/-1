/* ============================================================
 * electron-main.js — 桌面外壳（便携版）
 * 只做三件事：开窗口、加载 index.html、禁止菜单/缩放干扰
 * 渲染层仍是纯前端应用，不依赖 Node，可直接双击 index.html 运行
 * ============================================================ */
'use strict';

const { app, BrowserWindow, Menu, shell, session, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

// 允许高分屏，但限制缩放，避免布局错位
app.commandLine.appendSwitch('high-dpi-support', '1');
app.commandLine.appendSwitch('force-device-scale-factor', '1');

let win = null;

/* ============================================================
 * DWG → DXF：借用本机已安装的 CAD 内核
 * 依次尝试：AutoCAD accoreconsole → ODA File Converter → LibreDWG dwg2dxf
 * ============================================================ */

function listDirs(p) {
  try { return fs.readdirSync(p, { withFileTypes: true }); } catch (e) { return []; }
}

/** 数字版本号排序用：AutoCAD 2021 → 2021 */
function verOf(s) {
  const m = /(\d{4})/.exec(s);
  return m ? parseInt(m[1], 10) : 0;
}

function findAccoreConsole() {
  const roots = [
    path.join(process.env['ProgramFiles'] || 'C:\\Program Files'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)')
  ];
  const found = [];
  roots.forEach((root) => {
    listDirs(path.join(root, 'Autodesk')).forEach((d) => {
      if (!d.isDirectory() || !/^AutoCAD/i.test(d.name)) return;
      const exe = path.join(root, 'Autodesk', d.name, 'accoreconsole.exe');
      if (fs.existsSync(exe)) found.push({ exe, ver: verOf(d.name) });
    });
  });
  found.sort((a, b) => b.ver - a.ver);
  return found.length ? found[0].exe : null;
}

function findOdaConverter() {
  const roots = [
    path.join(process.env['ProgramFiles'] || 'C:\\Program Files'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)')
  ];
  for (const root of roots) {
    const oda = path.join(root, 'ODA');
    for (const d of listDirs(oda)) {
      const exe = path.join(oda, d.name, 'ODAFileConverter.exe');
      if (fs.existsSync(exe)) return exe;
      // ODA 有时会再嵌一层版本目录
      for (const e of listDirs(path.join(oda, d.name))) {
        const exe2 = path.join(oda, d.name, e.name, 'ODAFileConverter.exe');
        if (fs.existsSync(exe2)) return exe2;
      }
    }
  }
  return null;
}

function findDwg2Dxf() {
  const guess = [
    'C:\\Program Files\\LibreDWG\\dwg2dxf.exe',
    'C:\\Program Files (x86)\\LibreDWG\\dwg2dxf.exe'
  ];
  for (const p of guess) if (fs.existsSync(p)) return p;
  return null;
}

function run(cmd, args, opts) {
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    let done = false;
    let child;
    try {
      child = spawn(cmd, args, Object.assign({ windowsHide: true }, opts || {}));
    } catch (e) {
      return resolve({ code: -1, out: '', err: String(e && e.message) });
    }
    const timer = setTimeout(() => {
      if (!done) { try { child.kill(); } catch (e) {} }
    }, 180000);
    child.stdout.on('data', (b) => { out += b.toString(); });
    child.stderr.on('data', (b) => { err += b.toString(); });
    child.on('error', (e) => {
      if (done) return;
      done = true; clearTimeout(timer);
      resolve({ code: -1, out, err: err + String(e && e.message) });
    });
    child.on('close', (code) => {
      if (done) return;
      done = true; clearTimeout(timer);
      resolve({ code, out, err });
    });
  });
}

/** AutoCAD 内核：脚本里 DXFOUT 到相对文件名，避免临时目录含空格的问题 */
async function convertWithAcad(exe, dwgPath, dir) {
  const outName = 'out.dxf';
  const scr = path.join(dir, 'conv.scr');
  fs.writeFileSync(scr, ['FILEDIA', '0', '_.DXFOUT', outName, '16', '_.QUIT', ''].join('\r\n'), 'latin1');
  await run(exe, ['/i', dwgPath, '/s', scr], { cwd: dir });
  const outPath = path.join(dir, outName);
  if (!fs.existsSync(outPath)) return null;
  const txt = fs.readFileSync(outPath, 'utf8');
  return txt && txt.indexOf('SECTION') >= 0 ? txt : null;
}

/** ODA File Converter：命令行是「输入目录 → 输出目录 → 版本 → 类型」 */
async function convertWithOda(exe, dwgPath, dir) {
  const inDir = path.join(dir, 'in');
  const outDir = path.join(dir, 'out');
  fs.mkdirSync(inDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.copyFileSync(dwgPath, path.join(inDir, 'source.dwg'));
  await run(exe, [inDir, outDir, 'ACAD2018', 'DXF', '0', '1'], {});
  const outPath = path.join(outDir, 'source.dxf');
  if (!fs.existsSync(outPath)) return null;
  const txt = fs.readFileSync(outPath, 'utf8');
  return txt && txt.indexOf('SECTION') >= 0 ? txt : null;
}

async function convertWithLibreDwg(exe, dwgPath, dir) {
  const outPath = path.join(dir, 'out.dxf');
  await run(exe, ['-o', outPath, dwgPath], {});
  if (!fs.existsSync(outPath)) return null;
  const txt = fs.readFileSync(outPath, 'utf8');
  return txt && txt.indexOf('SECTION') >= 0 ? txt : null;
}

async function dwgToDxf(name, bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lj-dwg-'));
  const dwgPath = path.join(dir, 'source.dwg');
  fs.writeFileSync(dwgPath, Buffer.from(bytes));
  const acad = findAccoreConsole();
  const oda = findOdaConverter();
  const lib = findDwg2Dxf();
  if (!acad && !oda && !lib) {
    fs.rmSync(dir, { recursive: true, force: true });
    return { ok: false, reason: 'no-converter' };
  }
  const errors = [];
  try {
    if (acad) {
      const t = await convertWithAcad(acad, dwgPath, dir);
      if (t) return { ok: true, dxf: t, via: 'AutoCAD' };
      errors.push('AutoCAD 内核未能输出 DXF');
    }
    if (oda) {
      const t = await convertWithOda(oda, dwgPath, dir);
      if (t) return { ok: true, dxf: t, via: 'ODA File Converter' };
      errors.push('ODA File Converter 未能输出 DXF');
    }
    if (lib) {
      const t = await convertWithLibreDwg(lib, dwgPath, dir);
      if (t) return { ok: true, dxf: t, via: 'LibreDWG' };
      errors.push('LibreDWG 未能输出 DXF');
    }
    return { ok: false, reason: 'convert-failed', message: errors.join('；') || '转换失败' };
  } catch (e) {
    return { ok: false, reason: 'error', message: String(e && e.message) };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
}

ipcMain.handle('dwg-to-dxf', async (event, payload) => {
  if (!payload || !payload.name || !payload.bytes) return { ok: false, reason: 'bad-input' };
  if (!/\.dwg$/i.test(payload.name)) return { ok: false, reason: 'not-dwg' };
  const bytes = payload.bytes instanceof Uint8Array ? payload.bytes : new Uint8Array(payload.bytes);
  if (bytes.length < 128) return { ok: false, reason: 'empty' };
  return dwgToDxf(payload.name, bytes);
});

function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1180,
    minHeight: 720,
    backgroundColor: '#0a0c09',
    title: '临建布置 · 3D 场布 + DXF 出图',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      zoomFactor: 1
    }
  });

  win.setMenuBarVisibility(false);
  win.webContents.on('did-fail-load', (event, code, desc, url) => {
    console.error('DID_FAIL_LOAD', code, desc, url);
  });
  win.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log('RENDERER', level, message, sourceId + ':' + line);
  });
  win.loadFile(path.join(__dirname, 'index.html'));

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  // 外链走系统浏览器，不在应用内开新窗口
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Ctrl + 滚轮不缩放页面（滚轮要留给场景）
  win.webContents.on('zoom-changed', (e) => { e.preventDefault(); win.webContents.setZoomFactor(1); });

  win.on('closed', () => { win = null; });
}

Menu.setApplicationMenu(null);

app.whenReady().then(() => {
  // 导出（DXF / JSON / PNG）统一走「另存为」对话框，默认落到「文档」目录
  session.defaultSession.on('will-download', (event, item) => {
    const name = item.getFilename() || '施工总平面布置图.dxf';
    const ext = (path.extname(name) || '.dxf').slice(1).toLowerCase();
    const filters = {
      dxf: [{ name: 'DXF 图纸', extensions: ['dxf'] }],
      json: [{ name: '布置方案', extensions: ['json'] }],
      png: [{ name: '图片', extensions: ['png'] }]
    }[ext] || [];
    item.setSaveDialogOptions({
      title: '导出到…',
      defaultPath: path.join(app.getPath('documents'), name),
      filters: filters.concat([{ name: '所有文件', extensions: ['*'] }])
    });
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
