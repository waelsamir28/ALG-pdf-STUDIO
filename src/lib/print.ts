import type {
  DuplexMode,
  PageOrientation,
  PagesPerSheet,
  PaperSize,
  PickedFile,
  PrintJob,
  PrintPreset,
  PrintSheet,
} from "@/types";
import { openPdfDocument } from "@/lib/pdf";

/* ------------------------------ القوالب الجاهزة ------------------------------ */

export const DEFAULT_PRESETS: PrintPreset[] = [
  {
    id: "preset-booklet",
    name: "طباعة بوكليت (Booklet)",
    pagesPerSheet: 2,
    paper: "A4",
    orientation: "landscape",
    duplex: "shortEdge",
    color: true,
    booklet: true,
    hint: "ترتيب تلقائي للكتيّب مع وجهين",
  },
  {
    id: "preset-duplex",
    name: "طباعة وجهين (Duplex)",
    pagesPerSheet: 1,
    paper: "A4",
    orientation: "auto",
    duplex: "longEdge",
    color: true,
    booklet: false,
    hint: "توفير الورق بطباعة الوجهين",
  },
  {
    id: "preset-two-up",
    name: "كل ورقتين في صفحة",
    pagesPerSheet: 2,
    paper: "A4",
    orientation: "landscape",
    duplex: "simplex",
    color: true,
    booklet: false,
    hint: "2 Pages Per Sheet",
  },
];

const PRESETS_KEY = "alg.printPresets.v1";
const PAPERS: PaperSize[] = ["A4", "A3", "A5", "Letter"];
const ORIENTATIONS: PageOrientation[] = ["auto", "portrait", "landscape"];
const DUPLICES: DuplexMode[] = ["simplex", "longEdge", "shortEdge"];
const N_UPS: PagesPerSheet[] = [1, 2, 4, 6, 9];

export const PAPER_MM: Record<PaperSize, [number, number]> = {
  A4: [210, 297],
  A3: [297, 420],
  A5: [148, 210],
  Letter: [215.9, 279.4],
};

export function paperLabel(paper: PaperSize): string {
  return paper === "Letter" ? "Letter" : paper;
}

export function pagesPerSheetLabel(n: number): string {
  if (n === 1) return "صورة واحدة";
  if (n === 2) return "ورقتان في صفحة";
  if (n === 4) return "4 صفحات في ورقة";
  if (n === 6) return "6 صفحات في ورقة";
  if (n === 9) return "9 صفحات في ورقة";
  return `${n} في ورقة`;
}

function asPagesPerSheet(value: unknown): PagesPerSheet {
  const n = Number(value);
  return (N_UPS as number[]).includes(n) ? (n as PagesPerSheet) : 1;
}

function sanitizePreset(raw: unknown, index: number): PrintPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<PrintPreset>;
  const name = typeof p.name === "string" ? p.name.trim().slice(0, 40) : "";
  if (!name) return null;
  return {
    id: typeof p.id === "string" && p.id.trim() ? p.id.trim() : `custom-restored-${index}`,
    name,
    pagesPerSheet: asPagesPerSheet(p.pagesPerSheet),
    paper: PAPERS.includes(p.paper as PaperSize) ? (p.paper as PaperSize) : "A4",
    orientation: ORIENTATIONS.includes(p.orientation as PageOrientation)
      ? (p.orientation as PageOrientation)
      : "auto",
    duplex: DUPLICES.includes(p.duplex as DuplexMode) ? (p.duplex as DuplexMode) : "simplex",
    color: p.color !== false,
    booklet: Boolean(p.booklet),
    hint: typeof p.hint === "string" ? p.hint.slice(0, 80) : undefined,
    custom: true,
  };
}

export function loadCustomPresets(): PrintPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, i) => sanitizePreset(item, i))
      .filter((p): p is PrintPreset => p !== null);
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: PrintPreset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets.filter((p) => p.custom)));
  } catch {
    /* تجاهل */
  }
}

/* ------------------------- تخطيط الأوراق والبوكليت ------------------------- */

function resolveOrientation(preset: PrintPreset): "portrait" | "landscape" {
  if (preset.booklet) return "landscape";
  if (preset.orientation === "portrait" || preset.orientation === "landscape") return preset.orientation;
  return preset.pagesPerSheet === 2 || preset.pagesPerSheet === 6 ? "landscape" : "portrait";
}

function gridFor(n: number, orientation: "portrait" | "landscape"): { cols: number; rows: number } {
  if (n <= 1) return { cols: 1, rows: 1 };
  if (n === 2) return orientation === "portrait" ? { cols: 1, rows: 2 } : { cols: 2, rows: 1 };
  if (n === 4) return { cols: 2, rows: 2 };
  if (n === 6) return orientation === "portrait" ? { cols: 2, rows: 3 } : { cols: 3, rows: 2 };
  if (n === 9) return { cols: 3, rows: 3 };
  return { cols: 2, rows: 2 };
}

export interface BuildPrintJobOptions {
  preset: PrintPreset;
  /** فهارس الصفحات المطلوب طباعتها (1-based) */
  pages: number[];
}

/**
 * يحوّل الصفحات المحددة إلى أوراق طباعة جاهزة. لا يعتمد على عرض PDF داخل
 * نافذة الطباعة، بل يرسم الصفحات بدقة عالية ثم يرتّبها حسب التخطيط المختار.
 */
export async function buildPrintJob(
  file: PickedFile,
  options: BuildPrintJobOptions,
  onProgress?: (done: number, total: number) => void
): Promise<PrintJob> {
  const preset = options.preset;
  const requested = Array.from(new Set(options.pages)).sort((a, b) => a - b);
  if (!requested.length) throw new Error("حدّد صفحة واحدة على الأقل للطباعة.");

  const pdf = await openPdfDocument(file.bytes);
  try {
    const totalPages = pdf.numPages;
    const valid = requested.filter((p) => p >= 1 && p <= totalPages);
    if (!valid.length) throw new Error(`النطاق المحدد خارج نطاق الملف (عدد الصفحات: ${totalPages}).`);

    const booklet = Boolean(preset.booklet);
    const pagesPerSheet = booklet ? 2 : preset.pagesPerSheet;
    const orientation = resolveOrientation(preset);
    const grid = gridFor(pagesPerSheet, orientation);
    const dpi = pagesPerSheet === 1 ? 168 : 164;

    const images = new Map<number, string>();
    for (let index = 0; index < valid.length; index++) {
      const pageNumber = valid[index];
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      let scale = dpi / 72;
      const maxDim = 2400;
      const largest = Math.max(base.width, base.height) * scale;
      if (largest > maxDim) scale *= maxDim / largest;

      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("تعذّر تجهيز صفحات الطباعة.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, background: "#ffffff" }).promise;
      images.set(pageNumber, canvas.toDataURL("image/jpeg", 0.92));
      onProgress?.(index + 1, valid.length);
    }

    const sheets: PrintSheet[] = [];
    if (booklet) {
      const padded: Array<number | null> = [...valid];
      while (padded.length % 4 !== 0) padded.push(null);
      const n = padded.length;
      for (let i = 0; i < n / 4; i++) {
        const frontPages = [padded[n - 1 - 2 * i], padded[2 * i]];
        const backPages = [padded[2 * i + 1], padded[n - 2 - 2 * i]];
        sheets.push({ cells: frontPages.map((p) => (p === null ? null : images.get(p) || null)) });
        sheets.push({ cells: backPages.map((p) => (p === null ? null : images.get(p) || null)) });
      }
    } else {
      for (let i = 0; i < valid.length; i += pagesPerSheet) {
        const chunk = valid.slice(i, i + pagesPerSheet);
        const cells: Array<string | null> = chunk.map((p) => images.get(p) || null);
        while (cells.length < pagesPerSheet) cells.push(null);
        sheets.push({ cells });
      }
    }

    return {
      fileName: file.name,
      paper: preset.paper,
      orientation,
      cols: grid.cols,
      rows: grid.rows,
      pagesPerSheet,
      color: preset.color,
      duplex: preset.duplex,
      sheets,
      sourcePages: valid.length,
      booklet,
    };
  } finally {
    try {
      await pdf.destroy();
    } catch {
      /* تجاهل */
    }
  }
}

export function paperDimensionsMm(paper: PaperSize, orientation: "portrait" | "landscape"): [number, number] {
  const [w, h] = PAPER_MM[paper];
  return orientation === "portrait" ? [w, h] : [h, w];
}
