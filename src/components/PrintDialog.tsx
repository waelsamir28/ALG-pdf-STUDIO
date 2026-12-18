import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileText,
  Info,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type {
  DuplexMode,
  PageOrientation,
  PagesPerSheet,
  PaperSize,
  PickedFile,
  PrintJob,
  PrintJobOptions,
  PrintPreset,
  PrinterInfo,
} from "@/types";
import {
  Button,
  Modal,
  PresetIcon,
  Spinner,
  Switch,
  cx,
} from "@/components/ui";
import { errorMessage, getPrinters, isDesktop } from "@/lib/platform";
import { paperLabel as paperLabelFromPrint, pagesPerSheetLabel as pagesLabelFromPrint, buildPrintJob } from "@/lib/print";
import { getPdfPageCount, parsePageList } from "@/lib/pdfops";

interface PrintDialogProps {
  open: boolean;
  pdf: PickedFile | null;
  presets: PrintPreset[];
  seedPresetId?: string | null;
  startAdding?: boolean;
  onClose: () => void;
  onCreatePreset: (preset: PrintPreset) => void;
  onDeletePreset: (id: string) => void;
  onPrintJob: (job: PrintJob, options: PrintJobOptions) => Promise<void>;
}

interface PresetDraft {
  name: string;
  pagesPerSheet: PagesPerSheet;
  paper: PaperSize;
  orientation: PageOrientation;
  duplex: DuplexMode;
  color: boolean;
}

const EMPTY_DRAFT: PresetDraft = {
  name: "",
  pagesPerSheet: 4,
  paper: "A4",
  orientation: "auto",
  duplex: "simplex",
  color: true,
};

const N_UPS: PagesPerSheet[] = [1, 2, 4, 6, 9];

const DUPLEX_LABELS: Record<DuplexMode, string> = {
  simplex: "وجه واحد",
  longEdge: "وجهين — قلب على الحافة الطويلة",
  shortEdge: "وجهين — قلب على الحافة القصيرة",
};

const isPaper = (value: string): value is PaperSize => ["A4", "A3", "A5", "Letter"].includes(value);
const isDuplex = (value: string): value is DuplexMode => ["simplex", "longEdge", "shortEdge"].includes(value);
const asNUp = (value: string): PagesPerSheet => {
  const n = Number(value);
  return (N_UPS as number[]).includes(n) ? (n as PagesPerSheet) : 1;
};

type Phase = "idle" | "building" | "printing";

export default function PrintDialog({
  open,
  pdf,
  presets,
  seedPresetId,
  startAdding,
  onClose,
  onCreatePreset,
  onDeletePreset,
  onPrintJob,
}: PrintDialogProps) {
  const [pagesPerSheet, setPagesPerSheet] = useState<PagesPerSheet>(1);
  const [paper, setPaper] = useState<PaperSize>("A4");
  const [orientation, setOrientation] = useState<PageOrientation>("auto");
  const [duplex, setDuplex] = useState<DuplexMode>("simplex");
  const [color, setColor] = useState(true);
  const [booklet, setBooklet] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const [copies, setCopies] = useState(1);
  const [pagesMode, setPagesMode] = useState<"all" | "custom">("all");
  const [rangeText, setRangeText] = useState("");

  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [deviceName, setDeviceName] = useState("");
  const [printersLoading, setPrintersLoading] = useState(false);
  const [printerNote, setPrinterNote] = useState("");

  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [pdfCountLoading, setPdfCountLoading] = useState(false);
  const [pdfCountError, setPdfCountError] = useState("");

  const [showAddForm, setShowAddForm] = useState(false);
  const [draft, setDraft] = useState<PresetDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState("");

  const [error, setError] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const printing = phase !== "idle";

  /* ----------------------- تهيئة النافذة عند فتحها ----------------------- */
  useEffect(() => {
    if (!open) return;
    setError("");
    setFormError("");
    setPhase("idle");
    setProgress(null);
    setCopies(1);
    setPagesMode("all");
    setRangeText("");
    setDeviceName("");
    setPrinterNote("");
    setPrinters([]);
    setPdfPageCount(null);
    setPdfCountError("");
    setShowAddForm(Boolean(startAdding));
    setDraft(EMPTY_DRAFT);

    const seed = seedPresetId ? presets.find((p) => p.id === seedPresetId) : null;
    if (seed) {
      setPagesPerSheet(seed.pagesPerSheet);
      setPaper(seed.paper);
      setOrientation(seed.orientation);
      setDuplex(seed.duplex);
      setColor(seed.color);
      setBooklet(seed.booklet);
      setActivePresetId(seed.id);
      if (seed.booklet) {
        setPagesPerSheet(2);
        setOrientation("landscape");
      }
    } else {
      setPagesPerSheet(1);
      setPaper("A4");
      setOrientation("auto");
      setDuplex("simplex");
      setColor(true);
      setBooklet(false);
      setActivePresetId(null);
    }
    // نقرأ القيم عند لحظة الفتح فقط؛ لا نعيد الضبط عند كل تعديل للمستخدم.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, seedPresetId, startAdding]);

  /* ----------------------------- جلب الطابعات ----------------------------- */
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPrintersLoading(true);
    setPrinterNote("");
    getPrinters()
      .then((list) => {
        if (cancelled) return;
        setPrinters(list);
        const preferred = list.find((p) => p.isDefault) || list[0];
        setDeviceName(preferred?.name || "");
        if (isDesktop && !list.length) {
          setPrinterNote("لم يتم العثور على طابعات مثبتة على النظام. يمكنك إضافة طابعة من إعدادات ويندوز ثم تحديث القائمة.");
        }
      })
      .catch(() => {
        if (!cancelled) setPrinterNote("تعذّر قراءة قائمة الطابعات من النظام. حاول مرة أخرى أو استخدم الطابعة الافتراضية.");
      })
      .finally(() => {
        if (!cancelled) setPrintersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const refreshPrinters = useCallback(async () => {
    setPrintersLoading(true);
    setPrinterNote("");
    try {
      const list = await getPrinters();
      setPrinters(list);
      const preferred = list.find((p) => p.isDefault) || list[0];
      if (preferred) setDeviceName(preferred.name);
      if (isDesktop && !list.length) {
        setPrinterNote("لم يتم العثور على طابعات مثبتة على النظام. يمكنك إضافة طابعة من إعدادات ويندوز ثم تحديث القائمة.");
      }
    } catch {
      setPrinterNote("تعذّر قراءة قائمة الطابعات من النظام. حاول مرة أخرى.");
    } finally {
      setPrintersLoading(false);
    }
  }, []);

  const printerOptions = useMemo<PrinterInfo[]>(() => {
    if (!isDesktop) {
      return [{ name: "", displayName: "طابعة النظام الافتراضية (نافذة المتصفح)", isDefault: true }];
    }
    if (printers.length) return printers;
    return [{ name: "", displayName: "الطابعة الافتراضية للنظام", isDefault: true }];
  }, [printers]);

  /* ------------------------- قراءة عدد صفحات الملف ------------------------- */
  useEffect(() => {
    if (!open) return;
    setPdfPageCount(null);
    setPdfCountError("");
    if (!pdf) return;
    let cancelled = false;
    setPdfCountLoading(true);
    getPdfPageCount(pdf.bytes)
      .then((count) => {
        if (!cancelled) setPdfPageCount(count);
      })
      .catch((err) => {
        if (!cancelled) {
          setPdfPageCount(null);
          setPdfCountError(errorMessage(err, "تعذّر قراءة عدد صفحات الملف."));
        }
      })
      .finally(() => {
        if (!cancelled) setPdfCountLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, pdf]);

  /* -------------------------- حساب الصفحات والصياغة -------------------------- */
  const allPages = useMemo(
    () => (pdfPageCount ? Array.from({ length: pdfPageCount }, (_, i) => i + 1) : []),
    [pdfPageCount]
  );

  const pageSelection = useMemo(() => {
    if (!pdfPageCount) return { pages: [] as number[], error: "" };
    if (pagesMode === "all") return { pages: allPages, error: "" };
    if (!rangeText.trim()) return { pages: [] as number[], error: "" };
    try {
      const pages = parsePageList(rangeText, pdfPageCount);
      return { pages, error: pages.length ? "" : "حدّد صفحة واحدة على الأقل." };
    } catch (err) {
      return { pages: [] as number[], error: errorMessage(err) };
    }
  }, [pdfPageCount, pagesMode, allPages, rangeText]);

  const nUpEffective = booklet ? 2 : pagesPerSheet;
  const summaryLine = `${paperLabelFromPrint(paper)} · ${pagesLabelFromPrint(nUpEffective)} · ${DUPLEX_LABELS[duplex]} · ${color ? "ملون" : "أبيض وأسود"}${booklet ? " · ترتيب بوكليت" : ""}`;

  const applyPreset = (preset: PrintPreset) => {
    setPagesPerSheet(preset.booklet ? 2 : preset.pagesPerSheet);
    setPaper(preset.paper);
    setOrientation(preset.booklet ? "landscape" : preset.orientation);
    setDuplex(preset.duplex);
    setColor(preset.color);
    setBooklet(preset.booklet);
    setActivePresetId(preset.id);
    setError("");
  };

  const manualChange = () => setActivePresetId(null);

  const toggleBooklet = (next: boolean) => {
    setBooklet(next);
    setActivePresetId(null);
    if (next) {
      setPagesPerSheet(2);
      setOrientation("landscape");
      setDuplex("shortEdge");
    } else {
      setPagesPerSheet(1);
      setOrientation("auto");
      setDuplex("simplex");
    }
  };

  const saveDraft = () => {
    const name = draft.name.trim();
    if (name.length < 2) {
      setFormError("أدخل اسماً واضحاً للزر المخصص (حرفان على الأقل).");
      return;
    }
    const preset: PrintPreset = {
      id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.slice(0, 36),
      pagesPerSheet: draft.pagesPerSheet,
      paper: draft.paper,
      orientation: draft.orientation,
      duplex: draft.duplex,
      color: draft.color,
      booklet: false,
      hint: `${paperLabelFromPrint(draft.paper)} · ${pagesLabelFromPrint(draft.pagesPerSheet)}${draft.duplex !== "simplex" ? " · وجهين" : ""}${draft.color ? "" : " · أبيض وأسود"}`,
      custom: true,
    };
    onCreatePreset(preset);
    applyPreset(preset);
    setShowAddForm(false);
    setFormError("");
    setDraft(EMPTY_DRAFT);
  };

  const deleteCustom = (preset: PrintPreset) => {
    if (!preset.custom) return;
    onDeletePreset(preset.id);
    if (activePresetId === preset.id) setActivePresetId(null);
  };

  const startAddingPreset = () => {
    setDraft({ ...EMPTY_DRAFT, name: "" });
    setFormError("");
    setShowAddForm(true);
  };

  const canPrint =
    Boolean(pdf) &&
    Boolean(pdfPageCount) &&
    !pdfCountLoading &&
    !pdfCountError &&
    !error &&
    pageSelection.pages.length > 0 &&
    !pageSelection.error;

  const handlePrint = async () => {
    if (printing) return;
    setError("");
    if (!pdf) {
      setError("لم يتم تحميل ملف PDF بعد. أغلق النافذة وافتح ملفاً من القارئ ثم أعد المحاولة.");
      return;
    }
    if (!pdfPageCount) {
      setError(pdfCountError || "جارٍ قراءة الملف، حاول بعد لحظة.");
      return;
    }
    if (!pageSelection.pages.length) {
      setError(pageSelection.error || "حدّد صفحة واحدة على الأقل للطباعة.");
      return;
    }
    if (showAddForm) {
      setError("احفظ الزر المخصص الجديد أو ألغِ إضافته أولاً.");
      return;
    }

    const currentPreset: PrintPreset = {
      id: activePresetId || "current-settings",
      name: activePresetId ? presets.find((p) => p.id === activePresetId)?.name || "إعداد مخصص" : "إعداد مخصص",
      pagesPerSheet: booklet ? 2 : pagesPerSheet,
      paper,
      orientation: booklet ? "landscape" : orientation,
      duplex,
      color,
      booklet,
      custom: true,
    };

    setPhase("building");
    setProgress({ done: 0, total: pageSelection.pages.length });
    try {
      const job = await buildPrintJob(
        pdf,
        { preset: currentPreset, pages: pageSelection.pages },
        (done, total) => setProgress({ done, total })
      );
      setPhase("printing");
      await onPrintJob(job, { copies, deviceName: deviceName || undefined });
      onClose();
    } catch (err) {
      setError(errorMessage(err, "تعذّرت الطباعة. تحقق من الطابعة المثبتة واتصالها ثم حاول مرة أخرى."));
      setPhase("idle");
      setProgress(null);
    }
  };

  const closeDialog = () => {
    if (!printing) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={closeDialog}
      dismissible={!printing}
      ariaLabel="إعداد الطباعة الاحترافية"
      className="max-w-[920px]"
    >
      <div className="flex max-h-[92vh] flex-col">
        {/* رأس النافذة */}
        <div className="flex shrink-0 items-start gap-3.5 border-b border-line bg-surface2/45 px-5 py-5 sm:px-6">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#d79a3f] to-[#f1c778] text-[#111a2b] shadow-[0_16px_32px_-16px_rgba(230,173,85,.9)]">
            <Printer size={23} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold tracking-wide text-[#a4712a] dark:text-[#f6d38f]">ALG - PDF STUDIO</p>
            <h2 className="mt-0.5 text-[20px] font-black leading-tight text-ink sm:text-[23px]">إعداد الطباعة الاحترافية</h2>
            <p className="mt-1 flex items-center gap-1.5 text-[10.5px] font-semibold text-muted">
              <FileText size={12} className="shrink-0" />
              <span className="truncate" title={pdf?.name}>
                {pdf ? `${pdf.name} · ${pdfPageCount ?? "…"} صفحة` : "لا يوجد ملف PDF محمّل حالياً"}
              </span>
            </p>
          </div>
          <button
            type="button"
            aria-label="إغلاق نافذة الطباعة"
            onClick={closeDialog}
            disabled={printing}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-surface text-muted transition-colors hover:bg-surface2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:opacity-35"
          >
            <X size={17} />
          </button>
        </div>

        {/* المحتوى */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {!pdf ? (
            <div className="flex items-start gap-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.06] px-4 py-3.5">
              <Info size={17} className="mt-0.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
              <div className="text-[11px] leading-6 text-muted">
                <p className="font-extrabold text-ink">لم يتم تحميل ملف PDF بعد.</p>
                <p>
                  يمكنك إنشاء أزرار الطباعة المخصصة وتعديل الإعدادات الآن، أما لتجهيز ملف وإرساله للطابعة فأغلق النافذة وافتح ملف PDF من «القارئ والطباعة» أو من لوحة الأدوات.
                </p>
              </div>
            </div>
          ) : pdfCountError ? (
            <div role="alert" className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.07] px-4 py-3.5 text-[11px] font-bold leading-6 text-rose-600 dark:text-rose-300">
              {pdfCountError}
            </div>
          ) : null}

          {/* أزرار الطباعة السريعة */}
          <section aria-label="أزرار الطباعة السريعة">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-[13.5px] font-black text-ink">أزرار الطباعة السريعة</h3>
                <p className="mt-0.5 text-[10.5px] leading-5 text-muted">
                  اختر إعداداً جاهزاً لتطبيقه على كل الإعدادات دفعة واحدة، أو أضف إعدادك الخاص ليظهر في لوحة الأدوات.
                </p>
              </div>
              <button
                type="button"
                onClick={startAddingPreset}
                disabled={printing || showAddForm}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-[#e6ad55]/55 px-3.5 text-[10.5px] font-extrabold text-[#8f6322] transition-colors hover:border-[#e6ad55] hover:bg-[#e6ad55]/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e6ad55]/50 disabled:opacity-40 dark:text-[#f6d38f]"
              >
                <Plus size={14} />
                إضافة زر طباعة مخصص
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {presets.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={cx(
                      "inline-flex items-center overflow-hidden rounded-2xl border transition-all duration-200",
                      active
                        ? "border-[#e6ad55]/75 bg-[#e6ad55]/[0.09] shadow-[0_14px_30px_-22px_rgba(230,173,85,.85)]"
                        : "border-line bg-surface2/55 hover:border-[#e6ad55]/45 hover:bg-surface2"
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyPreset(preset)}
                      disabled={printing}
                      className="inline-flex h-10 items-center gap-2 px-3 text-right text-[10.5px] font-extrabold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:opacity-50"
                      title={preset.hint || preset.name}
                    >
                      <span className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-lg", active ? "bg-[#e6ad55]/25 text-[#a4712a] dark:text-[#f6d38f]" : "bg-surface text-cyan-600 ring-1 ring-line dark:text-cyan-300")}>
                        <PresetIcon preset={preset} className="h-3.5 w-3.5" />
                      </span>
                      <span className="max-w-[175px] truncate">{preset.name}</span>
                      {preset.custom ? (
                        <span className="rounded-md bg-surface px-1.5 py-0.5 text-[8.5px] font-black text-muted ring-1 ring-line">مخصص</span>
                      ) : null}
                    </button>
                    {preset.custom ? (
                      <button
                        type="button"
                        aria-label={`حذف الزر المخصص ${preset.name}`}
                        title="حذف الزر المخصص"
                        onClick={() => deleteCustom(preset)}
                        disabled={printing}
                        className="grid h-10 w-8 shrink-0 place-items-center border-r border-line text-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 disabled:opacity-40 dark:border-l dark:border-r-0"
                      >
                        <Trash2 size={13} />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {showAddForm ? (
              <div className="mt-3.5 rounded-2xl border border-[#e6ad55]/35 bg-[#e6ad55]/[0.05] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[12px] font-black text-ink">زر طباعة مخصص جديد</h4>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddForm(false);
                      setFormError("");
                    }}
                    className="text-[10px] font-extrabold text-muted transition-colors hover:text-ink"
                  >
                    إلغاء الإضافة
                  </button>
                </div>
                <p className="mt-1 text-[10px] leading-5 text-muted">
                  اختر الإعدادات التي تستخدمها كثيراً، وسنحفظ الزر محلياً على جهازك ليظهر في شريط الطباعة السريع.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label htmlFor="preset-name" className="field-label">اسم الزر</label>
                    <input
                      id="preset-name"
                      className="field"
                      value={draft.name}
                      onChange={(e) => {
                        setDraft((prev) => ({ ...prev, name: e.target.value }));
                        if (formError) setFormError("");
                      }}
                      placeholder="مثال: طباعة A3 — 4 في صفحة"
                      maxLength={36}
                      disabled={printing}
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <label htmlFor="preset-nup" className="field-label">الصفحات في الورقة</label>
                    <select
                      id="preset-nup"
                      className="field"
                      value={draft.pagesPerSheet}
                      onChange={(e) => setDraft((prev) => ({ ...prev, pagesPerSheet: asNUp(e.target.value) }))}
                      disabled={printing}
                    >
                      {N_UPS.map((n) => (
                        <option key={n} value={n}>{pagesLabelFromPrint(n)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="preset-paper" className="field-label">مقاس الورق</label>
                    <select
                      id="preset-paper"
                      className="field"
                      value={draft.paper}
                      onChange={(e) => setDraft((prev) => ({ ...prev, paper: isPaper(e.target.value) ? e.target.value : "A4" }))}
                      disabled={printing}
                    >
                      {(["A4", "A3", "A5", "Letter"] as PaperSize[]).map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="preset-orientation" className="field-label">اتجاه الورقة</label>
                    <select
                      id="preset-orientation"
                      className="field"
                      value={draft.orientation}
                      onChange={(e) => setDraft((prev) => ({ ...prev, orientation: e.target.value as PageOrientation }))}
                      disabled={printing}
                    >
                      <option value="auto">تلقائي حسب التخطيط</option>
                      <option value="portrait">طولي</option>
                      <option value="landscape">عرضي</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="preset-duplex" className="field-label">الطباعة على الوجهين</label>
                    <select
                      id="preset-duplex"
                      className="field"
                      value={draft.duplex}
                      onChange={(e) => setDraft((prev) => ({ ...prev, duplex: isDuplex(e.target.value) ? e.target.value : "simplex" }))}
                      disabled={printing}
                    >
                      <option value="simplex">وجه واحد</option>
                      <option value="longEdge">وجهين — حافة طويلة</option>
                      <option value="shortEdge">وجهين — حافة قصيرة</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="preset-color" className="field-label">الألوان</label>
                    <select
                      id="preset-color"
                      className="field"
                      value={draft.color ? "color" : "bw"}
                      onChange={(e) => setDraft((prev) => ({ ...prev, color: e.target.value === "color" }))}
                      disabled={printing}
                    >
                      <option value="color">ملون</option>
                      <option value="bw">أبيض وأسود</option>
                    </select>
                  </div>
                </div>
                {formError ? (
                  <p role="alert" className="mt-2.5 text-[10.5px] font-bold text-rose-600 dark:text-rose-300">{formError}</p>
                ) : null}
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <Button variant="gold" size="sm" icon={<Plus size={14} />} onClick={saveDraft} disabled={printing}>
                    حفظ الزر المخصص
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowAddForm(false);
                      setFormError("");
                    }}
                    disabled={printing}
                  >
                    تراجع
                  </Button>
                  <span className="text-[9.5px] font-semibold text-faint">يُحفظ محلياً في إعدادات البرنامج.</span>
                </div>
              </div>
            ) : null}
          </section>

          {/* إعدادات الطباعة */}
          <section aria-label="إعدادات الطباعة الحالية">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-[13.5px] font-black text-ink">إعدادات المهمة الحالية</h3>
                <p className="mt-0.5 text-[10.5px] leading-5 text-muted">
                  يمكنك تعديل أي إعداد أدناه بعد اختيار الزر الجاهز. ستُستخدم هذه الإعدادات لهذه الطباعة فقط.
                </p>
              </div>
              <span className="chip border border-line bg-surface2 text-muted">
                {pagesLabelFromPrint(nUpEffective)} · {paperLabelFromPrint(paper)}
              </span>
            </div>

            <div className="mt-3.5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="print-printer" className="field-label">الطابعة</label>
                <div className="flex items-stretch gap-2">
                  <select
                    id="print-printer"
                    className="field flex-1"
                    value={printerOptions.some((p) => p.name === deviceName) ? deviceName : (printerOptions[0]?.name ?? "")}
                    onChange={(e) => setDeviceName(e.target.value)}
                    disabled={printing || printersLoading}
                  >
                    {printerOptions.map((p, index) => (
                      <option key={`${p.name}-${index}`} value={p.name}>
                        {p.displayName || p.name || "طابعة النظام"}
                        {p.isDefault ? " — الافتراضية" : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void refreshPrinters()}
                    disabled={printing || printersLoading}
                    title="تحديث قائمة الطابعات"
                    aria-label="تحديث قائمة الطابعات المثبتة"
                    className="grid h-[42px] w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface2/70 text-muted transition-colors hover:border-cyan-400/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:opacity-45"
                  >
                    {printersLoading ? <Spinner className="h-4 w-4" /> : <RefreshCw size={15} />}
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] leading-5 text-muted">
                  {isDesktop
                    ? "تُقرأ الطابعات مباشرة من نظام ويندوز. تُرسل المهمة تلقائياً إلى الطابعة المختارة دون فتح نافذة الطباعة."
                    : "في نسخة المتصفح ستُفتح نافذة الطباعة الأصلية لاختيار الطابعة وتأكيد الإعدادات."}
                </p>
                {printerNote ? (
                  <p className="mt-1.5 text-[10px] font-bold leading-5 text-rose-600 dark:text-rose-300">{printerNote}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="print-copies" className="field-label">عدد النسخ</label>
                <div className="flex h-[42px] items-center rounded-xl border border-line bg-surface2/70 p-1">
                  <button
                    type="button"
                    aria-label="تقليل عدد النسخ"
                    onClick={() => setCopies((n) => Math.max(1, n - 1))}
                    disabled={printing || copies <= 1}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35"
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    id="print-copies"
                    dir="ltr"
                    type="number"
                    min={1}
                    max={99}
                    value={copies}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setCopies(Number.isFinite(n) ? Math.min(99, Math.max(1, Math.round(n))) : 1);
                    }}
                    disabled={printing}
                    className="ltr h-8 min-w-0 flex-1 border-0 bg-transparent text-center text-[13px] font-black text-ink outline-none"
                  />
                  <button
                    type="button"
                    aria-label="زيادة عدد النسخ"
                    onClick={() => setCopies((n) => Math.min(99, n + 1))}
                    disabled={printing || copies >= 99}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>

              <div>
                <span className="field-label">نطاق الصفحات</span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "all", label: `جميع الصفحات (${pdfPageCount ?? "…"})` },
                      { id: "custom", label: "نطاق مخصص" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={pagesMode === opt.id}
                      onClick={() => {
                        setPagesMode(opt.id);
                        setError("");
                      }}
                      disabled={printing || !pdf}
                      className={cx(
                        "h-[42px] rounded-xl border px-3.5 text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:opacity-45",
                        pagesMode === opt.id
                          ? "border-cyan-400/70 bg-cyan-500/[0.08] text-ink"
                          : "border-line bg-surface2/55 text-muted hover:text-ink"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {pagesMode === "custom" ? (
                  <div className="mt-2">
                    <input
                      dir="ltr"
                      aria-label="نطاق الصفحات المخصص"
                      className="field ltr text-left"
                      placeholder="1-3, 5, 8-10"
                      value={rangeText}
                      onChange={(e) => {
                        setRangeText(e.target.value);
                        setError("");
                      }}
                      disabled={printing || !pdf}
                      spellCheck={false}
                      autoComplete="off"
                    />
                    {pageSelection.error ? (
                      <p role="alert" className="mt-1.5 text-[10px] font-bold leading-5 text-rose-600 dark:text-rose-300">{pageSelection.error}</p>
                    ) : (
                      <p className="mt-1.5 text-[10px] leading-5 text-muted">
                        {pageSelection.pages.length
                          ? `تم اختيار ${pageSelection.pages.length} صفحة للطباعة.`
                          : "مثال: 1-3, 5, 8-10 (تُطبع بهذا الترتيب)"}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-[10px] leading-5 text-muted">
                    {pdfCountLoading
                      ? "جارٍ قراءة عدد صفحات الملف…"
                      : pdf
                        ? "ستُطبع جميع صفحات الملف بالترتيب الأصلي."
                        : "افتح ملف PDF لتفعيل الطباعة."}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="print-duplex" className="field-label">الطباعة على الوجهين</label>
                <select
                  id="print-duplex"
                  className="field"
                  value={duplex}
                  onChange={(e) => {
                    setDuplex(isDuplex(e.target.value) ? e.target.value : "simplex");
                    manualChange();
                  }}
                  disabled={printing}
                >
                  <option value="simplex">وجه واحد</option>
                  <option value="longEdge">وجهين — قلب على الحافة الطويلة</option>
                  <option value="shortEdge">وجهين — قلب على الحافة القصيرة</option>
                </select>
              </div>

              <div>
                <span className="field-label">الألوان</span>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="الألوان">
                  {[
                    { value: true, label: "ملون" },
                    { value: false, label: "أبيض وأسود" },
                  ].map((opt) => (
                    <button
                      key={String(opt.value)}
                      type="button"
                      aria-pressed={color === opt.value}
                      onClick={() => {
                        setColor(opt.value);
                        manualChange();
                      }}
                      disabled={printing}
                      className={cx(
                        "h-[42px] rounded-xl border text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:opacity-45",
                        color === opt.value
                          ? "border-cyan-400/70 bg-cyan-500/[0.08] text-ink"
                          : "border-line bg-surface2/55 text-muted hover:text-ink"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="print-nup" className="field-label">الصفحات في كل ورقة</label>
                <select
                  id="print-nup"
                  className="field"
                  value={nUpEffective}
                  onChange={(e) => {
                    setPagesPerSheet(asNUp(e.target.value));
                    manualChange();
                  }}
                  disabled={printing || booklet}
                >
                  {N_UPS.map((n) => (
                    <option key={n} value={n}>{pagesLabelFromPrint(n)}</option>
                  ))}
                </select>
                {booklet ? (
                  <p className="mt-1.5 text-[10px] leading-5 text-muted">تخطيط البوكليت يستخدم صفحتين في الورقة تلقائياً.</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="print-orientation" className="field-label">اتجاه الصفحة</label>
                <select
                  id="print-orientation"
                  className="field"
                  value={booklet ? "landscape" : orientation}
                  onChange={(e) => {
                    setOrientation(e.target.value as PageOrientation);
                    manualChange();
                  }}
                  disabled={printing || booklet}
                >
                  <option value="auto">تلقائي حسب التخطيط</option>
                  <option value="portrait">طولي (Portrait)</option>
                  <option value="landscape">عرضي (Landscape)</option>
                </select>
              </div>

              <div>
                <label htmlFor="print-paper" className="field-label">مقاس الورق</label>
                <select
                  id="print-paper"
                  className="field"
                  value={paper}
                  onChange={(e) => {
                    if (isPaper(e.target.value)) setPaper(e.target.value);
                    manualChange();
                  }}
                  disabled={printing}
                >
                  <option value="A4">A4 — 210 × 297 مم</option>
                  <option value="A3">A3 — 297 × 420 مم</option>
                  <option value="A5">A5 — 148 × 210 مم</option>
                  <option value="Letter">Letter — 8.5 × 11 إنش</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface2/55 px-3.5 py-3">
                  <div>
                    <p className="text-[11.5px] font-extrabold text-ink">ترتيب بوكليت (Booklet)</p>
                    <p className="mt-0.5 text-[10px] leading-5 text-muted">
                      يُرتّب الصفحات تلقائياً لتُطوى وتُطبع ككتيّب: صفحتان في كل وجه، مع ترتيب صحيح للطيات. اضبط الطباعة على الوجهين (حافة قصيرة عادةً) للحصول على كتيّب كامل.
                    </p>
                  </div>
                  <Switch checked={booklet} onChange={toggleBooklet} label="ترتيب بوكليت" />
                </div>
              </div>
            </div>
          </section>

          {error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] px-4 py-3.5 text-[11px] font-bold leading-6 text-rose-600 dark:text-rose-300">
              <Info size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {progress ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] px-4 py-3 text-[10.5px] font-bold text-ink">
              <span className="flex items-center gap-2">
                <Spinner className="h-3.5 w-3.5 text-[#b98334]" />
                {phase === "building"
                  ? "جارٍ تجهيز صفحات الطباعة بدقة عالية…"
                  : "جارٍ إرسال المهمة إلى الطابعة…"}
              </span>
              <span dir="ltr" className="shrink-0 text-muted">
                {phase === "building" ? `${progress.done} / ${progress.total}` : `${progress.total} صفحة`}
              </span>
            </div>
          ) : null}
        </div>

        {/* التذييل */}
        <div className="shrink-0 border-t border-line bg-surface2/40 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-[10px] leading-5 text-muted">
              <span className="font-extrabold text-ink">{booklet ? "بوكليت" : "عادي"}</span> · {summaryLine}
              <span className="mx-1.5 text-faint">|</span>
              {pagesMode === "all" ? `جميع الصفحات` : pageSelection.pages.length ? `${pageSelection.pages.length} صفحة مختارة` : "لم يُحدد نطاق"}
              <span className="mx-1.5 text-faint">|</span>
              {copies} نسخة
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="secondary" size="md" onClick={closeDialog} disabled={printing}>
                إلغاء
              </Button>
              <Button
                variant="gold"
                size="md"
                icon={printing ? <Spinner className="h-4 w-4" /> : <Printer size={16} />}
                onClick={() => void handlePrint()}
                disabled={!canPrint || printing || showAddForm}
                className="min-w-[150px]"
              >
                {phase === "building" ? "جارٍ التجهيز…" : phase === "printing" ? "جارٍ الإرسال…" : "طباعة الآن"}
              </Button>
            </div>
          </div>
          {!pdf ? (
            <p className="mt-2 text-[10px] leading-5 text-muted">
              الطباعة تحتاج إلى ملف PDF محمّل. افتح ملفاً من القارئ ثم عد إلى هذه النافذة.
            </p>
          ) : showAddForm ? (
            <p className="mt-2 text-[10px] leading-5 text-muted">
              احفظ الزر المخصص الجديد أو ألغِ الإضافة لتفعيل زر «طباعة الآن».
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
