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

const buttonClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const cellClass = "px-4 py-4 align-top";
const dateFormatter = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });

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
        className={buttonClass}
        disabled={busy}
        aria-label={`${label} لـ ${request.full_name}`}
        onClick={() => void download()}
      >
        <Download size={15} aria-hidden="true" />
        {busy ? "جارٍ التنزيل…" : label}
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
    <section aria-labelledby="approval-requests-heading" className="mb-6 min-w-0 rounded-2xl border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div>
          <h2 id="approval-requests-heading" className="text-lg font-bold text-slate-900">طلبات العملاء</h2>
          {result && <p className="mt-1 text-sm text-slate-500">{result.total.toLocaleString("ar-EG")} طلب</p>}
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
        <div className="overflow-x-auto border-t border-slate-100 focus-visible:outline-sky-700" tabIndex={0} role="region" aria-label="جدول طلبات الموافقات الأمنية">
          <table className="w-full min-w-[54rem] text-start text-sm text-slate-700">
            <caption className="sr-only">بيانات الطلبات وحالة الدفع والمستندات المرفقة</caption>
            <thead className="bg-slate-50 text-xs font-bold text-slate-600">
              <tr>
                {["الطلب", "العميل والتواصل", "الجنسية والخدمة", "السفر", "الدفع", "المستندات"].map((label) => (
                  <th key={label} scope="col" className="px-4 py-3 text-start">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.data.map((request) => {
                const date = new Date(request.created_at);
                const [paymentLabel, paymentColor] = isApprovalPaymentStatus(request.payment_status)
                  ? paymentLabels[request.payment_status]
                  : ["غير متاح", "bg-slate-100 text-slate-700"];
                return (
                  <tr key={request.id} className="hover:bg-slate-50/60">
                    <th scope="row" className={cellClass + " max-w-40 text-start font-normal"}>
                      <bdi className="break-all font-semibold text-slate-900">{request.id}</bdi>
                      {!Number.isNaN(date.valueOf()) && (
                        <time dateTime={request.created_at} className="mt-1 block text-xs text-slate-500">{dateFormatter.format(date)}</time>
                      )}
                    </th>
                    <td className={cellClass + " max-w-56"}>
                      <bdi className="block break-words font-semibold text-slate-900">{request.full_name}</bdi>
                      <bdi dir="ltr" className="mt-1 block break-all">{request.whatsapp}</bdi>
                      {request.email && <bdi dir="ltr" className="mt-1 block break-all text-xs text-slate-500">{request.email}</bdi>}
                    </td>
                    <td className={cellClass}>
                      <bdi className="block break-words">{request.nationality_label}</bdi>
                      <span className="mt-1 block text-xs text-slate-500">{request.service_type === "24h" ? "24 ساعة" : "72 ساعة"}</span>
                    </td>
                    <td className={cellClass + " max-w-56"}>
                      <bdi className="block break-words font-medium">{request.departure_country} · {request.departure_airport}</bdi>
                      <bdi className="mt-1 block break-words text-xs">{request.airline_label}</bdi>
                      {request.flight_ticket_number !== undefined && (
                        <p className="mt-1 break-words text-xs text-slate-600">
                          {request.flight_ticket_number
                            ? <>رقم التذكرة <bdi dir="ltr">{request.flight_ticket_number}</bdi></>
                            : "لم يحجز تذكرة بعد"}
                        </p>
                      )}
                      {request.travel_date && <bdi dir="ltr" className="mt-1 block text-xs text-slate-500">{request.travel_date}</bdi>}
                      {request.notes && (
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer font-semibold text-sky-800">الملاحظات</summary>
                          <p dir="auto" className="mt-1 whitespace-pre-wrap break-words">{request.notes}</p>
                        </details>
                      )}
                    </td>
                    <td className={cellClass}>
                      <bdi dir="ltr" className="block whitespace-nowrap font-semibold text-slate-900">{request.amount} {request.currency}</bdi>
                      <span className={`mt-1 inline-block whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${paymentColor}`}>
                        {paymentLabel}
                      </span>
                    </td>
                    <td className={cellClass}>
                      <div className="flex flex-wrap gap-2">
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
