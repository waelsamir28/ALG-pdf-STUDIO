import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import type {
  LicenseState,
  PickedFile,
  PrintJob,
  PrintJobOptions,
  PrintPreset,
  ResultInfo,
  Theme,
  ToastTone,
  ToolId,
  ToolProps,
  View,
} from "@/types";
import {
  AppFooter,
  AppHeader,
  TitleBar,
  type HeaderPage,
} from "@/components/Shell";
import { Button, Modal, ResultSummaryBody, cx } from "@/components/ui";
import PrintDialog from "@/components/PrintDialog";
import Dashboard from "@/views/Dashboard";
import ReaderView from "@/views/ReaderView";
import ActivateView from "@/views/ActivateView";
import MergeTool from "@/tools/MergeTool";
import SplitTool from "@/tools/SplitTool";
import { ImagesToPdfTool, PdfToImagesTool } from "@/tools/ImagesTools";
import OrganizeTool from "@/tools/OrganizeTool";
import WatermarkTool from "@/tools/WatermarkTool";
import {
  canUseFullFeatures,
  getLicenseState,
  TRIAL_DAYS,
} from "@/lib/license";
import {
  errorMessage,
  extOf,
  isDesktop,
  pickFiles,
  runNativePrint,
} from "@/lib/platform";
import {
  DEFAULT_PRESETS,
  loadCustomPresets,
  paperDimensionsMm,
  saveCustomPresets,
} from "@/lib/print";

const TOOL_COMPONENTS: Record<ToolId, ComponentType<ToolProps>> = {
  merge: MergeTool,
  split: SplitTool,
  images: ImagesToPdfTool,
  toimages: PdfToImagesTool,
  organize: OrganizeTool,
  watermark: WatermarkTool,
};

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

/* --------------------- منطقة الطباعة (تُعرض عند الطباعة فقط) --------------------- */

function PrintRoot({ job }: { job: PrintJob }) {
  const [w, h] = paperDimensionsMm(job.paper, job.orientation);
  const cellPadding = job.booklet || job.pagesPerSheet > 1 ? "1.4mm" : "0";
  return (
    <div id="print-root" aria-hidden="true" dir="ltr">
      <style>{`@page { size: ${w}mm ${h}mm; margin: 0; }`}</style>
      {job.sheets.map((sheet, sheetIndex) => (
        <div
          key={sheetIndex}
          className="print-sheet"
          style={{ width: `${w}mm`, height: `${h}mm` }}
        >
          <div
            className="print-grid"
            style={{
              gridTemplateColumns: `repeat(${job.cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${job.rows}, minmax(0, 1fr))`,
            }}
          >
            {sheet.cells.map((src, cellIndex) =>
              src ? (
                <div key={cellIndex} className="print-cell" style={{ padding: cellPadding }}>
                  <img
                    src={src}
                    alt=""
                    draggable={false}
                    style={job.color ? undefined : { filter: "grayscale(1)" }}
                  />
                </div>
              ) : (
                <div key={cellIndex} className="print-cell" style={{ padding: cellPadding }} />
              )
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------- التطبيق ---------------------------------- */

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem("alg.theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  const [view, setView] = useState<View>({ name: "dashboard" });
  const [license, setLicense] = useState<LicenseState | null>(null);
  const [currentPdf, setCurrentPdf] = useState<PickedFile | null>(null);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const [presets, setPresets] = useState<PrintPreset[]>(() => [...DEFAULT_PRESETS, ...loadCustomPresets()]);
  const [printDialog, setPrintDialog] = useState<{
    open: boolean;
    seedPresetId?: string | null;
    startAdding?: boolean;
  }>({ open: false });
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);

  /* ------------------------------- الثيم والترخيص ------------------------------- */
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("alg.theme", theme);
    } catch {
      /* تجاهل */
    }
  }, [theme]);

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4300);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getLicenseState()
      .then((state) => {
        if (!cancelled) setLicense(state);
      })
      .catch(() => {
        if (cancelled) return;
        setLicense({
          status: "tampered",
          hwid: "",
          trialDays: TRIAL_DAYS,
          daysLeft: 0,
          message: "تعذّر قراءة بيانات الترخيص من الجهاز. أعد تشغيل البرنامج، أو تواصل مع الدعم الفني إذا استمرت المشكلة.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /* ----------------------------- حفظ أزرار الطباعة ----------------------------- */
  useEffect(() => {
    saveCustomPresets(presets);
  }, [presets]);

  const createPreset = useCallback((preset: PrintPreset) => {
    setPresets((prev) => [...prev, preset]);
    notify(`تم حفظ زر الطباعة «${preset.name}» في الإعدادات المحلية.`, "success");
  }, [notify]);

  const deletePreset = useCallback((id: string) => {
    setPresets((prev) => prev.filter((preset) => preset.id !== id));
    notify("تم حذف زر الطباعة المخصص.", "info");
  }, [notify]);

  /* --------------------------------- الصلاحيات --------------------------------- */
  const ensureAccess = useCallback((): boolean => {
    if (canUseFullFeatures(license)) return true;
    setView({ name: "activate" });
    notify(
      license?.status === "tampered"
        ? license.message || "أعد ضبط تاريخ الجهاز الصحيح ثم أعد تشغيل البرنامج، أو فعّل النسخة بكود التفعيل."
        : "انتهت الفترة التجريبية. فعّل النسخة الكاملة من صفحة التفعيل لمتابعة استخدام جميع الأدوات.",
      "error"
    );
    return false;
  }, [license, notify]);

  /* --------------------------------- التنقل --------------------------------- */
  const goTool = useCallback(
    (tool: ToolId) => {
      if (!ensureAccess()) return;
      setView({ name: "tool", tool });
    },
    [ensureAccess]
  );

  const openPdfFromDashboard = useCallback(async () => {
    try {
      const files = await pickFiles({ kind: "pdf", multiple: false });
      const file = files[0];
      if (!file) return;
      if (extOf(file.name) !== "pdf") {
        notify("اختر ملف PDF صالحاً.", "error");
        return;
      }
      setCurrentPdf(file);
      setView({ name: "reader" });
    } catch (err) {
      notify(errorMessage(err, "تعذّر فتح ملف PDF."), "error");
    }
  }, [notify]);

  const navigate = useCallback((page: HeaderPage) => {
    if (page === "dashboard") setView({ name: "dashboard" });
    else if (page === "reader") setView({ name: "reader" });
    else setView({ name: "activate" });
  }, []);

  const closeResult = useCallback(() => setResult(null), []);

  useEffect(() => {
    const handler = () => setResult(null);
    window.addEventListener("alg:close-result", handler);
    return () => window.removeEventListener("alg:close-result", handler);
  }, []);

  /* --------------------------------- الطباعة --------------------------------- */
  const openPrintDialog = useCallback((seedPresetId?: string | null, startAdding = false) => {
    if (!ensureAccess()) return;
    setPrintDialog({ open: true, seedPresetId: seedPresetId ?? null, startAdding });
  }, [ensureAccess]);

  const handlePrintJob = useCallback(
    async (job: PrintJob, options: PrintJobOptions): Promise<void> => {
      if (!canUseFullFeatures(license)) {
        setView({ name: "activate" });
        throw new Error("الطباعة غير متاحة في الوضع الحالي. فعّل البرنامج أو تحقق من تاريخ الجهاز أولاً.");
      }

      flushSync(() => setPrintJob(job));

      // انتظار اكتمال تحميل صور الصفحات قبل استدعاء الطباعة
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
      });
      const images = Array.from(document.querySelectorAll<HTMLImageElement>("#print-root img"));
      await Promise.all(
        images.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) {
                resolve();
                return;
              }
              const done = () => resolve();
              img.addEventListener("load", done, { once: true });
              img.addEventListener("error", done, { once: true });
              window.setTimeout(done, 8000);
            })
        )
      );
      await new Promise((resolve) => window.setTimeout(resolve, 140));

      const nativeOptions: Record<string, unknown> = {
        silent: true,
        printBackground: true,
        copies: Math.min(99, Math.max(1, options.copies)),
        duplexMode: job.duplex,
        color: job.color,
        pageSize: job.paper,
        landscape: job.orientation === "landscape",
        margins: { marginType: "none" },
      };
      if (options.deviceName) nativeOptions.deviceName = options.deviceName;

      let response: { success: boolean; error?: string };
      try {
        response = await runNativePrint(nativeOptions);
      } catch (err) {
        flushSync(() => setPrintJob(null));
        throw new Error(errorMessage(err, "تعذّر إرسال الملف إلى الطابعة."));
      }
      flushSync(() => setPrintJob(null));

      if (!response.success) {
        const detail = response.error ? `: ${response.error}` : "";
        throw new Error(
          `لم يتمكّن النظام من إرسال الملف إلى الطابعة${detail}. تحقق من أن الطابعة متصلة ومثبتة، أو اختر طابعة أخرى.`
        );
      }
      notify(
        isDesktop
          ? `تم إرسال ${job.sourcePages} صفحة إلى الطابعة${job.booklet ? " (كتيّب)" : ""}.`
          : "تم تجهيز الصفحات وإرسالها إلى نافذة الطباعة.",
        "success"
      );
    },
    [license, notify]
  );

  /* ------------------------------- عرض الصفحات ------------------------------- */
  const renderView = () => {
    switch (view.name) {
      case "dashboard":
        return (
          <Dashboard
            license={license}
            presets={presets}
            currentPdfName={currentPdf?.name || null}
            onTool={goTool}
            onOpenPdf={() => void openPdfFromDashboard()}
            onActivate={() => setView({ name: "activate" })}
            onQuickPrint={(presetId) => openPrintDialog(presetId)}
            onAddPreset={() => openPrintDialog(null, true)}
          />
        );
      case "reader":
        return (
          <ReaderView
            file={currentPdf}
            onFile={setCurrentPdf}
            onPrint={() => openPrintDialog(null)}
            notify={notify}
          />
        );
      case "activate":
        return (
          <ActivateView
            license={license}
            onActivated={(state) => setLicense(state)}
            onGoHome={() => setView({ name: "dashboard" })}
            notify={notify}
          />
        );
      case "tool": {
        const Tool = TOOL_COMPONENTS[view.tool];
        return (
          <Tool
            notify={notify}
            onBack={() => setView({ name: "dashboard" })}
            onResult={setResult}
          />
        );
      }
      default:
        return null;
    }
  };

  const toastToneStyles: Record<ToastTone, { box: string; icon: React.ReactNode }> = {
    success: {
      box: "border-emerald-400/30 bg-[#0b1b19]/95 text-emerald-100",
      icon: <CircleCheck size={16} className="text-emerald-300" />,
    },
    error: {
      box: "border-rose-400/30 bg-[#1a0e14]/95 text-rose-100",
      icon: <TriangleAlert size={16} className="text-rose-300" />,
    },
    info: {
      box: "border-cyan-400/25 bg-[#0b1524]/95 text-slate-100",
      icon: <Info size={16} className="text-cyan-300" />,
    },
  };

  return (
    <>
      <div id="app-shell" className="app-bg flex h-screen min-h-0 flex-col overflow-hidden text-ink">
        <TitleBar
          license={license}
          onWindowAction={() => notify("أزرار التحكم بالنافذة (تصغير، تكبير، إغلاق) تعمل في نسخة سطح المكتب فقط.", "info")}
        />
        <AppHeader
          view={view}
          theme={theme}
          onNavigate={navigate}
          onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        />

        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">{renderView()}</div>

        <AppFooter />

        {/* نافذة النتيجة */}
        <Modal
          open={Boolean(result)}
          onClose={closeResult}
          ariaLabel="تم إنشاء الملف"
          className="max-w-[580px]"
        >
          {result ? (
            <>
              <ResultSummaryBody result={result} />
              <div className="flex flex-wrap gap-2.5 border-t border-line px-5 py-4 sm:px-6">
                {result.openable ? (
                  <>
                    <Button
                      variant="gold"
                      size="md"
                      iconAfter={<span aria-hidden="true">←</span>}
                      onClick={() => {
                        setCurrentPdf(result.openable!);
                        setResult(null);
                        setView({ name: "reader" });
                      }}
                    >
                      فتح في القارئ
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        setCurrentPdf(result.openable!);
                        setResult(null);
                        setPrintDialog({ open: true, seedPresetId: null, startAdding: false });
                      }}
                    >
                      طباعة الآن
                    </Button>
                  </>
                ) : null}
                <Button variant={result.openable ? "ghost" : "gold"} size="md" onClick={closeResult} className={result.openable ? "mr-auto" : ""}>
                  {result.openable ? "إغلاق" : "حسناً"}
                </Button>
              </div>
            </>
          ) : null}
        </Modal>

        {/* نوافذ الطباعة والنتائج تُثبّت عبر Portal خارج #app-shell */}
        <PrintDialog
          open={printDialog.open}
          pdf={currentPdf}
          presets={presets}
          seedPresetId={printDialog.seedPresetId ?? null}
          startAdding={Boolean(printDialog.startAdding)}
          onClose={() => setPrintDialog({ open: false })}
          onCreatePreset={createPreset}
          onDeletePreset={deletePreset}
          onPrintJob={handlePrintJob}
        />
      </div>

      {/* الإشعارات */}
      <div className="no-print pointer-events-none fixed bottom-[62px] left-1/2 z-[400] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((toast) => {
          const style = toastToneStyles[toast.tone];
          return (
            <div
              key={toast.id}
              role="status"
              className={cx(
                "anim-pop pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border px-4 py-3 text-[11.5px] font-bold leading-6 shadow-[0_24px_60px_-20px_rgba(0,0,0,.8)] backdrop-blur-md",
                style.box
              )}
            >
              <span className="mt-0.5 shrink-0">{style.icon}</span>
              <span className="min-w-0 flex-1">{toast.message}</span>
              <button
                type="button"
                aria-label="إغلاق الإشعار"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="mt-0.5 shrink-0 text-white/50 transition-colors hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>

      {/* طبقة الطباعة: عنصر مباشر في body خارج #app-shell حتى يظهر وحده عند الطباعة */}
      {printJob ? createPortal(<PrintRoot job={printJob} />, document.body) : null}
    </>
  );
}
