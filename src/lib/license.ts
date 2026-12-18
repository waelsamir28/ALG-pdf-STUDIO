import type { ActivationResponse, LicenseState } from "@/types";

/** يجب أن يبقى هذا السر مطابقاً تماماً لما في electron/main.cjs وفي admin-keygen/index.html */
export const LICENSE_SECRET = "ALG-PDF-STUDIO-LIFETIME-2026::b7e4c1a9f3d28e6b5c0a9d4f2e8b1c6a";
export const TRIAL_DAYS = 10;
export const PROGRAM_NAME = "ALG - PDF STUDIO";

const DAY = 24 * 60 * 60 * 1000;
const ROLLBACK_TOLERANCE = 12 * 60 * 60 * 1000;

const BASE32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function normalizeHwid(hwid: string): string {
  let s = (hwid || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.startsWith("ALG")) s = s.slice(3);
  return s;
}

export function normalizeCode(code: string): string {
  let s = (code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  // البادئة ALG- اختيارية. لا نقصّها إلا إذا كان النص كاملاً (بادئة + 16 رمزاً)،
  // حتى لا يتأثر كود يبدأ جسمه بالحروف ALG بطريق الخطأ.
  if (s.length > 16 && s.startsWith("ALG")) s = s.slice(3);
  return s;
}

export function prettySerial(body16: string): string {
  const groups = body16.match(/.{1,4}/g) || [];
  return `ALG-${groups.join("-")}`;
}

export function prettyHwidFromHex(hex: string): string {
  const clean = hex.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 16).padEnd(16, "0");
  return `ALG-${clean.match(/.{1,4}/g)!.join("-")}`;
}

/* ----------------------- المتصفح (وضع المعاينة) ----------------------- */

const enc = new TextEncoder();
const LS_DEVICE = "alg.device.v1";
const LS_LICENSE = "alg.license.v1";

function hasSubtle(): boolean {
  return typeof crypto !== "undefined" && !!crypto.subtle;
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function sha256Bytes(data: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", data as unknown as BufferSource);
  return new Uint8Array(digest);
}

function fallbackDeviceId(): string {
  const random = new Uint8Array(16);
  try {
    crypto.getRandomValues(random);
  } catch {
    for (let i = 0; i < random.length; i++) random[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(random, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function browserDevice(): Promise<{ device: string; hwid: string }> {
  let device = "";
  try {
    device = localStorage.getItem(LS_DEVICE) || "";
    if (!device) {
      device = fallbackDeviceId();
      localStorage.setItem(LS_DEVICE, device);
    }
  } catch {
    device = fallbackDeviceId();
  }
  if (hasSubtle()) {
    const digest = await sha256Bytes(enc.encode(`ALG::HWID::v1::${device}`));
    return { device, hwid: prettyHwidFromHex(Array.from(digest.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("")) };
  }
  // احتياطي بسيط في البيئات القديمة جداً
  let hash = 0x811c9dc5;
  for (const ch of `ALG::HWID::v1::${device}`) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return { device, hwid: prettyHwidFromHex(hash.toString(16).padStart(8, "0").repeat(2)) };
}

async function serialFor(hwid: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(LICENSE_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, enc.encode(normalizeHwid(hwid)) as unknown as BufferSource)
  );
  let value = 0;
  let bits = 0;
  let out = "";
  for (const byte of sig) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
      if (out.length === 16) return prettySerial(out);
    }
  }
  return prettySerial(out.slice(0, 16).padEnd(16, "A"));
}

interface BrowserState {
  trialStart: number;
  lastSeen: number;
  code?: string;
  activatedAt?: number;
}

async function storeKey(device: string): Promise<CryptoKey> {
  const digest = await sha256Bytes(enc.encode(`ALG::STORE::v1::${device}`));
  return crypto.subtle.importKey("raw", digest as unknown as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function writeBrowserState(device: string, state: BrowserState): Promise<void> {
  try {
    const json = JSON.stringify(state);
    if (!hasSubtle()) {
      localStorage.setItem(LS_LICENSE, `p.${toBase64(enc.encode(json))}`);
      return;
    }
    const key = await storeKey(device);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(json) as unknown as BufferSource)
    );
    localStorage.setItem(LS_LICENSE, `s.${toBase64(iv)}.${toBase64(cipher)}`);
  } catch {
    /* التخزين المحلي غير متاح */
  }
}

async function readBrowserState(device: string): Promise<BrowserState | null> {
  try {
    const raw = localStorage.getItem(LS_LICENSE);
    if (!raw) return null;
    let json = "";
    if (raw.startsWith("p.")) {
      json = new TextDecoder().decode(fromBase64(raw.slice(2)));
    } else if (raw.startsWith("s.")) {
      const [, ivPart, cipherPart] = raw.split(".");
      const key = await storeKey(device);
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromBase64(ivPart) as unknown as BufferSource },
        key,
        fromBase64(cipherPart) as unknown as BufferSource
      );
      json = new TextDecoder().decode(plain);
    } else {
      return null;
    }
    const parsed = JSON.parse(json) as BrowserState;
    if (typeof parsed.trialStart !== "number" || typeof parsed.lastSeen !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

async function browserLicenseState(): Promise<LicenseState> {
  const { device, hwid } = await browserDevice();
  let state = await readBrowserState(device);
  const now = Date.now();
  if (!state) {
    state = { trialStart: now, lastSeen: now };
  }

  let licensed = false;
  if (state.code && hasSubtle()) {
    licensed = normalizeCode(state.code) === normalizeCode(await serialFor(hwid));
  }

  if (licensed) {
    state.lastSeen = Math.max(now, state.lastSeen);
    await writeBrowserState(device, state);
    return {
      status: "licensed",
      hwid,
      trialDays: TRIAL_DAYS,
      daysLeft: 0,
      activatedAt: state.activatedAt ? new Date(state.activatedAt).toISOString() : undefined,
      expiresAt: new Date(state.trialStart + TRIAL_DAYS * DAY).toISOString(),
    };
  }

  const rolledBack = now + ROLLBACK_TOLERANCE < state.lastSeen;
  const effectiveNow = Math.max(now, state.lastSeen);
  state.lastSeen = effectiveNow;
  const remaining = state.trialStart + TRIAL_DAYS * DAY - effectiveNow;
  const daysLeft = Math.max(0, Math.ceil(remaining / DAY));
  await writeBrowserState(device, state);

  const base: LicenseState = {
    status: rolledBack ? "tampered" : daysLeft <= 0 ? "expired" : "trial",
    hwid,
    trialDays: TRIAL_DAYS,
    daysLeft,
    expiresAt: new Date(state.trialStart + TRIAL_DAYS * DAY).toISOString(),
    clockTampered: rolledBack,
    message: rolledBack
      ? "تم رصد تغيير غير صحيح في تاريخ الجهاز. أعد ضبط التاريخ الصحيح ثم أعد تشغيل البرنامج."
      : undefined,
  };
  return base;
}

async function browserActivate(code: string): Promise<ActivationResponse> {
  const { device, hwid } = await browserDevice();
  if (!hasSubtle()) {
    return { ok: false, message: "المتصفح لا يدعم التحقق الآمن من الترخيص. استخدم نسخة سطح المكتب." };
  }
  const expected = await serialFor(hwid);
  if (!code || normalizeCode(code) !== normalizeCode(expected)) {
    return { ok: false, message: "كود التفعيل غير صحيح. تأكد من نسخ الكود كاملاً أو تواصل مع الدعم الفني." };
  }
  const now = Date.now();
  const existing = (await readBrowserState(device)) || { trialStart: now, lastSeen: now };
  existing.code = normalizeCode(code);
  existing.activatedAt = existing.activatedAt || now;
  existing.lastSeen = Math.max(now, existing.lastSeen);
  await writeBrowserState(device, existing);
  return { ok: true, state: await browserLicenseState() };
}

/* ------------------------------ الواجهة العامة ------------------------------ */

export async function getLicenseState(): Promise<LicenseState> {
  if (window.algAPI?.licenseState) return window.algAPI.licenseState();
  return browserLicenseState();
}

export async function activateLicense(code: string): Promise<ActivationResponse> {
  if (window.algAPI?.licenseActivate) return window.algAPI.licenseActivate(code);
  return browserActivate(code);
}

export function activationRequestText(hwid: string): string {
  return [
    "مرحباً م / وائل الجمال،",
    "أطلب كود تفعيل النسخة الكاملة لبرنامج ALG - PDF STUDIO (تفعيل مدى الحياة).",
    `اسم البرنامج: ${PROGRAM_NAME}`,
    `كود الجهاز: ${hwid}`,
    "شكراً لك.",
  ].join("\n");
}

export function canUseFullFeatures(state: LicenseState | null): boolean {
  return !!state && (state.status === "trial" || state.status === "licensed");
}
