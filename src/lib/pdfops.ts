import { degrees, PDFDocument } from "pdf-lib";
import type { PageOrientation, PaperSize } from "@/types";

export const APP_META_NAME = "ALG - PDF STUDIO";
export const MM_TO_PT = 72 / 25.4;
export const PAGE_SIZES_PT: Record<PaperSize, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  Letter: [612, 792],
};

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/* --------------------------- قراءة نطاقات الصفحات --------------------------- */

export function normalizeRangeText(input: string): string {
  return (input || "")
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[،؛,]/g, ",")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** يعيد كل مجموعة أرقام مع الحفاظ على ترتيب النطاقات المُدخلة (فهارس تبدأ من 0) */
export function parseRangeGroups(input: string, pageCount: number): number[][] {
  const text = normalizeRangeText(input);
  if (!text) throw new Error("أدخل نطاق الصفحات أولاً (مثال: 1-3، 5).");
  if (!pageCount || pageCount < 1) throw new Error("الملف لا يحتوي على صفحات.");
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) throw new Error("أدخل نطاق صفحات صالحاً (مثال: 1-3، 5).");

  return parts.map((part) => {
    const match = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) {
      throw new Error(`صيغة النطاق «${part}» غير صحيحة. استخدم أرقاماً مثل 1-3 أو 5.`);
    }
    const a = parseInt(match[1], 10);
    const b = match[2] ? parseInt(match[2], 10) : a;
    if (a < 1 || b < 1) throw new Error("أرقام الصفحات تبدأ من 1.");
    if (a > b) throw new Error(`في النطاق «${part}» بداية النطاق أكبر من نهايته.`);
    if (b > pageCount) throw new Error(`الصفحة ${b} خارج نطاق الملف (عدد الصفحات: ${pageCount}).`);
    const group: number[] = [];
    for (let i = a; i <= b; i++) group.push(i - 1);
    return group;
  });
}

/** قائمة صفحات فريدة مرتبة تصاعدياً (فهارس تبدأ من 0) */
export function parsePageList(input: string, pageCount: number): number[] {
  const groups = parseRangeGroups(input, pageCount);
  const set = new Set<number>();
  for (const group of groups) for (const page of group) set.add(page);
  return Array.from(set).sort((a, b) => a - b);
}

/* ------------------------------- أدوات pdf-lib ------------------------------- */

async function loadSource(bytes: Uint8Array): Promise<PDFDocument> {
  return await PDFDocument.load(bytes, { updateMetadata: false });
}

function stamp(doc: PDFDocument): void {
  try {
    doc.setProducer(APP_META_NAME);
    doc.setCreator(APP_META_NAME);
    doc.setTitle(APP_META_NAME);
    const now = new Date();
    doc.setCreationDate(now);
    doc.setModificationDate(now);
  } catch {
    /* البيانات الوصفية اختيارية */
  }
}

async function saveDoc(doc: PDFDocument): Promise<Uint8Array> {
  return await doc.save({ useObjectStreams: true, addDefaultPage: false });
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await loadSource(bytes);
  return doc.getPageCount();
}

export async function mergePdfs(files: Array<{ name?: string; bytes: Uint8Array }>): Promise<Uint8Array> {
  if (files.length < 2) throw new Error("اختر ملفَي PDF على الأقل لإتمام الدمج.");
  const out = await PDFDocument.create();
  for (const file of files) {
    const src = await loadSource(file.bytes);
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((page) => out.addPage(page));
  }
  if (out.getPageCount() === 0) throw new Error("الملفات المختارة لا تحتوي على صفحات.");
  stamp(out);
  return await saveDoc(out);
}

/** يستخرج كل مجموعة صفحات إلى مستند PDF مستقل */
export async function extractToDocuments(bytes: Uint8Array, groups: number[][]): Promise<Uint8Array[]> {
  if (!groups.length) throw new Error("لم يتم تحديد أي صفحات للاستخراج.");
  const src = await loadSource(bytes);
  const total = src.getPageCount();
  const docs: Uint8Array[] = [];
  for (const group of groups) {
    if (!group.length) throw new Error("إحدى مجموعات الصفحات فارغة.");
    for (const idx of group) {
      if (idx < 0 || idx >= total) throw new Error(`الصفحة ${idx + 1} خارج نطاق الملف.`);
    }
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, group);
    copied.forEach((page) => out.addPage(page));
    stamp(out);
    docs.push(await saveDoc(out));
  }
  return docs;
}

export interface PageEdit {
  /** فهرس الصفحة الأصلية (0-based) */
  index: number;
  /** مقدار التدوير المُضاف بالسالب أو الموجب (درجات) */
  delta: number;
}

/** يعيد بناء المستند وفق ترتيب جديد مع حذف غير المحدد وتطبيق التدوير */
export async function transformPdf(bytes: Uint8Array, edits: PageEdit[]): Promise<Uint8Array> {
  if (!edits.length) throw new Error("لا توجد صفحات متبقية للحفظ.");
  const src = await loadSource(bytes);
  const total = src.getPageCount();
  const out = await PDFDocument.create();
  for (const edit of edits) {
    if (edit.index < 0 || edit.index >= total) throw new Error("ترتيب الصفحات غير صالح.");
    const original = src.getPage(edit.index);
    const originalAngle = original.getRotation().angle || 0;
    const [copied] = await out.copyPages(src, [edit.index]);
    const next = (((originalAngle + edit.delta) % 360) + 360) % 360;
    copied.setRotation(degrees(next));
    out.addPage(copied);
  }
  stamp(out);
  return await saveDoc(out);
}

/* ------------------------------ الصور إلى PDF ------------------------------ */

export type ImageFormat = "jpg" | "png";

export interface ImageInput {
  name: string;
  bytes: Uint8Array;
}

export interface ImagesToPdfOptions {
  paper: PaperSize;
  orientation: PageOrientation;
  marginMm: number;
}

export function detectImageFormat(bytes: Uint8Array, name = ""): ImageFormat {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "png";
  }
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "jpg";
  throw new Error("صيغة الصورة غير مدعومة. استخدم صور JPG أو PNG فقط.");
}

export async function imagesToPdf(images: ImageInput[], options: ImagesToPdfOptions): Promise<Uint8Array> {
  if (!images.length) throw new Error("أضف صورة واحدة على الأقل.");
  const out = await PDFDocument.create();
  const margin = Math.max(0, Math.min(40, options.marginMm || 0)) * MM_TO_PT;
  const [shortSide, longSide] = PAGE_SIZES_PT[options.paper] || PAGE_SIZES_PT.A4;

  for (const image of images) {
    const format = detectImageFormat(image.bytes, image.name);
    const embedded = format === "jpg" ? await out.embedJpg(image.bytes) : await out.embedPng(image.bytes);
    const isLandscapeImage = embedded.width > embedded.height;
    const landscape = options.orientation === "auto" ? isLandscapeImage : options.orientation === "landscape";
    const pageW = landscape ? longSide : shortSide;
    const pageH = landscape ? shortSide : longSide;
    const page = out.addPage([pageW, pageH]);
    const availW = Math.max(1, pageW - margin * 2);
    const availH = Math.max(1, pageH - margin * 2);
    const scale = Math.min(availW / embedded.width, availH / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }
  stamp(out);
  return await saveDoc(out);
}

/* --------------------- الطبقات العلوية: علامة مائية وترقيم --------------------- */

export const FONT_STACK = '"Cairo Variable", "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';

export type WatermarkStyle = "diagonal" | "tiled";

export interface WatermarkMarkOptions {
  text: string;
  style: WatermarkStyle;
  color: string;
  opacity: number;
  /** فهارس الصفحات المستهدفة (0-based) */
  targets: number[];
}

export type PageNumberPosition =
  | "bottom-center"
  | "bottom-right"
  | "bottom-left"
  | "top-center"
  | "top-right"
  | "top-left";

export interface NumberMarkOptions {
  /** نص القالب مع {n} و {total} */
  format: string;
  position: PageNumberPosition;
  start: number;
  /** خريطة: فهرس الصفحة (0-based) → الرقم المعروض */
  values: Record<number, number>;
  totalPages: number;
}

export interface MarkOptions {
  watermark?: WatermarkMarkOptions;
  numbers?: NumberMarkOptions;
}

export async function prepareOverlayFonts(): Promise<void> {
  try {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts) return;
    await Promise.all([
      fonts.load('800 48px "Cairo Variable"', "نص تجريبي PDF 123"),
      fonts.load('600 24px "Cairo Variable"', "صفحة 1 من 10"),
      fonts.ready,
    ]);
  } catch {
    /* إن لم يتوفر الخط المستخدم، سنستخدم احتياطياً من النظام */
  }
}

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F]/.test(text);
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  options: WatermarkMarkOptions
): void {
  const text = options.text.trim();
  if (!text) return;
  const alpha = Math.max(0.02, Math.min(0.9, options.opacity));
  ctx.save();
  ctx.fillStyle = options.color;
  ctx.direction = isArabicText(text) ? "rtl" : "ltr";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (options.style === "diagonal") {
    let fontSize = Math.min(vw, vh) * 0.115;
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    const maxWidth = Math.hypot(vw, vh) * 0.72;
    const measured = ctx.measureText(text).width || 1;
    if (measured > maxWidth) {
      fontSize = Math.max(7, (fontSize * maxWidth) / measured);
    }
    ctx.translate(vw / 2, vh / 2);
    ctx.rotate(-Math.PI / 7);
    ctx.globalAlpha = alpha;
    ctx.fillText(text, 0, 0);
  } else {
    const fontSize = Math.max(7, Math.min(vw, vh) * 0.048);
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    const tw = ctx.measureText(text).width || vw * 0.2;
    ctx.translate(vw / 2, vh / 2);
    ctx.rotate(-Math.PI / 7);
    ctx.globalAlpha = alpha * 0.82;
    const stepX = Math.max(tw + fontSize * 1.7, vw * 0.34);
    const stepY = Math.max(fontSize * 3.3, vh * 0.17);
    const reach = Math.hypot(vw, vh);
    let row = 0;
    for (let y = -reach; y <= reach; y += stepY, row++) {
      const offset = row % 2 === 0 ? 0 : stepX / 2;
      for (let x = -reach + offset; x <= reach; x += stepX) {
        ctx.fillText(text, x, y);
      }
    }
  }
  ctx.restore();
}

function drawPageNumber(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  label: string,
  position: PageNumberPosition
): void {
  const fontSize = Math.max(8, Math.min(16, Math.min(vw, vh) * 0.022));
  const margin = Math.max(16, Math.min(vw, vh) * 0.045);
  ctx.save();
  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  ctx.fillStyle = "#475569";
  ctx.direction = isArabicText(label) ? "rtl" : "ltr";
  ctx.textAlign = position.endsWith("center") ? "center" : position.endsWith("right") ? "right" : "left";
  ctx.textBaseline = position.startsWith("top") ? "top" : "bottom";
  const x = position.endsWith("center") ? vw / 2 : position.endsWith("right") ? vw - margin : margin;
  const y = position.startsWith("top") ? margin : vh - margin;
  ctx.fillText(label, x, y);
  ctx.restore();
}

function formatNumberLabel(format: string, n: number, total: number): string {
  return (format || "{n}").replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total));
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("تعذّر تجهيز طبقة العلامة المائية.");
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * يضيف طبقة شفافة لكل صفحة (تُرسم في الاتجاه البصري للصفحة) ثم يُدمجها
 * مع مراعاة تدوير الصفحة الأصلي، لذا تظهر العلامة والترقيم بشكل صحيح دائماً.
 */
export async function applyMarks(bytes: Uint8Array, options: MarkOptions): Promise<Uint8Array> {
  const hasWatermark = Boolean(options.watermark && options.watermark.text.trim() && options.watermark.targets.length);
  const numberValues = options.numbers?.values || {};
  const numberKeys = Object.keys(numberValues).map((k) => Number(k));
  const hasNumbers = Boolean(options.numbers && numberKeys.length);
  if (!hasWatermark && !hasNumbers) throw new Error("فعّل العلامة المائية أو ترقيم الصفحات أولاً.");

  const doc = await loadSource(bytes);
  const pages = doc.getPages();
  const wmSet = new Set(options.watermark?.targets || []);

  for (let i = 0; i < pages.length; i++) {
    const applyWm = hasWatermark && wmSet.has(i);
    const applyNum = hasNumbers && numberValues[i] !== undefined;
    if (!applyWm && !applyNum) continue;

    const page = pages[i];
    const { width: W, height: H } = page.getSize();
    const rot = (((page.getRotation().angle || 0) % 360) + 360) % 360;
    const quarter = rot === 90 || rot === 270;
    const VW = quarter ? H : W;
    const VH = quarter ? W : H;

    const maxDim = 2600;
    const pxPerPt = Math.min(3.2, maxDim / Math.max(VW, VH));
    const cw = Math.max(64, Math.round(VW * pxPerPt));
    const ch = Math.max(64, Math.round(VH * pxPerPt));
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("تعذّر تهيئة مساحة العمل للعلامات.");
    ctx.clearRect(0, 0, cw, ch);
    ctx.scale(cw / VW, ch / VH);

    if (applyWm && options.watermark) drawWatermark(ctx, VW, VH, options.watermark);
    if (applyNum && options.numbers) {
      const n = numberValues[i];
      const label = formatNumberLabel(options.numbers.format, n, options.numbers.totalPages);
      drawPageNumber(ctx, VW, VH, label, options.numbers.position);
    }

    const png = await canvasToPngBytes(canvas);
    const image = await doc.embedPng(png);

    if (rot === 90) {
      page.drawImage(image, { x: W, y: 0, width: VW, height: VH, rotate: degrees(90) });
    } else if (rot === 180) {
      page.drawImage(image, { x: W, y: H, width: W, height: H, rotate: degrees(180) });
    } else if (rot === 270) {
      page.drawImage(image, { x: 0, y: W, width: VW, height: VH, rotate: degrees(270) });
    } else {
      page.drawImage(image, { x: 0, y: 0, width: VW, height: VH });
    }
  }

  stamp(doc);
  return await saveDoc(doc);
}
