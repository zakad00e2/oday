"use client";

import { useState, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { CreditCard } from "lucide-react";
import SecurityApprovalCheckout from "@/components/SecurityApprovalCheckout";
import { useI18n } from "@/lib/i18n/dictionary-context";
import Link from "next/link";
import PhoneInput, { getCountries, getCountryCallingCode, isPossiblePhoneNumber, type Country } from "react-phone-number-input";
import arPhoneLabels from "react-phone-number-input/locale/ar.json";
import enPhoneLabels from "react-phone-number-input/locale/en.json";
import "react-phone-number-input/style.css";
import {
    APPROVAL_PASSPORT_ACCEPT,
    approvalPassportIssue,
    createApprovalPayment,
    listApprovalCatalog,
    SecurityApprovalServiceError,
    type ApprovalCheckoutInput,
    type ApprovalHostedCheckout,
    type ApprovalCatalogEntry,
    type ApprovalCatalogKind,
    type ApprovalServiceType,
} from "@/lib/security-approval-service";
import { SECURITY_APPROVAL_DEMO, SECURITY_APPROVAL_DEMO_DOCUMENT } from "@/lib/security-approval-demo";
import { formatPrice, formatPriceWithSign } from "@/lib/currency";

const phoneCountries = getCountries();
const phoneLabels = {
    ar: { ...arPhoneLabels, ...Object.fromEntries(phoneCountries.map((country) => [country, `${arPhoneLabels[country]} +${getCountryCallingCode(country)}`])) },
    en: { ...enPhoneLabels, ...Object.fromEntries(phoneCountries.map((country) => [country, `${enPhoneLabels[country]} +${getCountryCallingCode(country)}`])) },
};

/* ─── Types ──────────────────────────────────────────────────── */
type AirlineChoice = "egyptair" | "other";

interface FormErrors {
    nationalityId?: string;
    serviceType?: string;
    country?: string;
    airport?: string;
    travelDate?: string;
    airline?: string;
    otherAirline?: string;
    customAirlineName?: string;
    flightTicketNumber?: string;
    fullName?: string;
    whatsapp?: string;
    email?: string;
    passport?: string;
    extraPassport?: string;
    agreement?: string;
}

function parseIsoDate(value: string): Date | null {
    if (!value) return null;
    const [year, month, day] = value.split("-").map(Number);
    if (!year || !month || !day) return null;
    return new Date(year, month - 1, day);
}

function formatIsoDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

const travelNoticeDays: Record<ApprovalServiceType, number> = { "24h": 1, "72h": 3 };

function earliestTravelDate(noticeDays: number): string {
    const date = new Date();
    date.setDate(date.getDate() + noticeDays);
    return formatIsoDate(date);
}

function LocalizedDatePicker({
    value,
    onChange,
    locale,
    label,
    placeholder,
    clearLabel,
    noticeDays,
}: {
    value: string;
    onChange: (value: string) => void;
    locale: "ar" | "en";
    label: string;
    placeholder: string;
    clearLabel: string;
    noticeDays: number;
}) {
    const isAr = locale === "ar";
    const selectedDate = parseIsoDate(value);
    const todayIso = formatIsoDate(new Date());
    const minDate = earliestTravelDate(noticeDays);
    const [open, setOpen] = useState(false);
    const [visibleMonth, setVisibleMonth] = useState<Date>(() => {
        const base = selectedDate ?? new Date();
        return new Date(base.getFullYear(), base.getMonth(), 1);
    });

    const weekdayFormatter = useMemo(
        () => new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", { weekday: "short" }),
        [isAr]
    );
    const monthFormatter = useMemo(
        () => new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", { month: "long", year: "numeric" }),
        [isAr]
    );
    const displayFormatter = useMemo(
        () => new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", { year: "numeric", month: "long", day: "numeric" }),
        [isAr]
    );

    const weekdayLabels = useMemo(() => {
        const start = new Date(2026, 0, 4);
        return Array.from({ length: 7 }, (_, idx) => {
            const date = new Date(start);
            date.setDate(start.getDate() + idx);
            return weekdayFormatter.format(date);
        });
    }, [weekdayFormatter]);

    const calendarDays = useMemo(() => {
        const year = visibleMonth.getFullYear();
        const month = visibleMonth.getMonth();
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells: Array<Date | null> = Array.from({ length: firstDay }, () => null);

        for (let day = 1; day <= daysInMonth; day += 1) {
            cells.push(new Date(year, month, day));
        }

        while (cells.length % 7 !== 0) {
            cells.push(null);
        }

        return cells;
    }, [visibleMonth]);

    const chooseDate = (date: Date) => {
        onChange(formatIsoDate(date));
        setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
        setOpen(false);
    };

    return (
        <div className="relative">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className={`w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#0F172A] transition-all flex items-center justify-between gap-3 hover:border-[#0EA5E9] ${isAr ? "text-right" : "text-left"}`}
            >
                <span className={value ? "text-[#0F172A]" : "text-[#94A3B8]"}>
                    {selectedDate ? displayFormatter.format(selectedDate) : placeholder}
                </span>
                <svg className="w-5 h-5 text-[#64748B] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
            </button>

            {open && (
                <div className={`absolute z-30 mt-2 w-full min-w-[280px] rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xl ${isAr ? "right-0" : "left-0"}`}>
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={() => setVisibleMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]"
                            aria-label={isAr ? "الشهر السابق" : "Previous month"}
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d={isAr ? "M9 5l7 7-7 7" : "M15 19l-7-7 7-7"} />
                            </svg>
                        </button>
                        <div className="text-sm font-semibold text-[#111]">{monthFormatter.format(visibleMonth)}</div>
                        <button
                            type="button"
                            onClick={() => setVisibleMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]"
                            aria-label={isAr ? "الشهر التالي" : "Next month"}
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d={isAr ? "M15 19l-7-7 7-7" : "M9 5l7 7-7 7"} />
                            </svg>
                        </button>
                    </div>

                    <div className="mb-2 grid grid-cols-7 gap-1">
                        {weekdayLabels.map((day) => (
                            <div key={day} className="py-1 text-center text-xs font-semibold text-[#94A3B8]">
                                {day}
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                        {calendarDays.map((date, index) => {
                            if (!date) {
                                return <div key={`empty-${index}`} className="h-10" />;
                            }

                            const iso = formatIsoDate(date);
                            const isSelected = iso === value;
                            const isToday = iso === todayIso;
                            const isDisabled = iso < minDate;

                            return (
                                <button
                                    key={iso}
                                    type="button"
                                    disabled={isDisabled}
                                    onClick={() => chooseDate(date)}
                                    className={`h-10 rounded-xl text-sm transition-all ${
                                        isDisabled
                                            ? "cursor-not-allowed text-[#CBD5E1]"
                                            : isSelected
                                                ? "bg-[#0EA5E9] text-white shadow-sm"
                                                : isToday
                                                    ? "border border-[#0EA5E9] text-[#0EA5E9] hover:bg-[#F0F9FF]"
                                                    : "text-[#0F172A] hover:bg-[#F8FAFC]"
                                    }`}
                                >
                                    {date.getDate()}
                                </button>
                            );
                        })}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                onChange("");
                                setOpen(false);
                            }}
                            className="text-xs font-medium text-[#64748B] hover:text-[#111]"
                        >
                            {clearLabel}
                        </button>
                        <div className="text-xs text-[#94A3B8]">{label}</div>
                    </div>
                </div>
            )}
        </div>
    );
}

/* ─── Component ──────────────────────────────────────────────── */
function useApprovalOptions(kind: ApprovalCatalogKind) {
    const [entries, setEntries] = useState<ApprovalCatalogEntry[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        void listApprovalCatalog(kind, { signal: controller.signal }).then((catalog) => {
            if (!controller.signal.aborted) setEntries(catalog.entries);
        }).catch(() => {
            if (!controller.signal.aborted) setFailed(true);
        });
        return () => controller.abort();
    }, [kind, attempt]);

    function retry() {
        setFailed(false);
        setEntries(null);
        setAttempt((value) => value + 1);
    }

    return { entries, failed, retry };
}

function ApprovalOptionsFeedback({ options, lang, empty }: {
    options: ReturnType<typeof useApprovalOptions>;
    lang: string;
    empty: string;
}) {
    const isAr = lang === "ar";
    if (options.failed) {
        return (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-red-700" role="alert">
                <span>{isAr ? "تعذّر تحميل القائمة." : "Unable to load the options."}</span>
                <button type="button" className="font-semibold underline underline-offset-2" onClick={options.retry}>
                    {isAr ? "إعادة المحاولة" : "Retry"}
                </button>
            </div>
        );
    }
    if (options.entries?.length) return null;
    return <p className="mt-2 text-sm text-slate-600" role="status">
        {options.entries ? empty : isAr ? "جارٍ تحميل القائمة…" : "Loading options…"}
    </p>;
}

export default function AirportCoordination() {
    const { lang } = useI18n();
    const isAr = lang === "ar";
    const t = (ar: string, en: string) => isAr ? ar : en;

    // ── Document type
    const [nationalityId, setNationalityId] = useState("");
    const [passport, setPassport] = useState<File | null>(null);
    const [extraPassport, setExtraPassport] = useState<File | null>(null);
    const extraPassportInput = useRef<HTMLInputElement>(null);

    // ── Service type
    const [serviceType, setServiceType] = useState<ApprovalServiceType | null>(null);

    // ── Arrival details
    const [country, setCountry] = useState("");
    const [airport, setAirport] = useState("");
    const [travelDate, setTravelDate] = useState("");

    // ── Airline
    const [airlineChoice, setAirlineChoice] = useState<AirlineChoice | null>(null);
    const [otherAirlineId, setOtherAirlineId] = useState("");
    const [customAirlineName, setCustomAirlineName] = useState("");
    const [flightTicketNumber, setFlightTicketNumber] = useState("");
    const [noFlightTicket, setNoFlightTicket] = useState(false);

    // ── Contact
    const [fullName, setFullName] = useState("");
    const [whatsapp, setWhatsapp] = useState("");
    const [phoneCountry, setPhoneCountry] = useState<Country | undefined>("EG");
    const [email, setEmail] = useState("");
    const [notes, setNotes] = useState("");

    // ── State
    const [agreedToPolicies, setAgreedToPolicies] = useState(false);
    const [errors, setErrors] = useState<FormErrors>({});
    const [loading, setLoading] = useState(false);
    const [checkoutError, setCheckoutError] = useState("");
    const [retryPayment, setRetryPayment] = useState(false);
    const [checkout, setCheckout] = useState<ApprovalCheckoutInput | null>(null);
    const [hostedSession, setHostedSession] = useState<ApprovalHostedCheckout | null>(null);
    const checkoutController = useRef<AbortController | null>(null);
    const checkoutAttempt = useRef<{ key: string; fields: string; passport: File; extraPassport: File | null } | null>(null);

    useEffect(() => () => checkoutController.current?.abort(), []);

    const nationalities = useApprovalOptions("nationality");
    const airlines = useApprovalOptions("airline");
    const egyptair = airlines.entries?.find((option) => option.key === "egyptair");
    const otherAirlines = airlines.entries?.filter((option) => option.key !== "egyptair") ?? [];

    /* ─── Pricing ───────────────────────────────────────────────── */
    const selectedNationality = nationalities.entries?.find((option) => option.key === nationalityId);
    const selectedNationalityLabel = selectedNationality ? t(selectedNationality.labelAr, selectedNationality.labelEn) : "";
    const resolvedPrice24 = selectedNationality?.prices[0] ?? 0;
    const resolvedPrice72 = selectedNationality?.prices[1] ?? 0;

    const basePrice =
        serviceType === "24h"
            ? resolvedPrice24
            : serviceType === "72h"
                ? resolvedPrice72
                : 0;

    const selectedAirline = airlineChoice === "egyptair" ? egyptair
        : airlineChoice === "other" ? otherAirlines.find((option) => option.key === otherAirlineId)
            : undefined;
    const extraFee = selectedAirline?.prices[0] ?? 0;
    const airlineFeeDisplay = selectedAirline
        ? extraFee > 0 ? formatPriceWithSign(extraFee, lang) : t("مجاناً", "Free")
        : "—";

    const otherAirlineFeeHint = !otherAirlineId || airlineChoice !== "other"
        ? t("يتم احتساب الرسوم حسب شركة الطيران التي تختارها", "The fee is based on the airline you select")
        : extraFee > 0
            ? `${t("رسوم الشركة المختارة", "Selected airline fee")} ${formatPriceWithSign(extraFee, lang)}`
            : t("بدون رسوم إضافية", "No extra fee");

    const total = selectedNationality && serviceType ? basePrice + extraFee : 0;
    const noticeDays = serviceType ? travelNoticeDays[serviceType] : 0;

    function selectServiceType(nextService: ApprovalServiceType) {
        const minDate = earliestTravelDate(travelNoticeDays[nextService]);
        setServiceType(nextService);
        setTravelDate((selected) => selected < minDate ? "" : selected);
        setErrors((previous) => ({ ...previous, serviceType: undefined, travelDate: undefined }));
    }

    const passportErrors = {
        missing: t("يرجى إرفاق جواز السفر أو وثيقة السفر", "Please attach your passport or travel document"),
        type: t("اختر ملفاً بصيغة JPG أو PNG أو PDF", "Choose a JPG, PNG, or PDF file"),
        size: t("الحد الأقصى لحجم الملف 10 ميغابايت", "The file must be 10 MB or smaller"),
    };

    /* ─── Validation ───────────────────────────────────────────── */
    function validate(invalidEmail: boolean): boolean {
        const errs: FormErrors = {};

        if (!selectedNationality) errs.nationalityId = t("يرجى اختيار الجنسية", "Please select a nationality");
        if (!serviceType || basePrice <= 0) errs.serviceType = t("يرجى اختيار نوع خدمة متاح", "Please select an available service type");
        
        if (!country.trim()) errs.country = t("يرجى إدخال بلد المغادرة", "Please enter the departure country");
        if (!airport.trim()) errs.airport = t("يرجى إدخال مطار المغادرة", "Please enter the departure airport");
        if (travelDate && travelDate < earliestTravelDate(noticeDays)) {
            errs.travelDate = t("يرجى اختيار تاريخ سفر متاح أو مسح التاريخ.", "Please select an available travel date or clear the date.");
        }

        if (!airlineChoice || (airlineChoice === "egyptair" && !selectedAirline)) {
            errs.airline = t("يرجى اختيار شركة الطيران", "Please select the airline");
        } else if (airlineChoice === "other" && !selectedAirline) {
            errs.otherAirline = t("يرجى اختيار شركة الطيران من القائمة", "Please choose the airline from the list");
        } else if (selectedAirline?.key === "other" && !customAirlineName.trim()) {
            errs.customAirlineName = t("يرجى كتابة اسم شركة الطيران", "Please enter the airline name");
        }
        if (!noFlightTicket && !flightTicketNumber.trim()) {
            errs.flightTicketNumber = t(
                "أدخل رقم التذكرة المؤكدة أو اختر «لا توجد تذكرة طيران بعد».",
                "Enter your confirmed ticket number or select “I don’t have a flight ticket yet.”",
            );
        }

        if (!fullName.trim()) errs.fullName = t("يرجى إدخال الاسم الكامل", "Please enter your full name");
        if (!whatsapp.trim()) errs.whatsapp = t("يرجى إدخال رقم الواتساب", "Please enter your WhatsApp number");
        else if (!isPossiblePhoneNumber(whatsapp)) errs.whatsapp = t("يرجى إدخال رقم واتساب صحيح مع مقدمة الدولة", "Please enter a valid WhatsApp number with a country code");
        if (invalidEmail) errs.email = t("يرجى إدخال بريد إلكتروني صالح", "Please enter a valid email address");
        const passportIssue = approvalPassportIssue(passport);
        if (passportIssue) errs.passport = passportErrors[passportIssue];
        const extraPassportIssue = extraPassport && approvalPassportIssue(extraPassport);
        if (extraPassportIssue) errs.extraPassport = passportErrors[extraPassportIssue];
        if (!agreedToPolicies) errs.agreement = t("يجب الموافقة على الشروط والأحكام للاستمرار", "You must agree to the terms to continue");

        setErrors(errs);
        return Object.keys(errs).length === 0;
    }

    /* ─── Submit ───────────────────────────────────────────────── */
    function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (checkoutController.current) return;
        const emailInput = e.currentTarget.elements.namedItem("email") as HTMLInputElement;
        const valid = validate(emailInput.validity.typeMismatch);
        if (!valid || !selectedAirline || !passport || !serviceType) {
            setCheckoutError(t("راجع الحقول المشار إليها قبل المتابعة.", "Review the highlighted fields before continuing."));
            return;
        }

        setCheckoutError("");
        setRetryPayment(false);
        setHostedSession(null);
        setCheckout({
            nationalityKey: nationalityId,
            airlineKey: selectedAirline.key,
            customAirlineName: selectedAirline.key === "other" ? customAirlineName.trim() : "",
            flightTicketNumber: noFlightTicket ? null : flightTicketNumber.trim(),
            serviceType,
            departureCountry: country.trim(),
            departureAirport: airport.trim(),
            travelDate,
            fullName: fullName.trim(),
            whatsapp: whatsapp.trim(),
            email: email.trim(),
            notes: notes.trim(),
            lang,
            expectedAmount: total.toFixed(2),
            passport,
            extraPassport,
        });
    }

    async function handlePayment() {
        if (!checkout || checkoutController.current) return;
        const { passport, extraPassport = null, ...fields } = checkout;
        const fieldSnapshot = JSON.stringify(fields);
        const controller = new AbortController();
        checkoutController.current = controller;
        setCheckoutError("");
        setRetryPayment(false);
        setLoading(true);
        try {
            if (checkoutAttempt.current?.fields !== fieldSnapshot ||
                checkoutAttempt.current.passport !== passport ||
                checkoutAttempt.current.extraPassport !== extraPassport) {
                checkoutAttempt.current = { key: crypto.randomUUID(), fields: fieldSnapshot, passport, extraPassport };
            }
            const session = await createApprovalPayment(
                checkout, checkoutAttempt.current.key, controller.signal,
            );
            if (controller.signal.aborted) return;
            setHostedSession(session);
        } catch (error) {
            if (controller.signal.aborted) return;
            const serviceError = error instanceof SecurityApprovalServiceError ? error : null;
            if (serviceError?.code === "PRICE_CHANGED" || serviceError?.code === "OPTION_UNAVAILABLE") {
                checkoutAttempt.current = null;
                setCheckout(null);
                nationalities.retry();
                airlines.retry();
                setCheckoutError(serviceError.code === "PRICE_CHANGED" ? t(
                    "تغيّر السعر. راجع الإجمالي المحدّث قبل المتابعة.",
                    "The price changed. Review the updated total before continuing.",
                ) : t(
                    "أحد خيارات الطلب لم يعد متاحاً. راجع الخيارات المحدّثة قبل المتابعة.",
                    "An option is no longer available. Review the updated options before continuing.",
                ));
            } else if (serviceError?.status === 413) {
                setCheckoutError(t("الحد الأقصى لحجم كل ملف 10 ميغابايت.", "Each file must be 10 MB or smaller."));
            } else if (serviceError?.status === 415) {
                setCheckoutError(t("أرفق المستندات بصيغة JPG أو PNG أو PDF.", "Attach documents in JPG, PNG, or PDF format."));
            } else if (serviceError?.status === 429) {
                setCheckoutError(t("تم تجاوز عدد المحاولات. انتظر دقيقة ثم حاول مجدداً.", "Too many attempts. Wait a minute and try again."));
            } else if (serviceError?.status === 502 && serviceError.code === "PAYMENT_UNAVAILABLE") {
                setRetryPayment(true);
                setCheckoutError(t("تعذّر تجهيز جلسة الدفع. أعد المحاولة للطلب نفسه.", "The payment session couldn't be created. Retry this same request."));
            } else if (serviceError?.code === "REQUEST_IN_PROGRESS") {
                setCheckoutError(t("محاولتك قيد المعالجة. انتظر قليلاً ثم حاول مجدداً.", "Your request is being processed. Wait a moment and try again."));
            } else if (serviceError && [404, 405, 501, 503].includes(serviceError.status)) {
                setCheckoutError(t("الدفع الإلكتروني غير متاح حالياً.", "Online payment is currently unavailable."));
            } else {
                setCheckoutError(t(
                    "تعذّر بدء الدفع. حاول مجدداً.",
                    "We couldn’t start checkout. Please try again.",
                ));
            }
        } finally {
            checkoutController.current = null;
            if (!controller.signal.aborted) setLoading(false);
        }
    }

    /* ─── Helpers ──────────────────────────────────────────────── */
    const labelClass = "block text-sm font-semibold text-[#0F172A] mb-1.5";
    const inputClass =
        "w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]/30 focus:border-[#0EA5E9] transition-all";
    const errorClass = "text-xs text-red-500 mt-1 font-medium";
    const textAlignClass = isAr ? "text-right" : "text-left";
    const choiceTextAlignClass = isAr ? "text-right" : "text-left";
    const selectedBadgeSideClass = isAr ? "left-3" : "right-3";
    const noteItemPaddingClass = isAr ? "pr-5" : "pl-5";
    const noteItemBulletClass = isAr ? "right-0" : "left-0";

    /* ─── Render ───────────────────────────────────────────────── */

    return (
        <section className="py-20 bg-[#FAFAFA] min-h-screen">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
                {/* Header */}
                <div className="text-center mb-12 animate-fade-in-up">
                    <h1 className="text-3xl md:text-5xl font-medium text-[#111] leading-tight mb-4">
                        {t("الموافقات الأمنية وتأشيرات دخول مصر", "Security approvals & Egypt entry visas")}
                    </h1>
                    <p className="text-[#6B7280] text-sm md:text-base max-w-xl mx-auto leading-relaxed">
                        {t(
                            "نوفر خدمة الموافقات الأمنية والتأشيرات لعدة جنسيات، مع متابعة كاملة لجميع الإجراءات وتحديد السعر حسب الجنسية وسرعة المعالجة التي تختارها.",
                            "We provide security approvals and visa support for multiple nationalities, with full follow-up and pricing based on the selected nationality and processing speed."
                        )}
                    </p>
                </div>

                {SECURITY_APPROVAL_DEMO && (
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        <p>{t("هذه نسخة تجريبية. استخدم ملفاً وهمياً لتجربة الدفع دون خصم أي مبلغ.", "This is a demo. Use a sample document to try checkout without a charge.")}</p>
                        <a href={SECURITY_APPROVAL_DEMO_DOCUMENT} download="demo-document.png" className="font-bold underline underline-offset-4">
                            {t("تنزيل ملف تجريبي للرفع", "Download a sample file")}
                        </a>
                    </div>
                )}

                {/* Who needs approval note */}
                <div className={`mb-10 bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-6 lg:p-8 shadow-sm ${textAlignClass}`}>
                    <h3 className="text-lg font-bold text-[#0369A1] mb-5 flex items-center gap-2">
                        <svg className="w-7 h-7 md:w-5 md:h-5 shrink-0 text-[#0284C7]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
                        </svg>
                        {t("معلومات مهمة قبل تقديم الطلب", "Important information before submitting your request")}
                    </h3>
                    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                        <div className="bg-white p-4 rounded-xl border border-[#E0F2FE] shadow-sm">
                            <h4 className="font-bold text-[#0284C7] mb-2 text-sm flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0EA5E9]"></span>
                                {t("خدمة متعددة الجنسيات", "Multi-nationality service")}
                            </h4>
                            <p className="text-sm text-[#475569] leading-relaxed">
                                {t(
                                    "الخدمة متاحة لعدة جنسيات، ويمكنك اختيار الجنسية المناسبة مباشرة من القائمة داخل النموذج.",
                                    "The service supports multiple nationalities, and you can choose the correct nationality directly from the form list."
                                )}
                            </p>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-[#E0F2FE] shadow-sm">
                            <h4 className="font-bold text-[#0284C7] mb-2 text-sm flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0EA5E9]"></span>
                                {t("الأسعار حسب الجنسية", "Pricing by nationality")}
                            </h4>
                            <p className="text-sm text-[#475569] leading-relaxed">
                                {t(
                                    "السعر يتغير تلقائياً حسب الجنسية التي تختارها، مع وجود سعر مختلف لخدمة 24 ساعة وخدمة 72 ساعة.",
                                    "Pricing updates automatically based on the selected nationality, with different rates for 24-hour and 72-hour processing."
                                )}
                            </p>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-[#E0F2FE] shadow-sm">
                            <h4 className="font-bold text-[#0284C7] mb-2 text-sm flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0EA5E9]"></span>
                                {t("تجهيز الطلب", "Request preparation")}
                            </h4>
                            <p className="text-sm text-[#475569] leading-relaxed">
                                {t(
                                    "اختر الجنسية ونوع الخدمة وجهز المستند المطلوب، وسنجهز لك الطلب مع المتابعة حتى إصدار الموافقة.",
                                    "Choose the nationality, select the service type, prepare the required document, and we will handle the follow-up until the approval is issued."
                                )}
                            </p>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-[#E0F2FE] shadow-sm">
                            <h4 className="font-bold text-[#0284C7] mb-2 text-sm flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0EA5E9]"></span>
                                {t("صلاحية الموافقة الأمنية", "Security approval validity")}
                            </h4>
                            <p className="text-sm text-[#475569] leading-relaxed">
                                {t(
                                    "صلاحية الموافقة الأمنية 90 يوماً من تاريخ تقديم الطلب.",
                                    "The security approval is valid for 90 days from the date the application is submitted."
                                )}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Layout: Form + Price Card */}
                <form id="airport-form" onSubmit={handleSubmit} noValidate>
                    <fieldset disabled={loading} className="min-w-0">
                    <div className="flex flex-col lg:flex-row gap-8 items-stretch">
                        {/* ── Left: Form Sections ─────────────────────── */}
                        <div className="flex-1 w-full bg-white rounded-[28px] border border-[#F3F4F6] shadow-sm overflow-hidden">
                            <div className="flex flex-col divide-y divide-[#EAEFF5]">

                            {/* ─── 1. Service Type ──────────────────────── */}
                            <div className="order-2 p-6">
                                <h2 className="text-lg font-bold text-[#111] mb-4 flex items-center gap-2">
                                    <span className="w-7 h-7 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center">2</span>
                                    {t("نوع الخدمة", "Service type")}
                                </h2>
                                <div className="grid sm:grid-cols-2 gap-4">
                                    {/* 24h card */}
                                    <button
                                        type="button"
                                        disabled={!selectedNationality || resolvedPrice24 <= 0}
                                        onClick={() => selectServiceType("24h")}
                                        className={`relative rounded-xl border-2 p-5 ${choiceTextAlignClass} transition-all duration-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${serviceType === "24h" && resolvedPrice24 > 0
                                            ? "border-[#0EA5E9] bg-[#F0F9FF] shadow-sm"
                                            : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                                            }`}
                                    >
                                        <div className={`absolute top-3 ${selectedBadgeSideClass} w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                                            serviceType === "24h" && resolvedPrice24 > 0 ? "bg-[#0EA5E9] border-transparent" : "border-2 border-[#CBD5E1] bg-white"
                                        }`}>
                                            {serviceType === "24h" && resolvedPrice24 > 0 && (
                                                <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                            )}
                                        </div>
                                        <svg className="shrink-0 w-8 h-8 mb-3 text-[#0EA5E9]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4.5 2.25M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                        <h3 className="font-bold text-[#111] text-base mb-1">
                                            {t("موافقة أمنية خلال 24 ساعة", "Security approval within 24 hours")}
                                        </h3>
                                        <p className="text-sm text-[#6B7280]">
                                            {t(
                                                "خدمة عاجلة لمعالجة الطلب وإصدار الموافقة الأمنية والتلكس خلال يوم واحد",
                                                "Urgent processing to issue the security approval and telex within one day."
                                            )}
                                        </p>
                                        <div className="mt-3 text-xl font-bold text-[#0EA5E9]">
                                            {selectedNationality ? formatPrice(resolvedPrice24, lang) : "—"}
                                        </div>
                                    </button>

                                    {/* 72h card */}
                                    <button
                                        type="button"
                                        disabled={!selectedNationality || resolvedPrice72 <= 0}
                                        onClick={() => selectServiceType("72h")}
                                        className={`relative rounded-xl border-2 p-5 ${choiceTextAlignClass} transition-all duration-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${serviceType === "72h" && resolvedPrice72 > 0
                                            ? "border-[#0EA5E9] bg-[#F0F9FF] shadow-sm"
                                            : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                                            }`}
                                    >
                                        <div className={`absolute top-3 ${selectedBadgeSideClass} w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                                            serviceType === "72h" && resolvedPrice72 > 0 ? "bg-[#0EA5E9] border-transparent" : "border-2 border-[#CBD5E1] bg-white"
                                        }`}>
                                            {serviceType === "72h" && resolvedPrice72 > 0 && (
                                                <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                            )}
                                        </div>
                                        <svg className="shrink-0 w-8 h-8 mb-3 text-[#0EA5E9]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                                        </svg>
                                        <h3 className="font-bold text-[#111] text-base mb-1">
                                            {t("موافقة أمنية خلال 72 ساعة", "Security approval within 72 hours")}
                                        </h3>
                                        <p className="text-sm text-[#6B7280]">
                                            {t(
                                                "معالجة الطلب وإصدار الموافقة الأمنية والتلكس خلال 72 ساعة",
                                                "Request processing and issuance of the security approval and telex within 72 hours."
                                            )}
                                        </p>
                                        <div className="mt-3 text-xl font-bold text-[#0EA5E9]">
                                            {selectedNationality ? formatPrice(resolvedPrice72, lang) : "—"}
                                        </div>
                                    </button>
                                </div>
                                {errors.serviceType && <p className={errorClass}>{errors.serviceType}</p>}
                            </div>

                            {/* ─── 2. Document Type ─────────────────────── */}
                            <div className="order-1 p-6">
                                <h2 className="text-lg font-bold text-[#111] mb-4 flex items-center gap-2">
                                    <span className="w-7 h-7 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center">1</span>
                                    {t("الجنسية", "Nationality")}
                                </h2>
                                <div>
                                    <label htmlFor="approval-nationality" className={labelClass}>{t("اختر الجنسية", "Choose nationality")} *</label>
                                    <div className="relative">
                                        <select
                                            id="approval-nationality"
                                            value={nationalityId}
                                            disabled={!nationalities.entries?.length}
                                            onChange={(e) => {
                                                setNationalityId(e.target.value);
                                                setServiceType(null);
                                                setErrors((p) => ({ ...p, nationalityId: undefined }));
                                            }}
                                            className={`${inputClass} appearance-none ${choiceTextAlignClass} ${isAr ? "pl-10" : "pr-10"}`}
                                        >
                                            <option value="">{t("اختر الجنسية من القائمة", "Select nationality from the list")}</option>
                                            {nationalities.entries?.map((option) => (
                                                <option key={option.key} value={option.key}>
                                                    {isAr ? option.labelAr : option.labelEn}
                                                </option>
                                            ))}
                                        </select>
                                        <div className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[#94A3B8] ${isAr ? "left-4" : "right-4"}`}>
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </div>
                                    </div>
                                    <ApprovalOptionsFeedback options={nationalities} lang={lang}
                                        empty={t("لا توجد جنسيات متاحة حاليًا.", "No nationalities are currently available.")} />
                                    {Boolean(nationalities.entries?.length) && <p className="mt-3 text-sm text-[#6B7280]">
                                        {t(
                                            "سيتم تحديد السعر تلقائياً بعد اختيار الجنسية",
                                            "Pricing updates automatically after you choose the nationality and service type."
                                        )}
                                    </p>}
                                    {errors.nationalityId && <p className={errorClass}>{errors.nationalityId}</p>}
                                </div>
                            </div>


                            {/* ─── 3. Upload Document ───────────────────── */}
                            <div className="order-3 p-6">
                                <h2 className="text-lg font-bold text-[#111] mb-4 flex items-center gap-2">
                                    <span className="w-7 h-7 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center">3</span>
                                    {t("معلومات المستند", "Document information")}
                                </h2>
                                <p id="passport-help" className="mb-3 text-xs text-slate-600">
                                    {t("يمكن إرفاق ملفين بصيغة JPG أو PNG أو PDF، حتى 10 ميغابايت لكل ملف.", "Attach up to two JPG, PNG, or PDF files, up to 10 MB each.")}
                                </p>
                                <div className="space-y-4">
                                    {([
                                        { key: "passport", id: "approval-passport", label: t("صورة جواز السفر أو وثيقة السفر", "Passport or travel document") + " *", required: true, setFile: setPassport },
                                        { key: "extraPassport", id: "approval-extra-passport", label: t("ملف إضافي (اختياري)", "Additional file (optional)"), required: false, setFile: setExtraPassport },
                                    ] as const).map(({ key, id, label, required, setFile }) => (
                                        <div key={id}>
                                            <label htmlFor={id} className={labelClass}>{label}</label>
                                            <input
                                                id={id}
                                                ref={required ? undefined : extraPassportInput}
                                                type="file"
                                                required={required}
                                                accept={APPROVAL_PASSPORT_ACCEPT}
                                                aria-invalid={Boolean(errors[key])}
                                                aria-describedby={errors[key] ? `passport-help ${id}-error` : "passport-help"}
                                                className={inputClass + " file:me-3 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-2 file:font-semibold file:text-sky-800"}
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0] ?? null;
                                                    const issue = (required || file) ? approvalPassportIssue(file) : null;
                                                    setFile(file);
                                                    setErrors((previous) => ({ ...previous, [key]: issue ? passportErrors[issue] : undefined }));
                                                }}
                                            />
                                            {errors[key] && <p id={`${id}-error`} className={errorClass}>{errors[key]}</p>}
                                        </div>
                                    ))}
                                    {extraPassport && (
                                        <button
                                            type="button"
                                            className="text-sm font-semibold text-sky-700 hover:underline"
                                            onClick={() => {
                                                if (extraPassportInput.current) extraPassportInput.current.value = "";
                                                setExtraPassport(null);
                                                setErrors((previous) => ({ ...previous, extraPassport: undefined }));
                                                extraPassportInput.current?.focus();
                                            }}
                                        >
                                            {t("إزالة الملف الإضافي", "Remove additional file")}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* ─── 4. Arrival Details ───────────────────── */}
                            <div className="order-4 p-6">
                                <h2 className="text-lg font-bold text-[#111] mb-4 flex items-center gap-2">
                                    <span className="w-7 h-7 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center">4</span>
                                    {t("تفاصيل السفر", "Travel details")}
                                </h2>
                                <div className="grid sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className={labelClass}>{t("بلد المغادرة", "Departure country")} *</label>
                                        <input type="text" value={country} onChange={(e) => { setCountry(e.target.value); setErrors((p) => ({ ...p, country: undefined })); }} className={inputClass} placeholder={t("مثال: اليونان", "Example: Greece")} />
                                        {errors.country && <p className={errorClass}>{errors.country}</p>}
                                    </div>
                                    <div>
                                        <label className={labelClass}>{t("مطار المغادرة", "Departure airport")} *</label>
                                        <input type="text" value={airport} onChange={(e) => { setAirport(e.target.value); setErrors((p) => ({ ...p, airport: undefined })); }} className={inputClass} placeholder={t("مثال: مطار أثينا الدولي", "Example: Athens International Airport")} />
                                        {errors.airport && <p className={errorClass}>{errors.airport}</p>}
                                    </div>
                                    <div>
                                        <label className={labelClass}>{t("تاريخ السفر", "Travel date")} <span className="text-[#94A3B8] font-normal">{t("(اختياري)", "(Optional)")}</span></label>
                                        <LocalizedDatePicker
                                            value={travelDate}
                                            onChange={(date) => {
                                                setTravelDate(date);
                                                setErrors((previous) => ({ ...previous, travelDate: undefined }));
                                            }}
                                            locale={isAr ? "ar" : "en"}
                                            label={t("اختر من التقويم", "Choose from calendar")}
                                            placeholder={t("اختر التاريخ", "Select a date")}
                                            clearLabel={t("مسح التاريخ", "Clear date")}
                                            noticeDays={noticeDays}
                                        />
                                        {errors.travelDate && <p className={errorClass}>{errors.travelDate}</p>}
                                    </div>
                                </div>
                            </div>

                            {/* ─── 5. Airline ────────────────────────────── */}
                            <div className="order-5 p-6">
                                <h2 className="text-lg font-bold text-[#111] mb-4 flex items-center gap-2">
                                    <span className="w-7 h-7 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center">5</span>
                                    {t("شركة الطيران", "Airline")}
                                </h2>

                                <ApprovalOptionsFeedback options={airlines} lang={lang}
                                    empty={t("لا توجد شركات طيران متاحة حاليًا.", "No airlines are currently available.")} />
                                {Boolean(airlines.entries?.length) && <div className={`grid gap-4 mb-4 ${egyptair && otherAirlines.length ? "sm:grid-cols-2" : ""}`}>
                                    {/* EgyptAir */}
                                    {egyptair && <button
                                        type="button"
                                        aria-pressed={airlineChoice === "egyptair"}
                                        onClick={() => { setAirlineChoice("egyptair"); setErrors((p) => ({ ...p, airline: undefined, otherAirline: undefined })); }}
                                        className={`relative rounded-xl border-2 p-4 flex flex-col justify-center ${choiceTextAlignClass} transition-all duration-200 cursor-pointer ${airlineChoice === "egyptair"
                                            ? "border-[#0EA5E9] bg-[#F0F9FF]"
                                            : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                                            }`}
                                    >
                                        <div className="flex items-center gap-3 w-full">
                                            <div className={`shrink-0 w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                                                airlineChoice === "egyptair" ? "bg-[#0EA5E9] border-transparent" : "border-2 border-[#CBD5E1] bg-white"
                                            }`}>
                                                {airlineChoice === "egyptair" && (
                                                    <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                                )}
                                            </div>
                                            <h3 className="font-bold text-[#111] text-sm">{t(egyptair.labelAr, egyptair.labelEn)}</h3>
                                        </div>
                                        <div className={`mt-2 ${isAr ? 'mr-8' : 'ml-8'}`}>
                                            <p className="text-xs text-green-600 font-medium flex items-center gap-1">
                                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                                                {egyptair.prices[0] > 0
                                                    ? formatPriceWithSign(egyptair.prices[0], lang)
                                                    : t("بدون رسوم إضافية", "No extra fee")}
                                            </p>
                                        </div>
                                    </button>}

                                    {/* Other */}
                                    {otherAirlines.length > 0 && <button
                                        type="button"
                                        aria-pressed={airlineChoice === "other"}
                                        onClick={() => { setAirlineChoice("other"); setErrors((p) => ({ ...p, airline: undefined })); }}
                                        className={`relative rounded-xl border-2 p-4 flex flex-col justify-center ${choiceTextAlignClass} transition-all duration-200 cursor-pointer ${airlineChoice === "other"
                                            ? "border-[#0EA5E9] bg-[#F0F9FF]"
                                            : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                                            }`}
                                    >
                                        <div className="flex items-center gap-3 w-full">
                                            <div className={`shrink-0 w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                                                airlineChoice === "other" ? "bg-[#0EA5E9] border-transparent" : "border-2 border-[#CBD5E1] bg-white"
                                            }`}>
                                                {airlineChoice === "other" && (
                                                    <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                                )}
                                            </div>
                                            <h3 className="font-bold text-[#111] text-sm">{t("شركة طيران أخرى", "Other airline")}</h3>
                                        </div>
                                        <div className={`mt-2 ${isAr ? 'mr-8' : 'ml-8'}`}>
                                            <p className="text-xs text-amber-600 font-medium">{otherAirlineFeeHint}</p>
                                        </div>
                                    </button>}
                                </div>}

                                {errors.airline && <p className={errorClass}>{errors.airline}</p>}

                                {/* Other airline dropdown */}
                                {airlineChoice === "other" && (
                                    <div className="space-y-4 mt-4 p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                                        <div>
                                            <label htmlFor="approval-airline" className={labelClass}>{t("اختر شركة الطيران", "Choose the airline")} *</label>
                                            <select
                                                id="approval-airline"
                                                value={otherAirlineId}
                                                onChange={(e) => { setOtherAirlineId(e.target.value); setErrors((p) => ({ ...p, otherAirline: undefined })); }}
                                                className={inputClass + " cursor-pointer"}
                                            >
                                                <option value="">{t("— اختر —", "— Select —")}</option>
                                                {otherAirlines.map((a) => (
                                                    <option key={a.key} value={a.key}>
                                                        {isAr ? a.labelAr : a.labelEn}
                                                    </option>
                                                ))}
                                            </select>
                                            {errors.otherAirline && <p className={errorClass}>{errors.otherAirline}</p>}
                                        </div>

                                        {otherAirlineId === "other" && (
                                            <div>
                                                <label className={labelClass}>{t("اسم شركة الطيران", "Airline name")} *</label>
                                                <input
                                                    type="text"
                                                    value={customAirlineName}
                                                    onChange={(e) => { setCustomAirlineName(e.target.value); setErrors((p) => ({ ...p, customAirlineName: undefined })); }}
                                                    className={inputClass}
                                                    placeholder={t("أدخل اسم شركة الطيران", "Enter the airline name")}
                                                />
                                                {errors.customAirlineName && <p className={errorClass}>{errors.customAirlineName}</p>}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="mt-6 space-y-3">
                                    <div>
                                        <label htmlFor="approval-flight-ticket" className={labelClass}>
                                            {t("رقم تذكرة الطيران المؤكدة", "Confirmed flight ticket number")}
                                        </label>
                                        <input
                                            id="approval-flight-ticket"
                                            type="text"
                                            dir="auto"
                                            value={flightTicketNumber}
                                            disabled={noFlightTicket}
                                            required={!noFlightTicket}
                                            aria-invalid={Boolean(errors.flightTicketNumber)}
                                            aria-describedby={errors.flightTicketNumber ? "approval-flight-ticket-error" : undefined}
                                            onChange={(e) => {
                                                setFlightTicketNumber(e.target.value);
                                                setErrors((p) => ({ ...p, flightTicketNumber: undefined }));
                                            }}
                                            className={inputClass + " disabled:opacity-60"}
                                        />
                                        {errors.flightTicketNumber && (
                                            <p id="approval-flight-ticket-error" className={errorClass}>{errors.flightTicketNumber}</p>
                                        )}
                                    </div>
                                    <label className="flex items-start gap-2 text-sm font-medium text-slate-900">
                                        <input
                                            type="checkbox"
                                            checked={noFlightTicket}
                                            className="mt-0.5 size-4 shrink-0 accent-sky-600"
                                            aria-describedby={noFlightTicket ? "approval-flight-ticket-note" : undefined}
                                            onChange={(e) => {
                                                setNoFlightTicket(e.target.checked);
                                                setErrors((p) => ({ ...p, flightTicketNumber: undefined }));
                                            }}
                                        />
                                        {t("لا توجد تذكرة طيران بعد", "I don’t have a flight ticket yet")}
                                    </label>
                                    {noFlightTicket && (
                                        <p id="approval-flight-ticket-note" className="rounded-xl border border-[#E0F2FE] bg-[#F0F9FF] px-5 py-4 text-sm font-medium leading-relaxed text-[#334155]">
                                            {t(
                                                "في حال عدم توفر تذكرة طيران وقت تقديم الطلب، يمكن إرسالها لاحقاً إلى الموظف المختص خلال مدة صلاحية الموافقة الأمنية (90 يوماً)، على أن يتم إرسالها قبل موعد السفر بـ 72 ساعة على الأقل، لاستكمال إجراءات طباعة التيلكس.",
                                                "If you don’t have a flight ticket when you apply, you can send it later to the assigned agent within the security approval’s 90-day validity period. Send it at least 72 hours before travel so the agent can complete the telex printing process.",
                                            )}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* ─── 6. Contact Info ──────────────────────── */}
                            <div className="order-6 p-6">
                                <h2 className="text-lg font-bold text-[#111] mb-4 flex items-center gap-2">
                                    <span className="w-7 h-7 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center">6</span>
                                    {t("معلومات التواصل", "Contact information")}
                                </h2>
                                <div className="grid sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className={labelClass}>{t("الاسم الكامل", "Full name")} *</label>
                                        <input type="text" value={fullName} onChange={(e) => { setFullName(e.target.value); setErrors((p) => ({ ...p, fullName: undefined })); }} className={inputClass} placeholder={t("الاسم كما في جواز السفر", "Name as shown on the passport")} />
                                        {errors.fullName && <p className={errorClass}>{errors.fullName}</p>}
                                    </div>
                                    <div>
                                        <label htmlFor="approval-whatsapp" className={labelClass}>{t("رقم الواتساب", "WhatsApp number")} *</label>
                                        <PhoneInput
                                            id="approval-whatsapp"
                                            name="whatsapp"
                                            defaultCountry="EG"
                                            onCountryChange={setPhoneCountry}
                                            containerComponentProps={{ dir: "ltr" }}
                                            style={{ "--phone-dial-code": phoneCountry ? `"+${getCountryCallingCode(phoneCountry)}"` : '""' } as CSSProperties}
                                            labels={phoneLabels[isAr ? "ar" : "en"]}
                                            countrySelectProps={{ "aria-label": t("مقدمة الدولة", "Country calling code") }}
                                            value={whatsapp || undefined}
                                            onChange={(value) => { setWhatsapp(value ?? ""); setErrors((p) => ({ ...p, whatsapp: undefined })); }}
                                            className="min-h-[52px] rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm text-[#0F172A] transition-all focus-within:border-[#0EA5E9] focus-within:ring-2 focus-within:ring-[#0EA5E9]/30 [&_.PhoneInputCountry]:!mr-3 [&_.PhoneInputCountry]:gap-2 [&_.PhoneInputCountry]:border-r [&_.PhoneInputCountry]:border-[#E2E8F0] [&_.PhoneInputCountry]:pr-3 [&_.PhoneInputCountry]:after:font-semibold [&_.PhoneInputCountry]:after:text-[#334155] [&_.PhoneInputCountry]:after:content-[var(--phone-dial-code)] [&_.PhoneInputCountrySelectArrow]:!ml-0 [&_.PhoneInputCountrySelectArrow]:!opacity-70 [&_.PhoneInputInput]:bg-transparent [&_.PhoneInputInput]:py-3 [&_.PhoneInputInput]:text-left [&_.PhoneInputInput]:outline-none [&_.PhoneInputInput::placeholder]:text-[#94A3B8]"
                                            placeholder={t("رقم الواتساب", "WhatsApp number")}
                                            dir="ltr"
                                            autoComplete="tel"
                                            aria-invalid={Boolean(errors.whatsapp)}
                                            aria-describedby={errors.whatsapp ? "approval-whatsapp-error" : undefined}
                                        />
                                        {errors.whatsapp && <p id="approval-whatsapp-error" className={errorClass}>{errors.whatsapp}</p>}
                                    </div>
                                    <div>
                                        <label htmlFor="approval-email" className={labelClass}>{t("البريد الإلكتروني", "Email")} <span className="text-[#94A3B8] font-normal">{t("(اختياري)", "(Optional)")}</span></label>
                                        <input id="approval-email" name="email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErrors((p) => ({ ...p, email: undefined })); }} className={inputClass} placeholder="email@example.com" dir="ltr" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "approval-email-error" : undefined} />
                                        {errors.email && <p id="approval-email-error" className={errorClass}>{errors.email}</p>}
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className={labelClass}>{t("ملاحظات إضافية", "Additional notes")} <span className="text-[#94A3B8] font-normal">{t("(اختياري)", "(Optional)")}</span></label>
                                        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass + " resize-none min-h-[100px]"} placeholder={t("أي طلبات خاصة أو ملاحظات...", "Any special requests or notes...")} />
                                    </div>
                                </div>
                            </div>

                            </div>
                        </div>

                        {/* ── Right/Bottom: Price Card ───── */}
                        <div className="w-full lg:w-80 shrink-0">
                            <div className="lg:sticky lg:top-24">
                                <div className="bg-white rounded-2xl border border-[#F3F4F6] shadow-md p-4 space-y-3">
                                    <h3 className="text-base font-bold text-[#111] flex items-center gap-2">
                                        <svg className="w-5 h-5 text-[#0EA5E9]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                                            <rect width="16" height="20" x="4" y="2" rx="2" />
                                            <line x1="8" x2="16" y1="6" y2="6" />
                                            <line x1="16" x2="16" y1="14" y2="18" />
                                            <path d="M16 10h.01" />
                                            <path d="M12 10h.01" />
                                            <path d="M8 10h.01" />
                                            <path d="M12 14h.01" />
                                            <path d="M8 14h.01" />
                                            <path d="M12 18h.01" />
                                            <path d="M8 18h.01" />
                                        </svg>
                                        {t("ملخص الأسعار", "Price summary")}
                                    </h3>

                                    <div className="space-y-2 text-sm">
                                        <div className="flex justify-between items-center gap-4">
                                            <span className="text-[#6B7280]">{t("الجنسية", "Nationality")}</span>
                                            <span className={`font-bold text-[#111] ${textAlignClass}`}>
                                                {selectedNationalityLabel || "—"}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-[#6B7280]">{t("السعر الأساسي", "Base price")}</span>
                                            <span className="font-bold text-[#111]">
                                                {selectedNationality && serviceType ? formatPrice(basePrice, lang) : "—"}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-[#6B7280]">{t("رسوم شركة الطيران", "Airline fee")}</span>
                                            <span className={`font-bold ${extraFee > 0 ? "text-[#111]" : "text-green-600"}`}>
                                                {airlineFeeDisplay}
                                            </span>
                                        </div>
                                        <div className="h-px bg-[#E2E8F0]" />
                                        <div className="flex justify-between items-center">
                                            <span className="font-bold text-[#111] text-base">{t("الإجمالي", "Total")}</span>
                                            <span className="text-xl font-bold text-[#0EA5E9]">
                                                {selectedNationality && serviceType ? formatPrice(total, lang) : "—"}
                                            </span>
                                        </div>
                                    </div>
                                    
                                    <div className="pt-3">
                                        <div className="flex items-center gap-2">
                                            <input
                                                id="agreement"
                                                type="checkbox"
                                                checked={agreedToPolicies}
                                                onChange={(e) => setAgreedToPolicies(e.target.checked)}
                                                className="w-4 h-4 text-[#0EA5E9] border-gray-300 rounded focus:ring-[#0EA5E9]"
                                            />
                                            <label htmlFor="agreement" className="text-xs text-[#0F172A] leading-tight font-medium">
                                                {t("قرأت وأوافق على", "I have read and agree to")}
                                                &nbsp;
                                                <Link href={`/${lang}/airport-coordination/terms`} className="text-[#0EA5E9] hover:text-[#0284C7] font-bold" target="_blank" rel="noopener noreferrer">{t("الشروط والأحكام", "Terms & Conditions")}</Link>
                                                &nbsp;{isAr ? "و" : "and"}&nbsp;
                                                <Link href={`/${lang}/airport-coordination/refund-policy`} className="text-[#0EA5E9] hover:text-[#0284C7] font-bold" target="_blank" rel="noopener noreferrer">{t("سياسة الاسترداد", "Refund Policy")}</Link>
                                                &nbsp;{isAr ? "و" : "and"}&nbsp;
                                                <Link href={`/${lang}/privacy-policy`} className="text-[#0EA5E9] hover:text-[#0284C7] font-bold" target="_blank" rel="noopener noreferrer">{t("سياسة الخصوصية", "Privacy Policy")}</Link>
                                            </label>
                                        </div>
                                        {errors.agreement && <p className="text-xs text-red-500 mt-1.5 font-bold">{errors.agreement}</p>}
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={loading || !agreedToPolicies}
                                        className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-sky-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-sky-800 disabled:bg-slate-400"
                                    >
                                        <CreditCard className="size-5" aria-hidden="true" />
                                        {t("المتابعة للدفع", "Continue to payment")}
                                    </button>
                                    <p className="text-center text-xs leading-snug text-slate-600">
                                        {t("راجع الإجمالي واختر طريقة الدفع.", "Review your total and choose a payment method.")}
                                    </p>
                                    {checkoutError && !checkout && <p className="text-sm font-medium text-red-700" role="alert">{checkoutError}</p>}
                                </div>

                                {/* Important Notes */}
                                <div className={`mt-6 bg-amber-50 border border-amber-200 rounded-2xl p-5 shadow-sm ${textAlignClass}`}>
                                    <h4 className="font-bold text-amber-700 mb-3 text-sm flex items-center gap-1.5">
                                        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                        </svg>
                                        {t("ملاحظات مهمة", "Important notes")}
                                    </h4>
                                    <ul className="text-xs text-amber-900 space-y-2.5">
                                        <li className={`relative ${noteItemPaddingClass}`}>
                                            <span className={`absolute ${noteItemBulletClass} top-1.5 w-1.5 h-1.5 rounded-full bg-amber-500`}></span>
                                            {t(
                                                "الموافقة الأمنية صالحة للسفر لمرة واحدة فقط خلال 90 يوماً من تاريخ تقديم الطلب.",
                                                "The security approval is valid for one trip only within 90 days from the date the application is submitted."
                                            )}
                                        </li>
                                        <li className={`relative ${noteItemPaddingClass}`}>
                                            <span className={`absolute ${noteItemBulletClass} top-1.5 w-1.5 h-1.5 rounded-full bg-amber-500`}></span>
                                            {t(
                                                "بعد تقديم طلب الموافقة الأمنية وبدء الإجراءات لا يمكن إلغاء الطلب.",
                                                "Once submitted, the request cannot be cancelled."
                                            )}
                                        </li>
                                        <li className={`relative ${noteItemPaddingClass}`}>
                                            <span className={`absolute ${noteItemBulletClass} top-1.5 w-1.5 h-1.5 rounded-full bg-amber-500`}></span>
                                            {t(
                                                "في حال رفض الطلب أمنياً يتم خصم 5% من المبلغ كمصاريف إدارية، واسترجاع المبلغ المتبقي خلال مدة تصل إلى 14 يوم عمل.",
                                                "If rejected, a 5% administrative fee will be deducted and the remaining amount refunded within up to 14 business days."
                                            )}
                                        </li>
                                        <li className={`relative ${noteItemPaddingClass}`}>
                                            <span className={`absolute ${noteItemBulletClass} top-1.5 w-1.5 h-1.5 rounded-full bg-amber-500`}></span>
                                            {t(
                                                "أي تعديل بعد صدور الموافقة الأمنية قد يترتب عليه رسوم إضافية.",
                                                "Any changes after approval may incur additional fees."
                                            )}
                                        </li>
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>
                    </fieldset>
                </form>
            </div>
            {checkout && (
                <SecurityApprovalCheckout
                    lang={lang}
                    serviceType={checkout.serviceType}
                    basePrice={basePrice}
                    airlineFee={extraFee}
                    total={checkout.expectedAmount}
                    loading={loading}
                    error={checkoutError}
                    retryPayment={retryPayment}
                    hostedSession={hostedSession}
                    onPay={() => void handlePayment()}
                    onClose={() => {
                        setCheckout(null);
                        setHostedSession(null);
                    }}
                />
            )}
        </section>
    );
}
