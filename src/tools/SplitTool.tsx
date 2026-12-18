import { useMemo, useState } from "react";
import {
  FileText,
  Files,
  Layers,
  RefreshCw,
  Scissors,
  Trash2,
} from "lucide-react";
import type { PickedFile, ToolProps } from "@/types";
import {
  Button,
  Dropzone,
  IconButton,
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
  extractToDocuments,
  getPdfPageCount,
  parsePageList,
  parseRangeGroups,
} from "@/lib/pdfops";

type SplitMode = "extract" | "chunks" | "ranges";

const MODES: Array<{ id: SplitMode; title: string; desc: string; icon: typeof Layers }> = [
  {
    id: "extract",
    title: "استخراج صفحات",
    desc: "اختر صفحات محددة واحصل عليها في ملف PDF واحد.",
    icon: Layers,
  },
  {
    id: "chunks",
    title: "تقسيم كل N صفحات",
    desc: "قسّم الملف إلى أجزاء متساوية الحجم تلقائياً.",
    icon: Files,
  },
  {
    id: "ranges",
    title: "تقسيم إلى نطاقات",
    desc: "كل نطاق تكتبه يُحفظ في ملف PDF مستقل.",
    icon: Scissors,
  },
];

interface SplitPlan {
  groups: number[][] | null;
  count: number;
  label: string;
  error: string;
}

export default function SplitTool({ notify, onBack, onResult }: ToolProps) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [mode, setMode] = useState<SplitMode>("extract");
  const [extractText, setExtractText] = useState("");
  const [chunkText, setChunkText] = useState("2");
  const [rangesText, setRangesText] = useState("");
  const [busy, setBusy] = useState(false);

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
      setExtractText("");
      setRangesText("");
      setChunkText(String(Math.min(2, count)));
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
      // useFile يتولى حالته الخاصة
      setChecking(false);
    }
  };

  const plan: SplitPlan = useMemo(() => {
    if (!file || !pageCount) return { groups: null, count: 0, label: "", error: "" };

    if (mode === "extract") {
      if (!extractText.trim()) return { groups: null, count: 0, label: "", error: "" };
      try {
        const pages = parsePageList(extractText, pageCount);
        if (!pages.length) throw new Error("لم يتم تحديد أي صفحات.");
        return { groups: [pages], count: 1, label: "", error: "" };
      } catch (err) {
        return { groups: null, count: 0, label: "", error: errorMessage(err) };
      }
    }

    if (mode === "chunks") {
      if (!chunkText.trim()) return { groups: null, count: 0, label: "", error: "أدخل عدد الصفحات لكل جزء." };
      const size = Number(chunkText);
      if (!Number.isInteger(size) || size < 1) {
        return { groups: null, count: 0, label: "", error: "أدخل عدداً صحيحاً أكبر من صفر." };
      }
      const groups: number[][] = [];
      for (let start = 0; start < pageCount; start += size) {
        const group: number[] = [];
        for (let p = start; p < Math.min(start + size, pageCount); p++) group.push(p);
        groups.push(group);
      }
      return { groups, count: groups.length, label: "", error: "" };
    }

    if (!rangesText.trim()) return { groups: null, count: 0, label: "", error: "" };
    try {
      const groups = parseRangeGroups(rangesText, pageCount);
      return { groups, count: groups.length, label: "", error: "" };
    } catch (err) {
      return { groups: null, count: 0, label: "", error: errorMessage(err) };
    }
  }, [file, pageCount, mode, extractText, chunkText, rangesText]);

  const description = useMemo(() => {
    if (!plan.groups) return "";
    if (mode === "extract") return `سيتم إنشاء ملف PDF واحد يحتوي على ${plan.groups[0].length} صفحة.`;
    if (mode === "chunks") return `سيتم تقسيم ${pageCount} صفحة إلى ${plan.count} أجزاء.`;
    return `سيتم إنشاء ${plan.count} ملف PDF مستقل، كل نطاق في ملف.`;
  }, [plan, mode, pageCount]);

  const runSplit = async () => {
    if (busy || !file || !plan.groups) return;
    setBusy(true);
    try {
      const docs = await extractToDocuments(file.bytes, plan.groups);

      if (docs.length === 1) {
        const saved = await saveSingleArtifact(docs[0], "pdf");
        setFile(null);
        setPageCount(0);
        onResult({
          title: mode === "extract" ? "تم استخراج الصفحات بنجاح" : "تم تقسيم الملف بنجاح",
          note:
            mode === "extract"
              ? `تم استخراج ${plan.groups[0].length} صفحة من أصل ${pageCount} صفحة في ملف PDF مستقل.`
              : "تم إنشاء جزء واحد يحتوي على جميع الصفحات المطلوبة.",
          outputs: [saved],
          openable: { name: saved.name, bytes: docs[0], size: docs[0].byteLength },
        });
        return;
      }

      const archive = await saveArchive(docs.map((bytes) => ({ bytes })), "pdf");
      setFile(null);
      setPageCount(0);
      const listed = archive.innerNames.length > 6
        ? `${archive.innerNames.slice(0, 6).join("، ")}…`
        : archive.innerNames.join("، ");
      onResult({
        title: `تم إنشاء ${docs.length} ملفات PDF بنجاح`,
        note: `تم حفظ ${docs.length} ملفات بأسماء متسلسلة داخل الأرشيف ${archive.artifact.name}: ${listed}`,
        outputs: [archive.artifact],
        openable: { name: archive.innerNames[0], bytes: docs[0], size: docs[0].byteLength },
      });
    } catch (err) {
      notify(errorMessage(err, "تعذّر تقسيم الملف."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="تقسيم واستخراج الصفحات"
      subtitle="احصل على الصفحات التي تريدها فقط، أو قسّم ملفك الكبير إلى أجزاء مستقلة بأسماء تلقائية متسلسلة."
      icon={<Scissors size={26} />}
      accent="from-amber-500 to-orange-600"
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
                  onClick={() => {
                    setFile(null);
                    setPageCount(0);
                  }}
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
                disabled={checking || busy}
                title="اسحب ملف PDF هنا لتقسيمه"
                hint="ملف واحد فقط. سيتم قراءة عدد الصفحات تلقائياً ثم تختار طريقة التقسيم."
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-black text-ink">اختر طريقة التقسيم</h2>
                  <p className="mt-0.5 text-[10.5px] leading-5 text-muted">
                    يمكنك استخراج الصفحات المطلوبة فقط، أو توليد عدة ملفات من الملف نفسه.
                  </p>
                </div>
                <span className="chip chip-muted">الملف: {pageCount} صفحة</span>
              </div>

              <div className="mt-3.5 grid gap-2.5 sm:grid-cols-3" role="group" aria-label="طريقة التقسيم">
                {MODES.map((m) => {
                  const Icon = m.icon;
                  const active = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      aria-pressed={active}
                      disabled={busy}
                      className={cx(
                        "flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-right transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50",
                        active
                          ? "border-amber-400/70 bg-amber-500/[0.08] shadow-[0_16px_34px_-26px_rgba(245,158,11,.8)]"
                          : "border-line bg-surface2/55 hover:border-amber-400/40 hover:bg-surface2"
                      )}
                    >
                      <span
                        className={cx(
                          "grid h-9 w-9 place-items-center rounded-xl text-white shadow-md",
                          active ? "bg-gradient-to-br from-amber-500 to-orange-600" : "bg-gradient-to-br from-slate-500 to-slate-700 opacity-80"
                        )}
                      >
                        <Icon size={17} />
                      </span>
                      <span>
                        <span className={cx("block text-[11.5px] font-extrabold", active ? "text-ink" : "text-ink/90")}>
                          {m.title}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-5 text-muted">{m.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-line bg-surface2/55 p-3.5">
                {mode === "extract" ? (
                  <>
                    <label htmlFor="split-extract" className="field-label">
                      الصفحات المطلوبة
                    </label>
                    <input
                      id="split-extract"
                      dir="ltr"
                      className="field ltr text-left"
                      placeholder="1-3, 5, 8-10"
                      value={extractText}
                      onChange={(e) => setExtractText(e.target.value)}
                      disabled={busy}
                      spellCheck={false}
                      autoComplete="off"
                    />
                    <p className="mt-1.5 text-[10px] leading-5 text-muted">
                      استخدم الفاصلة بين النطاقات والشرطة للنطاق. مثال: <span dir="ltr">1-3, 5, 8-10</span> — يدعم أيضاً الأرقام العربية.
                    </p>
                  </>
                ) : mode === "chunks" ? (
                  <>
                    <label htmlFor="split-chunks" className="field-label">
                      عدد الصفحات في كل جزء
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="split-chunks"
                        dir="ltr"
                        type="number"
                        min={1}
                        max={Math.max(1, pageCount)}
                        className="field ltr !w-28 text-center"
                        value={chunkText}
                        onChange={(e) => setChunkText(e.target.value)}
                        disabled={busy}
                      />
                      {[1, 2, 5, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setChunkText(String(n))}
                          disabled={busy}
                          className={cx(
                            "h-9 min-w-[52px] rounded-xl border px-3 text-[10.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50",
                            chunkText === String(n)
                              ? "border-amber-400/70 bg-amber-500/10 text-ink"
                              : "border-line bg-surface text-muted hover:text-ink"
                          )}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[10px] leading-5 text-muted">
                      مثال: {pageCount} صفحة مقسّمة كل {Number(chunkText) > 0 ? Number(chunkText) : "N"} صفحة ={" "}
                      {plan.count || "…"} ملف/ملفات.
                    </p>
                  </>
                ) : (
                  <>
                    <label htmlFor="split-ranges" className="field-label">
                      نطاقات الأجزاء
                    </label>
                    <input
                      id="split-ranges"
                      dir="ltr"
                      className="field ltr text-left"
                      placeholder="1-3, 4-6, 7-9"
                      value={rangesText}
                      onChange={(e) => setRangesText(e.target.value)}
                      disabled={busy}
                      spellCheck={false}
                      autoComplete="off"
                    />
                    <p className="mt-1.5 text-[10px] leading-5 text-muted">
                      كل مفصول بفاصلة يمثّل جزءاً مستقلاً. مثال: <span dir="ltr">1-3, 4-6, 7-9</span> ينتج 3 ملفات PDF.
                    </p>
                  </>
                )}

                {plan.error ? (
                  <p role="alert" className="mt-2 text-[10.5px] font-bold leading-5 text-rose-600 dark:text-rose-300">
                    {plan.error}
                  </p>
                ) : plan.groups ? (
                  <p className="mt-2.5 text-[10.5px] font-extrabold leading-5 text-emerald-700 dark:text-emerald-300">
                    {description}
                  </p>
                ) : (
                  <p className="mt-2.5 text-[10.5px] leading-5 text-muted">
                    {mode === "extract" ? "أدخل أرقام الصفحات لعرض الملخص." : mode === "ranges" ? "أدخل النطاقات لعرض الملخص." : ""}
                  </p>
                )}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-4">
          <section className="panel p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-900/20">
                <Scissors size={17} />
              </span>
              <div>
                <h2 className="text-[14px] font-black text-ink">ملخص التقسيم</h2>
                <p className="text-[10px] font-semibold text-muted">راجع الناتج قبل الحفظ</p>
              </div>
            </div>

            <dl className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">الملف الأصلي</dt>
                <dd className="max-w-[170px] truncate text-[11px] font-black text-ink" title={file?.name}>
                  {file ? file.name : "لم يُختر بعد"}
                </dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">صفحات الملف</dt>
                <dd className="text-[13px] font-black text-ink">{pageCount || "—"}</dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">نوع الناتج</dt>
                <dd className="text-[11.5px] font-black text-ink">
                  {!plan.groups ? "—" : plan.count === 1 ? "ملف PDF واحد" : `${plan.count} ملفات داخل ZIP`}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-2xl border border-[#e6ad55]/20 bg-[#e6ad55]/[0.06] px-3.5 py-3 text-[10px] leading-5 text-muted">
              عند إنتاج أكثر من ملف، ستُجمع الملفات في أرشيف ZIP واحد وتُسمّى تلقائياً برقم متسلسل مثل{" "}
              <span dir="ltr" className="inline-block rounded-md bg-surface px-1.5 py-0.5 font-bold text-ink">
                ALG-PDF-STUDIO_001.pdf
              </span>
              .
            </div>

            <Button
              variant="gold"
              size="lg"
              icon={busy ? <Spinner className="h-4 w-4" /> : <Scissors size={18} />}
              onClick={() => void runSplit()}
              disabled={busy || !file || !plan.groups}
              className="mt-4 w-full"
            >
              {busy ? "جارٍ تجهيز الملفات…" : mode === "extract" ? "استخراج الصفحات وحفظ الناتج" : "تقسيم الملف وحفظ الناتج"}
            </Button>
            {!file ? (
              <p className="mt-2 text-center text-[10px] font-semibold text-muted">اختر ملف PDF أولاً للبدء.</p>
            ) : !plan.groups ? (
              <p className="mt-2 text-center text-[10px] font-semibold text-muted">أكمل الحقول المطلوبة أعلاه.</p>
            ) : null}
          </section>
        </aside>
      </div>
    </ToolShell>
  );
}
