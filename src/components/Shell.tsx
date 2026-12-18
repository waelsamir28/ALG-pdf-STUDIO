import type { CSSProperties, ReactNode } from "react";
import {
  BookOpenText,
  KeyRound,
  LayoutDashboard,
  Minus,
  Moon,
  Square,
  Sun,
  WifiOff,
  X,
} from "lucide-react";
import type { LicenseState, Theme, View } from "@/types";
import {
  api,
  openExternal,
  PROGRAM_NAME,
  supportMessage,
  SUPPORT_NAME,
  SUPPORT_PHONE,
  whatsappUrl,
} from "@/lib/platform";
import {
  BrandMark,
  ToneDot,
  WhatsAppIcon,
  cx,
  licenseBadge,
} from "@/components/ui";

export type HeaderPage = "dashboard" | "reader" | "activate";

/* ------------------------------ شريط العنوان المخصص ------------------------------ */

export function TitleBar({
  license,
  onWindowAction,
}: {
  license: LicenseState | null;
  onWindowAction?: () => void;
}) {
  const badge = licenseBadge(license);
  const run = (action: "minimize" | "toggleMaximize" | "close") => {
    if (api) {
      api[action]();
    } else {
      onWindowAction?.();
    }
  };
  const toneText: Record<string, string> = {
    amber: "border-[#e6ad55]/25 bg-[#e6ad55]/10 text-[#f1c778]",
    emerald: "border-emerald-400/25 bg-emerald-400/10 text-emerald-200",
    rose: "border-rose-400/25 bg-rose-400/10 text-rose-200",
    slate: "border-white/10 bg-white/[0.04] text-slate-300",
  };

  return (
    <div
      dir="ltr"
      className="drag-region relative z-50 flex h-9 shrink-0 select-none items-center justify-between bg-[#090d16] text-slate-300"
    >
      <div className="flex min-w-0 items-center gap-2.5 pl-3">
        <BrandMark size={19} />
        <span className="text-[10.5px] font-black tracking-[0.16em] text-slate-100">
          ALG <span className="text-[#e6ad55]">-</span> PDF STUDIO
        </span>
        <span className="mx-0.5 hidden h-3.5 w-px bg-white/15 sm:block" />
        <span
          dir="rtl"
          className={cx(
            "hidden items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9.5px] font-bold sm:inline-flex",
            toneText[badge.tone]
          )}
        >
          <ToneDot tone={badge.tone} />
          {badge.label}
        </span>
      </div>

      <div className="no-drag flex h-full shrink-0 items-stretch" style={{ WebkitAppRegion: "no-drag" } as CSSProperties}>
        <button
          type="button"
          aria-label="تصغير النافذة"
          title="تصغير"
          onClick={() => run("minimize")}
          className="grid w-11 place-items-center text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:bg-white/10 focus-visible:outline-none"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          aria-label="تكبير النافذة أو استعادتها"
          title="تكبير"
          onClick={() => run("toggleMaximize")}
          className="grid w-11 place-items-center text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:bg-white/10 focus-visible:outline-none"
        >
          <Square size={11} />
        </button>
        <button
          type="button"
          aria-label="إغلاق النافذة"
          title="إغلاق"
          onClick={() => run("close")}
          className="group grid w-11 place-items-center text-slate-300 transition-colors hover:bg-[#e81123] hover:text-white focus-visible:bg-[#e81123] focus-visible:outline-none"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

/* -------------------------------- الهيدر الرئيسي -------------------------------- */

const NAV_ITEMS: Array<{ page: HeaderPage; label: string; icon: ReactNode }> = [
  { page: "dashboard", label: "لوحة الأدوات", icon: <LayoutDashboard size={15} /> },
  { page: "reader", label: "القارئ والطباعة", icon: <BookOpenText size={15} /> },
  { page: "activate", label: "تفعيل البرنامج", icon: <KeyRound size={15} /> },
];

export function AppHeader({
  view,
  theme,
  onNavigate,
  onToggleTheme,
}: {
  view: View;
  theme: Theme;
  onNavigate: (page: HeaderPage) => void;
  onToggleTheme: () => void;
}) {
  const active: HeaderPage = view.name === "tool" ? "dashboard" : view.name;

  return (
    <header className="relative z-40 shrink-0 overflow-hidden border-b border-white/[0.07] bg-[linear-gradient(112deg,#0b1322_0%,#0f172a_42%,#1a2940_100%)] text-white shadow-[0_18px_45px_-28px_rgba(2,6,23,.95)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(520px 190px at 88% 0%, rgba(14,165,233,.22), transparent 66%), radial-gradient(420px 170px at 10% 110%, rgba(230,173,85,.13), transparent 66%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.32]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(115deg, rgba(255,255,255,.035) 0 1px, transparent 1px 52px)",
        }}
      />
      <div className="relative flex h-[76px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate("dashboard")}
          className="flex min-w-0 shrink-0 items-center gap-3 rounded-2xl text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e6ad55]/60"
          aria-label="العودة إلى لوحة الأدوات"
        >
          <span className="relative shrink-0">
            <span aria-hidden="true" className="absolute -inset-2 rounded-[22px] bg-cyan-400/15 blur-xl" />
            <BrandMark size={50} className="relative drop-shadow-[0_10px_18px_rgba(2,8,23,.55)]" />
          </span>
          <span className="min-w-0">
            <span dir="ltr" className="block whitespace-nowrap text-[19px] font-black leading-none tracking-[0.02em] sm:text-[22px]">
              ALG <span className="text-[#e6ad55]">-</span> PDF STUDIO
            </span>
            <span className="mt-1.5 hidden text-[10.5px] font-semibold tracking-wide text-slate-300/85 sm:block">
              استوديو PDF الاحترافي · يعمل محلياً 100%
            </span>
          </span>
        </button>

        <nav
          aria-label="التنقل الرئيسي"
          className="mx-auto hidden items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.045] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,.06)] backdrop-blur-sm md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = active === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                aria-current={isActive ? "page" : undefined}
                className={cx(
                  "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-[11.5px] font-extrabold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60 lg:px-4",
                  isActive
                    ? "bg-gradient-to-l from-[#d79a3f] via-[#e9b45f] to-[#f4d193] text-[#111a2b] shadow-[0_10px_22px_-12px_rgba(230,173,85,.9)]"
                    : "text-slate-300 hover:bg-white/[0.08] hover:text-white"
                )}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mr-auto flex shrink-0 items-center gap-2 md:mr-0">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/[0.07] px-2.5 py-1.5 text-[9.5px] font-bold text-emerald-200/90 2xl:inline-flex">
            <WifiOff size={12} />
            يعمل دون إنترنت
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "التبديل إلى الوضع النهاري" : "التبديل إلى الوضع الليلي"}
            title={theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.055] text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,.06)] transition-all duration-200 hover:border-[#e6ad55]/45 hover:bg-white/[0.1] hover:text-[#f6d38f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e6ad55]/60"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>

      {/* شريط تنقل مصغّر للشاشات الصغيرة */}
      <nav
        aria-label="التنقل الرئيسي المصغّر"
        className="relative flex items-center gap-1 overflow-x-auto border-t border-white/[0.06] px-3 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = active === item.page;
          return (
            <button
              key={item.page}
              type="button"
              onClick={() => onNavigate(item.page)}
              aria-current={isActive ? "page" : undefined}
              className={cx(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[11px] font-extrabold transition-colors",
                isActive ? "bg-[#e6ad55] text-[#111a2b]" : "text-slate-300 hover:bg-white/10"
              )}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

/* --------------------------------- التذييل --------------------------------- */

export function AppFooter() {
  const openWhatsApp = () => {
    void openExternal(whatsappUrl(supportMessage()));
  };

  return (
    <footer className="relative z-30 flex h-11 shrink-0 items-center justify-between gap-3 border-t border-white/[0.06] bg-[#0f172a] px-4 text-[10.5px] text-slate-400 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <BrandMark size={17} />
        <span dir="ltr" className="whitespace-nowrap font-extrabold tracking-wide text-slate-200">
          {PROGRAM_NAME}
        </span>
        <span className="hidden truncate text-slate-500 lg:inline">· استوديو ملفات PDF الاحترافي</span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="hidden whitespace-nowrap text-slate-400 md:inline">
          الدعم الفني: <span className="font-bold text-slate-200">{SUPPORT_NAME}</span>
          <span className="mx-1.5 text-[#e6ad55]/80">|</span>
          <span dir="ltr" className="inline-block font-bold tracking-wide text-slate-200">
            {SUPPORT_PHONE}
          </span>
        </span>
        <button
          type="button"
          onClick={openWhatsApp}
          title="تواصل مع الدعم الفني عبر واتساب"
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#25d366]/25 bg-[#25d366]/10 px-2.5 text-[10px] font-extrabold text-[#7ee2a0] transition-colors hover:bg-[#25d366]/20 hover:text-[#b6f5c9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25d366]/50"
        >
          <WhatsAppIcon className="h-3.5 w-3.5" />
          تواصل عبر واتساب
        </button>
      </div>
    </footer>
  );
}
