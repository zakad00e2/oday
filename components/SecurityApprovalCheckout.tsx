"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import SecurityApprovalKashierFrame from "@/components/SecurityApprovalKashierFrame";
import { ArrowLeft, ArrowRight, CreditCard, LoaderCircle, LockKeyhole, X } from "lucide-react";
import { formatPrice } from "@/lib/currency";
import type { ApprovalHostedCheckout, ApprovalServiceType } from "@/lib/security-approval-service";

type Method = "card" | "apple-pay";

export default function SecurityApprovalCheckout({
    lang, basePrice, airlineFee, total, serviceType, loading, error, retryPayment, hostedSession, onClose, onPay,
}: {
    lang: "ar" | "en";
    basePrice: number;
    airlineFee: number;
    total: string;
    serviceType: ApprovalServiceType;
    loading: boolean;
    error: string;
    retryPayment: boolean;
    hostedSession: ApprovalHostedCheckout | null;
    onClose: () => void;
    onPay: () => void;
}) {
    const isAr = lang === "ar";
    const t = (ar: string, en: string) => isAr ? ar : en;
    const Arrow = isAr ? ArrowLeft : ArrowRight;
    const dialog = useRef<HTMLDialogElement>(null);
    const [method, setMethod] = useState<Method>("card");

    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => element?.close();
    }, []);

    const amount = formatPrice(Number(total), lang);
    const continueLabel = retryPayment ? t("إعادة المحاولة", "Retry") : t("المتابعة للدفع", "Continue to payment");
    const choices = [
        { id: "card", label: t("بطاقة بنكية", "Bank card"), detail: "Visa · Mastercard · Meeza" },
        { id: "apple-pay", label: "Apple Pay", detail: t("عبر كاشير على جهاز يدعم الخدمة", "Via Kashier on an eligible device") },
    ] as const;

    function confirm(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!loading && !hostedSession) onPay();
    }

    return (
        <dialog
            ref={dialog}
            dir={isAr ? "rtl" : "ltr"}
            aria-labelledby="approval-checkout-title"
            onCancel={(event) => { event.preventDefault(); if (!loading) onClose(); }}
            className={`fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain rounded-3xl bg-white text-slate-950 shadow-[0_24px_80px_rgba(8,37,58,.3)] backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm sm:max-h-[calc(100dvh-3rem)] ${hostedSession ? "max-w-[72rem]" : "max-w-[55rem]"}`}
        >
            <header className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 sm:px-8">
                <div className="flex items-center gap-2.5">
                    <Image src="/optimized/logo.webp" alt="" width={56} height={56} className={`object-contain ${hostedSession ? "size-14" : "size-10"}`} />
                    <span className="text-sm font-bold">{t("عدي للسياحة", "Oday Tourism")}</span>
                </div>
                <button type="button" onClick={onClose} disabled={loading} aria-label={t("إغلاق", "Close checkout")} className="grid size-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-700 disabled:opacity-40">
                    <X className="size-5" aria-hidden="true" />
                </button>
            </header>

            <div className={`grid ${hostedSession ? "lg:grid-cols-[18rem_minmax(0,1fr)]" : "sm:grid-cols-[.8fr_1.2fr]"}`}>
                <aside aria-label={t("ملخص الطلب", "Order summary")} className="relative overflow-hidden bg-[#093653] px-5 pb-6 pt-5 text-white sm:px-8 sm:pb-9 sm:pt-8">
                    <Image src="/images/destinations/cairo.jpg" alt="" fill sizes="(max-width: 640px) 100vw, 352px" className="object-cover opacity-25" />
                    <div className="absolute inset-0 bg-linear-to-b from-[#092d48]/35 to-[#092d48]" />
                    <div className="relative">
                        <p className="text-xs font-semibold text-sky-100">{t("ملخص الطلب", "Order summary")}</p>
                        <h2 className="mt-2 text-lg font-bold sm:text-2xl">{t("الموافقة الأمنية لمصر", "Egypt security approval")}</h2>
                        <p className="mt-1 text-sm text-sky-100">{t(`خدمة ${serviceType === "24h" ? "24" : "72"} ساعة`, `${serviceType === "24h" ? "24" : "72"}-hour service`)}</p>
                        <dl className="mt-6 space-y-2.5 text-sm text-sky-50">
                            <div className="flex justify-between gap-4"><dt>{t("رسوم الموافقة", "Approval fee")}</dt><dd><bdi>{formatPrice(basePrice, lang)}</bdi></dd></div>
                            <div className="flex justify-between gap-4"><dt>{t("رسوم شركة الطيران", "Airline fee")}</dt><dd><bdi>{formatPrice(airlineFee, lang)}</bdi></dd></div>
                            <div className="flex items-center justify-between gap-3 border-t border-white/30 pt-3 sm:mt-5 sm:block sm:pt-4">
                                <dt>{t("إجمالي الدفع", "Total to pay")}</dt>
                                <dd className="text-2xl font-bold tabular-nums sm:mt-1 sm:text-4xl"><bdi>{amount}</bdi></dd>
                            </div>
                        </dl>
                    </div>
                </aside>

                {hostedSession ? (
                    <SecurityApprovalKashierFrame session={hostedSession} lang={lang} onClose={onClose} />
                ) : (
                    <form onSubmit={confirm} className="min-w-0 p-5 sm:p-8">
                        <h2 id="approval-checkout-title" className="text-2xl font-bold">{t("اختر طريقة الدفع", "Choose how to pay")}</h2>
                        <fieldset disabled={loading} aria-labelledby="approval-checkout-title" className="mt-5 space-y-2.5">
                            {choices.map(({ id, label, detail }) => (
                                <label key={id} className="flex min-h-[3.75rem] items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 transition-colors has-checked:border-sky-700 has-checked:bg-sky-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky-700 has-disabled:cursor-not-allowed has-disabled:opacity-65 hover:border-sky-500 sm:px-4">
                                    <input type="radio" name="approval-payment-method" value={id} checked={method === id} onChange={() => setMethod(id)} className="size-4 shrink-0 accent-sky-800" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-bold"><bdi>{label}</bdi></span>
                                        <span className="mt-0.5 block text-xs leading-snug text-slate-600"><bdi>{detail}</bdi></span>
                                    </span>
                                    <span className="grid h-8 w-12 shrink-0 place-items-center overflow-hidden rounded-md border border-slate-200 bg-white" aria-hidden="true">
                                        {id === "card" ? <CreditCard className="size-[1.125rem] text-sky-800" /> : (
                                            <Image src="/images/payment/apple-pay.png" alt="" width={40} height={24} className="max-h-6 w-10 object-contain" />
                                        )}
                                    </span>
                                </label>
                            ))}
                        </fieldset>

                        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                        <button type="submit" disabled={loading} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-sky-800 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:opacity-65">
                            {loading ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Arrow className="size-4" aria-hidden="true" />}
                            {loading ? t("جارٍ تجهيز الدفع…", "Preparing payment…") : continueLabel}
                        </button>
                        <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs leading-relaxed text-slate-600">
                            <LockKeyhole className="size-3.5 shrink-0" aria-hidden="true" />
                            {method === "apple-pay" ? t("اختر Apple Pay عند ظهوره في صفحة كاشير.", "Choose Apple Pay when it appears at Kashier.") : t("تُدخل بيانات البطاقة على صفحة كاشير الآمنة.", "Enter your card details on Kashier’s secure page.")}
                        </p>
                    </form>
                )}
            </div>
        </dialog>
    );
}
