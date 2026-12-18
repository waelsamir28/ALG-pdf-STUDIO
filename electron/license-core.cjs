"use strict";

/**
 * خوارزمية التفعيل المشتركة بين تطبيق العميل وأداة المطور.
 * يجب أن يبقى السر والتنسيق مطابقين حرفياً لما في:
 *   - src/lib/license.ts (وضع معاينة المتصفح)
 *   - admin-keygen/index.html (أداة المطور المستقلة)
 */
const crypto = require("crypto");

const LICENSE_SECRET = "ALG-PDF-STUDIO-LIFETIME-2026::b7e4c1a9f3d28e6b5c0a9d4f2e8b1c6a";
const BASE32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function normalizeHwid(hwid) {
  let s = String(hwid || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.startsWith("ALG")) s = s.slice(3);
  return s;
}

function normalizeCode(code) {
  let s = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  // مطابق لـ src/lib/license.ts: البادئة اختيارية ولا تُقصّ إلا من كود كامل (19 رمزاً).
  if (s.length > 16 && s.startsWith("ALG")) s = s.slice(3);
  return s;
}

function base32Body(digest) {
  let value = 0;
  let bits = 0;
  let out = "";
  for (const byte of digest) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
      if (out.length === 16) return out;
    }
  }
  return out.padEnd(16, "A");
}

function serialForHwid(hwid) {
  const canonical = normalizeHwid(hwid);
  const digest = crypto.createHmac("sha256", LICENSE_SECRET).update(canonical).digest();
  const body = base32Body(digest);
  return "ALG-" + (body.match(/.{1,4}/g) || []).join("-");
}

function verifySerial(code, hwid) {
  const given = normalizeCode(code);
  const expected = normalizeCode(serialForHwid(hwid));
  if (!given || given.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(given, "utf8"), Buffer.from(expected, "utf8"));
  } catch {
    return false;
  }
}

module.exports = {
  LICENSE_SECRET,
  normalizeHwid,
  normalizeCode,
  serialForHwid,
  verifySerial,
};
