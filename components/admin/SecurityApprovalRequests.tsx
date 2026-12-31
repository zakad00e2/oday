"use client";

import { useEffect, useRef, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
  APPROVAL_REQUEST_PAGE_SIZE,
  approvalPassportExtension,
  getApprovalPassport,
  isApprovalPaymentStatus,
  listApprovalRequests,
  SecurityApprovalServiceError,
  type ApprovalPaymentStatus,
  type ApprovalRequest,
} from "@/lib/security-approval-service";

const paymentLabels: Record<ApprovalPaymentStatus, [string, string]> = {
  pending: ["قيد التحقق", "bg-amber-50 text-amber-800"],
  paid: ["مدفوع", "bg-emerald-50 text-emerald-800"],
  failed: ["فشل الدفع", "bg-red-50 text-red-800"],
  expired: ["انتهت الجلسة", "bg-slate-100 text-slate-700"],
};

const controlClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-2 font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:opacity-50";
const buttonClass = `${controlClass} px-3 text-sm`;
const cellClass = "block min-w-0 text-start align-top xl:table-cell xl:px-4 xl:py-5";
const fieldLabelClass = "mb-1 block text-xs font-semibold text-slate-500 xl:hidden";
const dateFormatter = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });

function WhatsAppContact({ name, phone }: { name: string; phone: string }) {
  const number = phone
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\s().\u061c\u200e\u200f-]/g, "")
    .replace(/^(?:\+|00)/, "");
  const hasInternationalNumber = /^[1-9][0-9]{6,14}$/.test(number);
  const icon = (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-5" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.888-.788-1.489-1.761-1.663-2.06-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.437-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
  const baseClass = "inline-flex size-11 shrink-0 items-center justify-center self-start rounded-xl border";

  if (!hasInternationalNumber) {
    const label = "واتساب غير متاح بدون رقم يتضمن رمز الدولة";
    return (
      <button type="button" disabled title={label} aria-label={label} className={`${baseClass} cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400`}>
        {icon}
      </button>
    );
  }

  return (
    <a
      href={`https://wa.me/${number}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`التواصل عبر واتساب مع ${name}`}
      title="التواصل عبر واتساب"
      className={`${baseClass} border-emerald-200 bg-emerald-50 text-emerald-800 transition hover:border-emerald-500 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700`}
    >
      {icon}
    </a>
  );
}

function PassportDownload({ request, documentNumber }: { request: ApprovalRequest; documentNumber: 1 | 2 }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeDownload = useRef<AbortController | null>(null);

  useEffect(() => () => activeDownload.current?.abort(), []);

  async function download() {
    if (activeDownload.current) return;
    const controller = new AbortController();
    activeDownload.current = controller;
    setBusy(true);
    setError("");
    try {
      const file = await getApprovalPassport(request.id, controller.signal, documentNumber);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      const reference = request.id.replace(/[^\w-]/g, "_");
      link.href = url;
      const suffix = documentNumber === 2 ? "-2" : "";
      link.download = `passport-${reference}${suffix}.${approvalPassportExtension(file.type)}`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error instanceof SecurityApprovalServiceError && error.status === 404
          ? "الملف غير متاح."
          : "تعذّر تنزيل الملف.");
      }
    } finally {
      activeDownload.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const label = documentNumber === 2 ? "تنزيل الملف الثاني" : "تنزيل الملف الأول";
  return (
    <div>
      <button
        type="button"
        className={`${controlClass} whitespace-nowrap px-2.5 text-xs`}
        disabled={busy}
        aria-label={`${label} لـ ${request.full_name}`}
        onClick={() => void download()}
      >
        <Download size={15} aria-hidden="true" />
        {busy ? "جارٍ التنزيل…" : documentNumber === 2 ? "الملف الثاني" : "الملف الأول"}
      </button>
      {error && <p className="mt-2 text-xs text-red-700" role="alert">{error}</p>}
    </div>
  );
}

export default function SecurityApprovalRequests() {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ data: ApprovalRequest[]; total: number } | null>(null);
  const [error, setError] = useState("");
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / APPROVAL_REQUEST_PAGE_SIZE));

  function load(nextPage: number) {
    setError("");
    setResult(null);
    setPage(nextPage);
    setAttempt((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    void listApprovalRequests(page, controller.signal).then((response) => {
      if (!controller.signal.aborted) setResult(response);
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setError(error instanceof SecurityApprovalServiceError && error.status === 403
          ? "حسابك لا يملك صلاحية عرض الطلبات."
          : "تعذّر تحميل الطلبات.");
      }
    });
    return () => controller.abort();
  }, [page, attempt]);

  return (
    <section aria-labelledby="approval-requests-heading" className="mb-6 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-950/5">
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6 sm:py-5">
        <div>
          <h1 id="approval-requests-heading" className="text-2xl font-bold text-slate-900 sm:text-3xl">طلبات العملاء</h1>
          {result && <p className="mt-1 text-sm text-slate-600">{result.total.toLocaleString("ar-EG")} طلب</p>}
        </div>
        <button type="button" className={buttonClass} disabled={!result && !error} onClick={() => load(page)}>
          <RefreshCw size={15} aria-hidden="true" />
          تحديث الطلبات
        </button>
      </header>
      {error ? (
        <p className="border-t border-slate-100 p-5 text-sm text-red-700" role="alert">{error}</p>
      ) : !result ? (
        <p className="border-t border-slate-100 p-5 text-sm text-slate-500" role="status">جارٍ تحميل الطلبات…</p>
      ) : result.data.length === 0 ? (
        <p className="border-t border-slate-100 p-5 text-sm text-slate-500">
          {page > 1 ? "لا توجد طلبات في هذه الصفحة." : "لا توجد طلبات حتى الآن."}
        </p>
      ) : (
        <div className="border-t border-slate-200 bg-slate-50 xl:bg-white">
          <table role="table" className="block w-full text-start text-sm text-slate-700 xl:table xl:table-fixed">
            <caption className="sr-only">بيانات الطلبات وحالة الدفع والمستندات المرفقة</caption>
            <thead role="rowgroup" className="sr-only bg-slate-50 text-xs font-bold text-slate-600 xl:not-sr-only xl:table-header-group">
              <tr role="row">
                <th role="columnheader" scope="col" className="w-[24%] px-4 py-3 text-start">العميل والتواصل</th>
                <th role="columnheader" scope="col" className="w-[16%] px-4 py-3 text-start">الطلب</th>
                <th role="columnheader" scope="col" className="w-[13%] px-4 py-3 text-start">الدفع</th>
                <th role="columnheader" scope="col" className="w-[13%] px-4 py-3 text-start">الجنسية والخدمة</th>
                <th role="columnheader" scope="col" className="w-[19%] px-4 py-3 text-start">السفر</th>
                <th role="columnheader" scope="col" className="w-[15%] px-4 py-3 text-start">المستندات</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="grid gap-3 p-3 sm:p-4 xl:table-row-group xl:divide-y xl:divide-slate-100 xl:p-0">
              {result.data.map((request) => {
                const date = new Date(request.created_at);
                const [paymentLabel, paymentColor] = isApprovalPaymentStatus(request.payment_status)
                  ? paymentLabels[request.payment_status]
                  : ["غير متاح", "bg-slate-100 text-slate-700"];
                return (
                  <tr
                    key={request.id}
                    role="row"
                    className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-xl border border-slate-200 bg-white p-4 xl:table-row xl:rounded-none xl:border-0 xl:p-0 xl:hover:bg-slate-50/70"
                  >
                    <th role="rowheader" scope="row" className={`${cellClass} col-span-2 border-b border-slate-100 pb-3 font-normal xl:border-b-0`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <span className="block font-bold text-slate-950 [overflow-wrap:anywhere]" dir="auto">{request.full_name}</span>
                          {request.whatsapp && (
                            <div className="text-xs leading-5 text-slate-700"><bdi dir="ltr" className="break-all tabular-nums">{request.whatsapp}</bdi></div>
                          )}
                          {request.email && (
                            <div className="text-xs leading-5 text-slate-600"><bdi dir="ltr" className="break-all">{request.email}</bdi></div>
                          )}
                        </div>
                        <WhatsAppContact name={request.full_name} phone={request.whatsapp ?? ""} />
                      </div>
                    </th>
                    <td role="cell" className={cellClass}>
                      <span aria-hidden="true" className={fieldLabelClass}>الطلب</span>
                      <bdi dir="ltr" className="font-mono text-xs font-medium leading-5 break-all text-slate-700">{request.id}</bdi>
                      {!Number.isNaN(date.valueOf()) && (
                        <time dateTime={request.created_at} className="mt-1 block text-xs text-slate-600">{dateFormatter.format(date)}</time>
                      )}
                    </td>
                    <td role="cell" className={cellClass}>
                      <span aria-hidden="true" className={fieldLabelClass}>الدفع</span>
                      <div>
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${paymentColor}`}>
                          <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                          {paymentLabel}
                        </span>
                      </div>
                      <div className="mt-2 text-sm font-bold text-slate-950"><bdi dir="ltr" className="tabular-nums">{request.amount} {request.currency}</bdi></div>
                    </td>
                    <td role="cell" className={cellClass}>
                      <span aria-hidden="true" className={fieldLabelClass}>الجنسية والخدمة</span>
                      <p className="font-semibold [overflow-wrap:anywhere]"><bdi>{request.nationality_label}</bdi></p>
                      <span className="mt-1 block text-xs text-slate-600">{request.service_type === "24h" ? "24 ساعة" : "72 ساعة"}</span>
                    </td>
                    <td role="cell" className={cellClass}>
                      <span aria-hidden="true" className={fieldLabelClass}>السفر</span>
                      <p className="font-semibold [overflow-wrap:anywhere]"><bdi>{request.departure_country}</bdi> · <bdi>{request.departure_airport}</bdi></p>
                      <p className="mt-1 text-xs text-slate-600 [overflow-wrap:anywhere]"><bdi>{request.airline_label}</bdi></p>
                      {request.flight_ticket_number !== undefined && (
                        <p className="mt-1 text-xs text-slate-600 [overflow-wrap:anywhere]">
                          {request.flight_ticket_number
                            ? <>رقم التذكرة <bdi dir="ltr">{request.flight_ticket_number}</bdi></>
                            : "لم يحجز تذكرة بعد"}
                        </p>
                      )}
                      {request.travel_date && (
                        <time dateTime={request.travel_date} className="mt-1 block text-xs text-slate-600"><bdi dir="ltr" className="tabular-nums">{request.travel_date}</bdi></time>
                      )}
                      {request.notes && (
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer font-semibold text-sky-800">الملاحظات</summary>
                          <p dir="auto" className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{request.notes}</p>
                        </details>
                      )}
                    </td>
                    <td role="cell" className={`${cellClass} col-span-2 border-t border-slate-100 pt-3 xl:border-t-0`}>
                      <span aria-hidden="true" className={fieldLabelClass}>المستندات</span>
                      <div className="flex flex-wrap gap-2 xl:flex-col xl:items-start">
                        {request.has_passport && <PassportDownload request={request} documentNumber={1} />}
                        {request.has_extra_passport && <PassportDownload request={request} documentNumber={2} />}
                        {!request.has_passport && !request.has_extra_passport && <span className="text-slate-500">غير مرفق</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {result && (totalPages > 1 || page > 1) && (
        <nav aria-label="صفحات طلبات الموافقات" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm">
          <button type="button" className={buttonClass} disabled={page === 1} onClick={() => load(page - 1)}>السابق</button>
          <span className="text-slate-600">صفحة {page} من {totalPages}</span>
          <button type="button" className={buttonClass} disabled={page >= totalPages} onClick={() => load(page + 1)}>التالي</button>
        </nav>
      )}
    </section>
  );
}
