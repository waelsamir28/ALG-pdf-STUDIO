import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  FileImage,
  FolderOpen,
  ImagePlus,
  Layers,
  LayoutGrid,
  Printer,
  Scissors,
  ShieldCheck,
  Sparkles,
  Stamp,
  WifiOff,
  Zap,
} from "lucide-react";
import type { LicenseState, PrintPreset, ToolId } from "@/types";
import {
  Button,
  PresetIcon,
  WhatsAppIcon,
  cx,
  daysText,
  licenseBadge,
} from "@/components/ui";
import {
  formatDateAr,
  openExternal,
  supportMessage,
  whatsappUrl,
} from "@/lib/platform";

interface DashboardProps {
  license: LicenseState | null;
  presets: PrintPreset[];
  currentPdfName?: string | null;
  onTool: (tool: ToolId) => void;
  onOpenPdf: () => void;
  onActivate: () => void;
  onQuickPrint: (presetId: string) => void;
  onAddPreset: () => void;
}

interface ToolMeta {
  id: ToolId;
  title: string;
  desc: string;
  icon: typeof Layers;
  accent: string;
  iconBg: string;
  hover: string;
  index: string;
}

const TOOLS: ToolMeta[] = [
  {
    id: "merge",
    title: "دمج ملفات PDF",
    desc: "اجمع عدة ملفات في مستند واحد مرتّب، مع إعادة ترتيب الملفات بالسحب والإفلات.",
    icon: Layers,
    accent: "text-cyan-600 dark:text-cyan-300",
    iconBg: "from-cyan-500 to-sky-700",
    hover: "hover:border-cyan-400/55 hover:shadow-[0_26px_55px_-28px_rgba(14,165,233,.55)]",
    index: "01",
  },
  {
    id: "split",
    title: "تقسيم واستخراج الصفحات",
    desc: "استخرج صفحات محددة، أو قسّم الملف إلى أجزاء متساوية أو إلى نطاقات مستقلة.",
    icon: Scissors,
    accent: "text-amber-600 dark:text-amber-300",
    iconBg: "from-amber-500 to-orange-600",
    hover: "hover:border-amber-400/55 hover:shadow-[0_26px_55px_-28px_rgba(245,158,11,.5)]",
    index: "02",
  },
  {
    id: "images",
    title: "تحويل الصور إلى PDF",
    desc: "حوّل صور JPG وPNG إلى مستند أنيق بمقاسات A4 أو A3 أو A5 مع التحكم في الهوامش.",
    icon: ImagePlus,
    accent: "text-violet-600 dark:text-violet-300",
    iconBg: "from-violet-500 to-fuchsia-600",
    hover: "hover:border-violet-400/55 hover:shadow-[0_26px_55px_-28px_rgba(139,92,246,.5)]",
    index: "03",
  },
  {
    id: "toimages",
    title: "تصدير الصفحات كصور",
    desc: "حوّل أي صفحة PDF إلى صورة PNG أو JPG بدقة عالية تصل إلى 300 نقطة/إنش.",
    icon: FileImage,
    accent: "text-rose-600 dark:text-rose-300",
    iconBg: "from-rose-500 to-pink-600",
    hover: "hover:border-rose-400/55 hover:shadow-[0_26px_55px_-28px_rgba(244,63,94,.5)]",
    index: "04",
  },
  {
    id: "organize",
    title: "تدوير وترتيب الصفحات",
    desc: "أدر الصفحات، احذف ما لا تحتاجه، وأعد ترتيبها بالسحب قبل حفظ نسخة جديدة.",
    icon: LayoutGrid,
    accent: "text-emerald-600 dark:text-emerald-300",
    iconBg: "from-emerald-500 to-teal-700",
    hover: "hover:border-emerald-400/55 hover:shadow-[0_26px_55px_-28px_rgba(16,185,129,.5)]",
    index: "05",
  },
  {
    id: "watermark",
    title: "العلامة المائية والترقيم",
    desc: "أضف علامة مائية عربية أنيقة ورقّماً للصفحات بأماكن وأنماط متعددة بضغطة واحدة.",
    icon: Stamp,
    accent: "text-indigo-600 dark:text-indigo-300",
    iconBg: "from-indigo-500 to-blue-700",
    hover: "hover:border-indigo-400/55 hover:shadow-[0_26px_55px_-28px_rgba(99,102,241,.5)]",
    index: "06",
  },
];

function HeroArt() {
  return (
    <div className="relative mx-auto h-[270px] w-full max-w-[390px] select-none" aria-hidden="true">
      <div className="absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="absolute right-10 top-6 h-36 w-36 rounded-full bg-[#e6ad55]/15 blur-2xl" />

      <div className="absolute left-1/2 top-1/2 h-[224px] w-[160px] -translate-x-1/2 -translate-y-1/2 rotate-[14deg] rounded-2xl border border-white/15 bg-[linear-gradient(160deg,#233a55,#0f1f35)] p-3 opacity-70 shadow-2xl">
        <div className="h-2 w-16 rounded-full bg-white/25" />
        <div className="mt-3 space-y-1.5">
          <div className="h-1 w-full rounded-full bg-white/15" />
          <div className="h-1 w-4/5 rounded-full bg-white/12" />
          <div className="h-1 w-2/3 rounded-full bg-white/10" />
        </div>
        <div className="absolute bottom-4 left-4 right-4 h-16 rounded-lg bg-white/[0.06]" />
      </div>

      <div className="absolute left-1/2 top-1/2 h-[236px] w-[168px] -translate-x-[62%] -translate-y-[46%] -rotate-[12deg] rounded-2xl border border-white/20 bg-white p-3 opacity-95 shadow-[0_26px_50px_-18px_rgba(0,0,0,.65)]">
        <div className="flex items-center justify-between">
          <div className="h-2 w-14 rounded-full bg-slate-800/80" />
          <div className="h-4 w-8 rounded-md bg-gradient-to-br from-amber-400 to-amber-600" />
        </div>
        <div className="mt-4 space-y-2">
          <div className="h-1.5 w-full rounded-full bg-slate-300" />
          <div className="h-1.5 w-5/6 rounded-full bg-slate-200" />
          <div className="h-1.5 w-2/3 rounded-full bg-slate-200" />
        </div>
        <div className="absolute bottom-4 left-4 right-4 grid grid-cols-2 gap-1.5">
          <div className="h-14 rounded-lg bg-slate-100" />
          <div className="h-14 rounded-lg bg-slate-100" />
        </div>
      </div>

      <div className="anim-float absolute left-1/2 top-1/2 h-[246px] w-[178px] -translate-x-1/2 -translate-y-1/2 -rotate-[3deg] overflow-hidden rounded-[22px] border border-white/40 bg-white text-slate-900 shadow-[0_34px_70px_-22px_rgba(0,0,0,.8)]">
        <div className="flex items-center gap-2 bg-[#0f172a] px-4 py-3 text-white">
          <span className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-cyan-400 to-sky-600">
            <Layers size={13} />
          </span>
          <span dir="ltr" className="text-[9px] font-black tracking-[0.14em]">
            ALG - PDF STUDIO
          </span>
        </div>
        <div className="px-4 pt-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[9px] font-extrabold text-slate-400">مستند نهائي</p>
              <p className="mt-0.5 text-[13px] font-black text-slate-800">تقرير المشروع</p>
            </div>
            <span className="rounded-md bg-[#e6ad55]/20 px-1.5 py-0.5 text-[8px] font-black text-[#a4712a]">PDF</span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-slate-200" />
            <div className="h-1.5 w-5/6 rounded-full bg-slate-200" />
            <div className="h-1.5 w-11/12 rounded-full bg-slate-100" />
            <div className="h-1.5 w-2/3 rounded-full bg-slate-100" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <div className="h-12 rounded-lg bg-gradient-to-br from-slate-100 to-slate-200" />
            <div className="h-12 rounded-lg bg-gradient-to-br from-cyan-100 to-slate-100" />
            <div className="h-12 rounded-lg bg-gradient-to-br from-amber-100 to-slate-100" />
          </div>
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[8px] font-bold text-slate-400">
          <span>جاهز للمشاركة</span>
          <CheckCircle2 size={12} className="text-emerald-500" />
        </div>
      </div>

      <div className="absolute -right-1 top-7 flex items-center gap-2 rounded-2xl border border-white/15 bg-[#0a1526]/85 px-3 py-2 text-white shadow-[0_18px_36px_-16px_rgba(0,0,0,.8)] backdrop-blur-md sm:right-0">
        <span className="grid h-7 w-7 place-items-center rounded-xl bg-cyan-400/15 text-cyan-300">
          <ShieldCheck size={15} />
        </span>
        <span>
          <span className="block text-[10px] font-extrabold">خصوصية كاملة</span>
          <span className="block text-[8px] font-semibold text-slate-400">لا رفع للسحابة</span>
        </span>
      </div>

      <div className="absolute -left-1 bottom-9 flex items-center gap-2 rounded-2xl border border-white/15 bg-[#0a1526]/85 px-3 py-2 text-white shadow-[0_18px_36px_-16px_rgba(0,0,0,.8)] backdrop-blur-md sm:left-0">
        <span className="grid h-7 w-7 place-items-center rounded-xl bg-[#e6ad55]/15 text-[#f3c77e]">
          <Printer size={15} />
        </span>
        <span>
          <span className="block text-[10px] font-extrabold">طباعة احترافية</span>
          <span className="block text-[8px] font-semibold text-slate-400">بوكليت · وجهين · 2 في صفحة</span>
        </span>
      </div>

      <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[8.5px] font-bold text-slate-300 backdrop-blur">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.9)]" />
        100% معالجة محلية
      </div>
    </div>
  );
}

function LicenseSideCard({
  license,
  onActivate,
}: {
  license: LicenseState | null;
  onActivate: () => void;
}) {
  const badge = licenseBadge(license);
  const status = license?.status;

  return (
    <section className="panel overflow-hidden p-5" aria-label="حالة الترخيص">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-extrabold text-muted">حالة النسخة</p>
        <span
          className={cx(
            "chip border",
            badge.tone === "emerald"
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
              : badge.tone === "amber"
                ? "border-[#e6ad55]/25 bg-[#e6ad55]/10 text-[#a4712a] dark:text-[#f6d38f]"
                : badge.tone === "rose"
                  ? "border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                  : "border-line bg-surface2 text-muted"
          )}
        >
          <span
            className={cx(
              "h-1.5 w-1.5 rounded-full",
              badge.tone === "emerald"
                ? "bg-emerald-500"
                : badge.tone === "amber"
                  ? "bg-[#e6ad55]"
                  : "bg-rose-500"
            )}
          />
          {status === "licensed" ? "كاملة" : status === "trial" ? "تجريبية" : license ? "تتطلب تفعيلاً" : "…"}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div
          className={cx(
            "grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg",
            status === "licensed"
              ? "from-emerald-500 to-teal-700 shadow-emerald-900/20"
              : status === "trial"
                ? "from-[#d79a3f] to-[#f1c778] text-[#142033] shadow-amber-900/20"
                : "from-rose-500 to-rose-700 shadow-rose-900/20"
          )}
        >
          {status === "licensed" ? (
            <BadgeCheck size={24} />
          ) : status === "trial" ? (
            <Clock size={23} />
          ) : (
            <AlertTriangle size={23} />
          )}
        </div>
        <div className="min-w-0">
          {status === "licensed" ? (
            <>
              <h3 className="text-[15px] font-black leading-tight text-ink">نسخة مفعّلة بالكامل</h3>
              <p className="mt-1 text-[10.5px] leading-5 text-muted">تفعيل مدى الحياة على هذا الجهاز.</p>
            </>
          ) : status === "trial" ? (
            <>
              <h3 className="text-[15px] font-black leading-tight text-ink">
                {daysText(license?.daysLeft ?? 0)}
              </h3>
              <p className="mt-1 text-[10.5px] leading-5 text-muted">
                فترة تجريبية مجانية · تنتهي {formatDateAr(license?.expiresAt)}
              </p>
            </>
          ) : status === "expired" ? (
            <>
              <h3 className="text-[15px] font-black leading-tight text-ink">انتهت الفترة التجريبية</h3>
              <p className="mt-1 text-[10.5px] leading-5 text-muted">
                فعّل نسختك الكاملة لمتابعة استخدام جميع الأدوات.
              </p>
            </>
          ) : status === "tampered" ? (
            <>
              <h3 className="text-[15px] font-black leading-tight text-ink">تحقق من تاريخ الجهاز</h3>
              <p className="mt-1 text-[10.5px] leading-5 text-muted">
                {license?.message || "أعد ضبط التاريخ الصحيح ثم أعد تشغيل البرنامج."}
              </p>
            </>
          ) : (
            <>
              <h3 className="text-[15px] font-black leading-tight text-ink">جارٍ التحقق…</h3>
              <p className="mt-1 text-[10.5px] leading-5 text-muted">نقرأ بيانات الترخيص المحفوظة على جهازك.</p>
            </>
          )}
        </div>
      </div>

      {status === "trial" && license ? (
        <div className="mt-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#d79a3f] to-[#f4d193] transition-[width] duration-500"
              style={{ width: `${Math.max(4, Math.min(100, (license.daysLeft / Math.max(1, license.trialDays)) * 100))}%` }}
            />
          </div>
          <p className="mt-1.5 text-[9.5px] font-semibold text-faint">
            المتبقي {license.daysLeft} من {license.trialDays} أيام
          </p>
        </div>
      ) : null}

      <Button
        variant={status === "licensed" ? "secondary" : "gold"}
        size="sm"
        className="mt-4 w-full"
        onClick={onActivate}
        icon={status === "licensed" ? <CheckCircle2 size={14} /> : <Sparkles size={14} />}
      >
        {status === "licensed" ? "عرض بيانات الترخيص" : status === "trial" ? "تفعيل النسخة الكاملة" : "تفعيل البرنامج"}
      </Button>
    </section>
  );
}

function QuickPrintCard({
  presets,
  currentPdfName,
  onQuickPrint,
  onAddPreset,
}: {
  presets: PrintPreset[];
  currentPdfName?: string | null;
  onQuickPrint: (presetId: string) => void;
  onAddPreset: () => void;
}) {
  return (
    <section className="panel p-5" aria-label="الطباعة السريعة">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-700 text-white shadow-md shadow-cyan-900/20">
            <Printer size={15} />
          </span>
          <h2 className="text-[13px] font-black text-ink">الطباعة السريعة</h2>
        </div>
        <span className="chip chip-muted">بضغطة واحدة</span>
      </div>
      <p className="mt-2.5 text-[10.5px] leading-5 text-muted">
        أزرار جاهزة للإعدادات الأكثر استخداماً. اختر الزر ليتم تجهيز الملف وإرساله للطابعة.
      </p>

      {currentPdfName ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] px-2.5 py-2">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate text-[10px] font-bold text-emerald-700 dark:text-emerald-300" title={currentPdfName}>
            جاهز للطباعة: {currentPdfName}
          </span>
        </div>
      ) : null}

      <div className="mt-3.5 grid gap-2">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onQuickPrint(preset.id)}
            title={`${preset.name} — ${preset.hint || ""}`}
            className="group flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface2/70 px-3 py-2.5 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-[#e6ad55]/55 hover:bg-[#e6ad55]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface text-cyan-600 shadow-sm ring-1 ring-line transition-colors group-hover:text-[#b98334] dark:text-cyan-300 dark:group-hover:text-[#f6d38f]">
              <PresetIcon preset={preset} className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-extrabold text-ink">{preset.name}</span>
              <span className="mt-0.5 block truncate text-[9px] font-semibold text-muted">
                {preset.hint || `${preset.paper} · ${preset.pagesPerSheet} في ورقة`}
              </span>
            </span>
            {preset.custom ? (
              <span className="chip shrink-0 bg-[#e6ad55]/15 text-[9px] text-[#a4712a] dark:text-[#f6d38f]">مخصص</span>
            ) : (
              <ArrowLeft size={13} className="shrink-0 text-faint transition-transform group-hover:-translate-x-0.5 group-hover:text-[#e6ad55]" />
            )}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onAddPreset}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#e6ad55]/45 px-3 py-2.5 text-[10.5px] font-extrabold text-[#986821] transition-colors hover:border-[#e6ad55]/80 hover:bg-[#e6ad55]/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e6ad55]/50 dark:text-[#f6d38f]"
      >
        <span className="text-base leading-none">+</span>
        إضافة زر طباعة مخصص
      </button>
    </section>
  );
}

function WhyAlgCard() {
  const items = [
    {
      icon: <ShieldCheck size={15} />,
      title: "خصوصية مطلقة",
      desc: "ملفاتك لا تفارق جهازك ولا تُرسل إلى أي خادم.",
      color: "text-emerald-600 dark:text-emerald-300",
      bg: "bg-emerald-500/10",
    },
    {
      icon: <Zap size={15} />,
      title: "سرعة استثنائية",
      desc: "محرك PDF.js يعرض الملفات الكبيرة بأداء سلس.",
      color: "text-[#b98334] dark:text-[#f6d38f]",
      bg: "bg-[#e6ad55]/10",
    },
    {
      icon: <WifiOff size={15} />,
      title: "يعمل دون إنترنت",
      desc: "جميع الأدوات تعمل محلياً 100% دون أي اتصال.",
      color: "text-cyan-600 dark:text-cyan-300",
      bg: "bg-cyan-500/10",
    },
  ];
  return (
    <section className="panel p-5" aria-label="لماذا ALG">
      <h2 className="text-[13px] font-black text-ink">لماذا ALG PDF STUDIO؟</h2>
      <ul className="mt-3.5 space-y-3">
        {items.map((item) => (
          <li key={item.title} className="flex items-start gap-2.5">
            <span className={cx("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl", item.bg, item.color)}>
              {item.icon}
            </span>
            <span>
              <span className="block text-[11px] font-extrabold text-ink">{item.title}</span>
              <span className="mt-0.5 block text-[10px] leading-5 text-muted">{item.desc}</span>
            </span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => void openExternal(whatsappUrl(supportMessage()))}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface2/60 px-3 py-2.5 text-[10.5px] font-extrabold text-ink transition-colors hover:border-[#25d366]/40 hover:bg-[#25d366]/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25d366]/45"
      >
        <WhatsAppIcon className="h-3.5 w-3.5 text-[#25b859]" />
        تحتاج مساعدة؟ تواصل مع الدعم الفني
      </button>
    </section>
  );
}

export default function Dashboard({
  license,
  presets,
  currentPdfName,
  onTool,
  onOpenPdf,
  onActivate,
  onQuickPrint,
  onAddPreset,
}: DashboardProps) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1500px] px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-6">
          {/* المحتوى الرئيسي */}
          <div className="min-w-0 space-y-5">
            <section className="anim-fade-up relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-[linear-gradient(118deg,#07101e_0%,#0c1a2e_44%,#12293f_100%)] p-5 text-white shadow-[0_30px_70px_-34px_rgba(2,8,23,.9)] sm:p-7 lg:p-8">
              <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-24 -top-28 h-80 w-80 rounded-full opacity-80 blur-3xl"
                style={{ background: "radial-gradient(circle, rgba(14,165,233,.35), transparent 66%)" }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-32 right-1/3 h-72 w-72 rounded-full opacity-70 blur-3xl"
                style={{ background: "radial-gradient(circle, rgba(230,173,85,.22), transparent 66%)" }}
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-[#e6ad55]/50 to-transparent" />

              <div className="relative grid items-center gap-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(280px,0.92fr)]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ad55]/25 bg-[#e6ad55]/10 px-3 py-1 text-[10px] font-extrabold text-[#f3c77e]">
                      <Sparkles size={12} />
                      استوديو ملفات PDF الاحترافي
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/[0.07] px-3 py-1 text-[10px] font-bold text-emerald-200/90">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      جاهز للعمل الآن
                    </span>
                  </div>

                  <h1 className="mt-4 text-balance text-[28px] font-black leading-[1.32] tracking-tight sm:text-[36px] lg:text-[41px]">
                    كل ما تحتاجه لملفات <span className="bg-gradient-to-l from-[#e6ad55] via-[#f7d89b] to-[#e9b45f] bg-clip-text text-transparent">PDF</span>
                    <br />
                    في مكانٍ واحد، وباحترافية.
                  </h1>
                  <p className="mt-3.5 max-w-[550px] text-pretty text-[12.5px] font-medium leading-7 text-slate-300/90 sm:text-[13px]">
                    ادمج، قسّم، حوّل، رتّب واطبع ملفاتك بجودة احترافية — كل شيء يتم محلياً على جهازك، دون رفع لأي ملف ودون الحاجة إلى إنترنت.
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="gold"
                      size="lg"
                      icon={<Layers size={17} />}
                      onClick={() => onTool("merge")}
                      className="min-w-[160px]"
                    >
                      ابدأ الدمج الآن
                    </Button>
                    <Button
                      variant="hero-ghost"
                      size="lg"
                      icon={<FolderOpen size={17} />}
                      onClick={onOpenPdf}
                      className="min-w-[150px]"
                    >
                      افتح ملف PDF
                    </Button>
                  </div>

                  <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[10.5px] font-semibold text-slate-300/85">
                    <li className="flex items-center gap-1.5">
                      <Check size={13} className="text-emerald-300" />
                      بدون رفع للسحابة
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check size={13} className="text-emerald-300" />
                      بدون تسجيل أو حساب
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check size={13} className="text-emerald-300" />
                      يدعم العربية والملفات الكبيرة
                    </li>
                  </ul>
                </div>

                <HeroArt />
              </div>
            </section>

            <section aria-labelledby="tools-heading">
              <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
                <div>
                  <div className="flex items-center gap-2 text-[#b98334] dark:text-[#e6ad55]">
                    <span className="h-px w-5 bg-[#e6ad55]/70" />
                    <span className="text-[10px] font-extrabold tracking-[0.18em]">TOOLBOX</span>
                  </div>
                  <h2 id="tools-heading" className="mt-1.5 text-[22px] font-black tracking-tight text-ink sm:text-[24px]">
                    أدواتك الأساسية
                  </h2>
                  <p className="mt-1 text-[11.5px] leading-6 text-muted">
                    ست أدوات قوية تغنيك عن عشرات البرامج، كلها تعمل على جهازك مباشرة.
                  </p>
                </div>
                <span className="chip chip-muted gap-1.5 px-3 py-1.5">
                  <ShieldCheck size={12} className="text-emerald-500" />
                  معالجة محلية 100%
                </span>
              </div>

              <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {TOOLS.map((tool, i) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onTool(tool.id)}
                      style={{ animationDelay: `${Math.min(i * 45, 220)}ms` }}
                      className={cx(
                        "anim-fade-up group relative flex min-h-[172px] flex-col items-start overflow-hidden rounded-[22px] border border-line bg-surface p-5 text-right shadow-[0_14px_38px_-30px_rgba(2,8,23,.6)] transition-all duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50",
                        tool.hover
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -left-10 -top-10 h-28 w-28 rounded-full bg-current opacity-[0.06] blur-2xl transition-opacity duration-300 group-hover:opacity-[0.12]"
                      />
                      <span className="flex w-full items-start justify-between">
                        <span className={cx("grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-[0_14px_26px_-16px_rgba(2,8,23,.8)]", tool.iconBg)}>
                          <Icon size={21} strokeWidth={2} />
                        </span>
                        <span className="text-[10px] font-black tracking-[0.18em] text-faint/70">{tool.index}</span>
                      </span>

                      <span className="mt-3.5 block">
                        <span className="block text-[14px] font-black leading-6 text-ink">{tool.title}</span>
                        <span className="mt-1 block text-[10.5px] font-medium leading-[1.9] text-muted">{tool.desc}</span>
                      </span>

                      <span className={cx("mt-auto flex items-center gap-1.5 pt-3 text-[10.5px] font-extrabold", tool.accent)}>
                        ابدأ الأداة
                        <ArrowLeft size={13} className="transition-transform duration-200 group-hover:-translate-x-1" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* الشريط الجانبي */}
          <aside className="anim-fade-up flex min-w-0 flex-col gap-4 xl:sticky xl:top-0" aria-label="معلومات سريعة">
            <LicenseSideCard license={license} onActivate={onActivate} />
            <QuickPrintCard
              presets={presets}
              currentPdfName={currentPdfName}
              onQuickPrint={onQuickPrint}
              onAddPreset={onAddPreset}
            />
            <div className="hidden xl:block">
              <WhyAlgCard />
            </div>
          </aside>
        </div>

        <div className="mt-5 xl:hidden">
          <WhyAlgCard />
        </div>
      </div>
    </main>
  );
}
