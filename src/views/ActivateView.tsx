import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  Clock,
  Copy,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "lucide-react";
import type { LicenseState } from "@/types";
import {
  Button,
  Spinner,
  WhatsAppIcon,
  cx,
  daysText,
  licenseBadge,
} from "@/components/ui";
import {
  PROGRAM_NAME,
  copyText,
  errorMessage,
  formatDateAr,
  openExternal,
  whatsappUrl,
  SUPPORT_NAME,
  SUPPORT_PHONE,
} from "@/lib/platform";
import {
  activateLicense,
  activationRequestText,
  normalizeHwid,
} from "@/lib/license";

interface ActivateViewProps {
  license: LicenseState | null;
  onActivated: (state: LicenseState) => void;
  onGoHome: () => void;
  notify: (message: string, tone?: "success" | "error" | "info") => void;
}

/**
 * نسمح بالكتابة اليدوية أو اللصق: البادئة ALG- والشرطات اختيارية،
 * ويتم حذف الرموز غير الصالحة فقط دون إعادة تنسيق تُفسد ما يكتبه المستخدم.
 */
function sanitizeCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9\s-]/g, "").slice(0, 32);
}

const BENEFITS = [
  "تفعيل مدى الحياة على جهازك — بلا اشتراكات متكررة.",
  "جميع الأدوات مفتوحة بلا حدود على الملفات.",
  "معالجة محلية 100% دون رفع أي ملف إلى الإنترنت.",
  "أولوية في الدعم الفني وتحديثات نسخة العميل.",
];

function ConfettiAndCelebration({
  hwid,
  onClose,
  onGoHome,
}: {
  hwid: string;
  onClose: () => void;
  onGoHome: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pieces = useMemo(() => {
    const palette = ["#e6ad55", "#f6d38f", "#2dd4bf", "#38bdf8", "#f472b6", "#fbbf24", "#a78bfa"];
    return Array.from({ length: 62 }, (_, i) => {
      const rand = (seed: number) => {
        const v = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
        return v - Math.floor(v);
      };
      return {
        left: `${(rand(1) * 100).toFixed(2)}%`,
        delay: `${(rand(2) * 1.1).toFixed(2)}s`,
        duration: `${(3.2 + rand(3) * 2.1).toFixed(2)}s`,
        drift: `${Math.round((rand(4) - 0.5) * 220)}px`,
        spin: `${Math.round(420 + rand(5) * 760)}deg`,
        size: Math.round(6 + rand(6) * 7),
        color: palette[i % palette.length],
        rounded: i % 3 === 0,
      };
    });
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تهنئة تفعيل النسخة الكاملة"
      className="fixed inset-0 z-[320] flex items-center justify-center overflow-hidden bg-[#02060d]/85 p-4 backdrop-blur-md"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {pieces.map((p, i) => (
          <span
            key={i}
            className="anim-confetti absolute top-0 block"
            style={
              {
                left: p.left,
                width: `${p.size}px`,
                height: `${p.rounded ? p.size : p.size * 1.7}px`,
                backgroundColor: p.color,
                borderRadius: p.rounded ? "999px" : "2px",
                "--drift": p.drift,
                "--spin": p.spin,
                "--duration": p.duration,
                "--delay": p.delay,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="anim-pop relative my-auto w-full max-w-[540px] overflow-hidden rounded-[30px] border border-[#e6ad55]/30 bg-[linear-gradient(158deg,#0b1524_0%,#102037_52%,#182b42_100%)] p-6 text-center text-white shadow-[0_50px_140px_-30px_rgba(0,0,0,.9)] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            backgroundImage:
              "radial-gradient(360px 200px at 50% 0%, rgba(230,173,85,.28), transparent 70%), radial-gradient(300px 220px at 0% 100%, rgba(14,165,233,.2), transparent 70%)",
          }}
        />
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-50" />

        <div className="relative">
          <div className="relative mx-auto grid h-20 w-20 place-items-center rounded-[26px] bg-gradient-to-br from-[#f7d89b] via-[#e6ad55] to-[#c58832] text-[#101a2b] shadow-[0_22px_45px_-18px_rgba(230,173,85,.9)] anim-pulse-gold">
            <BadgeCheck size={40} strokeWidth={1.9} />
          </div>

          <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#e6ad55]/25 bg-[#e6ad55]/10 px-3 py-1 text-[10px] font-extrabold text-[#f6d38f]">
            <Sparkles size={12} />
            مبروك التفعيل
          </span>

          <h2 className="mt-3 text-balance text-[30px] font-black leading-tight sm:text-[38px]">
            <span className="bg-gradient-to-l from-[#e6ad55] via-[#f7d89b] to-[#e9b45f] bg-clip-text text-transparent">
              نسختك الكاملة
            </span>{" "}
            جاهزة الآن
          </h2>
          <p className="mx-auto mt-2.5 max-w-md text-pretty text-[12px] leading-7 text-slate-300/90">
            تهانينا! تم تفعيل نسخة <span dir="ltr" className="font-extrabold text-white">{PROGRAM_NAME}</span> الكاملة بنجاح، وهي فعّالة على جهازك الحالي مدى الحياة.
          </p>

          <div className="mx-auto mt-4 flex max-w-md flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/[0.08] px-3 py-1.5 text-[10px] font-extrabold text-emerald-200">
              <Check size={12} />
              ترخيص مدى الحياة
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[10px] font-bold text-slate-200">
              <WifiOff size={12} />
              يعمل دون إنترنت
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[10px] font-bold text-slate-200">
              <ShieldCheck size={12} />
              جهاز واحد
            </span>
          </div>

          <div className="mx-auto mt-5 max-w-sm rounded-2xl border border-white/10 bg-black/15 px-4 py-3 text-right">
            <p className="text-[9px] font-extrabold text-slate-400">كود الجهاز المُفعّل</p>
            <p dir="ltr" className="mt-1 truncate text-center text-[12px] font-black tracking-[0.12em] text-[#f6d38f]">
              {hwid}
            </p>
          </div>

          <div className="mt-6 flex flex-col-reverse items-center justify-center gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 items-center justify-center rounded-xl px-4 text-[11.5px] font-extrabold text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              إغلاق
            </button>
            <Button
              variant="gold"
              size="lg"
              icon={<ArrowRight size={17} />}
              onClick={onGoHome}
              className="min-w-[210px]"
            >
              ابدأ العمل الآن
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function LicenseDetails({ license }: { license: LicenseState }) {
  return (
    <div className="mt-5 space-y-3">
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.07] px-4 py-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg shadow-emerald-900/20">
          <BadgeCheck size={21} />
        </span>
        <div>
          <p className="text-[12px] font-black text-ink">نسخة كاملة — مفعّلة بالكامل</p>
          <p className="mt-0.5 text-[10.5px] leading-5 text-muted">
            التفعيل مدى الحياة على هذا الجهاز، ولا يحتاج إلى اتصال بالإنترنت.
          </p>
        </div>
      </div>
      <dl className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface2/60 px-3.5 py-3">
          <dt className="text-[9.5px] font-extrabold text-muted">اسم البرنامج</dt>
          <dd dir="ltr" className="mt-1 text-right text-[11.5px] font-black text-ink">{PROGRAM_NAME}</dd>
        </div>
        <div className="rounded-2xl border border-line bg-surface2/60 px-3.5 py-3">
          <dt className="text-[9.5px] font-extrabold text-muted">تاريخ التفعيل</dt>
          <dd className="mt-1 text-[11.5px] font-black text-ink">{formatDateAr(license.activatedAt)}</dd>
        </div>
        <div className="rounded-2xl border border-line bg-surface2/60 px-3.5 py-3 sm:col-span-2">
          <dt className="text-[9.5px] font-extrabold text-muted">كود الجهاز الفريد (Hardware ID)</dt>
          <dd dir="ltr" className="mt-1 text-left text-[11.5px] font-black tracking-[0.1em] text-ink">{license.hwid || "—"}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function ActivateView({ license, onActivated, onGoHome, notify }: ActivateViewProps) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  const hwid = license?.hwid || "";
  const canCopy = Boolean(normalizeHwid(hwid));
  const isLicensed = license?.status === "licensed";
  const badge = licenseBadge(license);

  const copyHwid = async () => {
    if (!canCopy) return;
    const ok = await copyText(hwid);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      notify("تم نسخ كود الجهاز.", "success");
    } else {
      notify("تعذّر النسخ؛ يمكنك تحديد الكود ونسخه يدوياً.", "error");
    }
  };

  const requestOnWhatsApp = () => {
    if (!hwid) {
      notify("جارٍ قراءة كود الجهاز، حاول بعد لحظة.", "info");
      return;
    }
    void openExternal(whatsappUrl(activationRequestText(hwid)));
  };

  const submit = async () => {
    if (busy) return;
    const clean = code.trim();
    if (clean.length < 8) {
      setError("أدخل كود التفعيل الذي استلمته من الدعم الفني.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await activateLicense(clean);
      if (res.ok && res.state) {
        onActivated(res.state);
        setCode("");
        setCelebrate(true);
        notify("تم تفعيل النسخة الكاملة بنجاح.", "success");
      } else {
        setError(res.message || "كود التفعيل غير صحيح. تأكد من نسخ الكود كاملاً أو تواصل مع الدعم الفني.");
      }
    } catch (err) {
      setError(errorMessage(err, "تعذّر التحقق من كود التفعيل حالياً. حاول مرة أخرى."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1180px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
          {/* بطاقة التفعيل */}
          <section className="anim-fade-up panel overflow-hidden" aria-label="تفعيل البرنامج">
            <div className="relative overflow-hidden bg-[linear-gradient(120deg,#0b1322_0%,#0f1b2f_55%,#182b43_100%)] px-5 py-6 text-white sm:px-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-70"
                style={{
                  backgroundImage:
                    "radial-gradient(440px 190px at 90% 0%, rgba(230,173,85,.25), transparent 66%), radial-gradient(380px 180px at 0% 100%, rgba(14,165,233,.22), transparent 66%)",
                }}
              />
              <div className="relative flex items-start gap-4">
                <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#f7d89b] via-[#e6ad55] to-[#c58832] text-[#111a2b] shadow-[0_18px_36px_-16px_rgba(230,173,85,.9)]">
                  <KeyRound size={26} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold tracking-wide text-[#f3c77e]">ALG - PDF STUDIO</p>
                  <h1 className="mt-1 text-balance text-[24px] font-black leading-tight sm:text-[30px]">تفعيل البرنامج</h1>
                  <p className="mt-1.5 max-w-lg text-[12px] leading-7 text-slate-300/85">
                    {isLicensed
                      ? "نسختك مفعّلة بالكامل. يمكنك الاطلاع على بيانات الترخيص أدناه."
                      : "أرسل كود جهازك إلى الدعم الفني عبر واتساب، ثم أدخل كود التفعيل الذي تستلمه لتفعيل النسخة الكاملة مدى الحياة."}
                  </p>
                </div>
                <span
                  className={cx(
                    "mr-auto hidden shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-extrabold sm:inline-flex",
                    badge.tone === "emerald"
                      ? "border-emerald-300/20 bg-emerald-300/10 text-emerald-200"
                      : badge.tone === "amber"
                        ? "border-[#e6ad55]/25 bg-[#e6ad55]/10 text-[#f6d38f]"
                        : "border-rose-300/20 bg-rose-300/10 text-rose-200"
                  )}
                >
                  <span
                    className={cx(
                      "h-1.5 w-1.5 rounded-full",
                      badge.tone === "emerald" ? "bg-emerald-400" : badge.tone === "amber" ? "bg-[#e6ad55]" : "bg-rose-400"
                    )}
                  />
                  {badge.label}
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-7">
              {!license ? (
                <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface2/60 px-4 py-5">
                  <Spinner className="h-5 w-5 text-cyan-500" />
                  <p className="text-[12px] font-bold text-muted">جارٍ قراءة حالة الترخيص وكود الجهاز…</p>
                </div>
              ) : isLicensed ? (
                <>
                  <LicenseDetails license={license} />
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <Button variant="gold" size="md" icon={<Sparkles size={15} />} onClick={onGoHome}>
                      العودة إلى الأدوات
                    </Button>
                    <Button variant="secondary" size="md" icon={<Copy size={14} />} onClick={() => void copyHwid()} disabled={!canCopy}>
                      {copied ? "تم النسخ" : "نسخ كود الجهاز"}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  {(license.status === "expired" || license.status === "tampered") && (
                    <div
                      className={cx(
                        "mb-4 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[11.5px] font-bold leading-6",
                        license.status === "expired"
                          ? "border-rose-500/20 bg-rose-500/[0.07] text-rose-600 dark:text-rose-300"
                          : "border-[#e6ad55]/30 bg-[#e6ad55]/[0.08] text-[#8a5d1f] dark:text-[#f6d38f]"
                      )}
                    >
                      {license.status === "expired" ? (
                        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      ) : (
                        <Clock size={16} className="mt-0.5 shrink-0" />
                      )}
                      <span>
                        {license.status === "expired"
                          ? "انتهت الفترة التجريبية المجانية. فعّل البرنامج بكود التفعيل لمتابعة استخدام جميع الأدوات."
                          : license.message || "تم رصد تغيير غير صحيح في تاريخ الجهاز. أعد ضبط التاريخ الصحيح ثم أعد تشغيل البرنامج."}
                      </span>
                    </div>
                  )}

                  {license.status === "trial" && (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e6ad55]/25 bg-[#e6ad55]/[0.07] px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Clock size={16} className="shrink-0 text-[#b98334] dark:text-[#f6d38f]" />
                        <p className="text-[11.5px] font-bold text-ink">
                          لديك <span className="font-black text-[#a4712a] dark:text-[#f6d38f]">{daysText(license.daysLeft)}</span>{" "}
                          في النسخة التجريبية المجانية.
                        </p>
                      </div>
                      <span className="text-[10px] font-semibold text-muted">تنتهي في {formatDateAr(license.expiresAt)}</span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label htmlFor="alg-program-name" className="field-label">
                        <Lock size={12} />
                        اسم البرنامج
                      </label>
                      <input
                        id="alg-program-name"
                        dir="ltr"
                        className="field h-12 text-center text-[15px] font-black tracking-[0.06em]"
                        value={PROGRAM_NAME}
                        readOnly
                        aria-readonly="true"
                      />
                    </div>

                    <div>
                      <div className="field-label !mb-1.5 !justify-between">
                        <span className="flex items-center gap-1.5">
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#e6ad55]" />
                          كود الجهاز الفريد (Hardware ID)
                        </span>
                        <span className="text-[9.5px] font-semibold text-faint">ثابت لهذا الجهاز</span>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <input
                          id="alg-hwid"
                          dir="ltr"
                          readOnly
                          aria-label="كود الجهاز الفريد"
                          value={hwid || "جارٍ القراءة…"}
                          className="field h-12 flex-1 !bg-[#0f172a]/[0.04] text-center text-[13px] font-black tracking-[0.16em] dark:!bg-white/[0.035]"
                        />
                        <button
                          type="button"
                          onClick={() => void copyHwid()}
                          disabled={!canCopy}
                          title="نسخ كود الجهاز"
                          className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-[11px] font-extrabold text-muted transition-colors hover:border-[#e6ad55]/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 disabled:opacity-45"
                        >
                          {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                          {copied ? "تم النسخ" : "نسخ"}
                        </button>
                      </div>
                      <p className="mt-1.5 text-[10px] leading-5 text-muted">
                        أرسل هذا الكود إلى الدعم الفني للحصول على كود التفعيل الخاص بجهازك.
                      </p>
                    </div>

                    <Button
                      variant="green"
                      size="md"
                      icon={<WhatsAppIcon className="h-4 w-4" />}
                      onClick={requestOnWhatsApp}
                      disabled={!hwid}
                      className="w-full !rounded-2xl"
                    >
                      طلب الكود عبر واتساب
                    </Button>

                    <div className="flex items-center gap-3 py-0.5">
                      <span className="h-px flex-1 bg-line" />
                      <span className="whitespace-nowrap text-[10px] font-bold text-faint">
                        أو أدخل كود التفعيل المستلم من الدعم
                      </span>
                      <span className="h-px flex-1 bg-line" />
                    </div>

                    <div>
                      <label htmlFor="alg-code" className="field-label">
                        <KeyRound size={12} />
                        كود التفعيل
                      </label>
                      <input
                        id="alg-code"
                        dir="ltr"
                        inputMode="text"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="ALG-XXXX-XXXX-XXXX-XXXX"
                        value={code}
                        onChange={(e) => {
                          setCode(sanitizeCodeInput(e.target.value));
                          if (error) setError("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void submit();
                        }}
                        aria-invalid={Boolean(error)}
                        aria-describedby="alg-code-help"
                        className={cx(
                          "field h-12 text-center text-[13px] font-black tracking-[0.06em] placeholder:text-[11.5px] placeholder:font-semibold placeholder:tracking-[0.04em]",
                          error && "!border-rose-500/70 focus:!shadow-[0_0_0_3px_rgba(244,63,94,.12)]"
                        )}
                      />
                      <p id="alg-code-help" className="mt-1.5 text-[10px] leading-5 text-muted">
                        الصق الكود كما وصلك من الدعم الفني أو اكتبه يدوياً. البادئة <span dir="ltr" className="font-bold">ALG-</span> والشرطات اختيارية، والحروف غير الحساسة ستُحوَّل تلقائياً.
                      </p>
                    </div>

                    {error ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] px-4 py-3 text-[11.5px] font-bold leading-6 text-rose-600 dark:text-rose-300"
                      >
                        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                        <span>{error}</span>
                      </div>
                    ) : null}

                    <Button
                      variant="gold"
                      size="lg"
                      icon={busy ? <Spinner className="h-4 w-4" /> : <BadgeCheck size={18} />}
                      onClick={() => void submit()}
                      disabled={busy || code.replace(/[^A-Z0-9]/g, "").length < 8}
                      className="w-full"
                    >
                      {busy ? "جارٍ التحقق من الكود…" : "تفعيل النسخة الكاملة مدى الحياة"}
                    </Button>

                    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[10.5px] text-muted">
                      <span>لم يصل إليك الكود؟</span>
                      <a
                        href={`tel:${SUPPORT_PHONE}`}
                        className="font-extrabold text-ink underline decoration-[#e6ad55]/60 decoration-dashed underline-offset-4 hover:text-[#a4712a] dark:hover:text-[#f6d38f]"
                        onClick={(e) => {
                          e.preventDefault();
                          void openExternal(whatsappUrl(activationRequestText(hwid)));
                        }}
                      >
                        تواصل مع {SUPPORT_NAME} · {SUPPORT_PHONE}
                      </a>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* البطاقة التعريفية */}
          <aside className="anim-fade-up min-w-0 space-y-4" style={{ animationDelay: "90ms" }} aria-label="مزايا النسخة الكاملة">
            <section className="relative overflow-hidden rounded-[26px] border border-white/[0.08] bg-[linear-gradient(150deg,#081220_0%,#0f1e33_50%,#172b43_100%)] p-5 text-white shadow-[0_30px_70px_-34px_rgba(2,8,23,.9)] sm:p-6">
              <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-60" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full opacity-70 blur-3xl"
                style={{ background: "radial-gradient(circle, rgba(230,173,85,.28), transparent 66%)" }}
              />
              <div className="relative">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ad55]/25 bg-[#e6ad55]/10 px-3 py-1 text-[10px] font-extrabold text-[#f3c77e]">
                  <Sparkles size={12} />
                  النسخة الكاملة
                </span>
                <h2 className="mt-3 text-balance text-[25px] font-black leading-tight sm:text-[29px]">
                  استوديو PDF متكامل…
                  <span className="block bg-gradient-to-l from-[#e6ad55] via-[#f7d89b] to-[#e9b45f] bg-clip-text text-transparent">
                    بترخيص واحد مدى الحياة.
                  </span>
                </h2>
                <p className="mt-2.5 max-w-md text-[12px] leading-7 text-slate-300/85">
                  تخلّص من الاشتراكات الشهرية وحدود الرفع. فعّل نسختك مرة واحدة واستمتع بجميع الأدوات على جهازك.
                </p>

                <ul className="mt-5 space-y-3">
                  {BENEFITS.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2.5 text-[11.5px] font-semibold leading-6 text-slate-200/90">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-emerald-300/25 bg-emerald-300/10 text-emerald-300">
                        <Check size={11} />
                      </span>
                      {benefit}
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex items-start gap-3 rounded-2xl border border-white/10 bg-black/20 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-lg">
                    <WhatsAppIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-extrabold text-white">الدعم الفني</p>
                    <p className="mt-0.5 text-[10.5px] font-semibold leading-5 text-slate-300/85">
                      {SUPPORT_NAME}
                      <span dir="ltr" className="mx-1.5 inline-block text-[#e6ad55]/80">|</span>
                      <span dir="ltr" className="inline-block font-bold text-slate-100">{SUPPORT_PHONE}</span>
                    </p>
                    <button
                      type="button"
                      onClick={requestOnWhatsApp}
                      disabled={!hwid}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#25d366]/25 bg-[#25d366]/10 px-3 py-1.5 text-[10px] font-extrabold text-[#8ff0ad] transition-colors hover:bg-[#25d366]/20 disabled:opacity-45"
                    >
                      <WhatsAppIcon className="h-3.5 w-3.5" />
                      محادثة واتساب مباشرة
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <div className="panel flex items-start gap-3 px-4 py-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-500/10 text-cyan-600 ring-1 ring-cyan-500/15 dark:text-cyan-300">
                <ShieldCheck size={17} />
              </span>
              <p className="text-[10.5px] leading-6 text-muted">
                <span className="font-extrabold text-ink">ترخيصك مرتبط بجهازك.</span> يُحفظ الترخيص مشفّراً على هذا الجهاز، ويعمل البرنامج دون إنترنت. لا تشارك كود جهازك أو كود التفعيل مع الآخرين.
              </p>
            </div>
          </aside>
        </div>
      </div>

      {celebrate && license ? (
        <ConfettiAndCelebration
          hwid={license.hwid}
          onClose={() => setCelebrate(false)}
          onGoHome={() => {
            setCelebrate(false);
            onGoHome();
          }}
        />
      ) : null}
    </main>
  );
}
