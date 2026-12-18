import { zipSync } from "fflate";
import type { PickedFile, PrinterInfo, SavedArtifact } from "@/types";

export const api = typeof window !== "undefined" ? window.algAPI : undefined;
export const isDesktop = Boolean(api?.isDesktop);

export const SUPPORT_NAME = "م / وائل الجمال";
export const SUPPORT_PHONE = "01222355769";
export const WHATSAPP_NUMBER = "201222355769";
export const PROGRAM_NAME = "ALG - PDF STUDIO";

export const MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  zip: "application/zip",
};

export function extOf(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function supportMessage(): string {
  return "مرحباً م / وائل الجمال، أحتاج إلى مساعدة بخصوص برنامج ALG - PDF STUDIO.";
}

export async function openExternal(url: string): Promise<void> {
  if (api?.openExternal) {
    await api.openExternal(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (api?.copyText) {
      await api.copyText(text);
      return true;
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/*            قراءة الملفات (من نافذة سطح المكتب أو المتصفح)            */
/* ------------------------------------------------------------------ */

function pickViaInput(kind: "pdf" | "images", multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = kind === "pdf" ? ".pdf,application/pdf" : ".jpg,.jpeg,.png,image/jpeg,image/png";
    input.multiple = multiple;
    input.style.position = "fixed";
    input.style.left = "-9999px";
    input.style.opacity = "0";
    document.body.appendChild(input);

    let finished = false;
    const finish = (files: File[]) => {
      if (finished) return;
      finished = true;
      window.removeEventListener("focus", onFocus);
      window.setTimeout(() => input.remove(), 200);
      resolve(files);
    };
    const onFocus = () => {
      window.setTimeout(() => {
        const files = input.files ? Array.from(input.files) : [];
        finish(files);
      }, 400);
    };

    input.addEventListener("change", () => finish(input.files ? Array.from(input.files) : []));
    window.addEventListener("focus", onFocus);
    input.click();
  });
}

export async function fileToPicked(file: File): Promise<PickedFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let path: string | undefined;
  try {
    const p = api?.getPathForFile?.(file);
    if (p) path = p;
  } catch {
    /* بعض البيئات لا تسمح بمسار الملف؛ لا مشكلة */
  }
  return { name: file.name, bytes, size: file.size, path };
}

export async function pickFiles(opts: {
  kind: "pdf" | "images";
  multiple?: boolean;
}): Promise<PickedFile[]> {
  const multiple = Boolean(opts.multiple);
  if (api?.openFiles) {
    try {
      const files = await api.openFiles({ kind: opts.kind, multiple });
      return (files || []).map((f) => ({
        name: f.name,
        bytes: f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes),
        size: f.size ?? f.bytes.byteLength ?? 0,
        path: f.path,
      }));
    } catch {
      return [];
    }
  }
  const browserFiles = await pickViaInput(opts.kind, multiple);
  return Promise.all(browserFiles.map(fileToPicked));
}

export async function readDroppedFiles(list: FileList | File[]): Promise<PickedFile[]> {
  const files = Array.from(list);
  const out: PickedFile[] = [];
  for (const file of files) {
    try {
      out.push(await fileToPicked(file));
    } catch {
      /* تجاهل الملف غير القابل للقراءة */
    }
  }
  return out;
}

export function fileFromBytes(name: string, bytes: Uint8Array): PickedFile {
  return { name, bytes, size: bytes.byteLength };
}

/* ------------------------------------------------------------------ */
/*                     التسمية التلقائية والحفظ                         */
/* ------------------------------------------------------------------ */

const SEQ_KEY = "alg.sequence.v1";

function formatSeq(seq: number, ext: string): string {
  return `ALG-PDF-STUDIO_${String(seq).padStart(3, "0")}.${ext.replace(/^\./, "").toLowerCase()}`;
}

export async function allocateNames(count: number, ext: string): Promise<string[]> {
  const n = Math.max(1, Math.floor(count));
  if (api?.allocateNames) {
    return api.allocateNames(n, ext);
  }
  let current = 0;
  try {
    current = Number(localStorage.getItem(SEQ_KEY) || "0") || 0;
  } catch {
    current = 0;
  }
  const names: string[] = [];
  for (let i = 1; i <= n; i++) names.push(formatSeq(current + i, ext));
  try {
    localStorage.setItem(SEQ_KEY, String(current + n));
  } catch {
    /* تجاهل */
  }
  return names;
}

export async function saveNamedArtifact(bytes: Uint8Array, name: string): Promise<SavedArtifact> {
  if (api?.saveArtifact) {
    return api.saveArtifact({ name, bytes });
  }
  const ext = extOf(name);
  const blob = new Blob([bytes as unknown as BlobPart], { type: MIME[ext] || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { name };
}

export async function saveSingleArtifact(bytes: Uint8Array, ext: string): Promise<SavedArtifact> {
  const [name] = await allocateNames(1, ext);
  return saveNamedArtifact(bytes, name);
}

/**
 * ينشئ أرشيف ZIP واحداً ويحفظه باسم تلقائي متسلسل. تُخصص أسماء متسلسلة
 * للملفات الداخلية أولاً ثم يُخصص للزر المستقل رقماً أحدث منه.
 */
export async function saveArchive(
  items: Array<{ bytes: Uint8Array }>,
  innerExt: string,
  archiveExt = "zip"
): Promise<{ artifact: SavedArtifact; innerNames: string[] }> {
  if (!items.length) throw new Error("لا توجد ملفات لإنشاء الأرشيف.");
  const innerNames = await allocateNames(items.length, innerExt);
  const entries: Record<string, Uint8Array> = {};
  items.forEach((item, i) => {
    entries[innerNames[i]] = item.bytes;
  });
  const zipped = zipSync(entries, { level: 0 });
  const [archiveName] = await allocateNames(1, archiveExt);
  const artifact = await saveNamedArtifact(zipped, archiveName);
  return { artifact, innerNames };
}

/* ------------------------------------------------------------------ */
/*                       الطباعة والطابعات                             */
/* ------------------------------------------------------------------ */

export async function getPrinters(): Promise<PrinterInfo[]> {
  if (!api?.getPrinters) return [];
  try {
    const list = await api.getPrinters();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function runNativePrint(options: Record<string, unknown>): Promise<{
  success: boolean;
  error?: string;
}> {
  if (api?.printCurrent) {
    try {
      return await api.printCurrent(options);
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : "تعذّر إرسال الملف إلى الطابعة." };
    }
  }
  // في المتصفح: نستخدم نافذة الطباعة الأصلية للمتصفح.
  await new Promise<void>((resolve) => {
    window.setTimeout(() => {
      try {
        window.print();
      } catch {
        /* تجاهل */
      }
      resolve();
    }, 80);
  });
  return { success: true };
}

export function getVersion(): Promise<string> {
  if (api?.getVersion) return api.getVersion().catch(() => "");
  return Promise.resolve("1.0.0");
}

export function openPdfInNewTab(bytes: Uint8Array): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => {
    if (!win) URL.revokeObjectURL(url);
  }, 120_000);
}

/* ------------------------------------------------------------------ */
/*                            التنسيقات                                 */
/* ------------------------------------------------------------------ */

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 بايت";
  if (bytes < 1024) return `${Math.round(bytes)} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} كيلوبايت`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} ميجابايت`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} جيجابايت`;
}

export function formatDateAr(value?: string | number): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toLocaleDateString("ar-EG");
  }
}

export function formatTimeAr(ts: number): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleTimeString("ar-EG");
  }
}

export function errorMessage(err: unknown, fallback = "حدث خطأ غير متوقع أثناء تنفيذ العملية."): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!raw) return fallback;
  if (/password|encrypt/i.test(raw)) {
    return "هذا الملف محمي بكلمة مرور. أزل الحماية منه أولاً ثم أعد المحاولة.";
  }
  if (/is not a PDF|Invalid PDF|No PDF header/i.test(raw)) {
    return "الملف المختار ليس ملف PDF صالحاً.";
  }
  if (/Failed to parse|No pages/i.test(raw)) {
    return "تعذّرت قراءة هذا الملف؛ قد يكون تالفاً أو غير مدعوم.";
  }
  if (/ENOENT|EACCES|EPERM/i.test(raw)) {
    return "تعذّر حفظ الملف في مجلد التنزيلات. تحقق من أذونات الكتابة ثم أعد المحاولة.";
  }
  return raw.length > 220 ? fallback : raw;
}
