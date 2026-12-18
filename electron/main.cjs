"use strict";

const {
  app,
  BrowserWindow,
  Menu,
  clipboard,
  dialog,
  ipcMain,
  safeStorage,
  shell,
} = require("electron");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const {
  normalizeCode,
  serialForHwid,
  verifySerial,
} = require("./license-core.cjs");

/* ============================== ثوابت التطبيق ============================== */

const APP_NAME = "ALG - PDF STUDIO";
const APP_ID = "com.alg.pdfstudio";
const TRIAL_DAYS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const CLOCK_TOLERANCE_MS = 12 * 60 * 60 * 1000;
const HWID_SALT = "ALG::HWID::v1::";
const LICENSE_FILE = "license.alg";
const SEQUENCE_FILE = "sequence.json";
const DOWNLOAD_SUBDIR = "ALG-PDF-STUDIO";

let mainWindow = null;
let machineRawCache = null;
let hwidCache = null;

app.setName(APP_NAME);
app.setAppUserModelId(APP_ID);

/* ============================== معرّف الجهاز ============================== */

function readWindowsMachineGuid() {
  try {
    const out = execFileSync(
      "reg",
      ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
      { encoding: "utf8", timeout: 3500, windowsHide: true }
    );
    const match = out.match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/);
    return match ? match[0].toLowerCase() : "";
  } catch {
    return "";
  }
}

function getMachineRaw() {
  if (machineRawCache) return machineRawCache;

  let source = "";
  try {
    // node-machine-id يستخدم معرّف النظام الثابت (MachineGuid على ويندوز) مع بدائل احتياطية.
    const { machineIdSync } = require("node-machine-id");
    source = String(machineIdSync(true) || "");
  } catch {
    source = "";
  }

  if (!source) {
    const parts = [
      os.hostname(),
      os.platform(),
      os.arch(),
      os.type(),
      (os.cpus() && os.cpus()[0] && os.cpus()[0].model) || "",
      (os.networkInterfaces &&
        JSON.stringify(
          Object.values(os.networkInterfaces())
            .flat()
            .filter((item) => item && !item.internal && item.mac)
            .map((item) => item.mac)
            .sort()
        )) ||
        "",
    ];
    if (process.platform === "win32") parts.push(readWindowsMachineGuid());
    source = parts.join("|");
  }

  machineRawCache = source;
  return source;
}

function getHwid() {
  if (hwidCache) return hwidCache;
  const digest = crypto
    .createHash("sha256")
    .update(HWID_SALT + getMachineRaw())
    .digest("hex")
    .toUpperCase()
    .slice(0, 16);
  hwidCache = "ALG-" + (digest.match(/.{1,4}/g) || []).join("-");
  return hwidCache;
}

function formatHwidFromHmacSource(hwid) {
  // تُستخدم للعرض فقط عند الحاجة لنسخة مُنسّقة من HWID الحالي
  const body = String(hwid || "").toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 16);
  return "ALG-" + (body.match(/.{1,4}/g) || []).join("-");
}
void formatHwidFromHmacSource;

/* ============================== تخزين الترخيص ============================== */

function licenseDir() {
  return app.getPath("userData");
}

function licenseFilePath() {
  return path.join(licenseDir(), LICENSE_FILE);
}

function fileEncryptionKey() {
  return crypto
    .createHash("sha256")
    .update("ALG::LICENSE::FILE::v1::" + getMachineRaw())
    .digest();
}

function sealRecord(record) {
  const json = JSON.stringify(record);
  // على ويندوز: DPAPI عبر safeStorage. في حال عدم توفرها: AES-256-GCM بمفتاح مرتبط بالجهاز.
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return Buffer.concat([Buffer.from("S1", "ascii"), safeStorage.encryptString(json)]);
    }
  } catch {
    /* ننتقل إلى البديل */
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", fileEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from("A1", "ascii"), iv, ciphertext, tag]);
}

function unsealRecord(buffer) {
  const prefix = buffer.subarray(0, 2).toString("ascii");
  if (prefix === "S1") {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("safeStorage unavailable");
    return JSON.parse(safeStorage.decryptString(buffer.subarray(2)));
  }
  if (prefix === "A1") {
    const iv = buffer.subarray(2, 14);
    const tag = buffer.subarray(buffer.length - 16);
    const ciphertext = buffer.subarray(14, buffer.length - 16);
    const decipher = crypto.createDecipheriv("aes-256-gcm", fileEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8"));
  }
  throw new Error("Unknown license record format");
}

function writeLicenseRecord(record) {
  try {
    const dir = licenseDir();
    fs.mkdirSync(dir, { recursive: true });
    const file = licenseFilePath();
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, sealRecord(record), { mode: 0o600 });
    fs.renameSync(temp, file);
    return true;
  } catch (err) {
    console.error("[ALG] تعذّر حفظ بيانات الترخيص:", err && err.message);
    return false;
  }
}

function readRawLicenseRecord() {
  const file = licenseFilePath();
  if (!fs.existsSync(file)) return { missing: true };
  try {
    const parsed = unsealRecord(fs.readFileSync(file));
    if (
      !parsed ||
      typeof parsed.trialStart !== "number" ||
      typeof parsed.lastSeen !== "number" ||
      !Number.isFinite(parsed.trialStart) ||
      !Number.isFinite(parsed.lastSeen)
    ) {
      return { corrupt: true };
    }
    return { record: parsed };
  } catch {
    return { corrupt: true };
  }
}

function ensureLicenseRecord() {
  const raw = readRawLicenseRecord();
  if (raw.record) return raw.record;
  if (raw.missing) {
    // أول تشغيل: نبدأ الفترة التجريبية المجانية (10 أيام) ببيانات مشفّرة.
    const now = Date.now();
    const record = { trialStart: now, lastSeen: now };
    writeLicenseRecord(record);
    return record;
  }
  // يوجد ملف لكنه غير قابل للقراءة/فُك تشفيره: لا نمنح فترة جديدة.
  return null;
}

function licenseSnapshot() {
  const hwid = getHwid();
  const record = ensureLicenseRecord();
  const now = Date.now();

  if (!record) {
    return {
      status: "tampered",
      hwid,
      trialDays: TRIAL_DAYS,
      daysLeft: 0,
      clockTampered: true,
      message: "ملف الترخيص المحلي غير قابل للقراءة. تواصل مع الدعم الفني لاستعادة الترخيص.",
    };
  }

  const expiresAt = new Date(record.trialStart + TRIAL_DAYS * DAY_MS).toISOString();

  // الترخيص الكامل: الكود يُتحقق منه رياضياً مقابل كود الجهاز الحالي.
  const licensed = typeof record.code === "string" && verifySerial(record.code, hwid);
  if (licensed) {
    const effectiveNow = Math.max(now, record.lastSeen);
    if (effectiveNow !== record.lastSeen) {
      record.lastSeen = effectiveNow;
      writeLicenseRecord(record);
    }
    return {
      status: "licensed",
      hwid,
      trialDays: TRIAL_DAYS,
      daysLeft: 0,
      expiresAt,
      activatedAt: record.activatedAt ? new Date(record.activatedAt).toISOString() : undefined,
    };
  }

  // حماية من إرجاع تاريخ النظام: لا تُمنح أي أيام إضافية، ونرصد التلاعب.
  const rolledBack = now + CLOCK_TOLERANCE_MS < record.lastSeen;
  const effectiveNow = Math.max(now, record.lastSeen);
  if (effectiveNow !== record.lastSeen) {
    record.lastSeen = effectiveNow;
    writeLicenseRecord(record);
  }

  const remaining = record.trialStart + TRIAL_DAYS * DAY_MS - effectiveNow;
  const daysLeft = Math.max(0, Math.ceil(remaining / DAY_MS));
  let status = "trial";
  if (rolledBack) status = "tampered";
  else if (daysLeft <= 0) status = "expired";

  return {
    status,
    hwid,
    trialDays: TRIAL_DAYS,
    daysLeft,
    expiresAt,
    clockTampered: rolledBack,
    message: rolledBack
      ? "تم رصد تغيير غير صحيح في تاريخ الجهاز. أعد ضبط التاريخ الصحيح ثم أعد تشغيل البرنامج، أو فعّل النسخة بكود التفعيل."
      : undefined,
  };
}

function activateLicense(code) {
  const hwid = getHwid();
  const cleaned = normalizeCode(code);
  if (!cleaned) {
    return { ok: false, message: "أدخل كود التفعيل الذي استلمته من الدعم الفني." };
  }
  if (!verifySerial(code, hwid)) {
    return {
      ok: false,
      message: "كود التفعيل غير صحيح. تأكد من نسخ الكود كاملاً أو تواصل مع الدعم الفني.",
    };
  }
  const record = ensureLicenseRecord();
  if (!record) {
    return {
      ok: false,
      message: "تعذّر الوصول إلى ملف الترخيص المحلي. تواصل مع الدعم الفني.",
    };
  }
  const now = Date.now();
  record.code = cleaned;
  record.activatedAt = record.activatedAt || now;
  record.lastSeen = Math.max(now, record.lastSeen);
  if (!writeLicenseRecord(record)) {
    return { ok: false, message: "تعذّر حفظ الترخيص على الجهاز. تحقق من مساحة القرص والأذونات." };
  }
  return { ok: true, state: licenseSnapshot() };
}

/* ============================ التسمية التلقائية ============================ */

function sequenceFilePath() {
  return path.join(licenseDir(), SEQUENCE_FILE);
}

function readSequence() {
  try {
    const raw = JSON.parse(fs.readFileSync(sequenceFilePath(), "utf8"));
    const value = Number(raw && raw.value);
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

function writeSequence(value) {
  try {
    fs.mkdirSync(licenseDir(), { recursive: true });
    fs.writeFileSync(sequenceFilePath(), JSON.stringify({ value }), "utf8");
  } catch (err) {
    console.error("[ALG] تعذّر حفظ العدّاد:", err && err.message);
  }
}

function sanitizeExt(ext) {
  const value = String(ext || "")
    .replace(/^\./, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 5);
  return value || "bin";
}

function formatAutoName(seq, ext) {
  return `ALG-PDF-STUDIO_${String(seq).padStart(3, "0")}.${sanitizeExt(ext)}`;
}

function allocateAutoNames(count, ext) {
  const total = Math.min(500, Math.max(1, Math.floor(Number(count) || 1)));
  const current = readSequence();
  const names = [];
  for (let i = 1; i <= total; i++) names.push(formatAutoName(current + i, ext));
  writeSequence(current + total);
  return names;
}

function downloadsDir() {
  let base;
  try {
    base = app.getPath("downloads");
  } catch {
    base = "";
  }
  if (!base) {
    try {
      base = app.getPath("documents");
    } catch {
      base = os.homedir();
    }
  }
  return path.join(base, DOWNLOAD_SUBDIR);
}

async function saveArtifactToDisk(name, bytes) {
  const safeName = path.basename(String(name || ""));
  if (!/^ALG-PDF-STUDIO_\d{3,}\.[a-z0-9]{1,5}$/i.test(safeName)) {
    throw new Error("اسم الملف غير صالح.");
  }
  const dir = downloadsDir();
  await fs.promises.mkdir(dir, { recursive: true });

  // لا نستبدل ملفاً موجوداً أبداً؛ نضيف لاحقة رقمية عند التعارض فقط.
  let finalName = safeName;
  const ext = path.extname(safeName);
  const stem = safeName.slice(0, safeName.length - ext.length);
  let suffix = 1;
  while (fs.existsSync(path.join(dir, finalName))) {
    finalName = `${stem}_${suffix}${ext}`;
    suffix += 1;
  }
  const finalPath = path.join(dir, finalName);
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  await fs.promises.writeFile(finalPath, buffer, { flag: "wx" });
  return { name: finalName, path: finalPath };
}

/* ============================== الطباعة الأصلية ============================== */

function normalizedPrintOptions(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const options = {
    silent: source.silent !== false,
    printBackground: source.printBackground !== false,
    copies: Math.min(999, Math.max(1, Math.floor(Number(source.copies) || 1))),
    color: source.color !== false,
    margins: { marginType: "none" },
  };

  const duplexModes = ["simplex", "shortEdge", "longEdge"];
  if (duplexModes.includes(source.duplexMode)) options.duplexMode = source.duplexMode;

  const paperSizes = ["A0", "A1", "A2", "A3", "A4", "A5", "A6", "Legal", "Letter", "Tabloid"];
  if (paperSizes.includes(source.pageSize)) options.pageSize = source.pageSize;

  if (typeof source.landscape === "boolean") options.landscape = source.landscape;
  if (source.deviceName) options.deviceName = String(source.deviceName);
  return options;
}

/* ============================== نوافذ التطبيق ============================== */

function preloadPath() {
  return path.join(__dirname, "preload.cjs");
}

function createMainWindow() {
  const devToolsEnabled = !app.isPackaged || process.env.ALG_DEVTOOLS === "1";
  const iconCandidate = path.join(__dirname, "..", "build", "icon.ico");

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    frame: false,
    backgroundColor: "#090d16",
    title: APP_NAME,
    icon: !app.isPackaged && fs.existsSync(iconCandidate) ? iconCandidate : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: devToolsEnabled,
      webviewTag: false,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.setMenu(null);
  mainWindow.once("ready-to-show", () => {
    if (mainWindow) mainWindow.show();
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  const contents = mainWindow.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:|tel:)/i.test(url)) {
      shell.openExternal(url).catch(() => undefined);
    }
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    const current = contents.getURL();
    if (url !== current) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url).catch(() => undefined);
    }
  });

  const devUrl = process.env.ALG_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

/* ============================== قنوات IPC ============================== */

function registerIpcHandlers() {
  ipcMain.on("window:minimize", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.minimize();
  });
  ipcMain.on("window:toggleMaximize", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.on("window:close", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.close();
  });

  ipcMain.handle("app:version", () => app.getVersion());

  ipcMain.handle("files:open", async (event, payload) => {
    const source = payload && typeof payload === "object" ? payload : {};
    const kind = source.kind === "images" ? "images" : "pdf";
    const multiple = Boolean(source.multiple);
    const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const options = {
      title: kind === "images" ? "اختر صور JPG أو PNG" : "اختر ملف PDF",
      properties: ["openFile", ...(multiple ? ["multiSelections"] : [])],
      filters:
        kind === "images"
          ? [{ name: "صور JPG و PNG", extensions: ["jpg", "jpeg", "png"] }]
          : [{ name: "ملفات PDF", extensions: ["pdf"] }],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths.length) return [];
    const output = [];
    for (const filePath of result.filePaths) {
      const buffer = await fs.promises.readFile(filePath);
      output.push({
        name: path.basename(filePath),
        path: filePath,
        size: buffer.length,
        bytes: new Uint8Array(buffer),
      });
    }
    return output;
  });

  ipcMain.handle("artifact:allocate", (_event, payload) => {
    const count = payload && payload.count;
    const ext = payload && payload.ext;
    return allocateAutoNames(count, ext);
  });

  ipcMain.handle("artifact:save", async (_event, payload) => {
    const name = payload && payload.name;
    const bytes = payload && payload.bytes;
    if (!bytes) throw new Error("لا توجد بيانات لِحفظها.");
    return await saveArtifactToDisk(name, bytes);
  });

  ipcMain.handle("license:state", () => licenseSnapshot());

  ipcMain.handle("license:activate", (_event, code) => activateLicense(code));

  ipcMain.handle("shell:openExternal", async (_event, url) => {
    const target = String(url || "");
    if (!/^(https?:|mailto:|tel:)/i.test(target)) throw new Error("الرابط غير مسموح.");
    await shell.openExternal(target);
    return true;
  });

  ipcMain.handle("clipboard:write", (_event, text) => {
    clipboard.writeText(String(text || ""));
    return true;
  });

  ipcMain.handle("print:getPrinters", async (event) => {
    try {
      const list = await event.sender.getPrintersAsync();
      return (list || []).map((printer) => ({
        name: printer.name,
        displayName: printer.displayName || printer.name,
        description: printer.description || "",
        status: printer.status,
        isDefault: Boolean(printer.isDefault),
      }));
    } catch (err) {
      console.error("[ALG] getPrintersAsync failed:", err && err.message);
      return [];
    }
  });

  ipcMain.handle("print:current", (event, rawOptions) => {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      try {
        const options = normalizedPrintOptions(rawOptions);
        // webContents.print يستدعي الطباعة الأصلية لنافذة التطبيق (أوراق الطباعة المخفية فقط).
        event.sender.print(options, (success, failureReason) => {
          finish({
            success: Boolean(success),
            error: success ? undefined : failureReason || "فشلت عملية الطباعة.",
          });
        });
        // بعض التعريفات لا تُنفّذ رد النداء إلا عند الخطأ؛ مهلة أمان قصيرة جداً غير لازمة هنا.
      } catch (err) {
        finish({ success: false, error: err && err.message ? err.message : String(err) });
      }
    });
  });
}

/* ============================== دورة حياة التطبيق ============================== */

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    try {
      Menu.setApplicationMenu(null);
      registerIpcHandlers();
      createMainWindow();
    } catch (err) {
      console.error("[ALG] startup error:", err);
      app.quit();
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}

/* للاختبار/الصيانة فقط (لا يُستدعى من الواجهة) */
module.exports = {
  serialForHwid,
  verifySerial,
};
