import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileText,
  GripVertical,
  Layers,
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
  saveSingleArtifact,
} from "@/lib/platform";
import { getPdfPageCount, mergePdfs } from "@/lib/pdfops";

interface MergeItem extends PickedFile {
  id: string;
  pages: number;
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function MergeTool({ notify, onBack, onResult }: ToolProps) {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const stats = useMemo(() => {
    const totalPages = items.reduce((sum, item) => sum + item.pages, 0);
    const totalBytes = items.reduce((sum, item) => sum + item.size, 0);
    return { totalPages, totalBytes };
  }, [items]);

  const addFiles = async (files: PickedFile[]) => {
    if (!files.length) return;
    setAdding(true);
    const accepted: MergeItem[] = [];
    try {
      for (const file of files) {
        if (!/\.pdf$/i.test(file.name)) {
          notify(`تم تجاهل «${file.name}»: الملف ليس PDF.`, "error");
          continue;
        }
        try {
          const pages = await getPdfPageCount(file.bytes);
          if (pages < 1) throw new Error("الملف لا يحتوي على صفحات.");
          accepted.push({ ...file, id: newId(), pages });
        } catch (err) {
          notify(`تعذّرت إضافة «${file.name}»: ${errorMessage(err, "ملف PDF غير صالح.")}`, "error");
        }
      }
      if (accepted.length) setItems((prev) => [...prev, ...accepted]);
    } finally {
      setAdding(false);
    }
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

  const remove = (id: string) => setItems((prev) => prev.filter((item) => item.id !== id));

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  };

  const runMerge = async () => {
    if (busy) return;
    if (items.length < 2) {
      notify("أضف ملفَي PDF على الأقل لإتمام الدمج.", "info");
      return;
    }
    setBusy(true);
    try {
      const bytes = await mergePdfs(items.map((item) => ({ name: item.name, bytes: item.bytes })));
      const saved = await saveSingleArtifact(bytes, "pdf");
      setItems([]);
      onResult({
        title: "تم دمج الملفات بنجاح",
        note: `تم دمج ${items.length} ملفات (${stats.totalPages} صفحة) في مستند واحد بالترتيب الذي اخترته.`,
        outputs: [saved],
        openable: { name: saved.name, bytes, size: bytes.byteLength },
      });
    } catch (err) {
      notify(errorMessage(err, "تعذّر دمج الملفات. تأكد من أن جميع الملفات سليمة وغير محمية بكلمة مرور."), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="دمج ملفات PDF"
      subtitle="اجمع ملفاتك في مستند واحد أنيق. أضف الملفات، ثم رتّبها بالسحب والإفلات، وسيتولى البرنامج الباقي."
      icon={<Layers size={26} />}
      accent="from-cyan-500 to-sky-700"
      onBack={onBack}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="panel min-w-0 p-4 sm:p-5">
          <Dropzone
            kind="pdf"
            multiple
            compact={items.length > 0}
            onFiles={(files) => void addFiles(files)}
            disabled={busy || adding}
            title={items.length ? "أضف ملفات PDF أخرى" : "اسحب ملفات PDF هنا لبدء الدمج"}
            hint={
              items.length
                ? "أضف المزيد من الملفات في نفس القائمة، ثم اسحبها لإعادة الترتيب."
                : "يمكنك اختيار عدة ملفات مرة واحدة، أو إفلاتها مباشرة من سطح المكتب."
            }
            icon={<FileText size={items.length ? 18 : 24} />}
          />

          {adding ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface2/70 px-3 py-2 text-[11px] font-bold text-muted">
              <Spinner className="h-3.5 w-3.5 text-cyan-500" />
              جارٍ التحقق من الملفات المضافة وقراءة عدد الصفحات…
            </div>
          ) : null}

          {items.length ? (
            <>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-black text-ink">ترتيب الملفات</h2>
                  <p className="mt-0.5 text-[10.5px] leading-5 text-muted">
                    اسحب الملف لأسفل/أعلى لتغيير مكانه، أو استخدم الأسهم. سيُدمج المحتوى بهذا الترتيب.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setItems([])}
                  disabled={busy}
                  className="rounded-lg px-2 py-1 text-[10.5px] font-extrabold text-rose-600 transition-colors hover:bg-rose-500/10 disabled:opacity-40 dark:text-rose-300"
                >
                  مسح الكل
                </button>
              </div>

              <ul className="mt-3 space-y-2.5">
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
                      if (dragIndex === null) {
                        const raw = e.dataTransfer.getData("text/plain");
                        if (raw !== "") setDragIndex(Number(raw));
                      }
                      const from = dragIndex ?? (e.dataTransfer.getData("text/plain") !== "" ? Number(e.dataTransfer.getData("text/plain")) : null);
                      if (from !== null && Number.isFinite(from)) reorder(from, index);
                      setDragIndex(null);
                      setOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setOverIndex(null);
                    }}
                    className={cx(
                      "group flex items-center gap-2.5 rounded-2xl border bg-surface2/65 px-3 py-3 transition-all duration-200 sm:gap-3",
                      dragIndex === index ? "border-dashed border-faint opacity-55" : "border-line",
                      overIndex === index && dragIndex !== null && dragIndex !== index
                        ? "border-cyan-400/70 bg-cyan-500/[0.06] shadow-[0_14px_30px_-24px_rgba(14,165,233,.8)]"
                        : "hover:border-[#e6ad55]/40"
                    )}
                  >
                    <span
                      className="cursor-grab touch-none rounded-lg p-1 text-faint transition-colors hover:text-ink active:cursor-grabbing"
                      title="اسحب لتغيير الترتيب"
                      aria-hidden="true"
                    >
                      <GripVertical size={17} />
                    </span>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-cyan-500/15 to-sky-500/10 text-[11px] font-black text-cyan-700 ring-1 ring-cyan-500/20 dark:text-cyan-200">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <FileText size={13} className="shrink-0 text-rose-500 dark:text-rose-300" />
                        <span className="block truncate text-[12px] font-extrabold text-ink" title={item.name}>
                          {item.name}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[10px] font-semibold text-muted">
                        {item.pages} صفحة · {formatBytes(item.size)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5">
                      <IconButton
                        label="تحريك لأعلى"
                        onClick={() => move(index, -1)}
                        disabled={busy || index === 0}
                        className="!h-8 !w-8"
                      >
                        <ChevronUp size={15} />
                      </IconButton>
                      <IconButton
                        label="تحريك لأسفل"
                        onClick={() => move(index, 1)}
                        disabled={busy || index === items.length - 1}
                        className="!h-8 !w-8"
                      >
                        <ChevronDown size={15} />
                      </IconButton>
                      <IconButton
                        label="حذف الملف من القائمة"
                        onClick={() => remove(item.id)}
                        disabled={busy}
                        className="!h-8 !w-8 hover:!bg-rose-500/10 hover:!text-rose-500"
                      >
                        <Trash2 size={15} />
                      </IconButton>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              {[
                { title: "أضف ملفاتك", desc: "اختر ملفين أو أكثر من ملفات PDF." },
                { title: "رتّب بالترتيب المناسب", desc: "اسحب الملفات أو استخدم الأسهم." },
                { title: "احفظ الناتج تلقائياً", desc: "سيُحفظ باسم ALG-PDF-STUDIO_001.pdf." },
              ].map((step, i) => (
                <div key={step.title} className="rounded-2xl border border-line bg-surface2/55 px-3.5 py-3">
                  <span className="grid h-6 w-6 place-items-center rounded-lg bg-[#e6ad55]/15 text-[10px] font-black text-[#a4712a] dark:text-[#f6d38f]">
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
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-700 text-white shadow-md shadow-cyan-900/20">
                <Layers size={17} />
              </span>
              <div>
                <h2 className="text-[14px] font-black text-ink">ملخص الدمج</h2>
                <p className="text-[10px] font-semibold text-muted">نظرة سريعة قبل الإنشاء</p>
              </div>
            </div>

            <dl className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">عدد الملفات</dt>
                <dd className="text-[13px] font-black text-ink">{items.length}</dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">إجمالي الصفحات</dt>
                <dd className="text-[13px] font-black text-ink">{stats.totalPages}</dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface2/60 px-3.5 py-2.5">
                <dt className="text-[10.5px] font-bold text-muted">الحجم الكلي</dt>
                <dd className="text-[13px] font-black text-ink">{formatBytes(stats.totalBytes)}</dd>
              </div>
            </dl>

            <div className="mt-4 rounded-2xl border border-[#e6ad55]/20 bg-[#e6ad55]/[0.06] px-3.5 py-3 text-[10px] leading-5 text-muted">
              <span className="font-extrabold text-ink">التسمية التلقائية:</span> سيُقترح اسم متسلسل مثل{" "}
              <span dir="ltr" className="inline-block rounded-md bg-surface px-1.5 py-0.5 font-bold text-ink">
                ALG-PDF-STUDIO_001.pdf
              </span>{" "}
              ويُحفظ في مجلد التنزيلات.
            </div>

            <Button
              variant="gold"
              size="lg"
              icon={busy ? <Spinner className="h-4 w-4" /> : <Layers size={18} />}
              onClick={() => void runMerge()}
              disabled={busy || items.length < 2}
              className="mt-4 w-full"
            >
              {busy ? "جارٍ دمج الملفات…" : "دمج الملفات وحفظ الناتج"}
            </Button>
            {items.length === 1 ? (
              <p className="mt-2 text-center text-[10px] font-semibold text-[#a4712a] dark:text-[#f6d38f]">
                أضف ملفاً ثانياً لتفعيل زر الدمج.
              </p>
            ) : null}
          </section>
        </aside>
      </div>
    </ToolShell>
  );
}
