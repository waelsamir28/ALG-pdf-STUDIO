import { useMemo, useState } from "react";
import {
  FileText,
  Hash,
  RefreshCw,
  Stamp,
  Trash2,
} from "lucide-react";
import type { PickedFile, ToolProps } from "@/types";
import {
  Button,
  Dropzone,
  IconButton,
  Spinner,
  Switch,
  ToolShell,
  cx,
} from "@/components/ui";
import {
  errorMessage,
  formatBytes,
  pickFiles,
  saveSingleArtifact,
} from "@/lib/platform";
import {
  applyMarks,
  getPdfPageCount,
  parsePageList,
  prepareOverlayFonts,
  type PageNumberPosition,
  type WatermarkStyle,
} from "@/lib/pdfops";

type Tab = "watermark" | "numbers";
type WmScope = "all" | "range";
type NumScope = "all" | "skipFirst" | "range";

const WM_COLORS: Array<{ value: string; label: string }> = [
  { value: "#64748b", label: "رمادي" },
  { value: "#2563eb", label: "أزرق" },
  { value: "#b91c1c", label: "أحمر" },
  { value: "#b45309", label: "كهرماني" },
];

const WM_STYLES: Array<{ value: WatermarkStyle; label: string; hint: string }> = [
  { value: "diagonal", label: "قطري في المنتصف", hint: "علامة كبيرة أنيقة بلون شفاف" },
  { value: "tiled", label: "شبكة متكررة", hint: "العلامة مكررة على كامل الصفحة" },
];

const NUM_FORMATS: Array<{ value: string; label: string }> = [
  { value: "{n}", label: "رقم الصفحة فقط (1)" },
  { value: "{n} / {total}", label: "1 / 10" },
  { value: "صفحة {n}", label: "صفحة 1" },
  { value: "صفحة {n} من {total}", label: "صفحة 1 من 10" },
  { value: "- {n} -", label: "- 1 -" },
];

const NUM_POSITIONS: Array<{ value: PageNumberPosition; label: string }> = [
  { value: "bottom-center", label: "أسفل الوسط" },
  { value: "bottom-right", label: "أسفل اليمين" },
  { value: "bottom-left", label: "أسفل اليسار" },
  { value: "top-center", label: "أعلى الوسط" },
  { value: "top-right", label: "أعلى اليمين" },
  { value: "top-left", label: "أعلى اليسار" },
];

const ALL_PAGES = (count: number) => Array.from({ length: count }, (_, i) => i);

export default function WatermarkTool({ notify, onBack, onResult }: ToolProps) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("watermark");

  const [wmEnabled, setWmEnabled] = useState(true);
  const [wmText, setWmText] = useState("نسخة خاصة");
  const [wmStyle, setWmStyle] = useState<WatermarkStyle>("diagonal");
  const [wmColor, setWmColor] = useState("#64748b");
  const [wmOpacity, setWmOpacity] = useState(0.15);
  const [wmScope, setWmScope] = useState<WmScope>("all");
  const [wmRange, setWmRange] = useState("");

  const [numEnabled, setNumEnabled] = useState(false);
  const [numFormat, setNumFormat] = useState("{n} / {total}");
  const [numPosition, setNumPosition] = useState<PageNumberPosition>("bottom-center");
  const [numStart, setNumStart] = useState("1");
  const [numScope, setNumScope] = useState<NumScope>("all");
  const [numRange, setNumRange] = useState("");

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
      setWmRange("");
      setNumRange("");
      setTab("watermark");
    } catch (err) {
      notify(errorMessage(err, "تعذّر قراءة الملف. تأكد من أنه PDF سليم وغير محمي."), "error");
    } finally {
      setChecking(false);
    }
  };

  const changeFile = async () => {
    if (busy || checking) return;
    setChecking(true);
    try {
      const files = await pickFiles({ kind: "pdf", multiple: false });
      await useFile(files[0]);
    } finally {
      setChecking(false);
    }
  };

  const wmCheck = useMemo(() => {
    if (!file || !pageCount || !wmEnabled) return { targets: [] as number[], error: "" };
    if (!wmText.trim()) return { targets: [] as number[], error: "أدخل نص العلامة المائية أولاً." };
    if (wmScope === "all") return { targets: ALL_PAGES(pageCount), error: "" };
    if (!wmRange.trim()) return { targets: [] as number[], error: "" };
    try {
      const targets = parsePageList(wmRange, pageCount);
      return { targets, error: targets.length ? "" : "حدّد صفحة واحدة على الأقل." };
    } catch (err) {
      return { targets: [] as number[], error: errorMessage(err) };
    }
  }, [file, pageCount, wmEnabled, wmText, wmScope, wmRange]);

  const numCheck = useMemo(() => {
    if (!file || !pageCount || !numEnabled) return { targets: [] as number[], values: {} as Record<number, number>, error: "" };
    let targets: number[] = [];
    if (numScope === "all") {
      targets = ALL_PAGES(pageCount);
    } else if (numScope === "skipFirst") {
      targets = ALL_PAGES(pageCount).filter((i) => i > 0);
    } else {
      if (!numRange.trim()) return { targets: [], values: {}, error: "" };
      try {
        targets = parsePageList(numRange, pageCount);
      } catch (err) {
        return { targets: [], values: {}, error: errorMessage(err) };
      }
      if (!targets.length) return { targets: [], values: {}, error: "حدّد صفحة واحدة على الأقل للترقيم." };
    }
    if (!targets.length) return { targets: [], values: {}, error: "لا توجد صفحات صالحة للترقيم في هذا النطاق." };
    const start = Number(numStart);
    if (!Number.isInteger(start) || start < 0) {
      return { targets, values: {}, error: "أدخل رقم بداية صحيحاً (صفر أو أكبر)." };
    }
    const values: Record<number, number> = {};
    [...targets].sort((a, b) => a - b).forEach((pageIdx, i) => {
      values[pageIdx] = start + i;
    });
    return { targets, values, error: "" };
  }, [file, pageCount, numEnabled, numScope, numRange, numStart]);

  const generalError = !wmEnabled && !numEnabled ? "فعّل العلامة المائية أو ترقيم الصفحات أولاً." : "";
  const blockingError = generalError || wmCheck.error || numCheck.error;
  const targetsCount = (wmCheck.targets.length || 0) + (numCheck.targets.length || 0);

  const run = async () => {
    if (busy || !file || blockingError) return;
    if (!wmCheck.targets.length && !numCheck.targets.length) {
      notify("لا توجد صفحات محددة لتطبيق التعديلات.", "info");
      return;
    }
    setBusy(true);
    try {
      await prepareOverlayFonts();
      const bytes = await applyMarks(file.bytes, {
        watermark: wmEnabled && wmCheck.targets.length
          ? {
              text: wmText.trim(),
              style: wmStyle,
              color: wmColor,
              opacity: wmOpacity,
              targets: wmCheck.targets,
            }
          : undefined,
        numbers: numEnabled && numCheck.targets.length
          ? {
              format: numFormat,
              position: numPosition,
              start: Number(numStart),
              values: numCheck.values,
              totalPages: pageCount,
            }
          : undefined,
      });
      const saved = await saveSingleArtifact(bytes, "pdf");
      const countBefore = pageCount;
      clearAll();
      const parts: string[] = [];
      if (wmEnabled) parts.push(`علامة مائية «${wmText.trim()}» على ${wmCheck.targets.length} صفحة`);
      if (numEnabled) parts.push(`ترقيم ${numCheck.targets.length} صفحة بدءاً من ${numStart}`);
      onResult({
        title: "تمت إضافة العلامات بنجاح",
        note: `تم إنشاء نسخة جديدة من الملف (${countBefore} صفحة) مع ${parts.join(" و")}، دون تعديل الملف الأصلي.`,
        outputs: [saved],
        openable: { name: saved.name, bytes, size: bytes.byteLength },
      });
    } catch (err) {
      notify(errorMessage(err, "تعذّر تطبيق العلامات على الملف."), "error");
    } finally {
      setBusy(false);
    }
  };

  const clearAll = () => {
    setFile(null);
    setPageCount(0);
    setWmRange("");
    setNumRange("");
  };

  const bothOff = !wmEnabled && !numEnabled;

  return (
    <ToolShell
      title="العلامة المائية والترقيم"
      subtitle="أضف هوية بصرية لملفاتك: علامة مائية عربية أنيقة و/أو ترقيماً للصفحات، مع تحكم كامل في النمط والموضع والألوان."
      icon={<Stamp size={26} />}
      accent="from-indigo-500 to-blue-700"
      onBack={onBack}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <section className="panel p-4 sm:p-5">
            {file ? (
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
                <Button
                  variant="secondary"
                  size="sm"
                  icon={checking ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw size={13} />}
                  onClick={() => void changeFile()}
                  disabled={checking || busy}
                >
                  تغيير الملف
                </Button>
                <IconButton
                  label="إزالة الملف"
                  onClick={clearAll}
                  disabled={busy}
                  className="hover:!bg-rose-500/10 hover:!text-rose-500"
                >
                  <Trash2 size={16} />
                </IconButton>
              </div>
            ) : (
              <Dropzone
                kind="pdf"
                onFiles={(files) => void useFile(files[0])}
                disabled={checking}
                title="اسحب ملف PDF هنا لإضافة العلامة المائية والترقيم"
                hint="ملف واحد فقط. ستُنشئ التعديلات نسخة جديدة منه دون المساس بالملف الأصلي."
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
            <section className="panel overflow-hidden">
              <div
                className="flex items-center gap-1 border-b border-line bg-surface2/60 px-3 pt-2"
                role="tablist"
                aria-label="خيارات العلامات"
              >
                {(
                  [
                    { id: "watermark" as Tab, label: "العلامة المائية", icon: <Stamp size={15} /> },
                    { id: "numbers" as Tab, label: "ترقيم الصفحات", icon: <Hash size={15} /> },
                  ] as const
                ).map((item) => {
                  const active = tab === item.id;
                  const enabled = item.id === "watermark" ? wmEnabled : numEnabled;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      id={`marks-tab-${item.id}`}
                      aria-selected={active}
                      aria-controls={`marks-panel-${item.id}`}
                      onClick={() => setTab(item.id)}
                      disabled={busy}
                      className={cx(
                        "relative inline-flex h-11 items-center gap-2 rounded-t-xl px-3.5 text-[11.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50",
                        active
                          ? "bg-surface text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-gradient-to-l after:from-indigo-500 after:to-blue-600"
                          : "text-muted hover:text-ink"
                      )}
                    >
                      {item.icon}
                      {item.label}
                      <span
                        className={cx(
                          "h-1.5 w-1.5 rounded-full",
                          enabled ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,.7)]" : "bg-slate-300 dark:bg-slate-600"
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="p-4 sm:p-5">
                {tab === "watermark" ? (
                  <div id="marks-panel-watermark" role="tabpanel" aria-labelledby="marks-tab-watermark">
                    <div className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-surface2/55 px-3.5 py-3">
                      <div>
                        <p className="text-[12px] font-extrabold text-ink">تفعيل العلامة المائية</p>
                        <p className="mt-0.5 text-[10px] leading-5 text-muted">
                          أضف نصاً أنيقاً يظهر بشفافية فوق صفحات مستندك لحماية المحتوى أو تمييزه.
                        </p>
                      </div>
                      <Switch checked={wmEnabled} onChange={setWmEnabled} label="تفعيل العلامة المائية" />
                    </div>

                    {wmEnabled ? (
                      <div className={cx("mt-4 space-y-4", busy && "pointer-events-none opacity-70")}>
                        <div>
                          <label htmlFor="wm-text" className="field-label">
                            نص العلامة المائية
                          </label>
                          <input
                            id="wm-text"
                            className="field"
                            value={wmText}
                            onChange={(e) => setWmText(e.target.value)}
                            placeholder="مثال: نسخة خاصة، مسودة، اسم الشركة…"
                            maxLength={60}
                            disabled={busy}
                            autoComplete="off"
                          />
                          <p className="mt-1.5 text-[10px] leading-5 text-muted">
                            يدعم النص العربي والإنجليزي والأرقام. يمكنك استخدام حتى 60 حرفاً.
                          </p>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="wm-style" className="field-label">
                              نمط العلامة
                            </label>
                            <select
                              id="wm-style"
                              className="field"
                              value={wmStyle}
                              onChange={(e) => setWmStyle(e.target.value as WatermarkStyle)}
                              disabled={busy}
                            >
                              {WM_STYLES.map((s) => (
                                <option key={s.value} value={s.value}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                            <p className="mt-1.5 text-[10px] leading-5 text-muted">
                              {WM_STYLES.find((s) => s.value === wmStyle)?.hint}
                            </p>
                          </div>
                          <div>
                            <label htmlFor="wm-color" className="field-label">
                              اللون
                            </label>
                            <select
                              id="wm-color"
                              className="field"
                              value={wmColor}
                              onChange={(e) => setWmColor(e.target.value)}
                              disabled={busy}
                            >
                              {WM_COLORS.map((c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                            <div className="mt-2 flex items-center gap-1.5">
                              {WM_COLORS.map((c) => (
                                <button
                                  key={c.value}
                                  type="button"
                                  title={c.label}
                                  aria-label={`لون ${c.label}`}
                                  onClick={() => setWmColor(c.value)}
                                  className={cx(
                                    "h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50",
                                    wmColor === c.value ? "border-[#e6ad55] scale-110" : "border-white/60 dark:border-white/20"
                                  )}
                                  style={{ backgroundColor: c.value }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="wm-opacity" className="field-label !mb-0">
                              الشفافية
                            </label>
                            <span dir="ltr" className="text-[10.5px] font-black text-ink">
                              {Math.round(wmOpacity * 100)}%
                            </span>
                          </div>
                          <input
                            id="wm-opacity"
                            type="range"
                            min={5}
                            max={60}
                            step={1}
                            value={Math.round(wmOpacity * 100)}
                            onChange={(e) => setWmOpacity(Number(e.target.value) / 100)}
                            disabled={busy}
                            className="mt-2 w-full"
                          />
                          <div className="mt-0.5 flex justify-between text-[9px] font-semibold text-faint">
                            <span>أخف</span>
                            <span>أوضح</span>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="wm-scope" className="field-label">
                            الصفحات المستهدفة
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                { value: "all" as WmScope, label: `جميع الصفحات (${pageCount})` },
                                { value: "range" as WmScope, label: "نطاق محدد" },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={wmScope === opt.value}
                                onClick={() => setWmScope(opt.value)}
                                disabled={busy}
                                className={cx(
                                  "h-9 rounded-xl border px-3.5 text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50",
                                  wmScope === opt.value
                                    ? "border-indigo-400/70 bg-indigo-500/10 text-ink"
                                    : "border-line bg-surface text-muted hover:text-ink"
                                )}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          {wmScope === "range" ? (
                            <div className="mt-2.5">
                              <input
                                dir="ltr"
                                className="field ltr text-left"
                                placeholder="1-3, 5, 8-10"
                                value={wmRange}
                                onChange={(e) => setWmRange(e.target.value)}
                                disabled={busy}
                                aria-label="نطاق صفحات العلامة المائية"
                                spellCheck={false}
                                autoComplete="off"
                              />
                            </div>
                          ) : null}
                          {wmCheck.error ? (
                            <p role="alert" className="mt-2 text-[10.5px] font-bold leading-5 text-rose-600 dark:text-rose-300">
                              {wmCheck.error}
                            </p>
                          ) : (
                            <p className="mt-2 text-[10px] leading-5 text-muted">
                              {wmCheck.targets.length
                                ? `ستظهر العلامة المائية على ${wmCheck.targets.length} صفحة.`
                                : "أدخل نطاق الصفحات (مثال: 1-3, 5)."}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-4 rounded-2xl border border-dashed border-line px-4 py-5 text-center text-[11px] font-semibold text-muted">
                        العلامة المائية غير مفعّلة حالياً. يمكنك تفعيلها من المفتاح أعلاه.
                      </p>
                    )}
                  </div>
                ) : (
                  <div id="marks-panel-numbers" role="tabpanel" aria-labelledby="marks-tab-numbers">
                    <div className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-surface2/55 px-3.5 py-3">
                      <div>
                        <p className="text-[12px] font-extrabold text-ink">تفعيل ترقيم الصفحات</p>
                        <p className="mt-0.5 text-[10px] leading-5 text-muted">
                          أضف أرقام الصفحات تلقائياً بأحد المواضع الستة، مع خيارات للنطاقات وبداية الترقيم.
                        </p>
                      </div>
                      <Switch checked={numEnabled} onChange={setNumEnabled} label="تفعيل ترقيم الصفحات" />
                    </div>

                    {numEnabled ? (
                      <div className={cx("mt-4 space-y-4", busy && "pointer-events-none opacity-70")}>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="num-format" className="field-label">
                              صيغة الرقم
                            </label>
                            <select
                              id="num-format"
                              className="field"
                              value={numFormat}
                              onChange={(e) => setNumFormat(e.target.value)}
                              disabled={busy}
                            >
                              {NUM_FORMATS.map((f) => (
                                <option key={f.value} value={f.value}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="num-position" className="field-label">
                              موضع الرقم
                            </label>
                            <select
                              id="num-position"
                              className="field"
                              value={numPosition}
                              onChange={(e) => setNumPosition(e.target.value as PageNumberPosition)}
                              disabled={busy}
                            >
                              {NUM_POSITIONS.map((p) => (
                                <option key={p.value} value={p.value}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="num-start" className="field-label">
                            بداية الترقيم
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              id="num-start"
                              dir="ltr"
                              type="number"
                              min={0}
                              step={1}
                              className="field ltr !w-28 text-center"
                              value={numStart}
                              onChange={(e) => setNumStart(e.target.value)}
                              disabled={busy}
                            />
                            <span className="text-[10px] leading-5 text-muted">
                              الرقم الذي تبدأ منه أول صفحة مُرقّمة. القيمة 0 مسموحة أيضاً.
                            </span>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="num-scope" className="field-label">
                            الصفحات المستهدفة
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                { value: "all" as NumScope, label: `جميع الصفحات (${pageCount})` },
                                { value: "skipFirst" as NumScope, label: "تخطي الصفحة الأولى" },
                                { value: "range" as NumScope, label: "نطاق محدد" },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={numScope === opt.value}
                                onClick={() => setNumScope(opt.value)}
                                disabled={busy}
                                className={cx(
                                  "h-9 rounded-xl border px-3.5 text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/50",
                                  numScope === opt.value
                                    ? "border-indigo-400/70 bg-indigo-500/10 text-ink"
                                    : "border-line bg-surface text-muted hover:text-ink"
                                )}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          {numScope === "range" ? (
                            <div className="mt-2.5">
                              <input
                                dir="ltr"
                                className="field ltr text-left"
                                placeholder="2-10"
                                value={numRange}
                                onChange={(e) => setNumRange(e.target.value)}
                                disabled={busy}
                                aria-label="نطاق صفحات الترقيم"
                                spellCheck={false}
                                autoComplete="off"
                              />
                            </div>
                          ) : null}
                          {numCheck.error ? (
                            <p role="alert" className="mt-2 text-[10.5px] font-bold leading-5 text-rose-600 dark:text-rose-300">
                              {numCheck.error}
                            </p>
                          ) : (
                            <p className="mt-2 text-[10px] leading-5 text-muted">
                              {numCheck.targets.length
                                ? `سيتم ترقيم ${numCheck.targets.length} صفحة؛ أول رقم هو ${numStart} وآخر رقم هو ${Number(numStart) + numCheck.targets.length - 1}.`
                                : "حدّد الصفحات المطلوب ترقيمها."}
                            </p>
                          )}
                        </div>

                        <div className="rounded-2xl border border-line bg-surface2/55 px-3.5 py-3">
                          <p className="text-[9.5px] font-extrabold text-muted">معاينة الشكل</p>
                          <p className="mt-1 text-[11.5px] font-bold leading-6 text-ink">
                            {numFormat.replace(/\{n\}/g, numStart || "0").replace(/\{total\}/g, String(pageCount))} —{" "}
                            {NUM_POSITIONS.find((p) => p.value === numPosition)?.label}
                          </p>
                          <p className="mt-1 text-[10px] leading-5 text-muted">
                            استخدم <span dir="ltr" className="font-bold">{"{n}"}</span> للرقم المتغير و{" "}
                            <span dir="ltr" className="font-bold">{"{total}"}</span> لإجمالي صفحات الملف.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-4 rounded-2xl border border-dashed border-line px-4 py-5 text-center text-[11px] font-semibold text-muted">
                        ترقيم الصفحات غير مفعّل حالياً. يمكنك تفعيله من المفتاح أعلاه.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-4">
          <section className="panel p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-700 text-white shadow-md shadow-indigo-900/20">
                <Stamp size={17} />
              </span>
              <div>
                <h2 className="text-[14px] font-black text-ink">ملخص العلامات</h2>
                <p className="text-[10px] font-semibold text-muted">ستُضاف إلى نسخة جديدة من الملف</p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div
                className={cx(
                  "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5",
                  wmEnabled ? "border-emerald-500/25 bg-emerald-500/[0.06]" : "border-line bg-surface2/60"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Stamp size={14} className={wmEnabled ? "shrink-0 text-emerald-600 dark:text-emerald-300" : "shrink-0 text-faint"} />
                  <span className="text-[10.5px] font-bold text-muted">العلامة المائية</span>
                </div>
                <span className={cx("truncate text-[10.5px] font-extrabold", wmEnabled ? "text-ink" : "text-faint")}>
                  {wmEnabled ? `${wmCheck.targets.length} صفحة` : "غير مفعّلة"}
                </span>
              </div>
              <div
                className={cx(
                  "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5",
                  numEnabled ? "border-emerald-500/25 bg-emerald-500/[0.06]" : "border-line bg-surface2/60"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Hash size={14} className={numEnabled ? "shrink-0 text-emerald-600 dark:text-emerald-300" : "shrink-0 text-faint"} />
                  <span className="text-[10.5px] font-bold text-muted">ترقيم الصفحات</span>
                </div>
                <span className={cx("truncate text-[10.5px] font-extrabold", numEnabled ? "text-ink" : "text-faint")}>
                  {numEnabled ? `${numCheck.targets.length} صفحة` : "غير مفعّل"}
                </span>
              </div>
            </div>

            {blockingError ? (
              <div
                role="alert"
                className={cx(
                  "mt-3.5 rounded-2xl border px-3.5 py-3 text-[10.5px] font-bold leading-6",
                  generalError
                    ? "border-[#e6ad55]/30 bg-[#e6ad55]/[0.08] text-[#8a5d1f] dark:text-[#f6d38f]"
                    : "border-rose-500/25 bg-rose-500/[0.07] text-rose-600 dark:text-rose-300"
                )}
              >
                {blockingError}
              </div>
            ) : bothOff ? null : (
              <div className="mt-3.5 rounded-2xl border border-[#e6ad55]/20 bg-[#e6ad55]/[0.06] px-3.5 py-3 text-[10px] leading-5 text-muted">
                <span className="font-extrabold text-ink">جاهز للتطبيق:</span> {wmEnabled ? `علامة «${wmText.trim() || "…"}»` : ""}
                {wmEnabled && numEnabled ? " + " : ""}
                {numEnabled ? "ترقيم الصفحات" : ""} على {targetsCount} صفحة تقريباً. سيُحفظ الناتج باسم متسلسل جديد.
              </div>
            )}

            <Button
              variant="gold"
              size="lg"
              icon={busy ? <Spinner className="h-4 w-4" /> : <Stamp size={18} />}
              onClick={() => void run()}
              disabled={busy || !file || Boolean(blockingError) || (!wmEnabled && !numEnabled) || (!wmCheck.targets.length && !numCheck.targets.length)}
              className="mt-4 w-full"
            >
              {busy ? "جارٍ تطبيق العلامات…" : "تطبيق وحفظ نسخة جديدة"}
            </Button>
            {!file ? (
              <p className="mt-2 text-center text-[10px] font-semibold text-muted">اختر ملف PDF أولاً للبدء.</p>
            ) : null}
            <p className="mt-3 text-center text-[9.5px] leading-5 text-faint">
              تُرسم العلامات بدقة عالية وتحترم الاتجاه العربي، مع مراعاة تدوير الصفحات الأصلي.
            </p>
          </section>
        </aside>
      </div>
    </ToolShell>
  );
}
