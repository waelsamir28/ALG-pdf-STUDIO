import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  FileImage,
  FileText,
  ImagePlus,
  Images,
  Trash2,
} from "lucide-react";
import type { PageOrientation, PaperSize, PickedFile, ToolProps } from "@/types";
import {
  Button,
  Dropzone,
  IconButton,
  ProgressBar,
  Spinner,
  ToolShell,
  cx,
} from "@/components/ui";
import {
  errorMessage,
  formatBytes,
  pickFiles,
  saveArchive,
  saveSingleArtifact,
} from "@/lib/platform";
import {
  getPdfPageCount,
  imagesToPdf,
  parsePageList,
  prepareOverlayFonts,
} from "@/lib/pdfops";
import { openPdfDocument, renderPdfPageToBlob } from "@/lib/pdf";

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function PdfFileBar({
  file,
  pageCount,
  busy,
  onChange,
  onRemove,
}: {
  file: PickedFile;
  pageCount: number;
  busy: boolean;
  onChange: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="panel-soft flex flex-wrap items-center gap-3 px-3.5 py-3.5">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20 dark:text-rose-300">
        <FileText size={21} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-extrabold text-ink" title={file.name}>
          {file.name}
        </p>
        <p className="mt-0.5 text-[10px] font-semibold text-muted">
          {pageCount} صفحة · {formatBytes(file.size)}
        </p>
      </div>
      <Button variant="secondary" size="sm" onClick={onChange} disabled={busy}>
        تغيير الملف
      </Button>
      <IconButton
        label="إزالة الملف"
        onClick={onRemove}
        disabled={busy}
        className="hover:!bg-rose-500/10 hover:!text-rose-500"
      >
        <Trash2 size={16} />
      </IconButton>
    </div>
  );
}

/* ============================ الصور إلى PDF ============================ */

interface ImageItem extends PickedFile {
  id: string;
  mime: string;
  url: string;
}

export function ImagesToPdfTool({ notify, onBack, onResult }: ToolProps) {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [paper, setPaper] = useState<PaperSize>("A4");
  const [orientation, setOrientation] = useState<PageOrientation>("auto");
  const [margin, setMargin] = useState("0");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const urlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    };
  }, []);

  const revoke = (url: string) => {
    URL.revokeObjectURL(url);
    urlsRef.current.delete(url);
  };

  const clearAll = () => {
    setItems((prev) => {
      prev.forEach((item) => revoke(item.url));
      return [];
    });
  };

  const addFiles = (files: PickedFile[]) => {
    if (!files.length) return;
    setAdding(true);
    const next: ImageItem[] = [];
    for (const file of files) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!["jpg", "jpeg", "png"].includes(ext)) {
        notify(`تم تجاهل «${file.name}»: الصيغ المدعومة هي JPG وPNG فقط.`, "error");
        continue;
      }
      const mime = ext === "png" ? "image/png" : "image/jpeg";
      let url = "";
      try {
        url = URL.createObjectURL(new Blob([file.bytes as unknown as BlobPart], { type: mime }));
      } catch {
        notify(`تعذّر قراءة الصورة «${file.name}».`, "error");
        continue;
      }
      urlsRef.current.add(url);
      next.push({ ...file, id: uid(), mime, url });
    }
    if (next.length) setItems((prev) => [...prev, ...next]);
    setAdding(false);
  };

  const remove = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) revoke(target.url);
      return prev.filter((item) => item.id !== id);
    });
  };

  const move = (index: number, delta: number) => {
    setItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  };

  const run = async () => {
    if (busy || !items.length) return;
    setBusy(true);
    try {
      const marginNum = Math.max(0, Math.min(40, Number(margin) || 0));
      const bytes = await imagesToPdf(
        items.map((item) => ({ name: item.name, bytes: item.bytes })),
        { paper, orientation, marginMm: marginNum }
      );
      const pageTotal = items.length;
      const saved = await saveSingleArtifact(bytes, "pdf");
      clearAll();
      onResult({
        title: "تم إنشاء ملف PDF من الصور",
        note: `تم تحويل ${pageTotal} صورة إلى مستند PDF بمقاس ${paper}، وتم حفظه تلقائياً.`,
        outputs: [saved],
        openable: { name: saved.name, bytes, size: bytes.byteLength },
      });
    } catch (err) {
      notify(errorMessage(err, "تعذّر إنشاء ملف PDF من الصور."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="تحويل الصور إلى PDF"
      subtitle="حوّل صور JPG وPNG إلى مستند PDF أنيق. رتّب الصور، اختر المقاس والهوامش، وسنتولى الباقي."
      icon={<ImagePlus size={26} />}
      accent="from-violet-500 to-fuchsia-600"
      onBack={onBack}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="panel min-w-0 p-4 sm:p-5">
          <Dropzone
            kind="images"
            multiple
            compact={items.length > 0}
            onFiles={addFiles}
            disabled={busy || adding}
            title={items.length ? "أضف المزيد من الصور" : "اسحب صور JPG أو PNG إلى هنا"}
            hint={
              items.length
                ? "أضف صوراً أخرى، ثم اسحبها لإعادة الترتيب. كل صورة تصبح صفحة مستقلة."
                : "يمكنك اختيار عدة صور مرة واحدة، أو إفلاتها مباشرة من سطح المكتب."
            }
            icon={<Images size={items.length ? 18 : 24} />}
          />

          {items.length ? (
            <>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-black text-ink">الصور المضافة ({items.length})</h2>
                  <p className="mt-0.5 text-[10.5px] leading-5 text-muted">
                    اسحب الصورة لتغيير ترتيبها، أو استخدم الأسهم. كل صورة ستُطبع في صفحة مستقلة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearAll}
                  disabled={busy}
                  className="rounded-lg px-2 py-1 text-[10.5px] font-extrabold text-rose-600 transition-colors hover:bg-rose-500/10 disabled:opacity-40 dark:text-rose-300"
                >
                  مسح الكل
                </button>
              </div>

              <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item, index) => (
                  <li
                    key={item.id}
                    draggable={!busy}
                    onDragStart={(e) => {
                      setDragIndex(index);
                      if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", String(index));
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                      if (overIndex !== index) setOverIndex(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = dragIndex;
                      if (from !== null) reorder(from, index);
                      setDragIndex(null);
                      setOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setOverIndex(null);
                    }}
                    className={cx(
                      "group overflow-hidden rounded-2xl border bg-surface2/65 transition-all duration-200",
                      dragIndex === index ? "border-dashed border-faint opacity-55" : "border-line",
                      overIndex === index && dragIndex !== null && dragIndex !== index
                        ? "border-violet-400/70 ring-2 ring-violet-400/20"
                        : "hover:border-violet-400/45"
                    )}
                  >
                    <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[linear-gradient(45deg,#e9eef6_25%,transparent 25%),linear-gradient(-45deg,#e9eef6_25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e9eef6 75%),linear-gradient(-45deg,transparent 75%,#e9eef6 75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px]">
                      <img
                        src={item.url}
                        alt={item.name}
                        className="max-h-full max-w-full object-contain"
                        draggable={false}
                      />
                      <span className="absolute right-2 top-2 rounded-lg bg-[#0f172a]/80 px-2 py-0.5 text-[9.5px] font-black text-white backdrop-blur">
                        {index + 1}
                      </span>
                      <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-lg border border-white/40 bg-white/90 p-1 opacity-100 shadow-sm backdrop-blur lg:opacity-0 lg:transition-opacity lg:group-hover:opacity-100">
                        <IconButton
                          label="تقديم الصورة"
                          onClick={() => move(index, -1)}
                          disabled={busy || index === 0}
                          className="!h-7 !w-7 !bg-white !text-slate-600 hover:!bg-slate-100 hover:!text-slate-900"
                        >
                          <ArrowUp size={13} />
                        </IconButton>
                        <IconButton
                          label="تأخير الصورة"
                          onClick={() => move(index, 1)}
                          disabled={busy || index === items.length - 1}
                          className="!h-7 !w-7 !bg-white !text-slate-600 hover:!bg-slate-100 hover:!text-slate-900"
                        >
                          <ArrowDown size={13} />
                        </IconButton>
                        <IconButton
                          label="حذف الصورة"
                          onClick={() => remove(item.id)}
                          disabled={busy}
                          className="!h-7 !w-7 !bg-white !text-rose-500 hover:!bg-rose-50 hover:!text-rose-600"
                        >
                          <Trash2 size={13} />
                        </IconButton>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[10.5px] font-extrabold text-ink" title={item.name}>
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-[9px] font-semibold text-muted">{formatBytes(item.size)}</p>
                      </div>
                      <span className="chip chip-muted !px-2 !text-[9px]">صفحة {index + 1}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              {[
                { title: "أضف صورك", desc: "JPG أو PNG، ويمكنك اختيار عدة صور." },
                { title: "رتّبها كيف تشاء", desc: "اسحب الصور لتغيير ترتيب الصفحات." },
                { title: "اختر المقاس", desc: "A4 أو A3 أو A5 مع هوامش مرنة." },
              ].map((step, i) => (
                <div key={step.title} className="rounded-2xl border border-line bg-surface2/55 px-3.5 py-3">
                  <span className="grid h-6 w-6 place-items-center rounded-lg bg-violet-500/15 text-[10px] font-black text-violet-700 dark:text-violet-200">
                    {i + 1}
                  </span>
                  <p className="mt-2 text-[11px] font-extrabold text-ink">{step.title}</p>
                  <p className="mt-0.5 text-[10px] leading-5 text-muted">{step.desc}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="min-w-0 lg:sticky lg:top-4">
          <section className="panel p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-md shadow-violet-900/20">
                <ImagePlus size={17} />
              </span>
              <div>
                <h2 className="text-[14px] font-black text-ink">إعدادات الإخراج</h2>
                <p className="text-[10px] font-semibold text-muted">ستُطبّق على جميع الصور</p>
              </div>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="img-paper" className="field-label">
                  مقاس الصفحة
                </label>
                <select
                  id="img-paper"
                  className="field"
                  value={paper}
                  onChange={(e) => setPaper(e.target.value as PaperSize)}
                  disabled={busy}
                >
                  <option value="A4">A4 — 210 × 297 مم</option>
                  <option value="A3">A3 — 297 × 420 مم</option>
                  <option value="A5">A5 — 148 × 210 مم</option>
                  <option value="Letter">Letter — 8.5 × 11 إنش</option>
                </select>
              </div>
              <div>
                <label htmlFor="img-orientation" className="field-label">
                  اتجاه الصفحة
                </label>
                <select
                  id="img-orientation"
                  className="field"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                  disabled={busy}
                >
                  <option value="auto">تلقائي حسب الصورة</option>
                  <option value="portrait">طولي (Portrait)</option>
                  <option value="landscape">عرضي (Landscape)</option>
                </select>
              </div>
              <div>
                <label htmlFor="img-margin" className="field-label">
                  الهوامش (مم)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="img-margin"
                    dir="ltr"
                    type="number"
                    min={0}
                    max={40}
                    step={1}
                    className="field ltr !w-24 text-center"
                    value={margin}
                    onChange={(e) => setMargin(e.target.value)}
                    disabled={busy}
                  />
                  <div className="flex flex-1 gap-1.5">
                    {[0, 5, 10, 15].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMargin(String(m))}
                        disabled={busy}
                        className={cx(
                          "h-9 flex-1 rounded-xl border text-[10px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50",
                          margin === String(m)
                            ? "border-violet-400/70 bg-violet-500/10 text-ink"
                            : "border-line bg-surface text-muted hover:text-ink"
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] leading-5 text-muted">0 = بدون هوامش (تملأ الصورة الورقة بالكامل مع الحفاظ على نسبها).</p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[9.5px] font-bold text-muted">عدد الصور</dt>
                <dd className="mt-0.5 text-[15px] font-black text-ink">{items.length}</dd>
              </div>
              <div className="rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[9.5px] font-bold text-muted">صفحات PDF</dt>
                <dd className="mt-0.5 text-[15px] font-black text-ink">{items.length}</dd>
              </div>
            </dl>

            <Button
              variant="gold"
              size="lg"
              icon={busy ? <Spinner className="h-4 w-4" /> : <ImagePlus size={18} />}
              onClick={() => void run()}
              disabled={busy || !items.length}
              className="mt-4 w-full"
            >
              {busy ? "جارٍ إنشاء ملف PDF…" : "إنشاء ملف PDF وحفظه"}
            </Button>
            {!items.length ? (
              <p className="mt-2 text-center text-[10px] font-semibold text-muted">أضف صورة واحدة على الأقل للبدء.</p>
            ) : null}
          </section>
        </aside>
      </div>
    </ToolShell>
  );
}

/* ============================ PDF إلى صور ============================ */

type ImageFormat = "png" | "jpg";
type Dpi = 72 | 150 | 300;

const FORMATS: Array<{ value: ImageFormat; label: string; hint: string }> = [
  { value: "png", label: "PNG", hint: "أعلى جودة للنصوص" },
  { value: "jpg", label: "JPG", hint: "حجم أصغر" },
];

const DPIS: Array<{ value: Dpi; label: string; hint: string }> = [
  { value: 72, label: "سريع", hint: "72 DPI" },
  { value: 150, label: "متوازن", hint: "150 DPI" },
  { value: 300, label: "عالي", hint: "300 DPI" },
];

export function PdfToImagesTool({ notify, onBack, onResult }: ToolProps) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [format, setFormat] = useState<ImageFormat>("png");
  const [dpi, setDpi] = useState<Dpi>(150);
  const [pagesMode, setPagesMode] = useState<"all" | "custom">("all");
  const [rangeText, setRangeText] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const useFile = async (candidate: PickedFile | undefined) => {
    if (!candidate) return;
    if (!/\.pdf$/i.test(candidate.name)) {
      notify("اختر ملف PDF صالحاً.", "error");
      return;
    }
    setChecking(true);
    try {
      const count = await getPdfPageCount(candidate.bytes);
      if (count < 1) throw new Error("الملف لا يحتوي على صفحات.");
      setFile(candidate);
      setPageCount(count);
      setPagesMode("all");
      setRangeText("");
    } catch (err) {
      notify(errorMessage(err, "تعذّر قراءة الملف. تأكد من أنه PDF سليم وغير محمي."), "error");
    } finally {
      setChecking(false);
    }
  };

  const changeFile = async () => {
    setChecking(true);
    try {
      const files = await pickFiles({ kind: "pdf", multiple: false });
      await useFile(files[0]);
    } finally {
      setChecking(false);
    }
  };

  const selection = useMemo(() => {
    if (!file || !pageCount) return { pages: [] as number[], error: "" };
    if (pagesMode === "all") return { pages: Array.from({ length: pageCount }, (_, i) => i + 1), error: "" };
    if (!rangeText.trim()) return { pages: [] as number[], error: "" };
    try {
      return { pages: parsePageList(rangeText, pageCount).map((i) => i + 1), error: "" };
    } catch (err) {
      return { pages: [] as number[], error: errorMessage(err) };
    }
  }, [file, pageCount, pagesMode, rangeText]);

  const run = async () => {
    if (busy || !file || !selection.pages.length) return;
    setBusy(true);
    setProgress({ done: 0, total: selection.pages.length });
    let pdfDoc: Awaited<ReturnType<typeof openPdfDocument>> | null = null;
    try {
      // نضمن تحميل خطوط الطبقة العلوية مسبقاً حتى لا يتأخر أول رسم
      await prepareOverlayFonts();
      pdfDoc = await openPdfDocument(file.bytes);
      const mime = format === "png" ? "image/png" : "image/jpeg";
      const results: Uint8Array[] = [];
      for (let i = 0; i < selection.pages.length; i++) {
        const pageNum = selection.pages[i];
        if (pageNum > pdfDoc.numPages) {
          throw new Error(`الصفحة ${pageNum} خارج نطاق الملف (عدد الصفحات: ${pdfDoc.numPages}).`);
        }
        const blob = await renderPdfPageToBlob(pdfDoc, pageNum, dpi, mime);
        results.push(new Uint8Array(await blob.arrayBuffer()));
        setProgress({ done: i + 1, total: selection.pages.length });
      }

      const countBefore = pageCount;
      if (results.length === 1) {
        const saved = await saveSingleArtifact(results[0], format);
        setFile(null);
        setPageCount(0);
        setProgress(null);
        onResult({
          title: "تم تصدير الصورة بنجاح",
          note: `تم تحويل الصفحة ${selection.pages[0]} من أصل ${countBefore} صفحة إلى صورة ${format.toUpperCase()} بدقة ${dpi} DPI.`,
          outputs: [saved],
        });
        return;
      }

      const archive = await saveArchive(results.map((bytes) => ({ bytes })), format);
      setFile(null);
      setPageCount(0);
      setProgress(null);
      onResult({
        title: `تم تصدير ${results.length} صورة بنجاح`,
        note: `تم حفظ ${results.length} صورة ${format.toUpperCase()} بدقة ${dpi} DPI داخل الأرشيف ${archive.artifact.name}.`,
        outputs: [archive.artifact],
      });
    } catch (err) {
      notify(errorMessage(err, "تعذّر تصدير الصفحات كصور."), "error");
    } finally {
      if (pdfDoc) {
        await pdfDoc.destroy().catch(() => undefined);
      }
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <ToolShell
      title="تصدير الصفحات كصور"
      subtitle="حوّل أي صفحة من ملف PDF إلى صورة عالية الدقة PNG أو JPG، لاستخدامها في العروض أو الطباعة أو المشاركة."
      icon={<FileImage size={26} />}
      accent="from-rose-500 to-pink-600"
      onBack={onBack}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <section className="panel p-4 sm:p-5">
            {file ? (
              <PdfFileBar
                file={file}
                pageCount={pageCount}
                busy={busy || checking}
                onChange={() => void changeFile()}
                onRemove={() => {
                  setFile(null);
                  setPageCount(0);
                }}
              />
            ) : (
              <Dropzone
                kind="pdf"
                onFiles={(files) => void useFile(files[0])}
                disabled={busy || checking}
                title="اسحب ملف PDF هنا لتصدير صفحاته كصور"
                hint="ملف واحد فقط. اختر بعدها الصيغة والدقة والصفحات المطلوبة."
                icon={<FileText size={24} />}
              />
            )}
            {checking && !file ? (
              <p className="mt-3 flex items-center gap-2 text-[11px] font-bold text-muted">
                <Spinner className="h-3.5 w-3.5 text-cyan-500" />
                جارٍ قراءة الملف…
              </p>
            ) : null}
          </section>

          {file ? (
            <section className="panel p-4 sm:p-5">
              <h2 className="text-[14px] font-black text-ink">إعدادات التصدير</h2>
              <p className="mt-0.5 text-[10.5px] leading-5 text-muted">اختر صيغة الصورة وجودتها، ثم حدّد الصفحات التي تريد تصديرها.</p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="field-label">صيغة الصورة</span>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="صيغة الصورة">
                    {FORMATS.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        aria-pressed={format === f.value}
                        onClick={() => setFormat(f.value)}
                        disabled={busy}
                        className={cx(
                          "rounded-2xl border px-3 py-2.5 text-right transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50",
                          format === f.value
                            ? "border-rose-400/70 bg-rose-500/[0.08] shadow-[0_14px_30px_-24px_rgba(244,63,94,.8)]"
                            : "border-line bg-surface2/55 hover:border-rose-400/40"
                        )}
                      >
                        <span className="block text-[12px] font-black text-ink">{f.label}</span>
                        <span className="mt-0.5 block text-[9.5px] font-semibold text-muted">{f.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="field-label">دقة التصدير</span>
                  <div className="grid grid-cols-3 gap-2" role="group" aria-label="دقة التصدير">
                    {DPIS.map((d) => (
                      <button
                        key={d.value}
                        type="button"
                        aria-pressed={dpi === d.value}
                        onClick={() => setDpi(d.value)}
                        disabled={busy}
                        className={cx(
                          "rounded-2xl border px-2 py-2.5 text-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50",
                          dpi === d.value
                            ? "border-rose-400/70 bg-rose-500/[0.08]"
                            : "border-line bg-surface2/55 hover:border-rose-400/40"
                        )}
                      >
                        <span className="block text-[11px] font-black text-ink">{d.label}</span>
                        <span dir="ltr" className="mt-0.5 block text-[9px] font-bold text-muted">{d.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-line bg-surface2/55 p-3.5">
                <span className="field-label">الصفحات المطلوب تصديرها</span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "all", label: `جميع الصفحات (${pageCount})` },
                      { id: "custom", label: "نطاق مخصص" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={pagesMode === opt.id}
                      onClick={() => setPagesMode(opt.id)}
                      disabled={busy}
                      className={cx(
                        "h-9 rounded-xl border px-3.5 text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50",
                        pagesMode === opt.id
                          ? "border-rose-400/70 bg-rose-500/10 text-ink"
                          : "border-line bg-surface text-muted hover:text-ink"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {pagesMode === "custom" ? (
                  <div className="mt-3">
                    <input
                      dir="ltr"
                      className="field ltr text-left"
                      placeholder="1-3, 5, 8-10"
                      value={rangeText}
                      onChange={(e) => setRangeText(e.target.value)}
                      disabled={busy}
                      aria-label="نطاق الصفحات"
                      spellCheck={false}
                      autoComplete="off"
                    />
                    <p className="mt-1.5 text-[10px] leading-5 text-muted">
                      استخدم الفاصلة بين النطاقات والشرطة للنطاق. يدعم الأرقام العربية أيضاً.
                    </p>
                  </div>
                ) : null}
                {selection.error ? (
                  <p role="alert" className="mt-2 text-[10.5px] font-bold leading-5 text-rose-600 dark:text-rose-300">
                    {selection.error}
                  </p>
                ) : (
                  <p className="mt-2.5 text-[10.5px] font-extrabold leading-5 text-emerald-700 dark:text-emerald-300">
                    {selection.pages.length
                      ? `سيتم تصدير ${selection.pages.length} صفحة بدقة ${dpi} DPI بصيغة ${format.toUpperCase()}.`
                      : "حدّد الصفحات المطلوبة لعرض الملخص."}
                  </p>
                )}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-4">
          <section className="panel p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md shadow-rose-900/20">
                <FileImage size={17} />
              </span>
              <div>
                <h2 className="text-[14px] font-black text-ink">ملخص التصدير</h2>
                <p className="text-[10px] font-semibold text-muted">صور جاهزة للاستخدام</p>
              </div>
            </div>

            <dl className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">الملف</dt>
                <dd className="max-w-[165px] truncate text-[11px] font-black text-ink" title={file?.name}>
                  {file ? file.name : "لم يُختر بعد"}
                </dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">الصيغة</dt>
                <dd dir="ltr" className="text-[12px] font-black text-ink">{format.toUpperCase()}</dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">الدقة</dt>
                <dd dir="ltr" className="text-[12px] font-black text-ink">{dpi} DPI</dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">عدد الصور</dt>
                <dd className="text-[13px] font-black text-ink">{selection.pages.length || "—"}</dd>
              </div>
            </dl>

            {progress ? (
              <div className="mt-4 rounded-2xl border border-rose-400/25 bg-rose-500/[0.06] px-3.5 py-3">
                <div className="flex items-center justify-between text-[10.5px] font-extrabold text-ink">
                  <span>جارٍ تصدير الصور…</span>
                  <span dir="ltr" className="text-muted">{progress.done} / {progress.total}</span>
                </div>
                <ProgressBar value={(progress.done / Math.max(1, progress.total)) * 100} className="mt-2 !h-2" />
              </div>
            ) : null}

            <div className="mt-4 rounded-2xl border border-[#e6ad55]/20 bg-[#e6ad55]/[0.06] px-3.5 py-3 text-[10px] leading-5 text-muted">
              {selection.pages.length > 1
                ? "سيتم جمع الصور تلقائياً في أرشيف ZIP واحد يحمل اسماً متسلسلاً، وتُسمّى الصور داخله بأرقام متسلسلة أيضاً."
                : "ستُحفظ الصورة المفردة تلقائياً باسم متسلسل مثل ALG-PDF-STUDIO_001.png في مجلد التنزيلات."}
            </div>

            <Button
              variant="gold"
              size="lg"
              icon={busy ? <Spinner className="h-4 w-4" /> : <FileImage size={18} />}
              onClick={() => void run()}
              disabled={busy || !file || !selection.pages.length}
              className="mt-4 w-full"
            >
              {busy ? "جارٍ تصدير الصور…" : `تصدير الصور (${selection.pages.length || 0})`}
            </Button>
            {!file ? (
              <p className="mt-2 text-center text-[10px] font-semibold text-muted">اختر ملف PDF أولاً للبدء.</p>
            ) : !selection.pages.length && !selection.error ? (
              <p className="mt-2 text-center text-[10px] font-semibold text-muted">حدّد الصفحات المطلوبة.</p>
            ) : null}
          </section>
        </aside>
      </div>
    </ToolShell>
  );
}
