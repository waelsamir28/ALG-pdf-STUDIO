import { useEffect, useState } from "react";
import {
  FileText,
  GripVertical,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
} from "lucide-react";
import type { PickedFile, ToolProps } from "@/types";
import {
  Button,
  Dropzone,
  IconButton,
  PdfThumb,
  Spinner,
  ToolShell,
  cx,
} from "@/components/ui";
import {
  errorMessage,
  formatBytes,
  pickFiles,
  saveSingleArtifact,
} from "@/lib/platform";
import { getPdfPageCount, transformPdf } from "@/lib/pdfops";
import { openPdfDocument, type PdfDoc } from "@/lib/pdf";

interface PageItem {
  id: string;
  /** فهرس الصفحة في الملف الأصلي (0-based) */
  index: number;
  /** تدوير تراكمي مُضاف إلى تدوير الصفحة الأصلي */
  rotation: number;
}

export default function OrganizeTool({ notify, onBack, onResult }: ToolProps) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [pdfDoc, setPdfDoc] = useState<PdfDoc | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  // تنظيف مستند pdf.js عند استبداله أو إغلاق الأداة
  useEffect(() => {
    return () => {
      if (pdfDoc) pdfDoc.destroy().catch(() => undefined);
    };
  }, [pdfDoc]);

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
      const doc = await openPdfDocument(candidate.bytes);
      setFile(candidate);
      setPageCount(count);
      setPages(
        Array.from({ length: count }, (_, i) => ({
          id: `page-${i}-${Date.now().toString(36)}`,
          index: i,
          rotation: 0,
        }))
      );
      setPdfDoc(doc);
    } catch (err) {
      notify(errorMessage(err, "تعذّر فتح الملف. تأكد من أنه PDF سليم."), "error");
    } finally {
      setChecking(false);
    }
  };

  const changeFile = async () => {
    if (checking || busy) return;
    setChecking(true);
    try {
      const files = await pickFiles({ kind: "pdf", multiple: false });
      await useFile(files[0]);
    } finally {
      setChecking(false);
    }
  };

  const removeFile = () => {
    setFile(null);
    setPageCount(0);
    setPages([]);
    setPdfDoc(null);
  };

  const rotate = (index: number, delta: number) => {
    setPages((prev) =>
      prev.map((page, i) => {
        if (i !== index) return page;
        const next = (((page.rotation + delta) % 360) + 360) % 360;
        return { ...page, rotation: next };
      })
    );
  };

  const remove = (index: number) => {
    setPages((prev) => prev.filter((_, i) => i !== index));
  };

  const reset = () => {
    if (!pageCount) return;
    setPages(
      Array.from({ length: pageCount }, (_, i) => ({
        id: `page-${i}-${Date.now().toString(36)}`,
        index: i,
        rotation: 0,
      }))
    );
  };

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    setPages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  };

  const removedCount = Math.max(0, pageCount - pages.length);

  const save = async () => {
    if (busy || !file || !pages.length) return;
    setBusy(true);
    try {
      const bytes = await transformPdf(
        file.bytes,
        pages.map((page) => ({ index: page.index, delta: page.rotation }))
      );
      const saved = await saveSingleArtifact(bytes, "pdf");
      const total = pages.length;
      clearAll();
      onResult({
        title: "تم حفظ النسخة الجديدة بنجاح",
        note: `تحتوي النسخة الجديدة على ${total} صفحة${removedCount ? `، بعد حذف ${removedCount} صفحة` : ""}. تم حفظ الملف باسم متسلسل جديد.`,
        outputs: [saved],
        openable: { name: saved.name, bytes, size: bytes.byteLength },
      });
    } catch (err) {
      notify(errorMessage(err, "تعذّر حفظ التغييرات. حاول مرة أخرى."), "error");
    } finally {
      setBusy(false);
    }
  };

  const clearAll = () => {
    setFile(null);
    setPageCount(0);
    setPages([]);
    setPdfDoc(null);
  };

  return (
    <ToolShell
      title="تدوير وترتيب الصفحات"
      subtitle="أعد ترتيب صفحات المستند بالسحب، احذف ما لا تحتاجه، واأدر الصفحات للحصول على النسخة المثالية قبل الحفظ."
      icon={<LayoutGrid size={26} />}
      accent="from-emerald-500 to-teal-700"
      onBack={onBack}
    >
      <div className="space-y-5">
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
                  {pageCount} صفحة أصلية · {formatBytes(file.size)}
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
                onClick={removeFile}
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
              title="اسحب ملف PDF هنا لترتيب صفحاته"
              hint="بعد فتح الملف ستظهر جميع الصفحات كمصغّرات. يمكنك السحب لإعادة الترتيب، والتدوير، والحذف."
              icon={<FileText size={24} />}
            />
          )}
          {checking && !file ? (
            <p className="mt-3 flex items-center gap-2 text-[11px] font-bold text-muted">
              <Spinner className="h-3.5 w-3.5 text-cyan-500" />
              جارٍ فتح الملف وتجهيز المصغّرات…
            </p>
          ) : null}
        </section>

        {file ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
              <div>
                <h2 className="text-[16px] font-black text-ink">الصفحات ({pages.length})</h2>
                <p className="mt-1 text-[11px] leading-6 text-muted">
                  اسحب البطاقة لنقل الصفحة إلى موضع جديد. التغييرات لا تُحفظ على الملف الأصلي إلا عند الضغط على «حفظ النسخة الجديدة».
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip chip-muted">المحذوفة: {removedCount}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<RefreshCw size={13} />}
                  onClick={reset}
                  disabled={busy || pages.length === pageCount}
                >
                  استعادة الكل
                </Button>
              </div>
            </div>

            {pages.length ? (
              <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                {pages.map((page, index) => (
                  <li
                    key={page.id}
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
                      "group relative flex flex-col overflow-hidden rounded-[20px] border bg-surface p-2 text-right shadow-[0_14px_34px_-30px_rgba(2,8,23,.7)] transition-all duration-200",
                      dragIndex === index ? "border-dashed border-faint opacity-50" : "border-line hover:-translate-y-0.5 hover:border-emerald-400/55",
                      overIndex === index && dragIndex !== null && dragIndex !== index
                        ? "border-emerald-400/80 ring-2 ring-emerald-400/25"
                        : ""
                    )}
                  >
                    <div className="relative flex min-h-[150px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                      <PdfThumb
                        pdf={pdfDoc}
                        pageNumber={page.index + 1}
                        width={230}
                        rotation={page.rotation}
                        lazy
                      />
                      <span className="absolute right-2 top-2 rounded-lg bg-[#0f172a]/85 px-2 py-0.5 text-[9.5px] font-black text-white shadow-sm backdrop-blur">
                        صفحة {page.index + 1}
                      </span>
                      <span
                        title="اسحب البطاقة لإعادة الترتيب"
                        aria-hidden="true"
                        className="absolute left-2 top-2 cursor-grab rounded-lg bg-white/92 p-1 text-slate-500 shadow-sm opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 active:cursor-grabbing"
                      >
                        <GripVertical size={13} />
                      </span>
                      {page.rotation ? (
                        <span className="absolute bottom-2 right-2 rounded-lg bg-emerald-600/90 px-2 py-0.5 text-[9px] font-black text-white backdrop-blur">
                          {page.rotation}°
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-1 px-0.5">
                      <span className="text-[9.5px] font-bold text-muted">
                        الترتيب <span dir="ltr">{index + 1}</span>
                      </span>
                      <span className="flex items-center gap-0.5">
                        <IconButton
                          label="تدوير بعكس عقارب الساعة"
                          onClick={() => rotate(index, -90)}
                          disabled={busy}
                          className="!h-8 !w-8"
                        >
                          <RotateCcw size={15} />
                        </IconButton>
                        <IconButton
                          label="تدوير مع عقارب الساعة"
                          onClick={() => rotate(index, 90)}
                          disabled={busy}
                          className="!h-8 !w-8"
                        >
                          <RotateCw size={15} />
                        </IconButton>
                        <IconButton
                          label="حذف الصفحة"
                          onClick={() => remove(index)}
                          disabled={busy}
                          className="!h-8 !w-8 hover:!bg-rose-500/10 hover:!text-rose-500"
                        >
                          <Trash2 size={15} />
                        </IconButton>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="panel flex flex-col items-center justify-center gap-3 px-5 py-12 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20 dark:text-rose-300">
                  <Trash2 size={25} />
                </span>
                <h2 className="text-[15px] font-black text-ink">حذفت جميع الصفحات</h2>
                <p className="max-w-md text-[11.5px] leading-6 text-muted">
                  لا يمكن حفظ مستند بدون صفحات. يمكنك استعادة الصفحات الأصلية للبدء من جديد.
                </p>
                <Button variant="secondary" size="sm" icon={<RefreshCw size={13} />} onClick={reset}>
                  استعادة جميع الصفحات
                </Button>
              </div>
            )}

            <div className="sticky bottom-3 z-20">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-line bg-surface/95 px-4 py-3.5 shadow-[0_24px_60px_-28px_rgba(2,8,23,.75)] backdrop-blur-md">
                <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] font-semibold text-muted">
                  <span>
                    الباقي: <span className="font-black text-ink">{pages.length}</span> من {pageCount}
                  </span>
                  <span>
                    المحذوف: <span className="font-black text-ink">{removedCount}</span>
                  </span>
                  <span>
                    المُدار: <span className="font-black text-ink">{pages.filter((p) => p.rotation !== 0).length}</span>
                  </span>
                  {pages.length ? (
                    <span className="hidden text-faint sm:inline">سيُحفظ الناتج باسم متسلسل جديد ولا يُعدّل الملف الأصلي.</span>
                  ) : null}
                </div>
                <Button
                  variant="gold"
                  size="md"
                  icon={busy ? <Spinner className="h-4 w-4" /> : <Save size={16} />}
                  onClick={() => void save()}
                  disabled={busy || !pages.length}
                  className="min-w-[190px]"
                >
                  {busy ? "جارٍ حفظ التعديلات…" : "حفظ النسخة الجديدة"}
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </ToolShell>
  );
}
