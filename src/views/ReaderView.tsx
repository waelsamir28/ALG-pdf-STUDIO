import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Images,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PickedFile } from "@/types";
import type { ToolProps } from "@/components/ui";
import {
  Button,
  Dropzone,
  IconButton,
  PdfThumb,
  ProgressBar,
  Spinner,
  cx,
} from "@/components/ui";
import { errorMessage, formatBytes, pickFiles, readDroppedFiles } from "@/lib/platform";
import { openPdfDocument, type PdfDoc } from "@/lib/pdf";

interface ReaderViewProps {
  file: PickedFile | null;
  onFile: (file: PickedFile) => void;
  onPrint: () => void;
  notify: ToolProps["notify"];
}

const FEATURES = [
  { icon: <BookOpen size={15} />, title: "عرض فوري", desc: "تنقّل سلس بين الصفحات" },
  { icon: <Images size={15} />, title: "شريط مصغّرات", desc: "تحميل كسول للملفات الكبيرة" },
  { icon: <Printer size={15} />, title: "طباعة احترافية", desc: "بوكليت · وجهين · 2 في صفحة" },
];

export default function ReaderView({ file, onFile, onPrint, notify }: ReaderViewProps) {
  const [pdf, setPdf] = useState<PdfDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [loadNonce, setLoadNonce] = useState(0);

  const [pageNum, setPageNum] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [fitScale, setFitScale] = useState(1);
  const [stageWidth, setStageWidth] = useState(0);
  const [showThumbs, setShowThumbs] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [opening, setOpening] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const dragDepth = useRef(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  /* تحميل المستند */
  useEffect(() => {
    let cancelled = false;
    let localDoc: PdfDoc | null = null;
    setPdf(null);
    setLoadError("");
    setLoadProgress(0);
    setPageCount(0);
    setPageNum(1);
    setZoom("fit");
    if (!file) {
      setLoading(false);
      return;
    }

    setLoading(true);
    (async () => {
      try {
        localDoc = await openPdfDocument(file.bytes, {
          onProgress: (p) => {
            if (!cancelled) setLoadProgress(p);
          },
        });
        if (cancelled) {
          await localDoc.destroy().catch(() => undefined);
          return;
        }
        setPdf(localDoc);
        setPageCount(localDoc.numPages);
        setPageNum(1);
      } catch (err) {
        if (!cancelled) {
          setLoadError(errorMessage(err, "تعذّر فتح الملف. قد يكون محمياً بكلمة مرور أو تالفاً."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (localDoc) {
        localDoc.destroy().catch(() => undefined);
      }
    };
  }, [file, loadNonce]);

  /* قياس مساحة العرض لملء العرض */
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width || 0;
      setStageWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [pdf, showThumbs]);

  /* رسم الصفحة الحالية */
  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;

    (async () => {
      try {
        setRendering(true);
        const page = await pdf.getPage(pageNum);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const fit = Math.max(0.18, (Math.max(280, stageWidth || 900) - 56) / base.width);
        if (zoom === "fit") setFitScale(fit);
        const scale = zoom === "fit" ? fit : zoom;
        const view = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: scale * dpr });
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        canvas.style.width = `${Math.floor(view.width)}px`;
        canvas.style.height = `${Math.floor(view.height)}px`;
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const renderTask = page.render({
          canvasContext: ctx,
          viewport: renderViewport,
          background: "#ffffff",
        });
        task = renderTask;
        await renderTask.promise;
      } catch (err) {
        const name = (err as { name?: string } | null)?.name;
        if (!cancelled && name !== "RenderingCancelledException") {
          notify(errorMessage(err, "تعذّر عرض الصفحة الحالية."), "error");
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        /* تجاهل */
      }
    };
  }, [pdf, pageNum, zoom, stageWidth, notify]);

  const effectiveScale = zoom === "fit" ? fitScale : zoom;
  const percent = Math.max(10, Math.round(effectiveScale * 100));

  const goTo = (n: number) => {
    if (!pageCount) return;
    setPageNum(Math.min(pageCount, Math.max(1, Math.round(n))));
  };

  const zoomBy = (delta: number) => {
    if (!pdf) return;
    const next = Math.min(4, Math.max(0.25, effectiveScale + delta));
    setZoom(next);
  };

  const openAnother = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const files = await pickFiles({ kind: "pdf", multiple: false });
      const next = files[0];
      if (!next) return;
      if (!/\.pdf$/i.test(next.name)) {
        notify("اختر ملف PDF صالحاً.", "error");
        return;
      }
      onFile(next);
    } finally {
      setOpening(false);
    }
  };

  const onDropFiles = async (files: PickedFile[]) => {
    const next = files.find((f) => /\.pdf$/i.test(f.name));
    if (next) onFile(next);
    else notify("الملفات المسموحة هنا هي ملفات PDF فقط.", "error");
  };

  const showEmpty = !file;

  return (
    <main
      className={cx(
        "relative flex min-h-0 flex-1 flex-col overflow-hidden transition-shadow",
        dropActive && "shadow-[inset_0_0_0_3px_rgba(230,173,85,.55)]"
      )}
      onDragEnter={(e) => {
        e.preventDefault();
        dragDepth.current += 1;
        setDropActive(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => {
        e.preventDefault();
        dragDepth.current -= 1;
        if (dragDepth.current <= 0) {
          dragDepth.current = 0;
          setDropActive(false);
        }
      }}
      onDrop={async (e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDropActive(false);
        const files = await readDroppedFiles(e.dataTransfer.files);
        await onDropFiles(files);
      }}
    >
      {showEmpty ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto flex w-full max-w-4xl flex-col justify-center py-2 sm:py-6">
            <div className="anim-fade-up panel overflow-hidden">
              <div className="relative overflow-hidden bg-[linear-gradient(120deg,#0a1322_0%,#0f1c30_50%,#172b45_100%)] px-5 py-6 text-white sm:px-8 sm:py-7">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-60"
                  style={{
                    backgroundImage:
                      "radial-gradient(520px 200px at 88% 0%, rgba(14,165,233,.28), transparent 65%), radial-gradient(420px 180px at 4% 100%, rgba(230,173,85,.16), transparent 65%)",
                  }}
                />
                <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ad55]/25 bg-[#e6ad55]/10 px-3 py-1 text-[10px] font-extrabold text-[#f3c77e]">
                      <BookOpen size={12} />
                      القارئ والطباعة
                    </span>
                    <h1 className="mt-3 text-balance text-[24px] font-black leading-tight sm:text-[30px]">
                      قارئ PDF فائق السرعة
                    </h1>
                    <p className="mt-2 max-w-xl text-[12px] leading-7 text-slate-300/85">
                      افتح ملفاتك بسرعة، تنقّل بين الصفحات بدقة، واطبعها بإعدادات احترافية جاهزة — كل ذلك محلياً وبخصوصية كاملة.
                    </p>
                  </div>
                  <div className="relative hidden h-[120px] w-[150px] shrink-0 sm:block" aria-hidden="true">
                    <div className="absolute right-0 top-2 h-[112px] w-[82px] rotate-6 rounded-xl border border-white/15 bg-white/[0.08] backdrop-blur" />
                    <div className="absolute right-8 top-4 h-[112px] w-[82px] -rotate-6 rounded-xl border border-white/20 bg-white px-3 py-3 shadow-2xl">
                      <div className="h-1.5 w-10 rounded-full bg-slate-800" />
                      <div className="mt-3 space-y-1.5">
                        <div className="h-1 w-full rounded-full bg-slate-200" />
                        <div className="h-1 w-4/5 rounded-full bg-slate-200" />
                        <div className="h-1 w-3/5 rounded-full bg-slate-200" />
                      </div>
                      <div className="mt-3 h-10 rounded-md bg-slate-100" />
                    </div>
                    <span className="absolute bottom-0 right-1 rounded-lg bg-[#e6ad55] px-2.5 py-1 text-[10px] font-black text-[#111a2b] shadow-lg">
                      PDF
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-6">
                <Dropzone
                  kind="pdf"
                  multiple={false}
                  onFiles={(files) => {
                    if (files[0]) onFile(files[0]);
                  }}
                  title="اسحب ملف PDF إلى هنا لبدء القراءة"
                  hint="أو اضغط لاختيار ملف من جهازك. يدعم البرنامج الملفات الكبيرة (أكثر من 100 صفحة) بسلاسة."
                  icon={<FileText size={24} />}
                />
                <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                  {FEATURES.map((feature) => (
                    <div
                      key={feature.title}
                      className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface2/60 px-3 py-2.5"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface text-cyan-600 shadow-sm ring-1 ring-line dark:text-cyan-300">
                        {feature.icon}
                      </span>
                      <span>
                        <span className="block text-[11px] font-extrabold text-ink">{feature.title}</span>
                        <span className="mt-0.5 block text-[9.5px] leading-5 text-muted">{feature.desc}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-3 text-center text-[10px] text-faint">
              <ShieldCheck size={12} className="ml-1 inline-block align-[-2px]" />
              الملفات تُقرأ وتُطبع من جهازك مباشرة ولا تُرفع إلى أي خادم.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* شريط أدوات القارئ */}
          <div className="shrink-0 px-3 pt-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 shadow-[0_12px_34px_-28px_rgba(2,8,23,.65)]">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/15 dark:text-rose-300">
                  <FileText size={17} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-extrabold text-ink" title={file?.name}>
                    {file?.name}
                  </p>
                  <p className="mt-0.5 text-[9.5px] font-semibold text-muted">
                    {file ? formatBytes(file.size) : ""}
                    {pageCount ? ` · ${pageCount} صفحة` : loading ? " · جارٍ الفتح…" : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <div className="flex items-center gap-0.5 rounded-xl border border-line bg-surface2/70 p-1">
                  <IconButton label="الصفحة السابقة" onClick={() => goTo(pageNum - 1)} disabled={!pdf || pageNum <= 1}>
                    <ChevronRight size={17} />
                  </IconButton>
                  <input
                    type="number"
                    aria-label="رقم الصفحة الحالية"
                    min={1}
                    max={Math.max(1, pageCount)}
                    value={pageNum}
                    disabled={!pdf}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => goTo(Number(e.target.value))}
                    className="ltr h-8 w-11 rounded-lg border border-transparent bg-transparent text-center text-[11px] font-extrabold text-ink outline-none transition-colors focus:border-cyan-400/60 focus:bg-surface disabled:opacity-50"
                  />
                  <span className="px-1 text-[9.5px] font-bold text-muted">/ {pageCount || "—"}</span>
                  <IconButton
                    label="الصفحة التالية"
                    onClick={() => goTo(pageNum + 1)}
                    disabled={!pdf || pageNum >= pageCount}
                  >
                    <ChevronLeft size={17} />
                  </IconButton>
                </div>

                <div className="flex items-center gap-0.5 rounded-xl border border-line bg-surface2/70 p-1">
                  <IconButton label="تصغير" onClick={() => zoomBy(-0.15)} disabled={!pdf}>
                    <ZoomOut size={15} />
                  </IconButton>
                  <button
                    type="button"
                    title="ملء العرض"
                    onClick={() => setZoom("fit")}
                    disabled={!pdf}
                    className="ltr min-w-[50px] rounded-md px-1 text-center text-[10px] font-extrabold text-ink transition-colors hover:bg-surface disabled:opacity-50"
                  >
                    {pdf ? `${percent}%` : "—"}
                  </button>
                  <IconButton label="تكبير" onClick={() => zoomBy(0.15)} disabled={!pdf}>
                    <ZoomIn size={16} />
                  </IconButton>
                </div>

                <IconButton
                  label={showThumbs ? "إخفاء المصغّرات" : "إظهار المصغّرات"}
                  onClick={() => setShowThumbs((v) => !v)}
                  disabled={!pdf}
                  className="border border-line bg-surface2/70"
                >
                  {showThumbs ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
                </IconButton>

                <button
                  type="button"
                  onClick={() => void openAnother()}
                  disabled={opening || loading}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-[10.5px] font-extrabold text-muted transition-colors hover:border-[#e6ad55]/45 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:opacity-50"
                >
                  {opening ? <Spinner className="h-3.5 w-3.5" /> : <FolderOpen size={14} />}
                  <span className="hidden sm:inline">فتح ملف</span>
                </button>

                <Button
                  variant="gold"
                  size="sm"
                  icon={<Printer size={14} />}
                  onClick={onPrint}
                  disabled={!pdf}
                  className="!h-9 !rounded-xl !px-3.5"
                >
                  طباعة
                </Button>
              </div>
            </div>
          </div>

          {/* منطقة العرض */}
          <div className="flex min-h-0 flex-1 gap-3 overflow-hidden p-3 sm:px-5 sm:pb-4">
            {showThumbs ? (
              <aside className="hidden w-[168px] shrink-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:flex">
                <div className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2.5">
                  <span className="text-[10.5px] font-extrabold text-ink">الصفحات</span>
                  <span className="chip chip-muted !px-2 !text-[9px]">{pageCount || "—"}</span>
                </div>
                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
                  {pdf && pageCount > 0 ? (
                    Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => goTo(n)}
                        aria-label={`الانتقال إلى الصفحة ${n}`}
                        aria-current={pageNum === n ? "true" : undefined}
                        className={cx(
                          "block w-full rounded-xl border p-1.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50",
                          pageNum === n
                            ? "border-[#e6ad55]/75 bg-[#e6ad55]/10 shadow-[0_8px_20px_-14px_rgba(230,173,85,.8)]"
                            : "border-transparent hover:border-line hover:bg-surface2"
                        )}
                      >
                        <PdfThumb pdf={pdf} pageNumber={n} width={120} className="border border-line shadow-sm" />
                        <span
                          className={cx(
                            "mt-1.5 block text-center text-[9.5px] font-extrabold",
                            pageNum === n ? "text-[#a4712a] dark:text-[#f6d38f]" : "text-muted"
                          )}
                        >
                          {n}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="space-y-2">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="aspect-[210/297] w-full animate-pulse rounded-lg bg-surface2" />
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            ) : null}

            <div
              ref={stageRef}
              className="reader-stage relative min-h-0 min-w-0 flex-1 overflow-auto rounded-2xl border border-line"
            >
              <div className="flex min-h-full w-max min-w-full items-start justify-center p-5 sm:p-7">
                <div className="relative">
                  <canvas
                    ref={canvasRef}
                    aria-label={`صفحة ${pageNum} من ${pageCount}`}
                    className="block rounded-[2px] bg-white shadow-[0_30px_75px_-24px_rgba(0,0,0,.7)]"
                  />
                  {rendering && !loading ? (
                    <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-[2px] bg-white/25 backdrop-blur-[1px]">
                      <Spinner className="h-7 w-7 text-cyan-600" />
                    </div>
                  ) : null}
                </div>
              </div>

              {loading ? (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-surface/80 backdrop-blur-sm">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-700 text-white shadow-lg shadow-cyan-900/20">
                    <Spinner className="h-6 w-6" />
                  </div>
                  <p className="text-[12px] font-extrabold text-ink">جارٍ تجهيز الملف للقراءة…</p>
                  <div className="w-48">
                    <ProgressBar value={loadProgress || 18} />
                  </div>
                </div>
              ) : null}

              {loadError && !loading ? (
                <div className="absolute inset-0 z-10 grid place-items-center bg-surface/92 p-5 backdrop-blur-sm">
                  <div className="max-w-sm text-center">
                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20 dark:text-rose-300">
                      <AlertTriangle size={25} />
                    </div>
                    <h2 className="mt-3 text-[15px] font-black text-ink">تعذّر فتح الملف</h2>
                    <p className="mt-1.5 text-[11.5px] leading-6 text-muted">{loadError}</p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button variant="gold" size="sm" onClick={() => setLoadNonce((n) => n + 1)}>
                        إعادة المحاولة
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => void openAnother()} disabled={opening}>
                        اختيار ملف آخر
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
