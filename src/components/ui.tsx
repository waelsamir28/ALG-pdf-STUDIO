import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  FileText,
  LayoutGrid,
  Loader2,
  SlidersHorizontal,
  UploadCloud,
  X,
} from "lucide-react";
import type {
  LicenseState,
  PickedFile,
  PrintPreset,
  ResultInfo,
  ToolProps,
} from "@/types";
import { usePdfThumbnail, type PdfDoc } from "@/lib/pdf";
import { pickFiles, readDroppedFiles } from "@/lib/platform";

/* ------------------------------- أدوات مساعدة ------------------------------- */

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/* --------------------------------- الشعار --------------------------------- */

export function BrandMark({
  size = 44,
  className = "",
  title = "ALG - PDF STUDIO",
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const bg = `alg-bg-${uid}`;
  const gold = `alg-gold-${uid}`;
  const cyan = `alg-cyan-${uid}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label={title}
      focusable="false"
    >
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#17365a" />
          <stop offset="0.55" stopColor="#0b1a2e" />
          <stop offset="1" stopColor="#060d18" />
        </linearGradient>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe3b4" />
          <stop offset="0.5" stopColor="#eab45f" />
          <stop offset="1" stopColor="#c58832" />
        </linearGradient>
        <linearGradient id={cyan} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8beaf6" />
          <stop offset="1" stopColor="#0e9bcf" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="17" fill={`url(#${bg})`} stroke="rgba(125,211,252,.28)" strokeWidth="1.4" />
      <path
        d="M36 11.5H22.5A5.5 5.5 0 0 0 17 17v30a5.5 5.5 0 0 0 5.5 5.5h20A5.5 5.5 0 0 0 48 47V25.5L36 11.5Z"
        fill="rgba(255,255,255,.055)"
        stroke={`url(#${cyan})`}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M36 11.5V21a4 4 0 0 0 4 4h8" fill="none" stroke={`url(#${cyan})`} strokeWidth="2" strokeLinejoin="round" />
      <path
        d="M24.4 43.2 31.3 27.5h3.1l6.9 15.7h-4.1l-1.35-3.3h-6.05l-1.35 3.3h-4.05Zm6.0-6.5h3.25L32 32.4l-1.6 4.3Z"
        fill={`url(#${gold})`}
      />
      <circle cx="47.2" cy="48" r="5" fill="#0b1626" stroke={`url(#${gold})`} strokeWidth="1.6" />
      <path d="m44.9 48 1.6 1.6 3.2-3.3" fill="none" stroke="#f7d999" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.71.306 1.263.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

/* --------------------------------- الأزرار --------------------------------- */

type ButtonVariant =
  | "gold"
  | "primary"
  | "secondary"
  | "ghost"
  | "hero-ghost"
  | "green"
  | "outline"
  | "danger";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  gold:
    "bg-gradient-to-l from-[#d79a3f] via-[#e9b45f] to-[#f7d89b] text-[#111a2b] shadow-[0_14px_32px_-14px_rgba(230,173,85,.85)] hover:brightness-[1.06] hover:-translate-y-0.5 active:translate-y-0",
  primary:
    "bg-gradient-to-l from-[#0284c7] to-[#0d9488] text-white shadow-[0_14px_32px_-16px_rgba(14,165,233,.95)] hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0",
  secondary:
    "border border-line bg-surface text-ink hover:border-[#e6ad55]/55 hover:bg-surface2",
  ghost: "text-muted hover:bg-surface2 hover:text-ink",
  "hero-ghost":
    "border border-white/15 bg-white/[0.06] text-white backdrop-blur hover:border-white/25 hover:bg-white/[0.12]",
  green:
    "bg-[#1fa855] text-white shadow-[0_14px_30px_-16px_rgba(31,168,85,.9)] hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0",
  outline:
    "border border-dashed border-[#e6ad55]/55 bg-transparent text-[#9a6a22] hover:bg-[#e6ad55]/10 dark:text-[#f6d38f]",
  danger:
    "border border-rose-500/25 bg-rose-500/10 text-rose-600 hover:bg-rose-500/15 dark:text-rose-300",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-9 gap-1.5 rounded-xl px-3.5 text-[11px]",
  md: "h-11 gap-2 rounded-xl px-5 text-[12.5px]",
  lg: "h-[52px] gap-2.5 rounded-2xl px-6 text-[13.5px]",
};

export function Button({
  variant = "primary",
  size = "md",
  icon,
  iconAfter,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconAfter?: ReactNode;
}) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex select-none items-center justify-center whitespace-nowrap font-extrabold transition-all duration-200 focus-visible:ring-2 focus-visible:ring-cyan-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent disabled:pointer-events-none disabled:opacity-45 disabled:saturate-50 disabled:shadow-none",
        BUTTON_SIZES[size],
        BUTTON_VARIANTS[variant],
        className
      )}
    >
      {icon ? <span className="grid shrink-0 place-items-center">{icon}</span> : null}
      {children}
      {iconAfter ? <span className="grid shrink-0 place-items-center">{iconAfter}</span> : null}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={cx("anim-spin shrink-0", className)} aria-hidden="true" />;
}

export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10", className)}>
      <div
        className="h-full rounded-full bg-gradient-to-l from-[#0ea5e9] via-[#14b8a6] to-[#e6ad55] transition-[width] duration-300"
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-cyan-400/60",
        checked
          ? "border-[#e6ad55]/70 bg-gradient-to-l from-[#d79a3f] to-[#f1c778]"
          : "border-line bg-black/10 dark:bg-white/10"
      )}
    >
      <span
        className={cx(
          "absolute top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full bg-white shadow transition-all duration-200",
          checked ? "right-[3px] shadow-[0_2px_8px_rgba(0,0,0,.35)]" : "right-[22px]"
        )}
      />
    </button>
  );
}

/* --------------------------------- النوافذ --------------------------------- */

export function Modal({
  open,
  onClose,
  children,
  className = "",
  ariaLabel,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  ariaLabel: string;
  dismissible?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, dismissible]);

  if (!open) return null;

  return createPortal(
    <div
      className="no-print anim-fade-up fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-[#02060d]/78 p-3 backdrop-blur-[4px] sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose();
      }}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={cx(
          "anim-pop my-auto w-full rounded-[26px] border border-line bg-surface text-ink shadow-[0_45px_140px_-24px_rgba(0,0,0,.8)]",
          className
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

export function IconButton({
  label,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:pointer-events-none disabled:opacity-35",
        className
      )}
    >
      {children}
    </button>
  );
}

/* ---------------------------- منطقة السحب والإفلات ---------------------------- */

export function Dropzone({
  kind,
  multiple = false,
  onFiles,
  title,
  hint,
  icon,
  compact = false,
  disabled = false,
}: {
  kind: "pdf" | "images";
  multiple?: boolean;
  onFiles: (files: PickedFile[]) => void;
  title?: string;
  hint?: string;
  icon?: ReactNode;
  compact?: boolean;
  disabled?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const depth = useRef(0);

  const allowed = kind === "pdf" ? ["pdf"] : ["jpg", "jpeg", "png"];
  const acceptLabel = kind === "pdf" ? "ملفات PDF" : "صور JPG أو PNG";
  const acceptAttr = kind === "pdf" ? ".pdf,application/pdf" : ".jpg,.jpeg,.png,image/jpeg,image/png";

  const accept = (files: PickedFile[]) => {
    if (disabled) return;
    const ok: PickedFile[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (allowed.includes(ext)) ok.push(file);
      else rejected.push(file.name);
    }
    setError(rejected.length ? `تم تجاهل ${rejected.length} ملف غير مدعوم. المسموح: ${acceptLabel} فقط.` : "");
    if (ok.length) onFiles(ok);
  };

  const browse = async () => {
    if (disabled || picking) return;
    setPicking(true);
    try {
      const files = await pickFiles({ kind, multiple });
      accept(files);
    } finally {
      setPicking(false);
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label={title || `اسحب ${acceptLabel} هنا أو اضغط للاختيار`}
      onClick={() => void browse()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          void browse();
        }
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current += 1;
        if (!disabled) setDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        depth.current -= 1;
        if (depth.current <= 0) {
          depth.current = 0;
          setDragging(false);
        }
      }}
      onDrop={async (e) => {
        e.preventDefault();
        depth.current = 0;
        setDragging(false);
        if (disabled) return;
        const files = await readDroppedFiles(e.dataTransfer.files);
        accept(files);
      }}
      className={cx(
        "group relative flex w-full cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed text-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50",
        compact ? "px-4 py-4" : "px-5 py-7 sm:py-8",
        dragging
          ? "border-[#e6ad55] bg-[#e6ad55]/[0.09] shadow-[inset_0_0_0_1px_rgba(230,173,85,.25)]"
          : "border-line bg-surface2/55 hover:border-[#e6ad55]/55 hover:bg-surface2",
        disabled && "pointer-events-none opacity-50"
      )}
    >
      <span
        className={cx(
          "grid place-items-center rounded-2xl text-white shadow-[0_16px_30px_-16px_rgba(14,165,233,.9)] transition-transform duration-200 group-hover:-translate-y-0.5",
          compact ? "h-10 w-10 bg-gradient-to-br from-cyan-500 to-sky-600" : "h-14 w-14 bg-gradient-to-br from-cyan-500 to-sky-700"
        )}
      >
        {icon || <UploadCloud size={compact ? 18 : 24} />}
      </span>
      <div className="max-w-xl">
        <p className={cx("font-extrabold text-ink", compact ? "text-[12.5px]" : "text-sm sm:text-[15px]")}>
          {title || `اسحب ${acceptLabel} هنا`}
        </p>
        <p className={cx("mt-1 leading-6 text-muted", compact ? "text-[10.5px]" : "text-[11.5px]")}>
          {hint || "يمكنك إفلات الملفات مباشرة من سطح المكتب، أو الضغط لاختيارها."}
        </p>
      </div>
      <span className="chip chip-muted gap-1.5">
        {picking ? <Spinner className="h-3 w-3" /> : <UploadCloud size={12} />}
        {picking ? "جارٍ فتح نافذة الملفات…" : "تصفّح الملفات"}
      </span>
      {error ? (
        <p role="alert" className="max-w-xl text-[11px] font-bold text-rose-500 dark:text-rose-300">
          {error}
        </p>
      ) : null}
      <span className="sr-only">{acceptAttr}</span>
    </div>
  );
}

/* ------------------------------ المصغّرات الكسولة ------------------------------ */

export function PdfThumb({
  pdf,
  pageNumber,
  width = 170,
  rotation = 0,
  className = "",
  lazy = true,
}: {
  pdf: PdfDoc | null;
  pageNumber: number;
  width?: number;
  rotation?: number;
  className?: string;
  lazy?: boolean;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!lazy);

  useEffect(() => {
    if (!lazy || visible) return;
    const el = holder.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "320px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [lazy, visible, pdf, pageNumber]);

  const src = usePdfThumbnail(visible ? pdf : null, pageNumber, width, rotation);

  return (
    <div ref={holder} className={cx("flex w-full items-center justify-center overflow-hidden rounded-lg bg-white", className)}>
      {src ? (
        <img src={src} alt={`الصفحة ${pageNumber}`} className="block h-auto w-full select-none" draggable={false} />
      ) : (
        <div className="aspect-[210/297] w-full animate-pulse bg-slate-200/80 dark:bg-slate-700/40" />
      )}
    </div>
  );
}

/* ------------------------------- هيكل الأدوات ------------------------------- */

export function ToolShell({
  title,
  subtitle,
  icon,
  accent = "from-cyan-500 to-sky-700",
  onBack,
  children,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  accent?: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1300px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] font-bold text-muted transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-cyan-400/50"
        >
          <ArrowRight size={14} />
          العودة إلى لوحة الأدوات
        </button>

        <div className="mt-4 flex items-start gap-3.5 sm:gap-4">
          <div
            className={cx(
              "grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-[0_18px_34px_-18px_rgba(14,165,233,.9)] sm:h-14 sm:w-14",
              accent
            )}
          >
            {icon}
          </div>
          <div className="min-w-0 pt-0.5">
            <h1 className="text-balance text-xl font-black leading-tight text-ink sm:text-[26px]">{title}</h1>
            <p className="mt-1 max-w-3xl text-pretty text-[12px] leading-6 text-muted sm:text-[13px]">{subtitle}</p>
          </div>
        </div>

        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

/* ---------------------------- حالة الترخيص والتسميات ---------------------------- */

export type BadgeTone = "amber" | "emerald" | "rose" | "slate";

export function daysText(daysLeft: number): string {
  const n = Math.max(0, Math.floor(daysLeft || 0));
  if (n <= 0) return "انتهت الفترة";
  if (n === 1) return "يوم واحد متبقٍ";
  if (n === 2) return "يومان متبقيان";
  if (n <= 10) return `${n} أيام متبقية`;
  return `${n} يوماً متبقياً`;
}

export function licenseBadge(state: LicenseState | null): { label: string; tone: BadgeTone } {
  if (!state) return { label: "جارٍ التحقق من الترخيص…", tone: "slate" };
  if (state.status === "licensed") return { label: "مرخّص مدى الحياة", tone: "emerald" };
  if (state.status === "trial") return { label: `تجريبي · ${daysText(state.daysLeft)}`, tone: "amber" };
  if (state.status === "expired") return { label: "انتهت الفترة التجريبية", tone: "rose" };
  return { label: "يلزم ضبط تاريخ الجهاز", tone: "rose" };
}

export function ToneDot({ tone }: { tone: BadgeTone }) {
  const cls: Record<BadgeTone, string> = {
    amber: "bg-[#e6ad55] shadow-[0_0_10px_rgba(230,173,85,.85)]",
    emerald: "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.8)]",
    rose: "bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,.8)]",
    slate: "bg-slate-400",
  };
  return <span className={cx("inline-block h-1.5 w-1.5 rounded-full", cls[tone])} aria-hidden="true" />;
}

export function PresetIcon({ preset, className = "h-4 w-4" }: { preset: PrintPreset; className?: string }) {
  if (preset.booklet) return <BookOpen className={className} />;
  if (preset.id === "preset-duplex") return <Copy className={className} />;
  if (preset.id === "preset-two-up" || preset.pagesPerSheet > 1) return <LayoutGrid className={className} />;
  return <SlidersHorizontal className={className} />;
}

/* --------------------------- نافذة نتيجة العملية --------------------------- */

export function ResultSummaryBody({ result }: { result: ResultInfo }) {
  return (
    <>
      <div className="flex items-start gap-4 border-b border-line p-5 sm:p-6">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_16px_34px_-18px_rgba(16,185,129,.9)]">
          <CheckCircle2 size={28} />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold tracking-wide text-emerald-600 dark:text-emerald-300">تمت العملية بنجاح</p>
          <h3 className="mt-1 text-lg font-black text-ink sm:text-xl">{result.title || "تم إنشاء ملفك الجديد"}</h3>
          <p className="mt-1 text-[12px] leading-6 text-muted">
            {result.note || "تم حفظ الناتج تلقائياً باسم متسلسل داخل مجلد ALG-PDF-STUDIO."}
          </p>
        </div>
        <button
          type="button"
          aria-label="إغلاق"
          className="mr-auto grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface2 hover:text-ink"
          onClick={() => {
            const ev = new CustomEvent("alg:close-result");
            window.dispatchEvent(ev);
          }}
        >
          <X size={16} />
        </button>
      </div>
      <div className="space-y-3 p-5 sm:p-6">
        <p className="text-[11px] font-extrabold text-muted">الملفات الناتجة</p>
        {result.outputs.map((out, index) => (
          <div key={out.name + index} className="flex items-center gap-3 rounded-2xl border border-line bg-surface2/70 px-3.5 py-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e6ad55]/15 text-[#b98334] dark:text-[#f6d38f]">
              <FileText size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-extrabold text-ink" title={out.name}>
                {out.name}
              </p>
              <p className="mt-0.5 truncate text-[10px] text-muted">
                {out.path ? `تم الحفظ في: ${out.path}` : "تم الحفظ تلقائياً في مجلد التنزيلات"}
              </p>
            </div>
            <span className="chip shrink-0 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">محفوظ</span>
          </div>
        ))}
      </div>
    </>
  );
}

/* ------------------------------ تسمية الأخطاء ------------------------------ */

export type { ToolProps };
