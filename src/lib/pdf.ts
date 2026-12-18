import { useEffect, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import PdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker&inline";

// خطوط PDF القياسية الـ14 (Liberation / Foxit) مضمّنة داخل الحزمة لتعمل دون إنترنت،
// حتى تُعرض الملفات القديمة التي لا تتضمن خطوطها بدقة متوافقة مع مقاييس Adobe.
import foxitFixed from "pdfjs-dist/standard_fonts/FoxitFixed.pfb?url&inline";
import foxitFixedBold from "pdfjs-dist/standard_fonts/FoxitFixedBold.pfb?url&inline";
import foxitFixedBoldItalic from "pdfjs-dist/standard_fonts/FoxitFixedBoldItalic.pfb?url&inline";
import foxitFixedItalic from "pdfjs-dist/standard_fonts/FoxitFixedItalic.pfb?url&inline";
import foxitSerif from "pdfjs-dist/standard_fonts/FoxitSerif.pfb?url&inline";
import foxitSerifBold from "pdfjs-dist/standard_fonts/FoxitSerifBold.pfb?url&inline";
import foxitSerifBoldItalic from "pdfjs-dist/standard_fonts/FoxitSerifBoldItalic.pfb?url&inline";
import foxitSerifItalic from "pdfjs-dist/standard_fonts/FoxitSerifItalic.pfb?url&inline";
import foxitSymbol from "pdfjs-dist/standard_fonts/FoxitSymbol.pfb?url&inline";
import foxitDingbats from "pdfjs-dist/standard_fonts/FoxitDingbats.pfb?url&inline";
import liberationSans from "pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url&inline";
import liberationSansBold from "pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf?url&inline";
import liberationSansItalic from "pdfjs-dist/standard_fonts/LiberationSans-Italic.ttf?url&inline";
import liberationSansBoldItalic from "pdfjs-dist/standard_fonts/LiberationSans-BoldItalic.ttf?url&inline";

/** worker محلي مضمّن داخل الحزمة (يعمل دون إنترنت) */
if (!pdfjs.GlobalWorkerOptions.workerPort) {
  try {
    pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker();
  } catch {
    /* سيحاول pdf.js استخدام العامل الافتراضي */
  }
}

const STANDARD_FONT_FILES: Record<string, string> = {
  "FoxitFixed.pfb": foxitFixed,
  "FoxitFixedBold.pfb": foxitFixedBold,
  "FoxitFixedBoldItalic.pfb": foxitFixedBoldItalic,
  "FoxitFixedItalic.pfb": foxitFixedItalic,
  "FoxitSerif.pfb": foxitSerif,
  "FoxitSerifBold.pfb": foxitSerifBold,
  "FoxitSerifBoldItalic.pfb": foxitSerifBoldItalic,
  "FoxitSerifItalic.pfb": foxitSerifItalic,
  "FoxitSymbol.pfb": foxitSymbol,
  "FoxitDingbats.pfb": foxitDingbats,
  "LiberationSans-Regular.ttf": liberationSans,
  "LiberationSans-Bold.ttf": liberationSansBold,
  "LiberationSans-Italic.ttf": liberationSansItalic,
  "LiberationSans-BoldItalic.ttf": liberationSansBoldItalic,
};

const embeddedFontCache = new Map<string, Uint8Array>();

function decodeDataUrl(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  const meta = dataUrl.slice(0, comma);
  const payload = dataUrl.slice(comma + 1);
  if (!meta.includes(";base64")) return new TextEncoder().encode(decodeURIComponent(payload));
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** مصنع بيانات الخطوط القياسية: يقرأ الملفات المضمّنة بدلاً من الشبكة */
class LocalStandardFontDataFactory {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const cached = embeddedFontCache.get(filename);
    if (cached) return cached;
    const dataUrl = STANDARD_FONT_FILES[filename];
    if (!dataUrl) throw new Error(`Standard font data is not bundled: ${filename}`);
    const bytes = decodeDataUrl(dataUrl);
    embeddedFontCache.set(filename, bytes);
    return bytes;
  }
}

export type PdfDoc = PDFDocumentProxy;

export interface OpenPdfOptions {
  onProgress?: (percent: number) => void;
}

export async function openPdfDocument(bytes: Uint8Array, options: OpenPdfOptions = {}): Promise<PdfDoc> {
  const loadingTask: PDFDocumentLoadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    // نستخدم بيانات الخطوط القياسية المضمّنة بدلاً من خطوط النظام لضمان ثبات
    // المقاييس ودقة التباعد في المعاينة والطباعة على كل الأجهزة.
    useSystemFonts: false,
    StandardFontDataFactory: LocalStandardFontDataFactory,
    enableXfa: false,
  });
  if (options.onProgress) {
    loadingTask.onProgress = (p: { loaded: number; total: number }) => {
      if (p && p.total > 0) options.onProgress?.(Math.min(100, Math.round((p.loaded / p.total) * 100)));
    };
  }
  return await loadingTask.promise;
}

export interface RenderPageOptions {
  scale?: number;
  extraRotation?: number;
  background?: string;
}

export async function renderPageToCanvas(
  pdf: PdfDoc,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  options: RenderPageOptions = {}
): Promise<{ width: number; height: number }> {
  const page = await pdf.getPage(pageNumber);
  const rotation = (((page.rotate || 0) + (options.extraRotation || 0)) % 360 + 360) % 360;
  const viewport = page.getViewport({ scale: options.scale ?? 1, rotation });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("تعذّر تهيئة مساحة العرض الرسومية.");
  ctx.fillStyle = options.background || "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvasContext: ctx,
    viewport,
    background: options.background || "#ffffff",
  }).promise;
  return { width: viewport.width, height: viewport.height };
}

/** يحوّل صفحة PDF إلى Blob بدقة محددة (72 نقطة = إنش) */
export async function renderPdfPageToBlob(
  pdf: PdfDoc,
  pageNumber: number,
  dpi: number,
  mime: "image/png" | "image/jpeg"
): Promise<Blob> {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  let scale = dpi / 72;
  // حماية من استهلاك ذاكرة مفرط في الأحجام الكبيرة جداً
  const maxDimension = 6200;
  const largest = Math.max(base.width, base.height) * scale;
  if (largest > maxDimension) scale *= maxDimension / largest;

  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("تعذّر تهيئة مساحة العرض الرسومية.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, background: "#ffffff" }).promise;

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("تعذّر تصدير الصورة."));
      },
      mime,
      mime === "image/jpeg" ? 0.93 : undefined
    );
  });
}

/** مصغّر صفحة بشكل غير متزامن (يُستخدم مع التحميل الكسول) */
export function usePdfThumbnail(
  pdf: PdfDoc | null,
  pageNumber: number,
  width = 160,
  extraRotation = 0
): string {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    setSrc("");
    if (!pdf || !pageNumber) return;

    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const rotation = (((page.rotate || 0) + extraRotation) % 360 + 360) % 360;
        const base = page.getViewport({ scale: 1, rotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const scale = (width * dpr) / base.width;
        const viewport = page.getViewport({ scale, rotation });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, background: "#ffffff" }).promise;
        if (!cancelled) setSrc(canvas.toDataURL("image/jpeg", 0.86));
      } catch {
        if (!cancelled) setSrc("");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber, width, extraRotation]);

  return src;
}

export function pdfVersion(): string {
  return pdfjs.version;
}
