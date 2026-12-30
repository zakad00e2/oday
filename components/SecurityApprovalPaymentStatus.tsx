"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck, Clock3, LoaderCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n/dictionary-context";
import {
  getApprovalPaymentStatus,
  isApprovalTrackingToken,
  SecurityApprovalServiceError,
  type ApprovalPaymentStatus,
} from "@/lib/security-approval-service";

const statusCopy = {
  checking: ["جارٍ التحقق من الدفع", "Checking your payment", "لحظات من فضلك.", "This may take a moment."],
  pending: [
    "الدفع قيد التحقق", "Payment is pending",
    "قد يستغرق تأكيد الدفعة بعض الوقت. يمكنك تحديث الحالة من هذه الصفحة.",
    "Confirmation can take a moment. You can check again from this page.",
  ],
  paid: [
    "تم تأكيد الدفع", "Payment confirmed",
    "استلمنا دفعتك وطلب الموافقة الأمنية.",
    "We received your payment and security approval request.",
  ],
  failed: [
    "لم يكتمل الدفع", "Payment was unsuccessful",
    "يمكنك الرجوع إلى نموذج طلب الموافقة والمحاولة مجدداً.",
    "You can return to the application form and try again.",
  ],
  expired: [
    "انتهت صلاحية جلسة الدفع", "Payment session expired",
    "ارجع إلى نموذج طلب الموافقة للبدء من جديد.",
    "Return to the application form to start again.",
  ],
  invalid: [
    "رابط المتابعة غير متاح", "Tracking link unavailable",
    "تحقّق من رابط المتابعة أو ارجع إلى نموذج طلب الموافقة.",
    "Check your tracking link or return to the application form.",
  ],
  error: [
    "تعذّر التحقق من الدفع", "We couldn’t check your payment",
    "حاول تحديث الحالة بعد قليل.",
    "Please check again in a moment.",
  ],
} as const;

type View = ApprovalPaymentStatus | "checking" | "invalid" | "error";

export default function SecurityApprovalPaymentStatus({ trackingToken }: { trackingToken: string }) {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const [view, setView] = useState<View>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Kashier may append redirect parameters. Status comes only from our API.
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    if (!isApprovalTrackingToken(trackingToken)) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;

    async function check() {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]);
        const status = await getApprovalPaymentStatus(trackingToken, signal);
        if (controller.signal.aborted) return;
        setView(status);
        checks += 1;
        if (status === "pending" && checks < 6) timer = setTimeout(() => void check(), 4_000);
      } catch (error) {
        if (controller.signal.aborted) return;
        setView(error instanceof SecurityApprovalServiceError && error.status === 404 ? "invalid" : "error");
      }
    }

    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [trackingToken, attempt]);

  const current = isApprovalTrackingToken(trackingToken) ? view : "invalid";
  const [titleAr, titleEn, descriptionAr, descriptionEn] = statusCopy[current];
  const Icon = current === "checking" ? LoaderCircle : current === "pending" ? Clock3 : current === "paid" ? CircleCheck : CircleAlert;
  const canCheckAgain = current === "pending" || current === "error";

  return (
    <main className="grid min-h-[65vh] place-items-center bg-[#FAFAFA] px-4 pb-16 pt-32">
      <div className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-10">
        <Icon
          className={`mx-auto mb-5 size-11 ${current === "paid" ? "text-emerald-700" : "text-sky-700"} ${current === "checking" ? "animate-spin" : ""}`}
          aria-hidden="true"
        />
        <div role="status">
          <h1 className="text-2xl font-bold text-slate-900">{isAr ? titleAr : titleEn}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{isAr ? descriptionAr : descriptionEn}</p>
        </div>
        {canCheckAgain && (
          <button
            type="button"
            className="mt-6 rounded-xl bg-sky-700 px-5 py-3 text-sm font-bold text-white hover:bg-sky-800"
            onClick={() => {
              setView("checking");
              setAttempt((value) => value + 1);
            }}
          >
            {isAr ? "تحديث حالة الدفع" : "Check payment status"}
          </button>
        )}
        {current !== "checking" && (
          <Link
            href={`/${lang}/airport-coordination`}
            className="mx-auto mt-5 block w-fit text-sm font-semibold text-sky-800 underline underline-offset-4"
          >
            {isAr ? "العودة إلى نموذج الطلب" : "Back to the application form"}
          </Link>
        )}
      </div>
    </main>
  );
}
