"use client";

import SecurityApprovalRequests from "@/components/admin/SecurityApprovalRequests";
import { SECURITY_APPROVAL_DEMO } from "@/lib/security-approval-demo";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Globe, Pencil, Plane, Plus, Trash2, X } from "lucide-react";
import { formatPriceCode } from "@/lib/currency";
import {
  deleteApprovalCatalogEntry,
  listApprovalCatalog,
  normalizeApprovalKey,
  saveApprovalCatalogEntry,
  SecurityApprovalServiceError,
  type ApprovalCatalog,
  type ApprovalCatalogEntry,
  type ApprovalCatalogKind,
} from "@/lib/security-approval-service";

const catalogLabels = {
  nationality: {
    title: "الجنسيات",
    single: "جنسية",
    prices: ["سعر 24 ساعة ($)", "سعر 72 ساعة ($)"],
    icon: Globe,
  },
  airline: {
    title: "شركات الطيران",
    single: "شركة طيران",
    prices: ["الرسوم الإضافية ($)"],
    icon: Plane,
  },
};

const button = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const primary = button + " bg-[#111] text-white hover:bg-[#333]";
const secondary = button + " border border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
const input = "w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-900";

type CatalogAction =
  | { type: "add" }
  | { type: "edit" | "delete"; entry: ApprovalCatalogEntry };

function CatalogDialog({ kind, catalog, action, onClose, onComplete }: {
  kind: ApprovalCatalogKind;
  catalog: ApprovalCatalog;
  action: CatalogAction;
  onClose: () => void;
  onComplete: (entry: ApprovalCatalogEntry) => void;
}) {
  const { single, prices: priceLabels } = catalogLabels[kind];
  const entry = action.type === "add" ? null : action.entry;
  const removing = action.type === "delete";
  const [labelAr, setLabelAr] = useState(entry?.labelAr ?? "");
  const [labelEn, setLabelEn] = useState(entry?.labelEn ?? "");
  const [customKey, setCustomKey] = useState("");
  const [prices, setPrices] = useState(priceLabels.map((_, index) => String(entry?.prices[index] ?? "")));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const defaultKey = normalizeApprovalKey(labelEn);
  const title = action.type === "add" ? "إضافة " + single
    : removing ? "حذف " + single : catalog.managed ? "تعديل " + single : "تعديل السعر";

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const arabic = labelAr.trim();
    const english = labelEn.trim();
    const key = entry?.key ?? (customKey.trim() ? normalizeApprovalKey(customKey) : defaultKey);
    const amounts = prices.map((value) => value.trim() === "" ? NaN : Number(value));

    if (!removing) {
      if (catalog.managed && (!arabic || !english)) {
        setError("أدخل الاسم بالعربية والإنجليزية.");
        return;
      }
      if (!entry && (!key || (customKey.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(customKey.trim())))) {
        setError("أدخل رمزًا بالأحرف الإنجليزية الصغيرة أو الأرقام، وافصل الكلمات بشرطة.");
        return;
      }
      if (!entry && catalog.entries.some((item) => item.key === key)) {
        setError("هذا الرمز مستخدم بالفعل. اختر رمزًا آخر.");
        return;
      }
      if (amounts.some((value) => !Number.isFinite(value) || value < 0)) {
        setError("أدخل قيمة رقمية غير سالبة لكل سعر.");
        return;
      }
    }

    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (removing && entry?.id) {
        await deleteApprovalCatalogEntry(kind, entry.id);
        onComplete(entry);
      } else {
        const saved = await saveApprovalCatalogEntry(kind, {
          id: entry?.id ?? null,
          key,
          labelAr: arabic,
          labelEn: english,
          prices: amounts,
        }, catalog.managed);
        onComplete(saved);
      }
    } catch (cause) {
      setError(cause instanceof SecurityApprovalServiceError
        ? cause.message
        : removing ? "تعذّر حذف السجل. أعد المحاولة." : "تعذّر حفظ السجل. أعد المحاولة.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      dir="rtl"
      aria-labelledby="catalog-dialog-title"
      onCancel={(event) => { event.preventDefault(); if (!submitting.current) onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-2xl bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/50"
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
        <h2 id="catalog-dialog-title" className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} className={secondary} aria-label="إغلاق">
          <X size={17} aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 px-5 py-5 sm:px-6">
          {removing ? (
            <p className="text-sm leading-7 text-slate-700">
              سيختفي <strong><bdi>{entry?.labelAr}</bdi></strong> من نموذج الموافقات الأمنية بعد الحذف.
            </p>
          ) : (
            <>
              {catalog.managed ? (
                <>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    الاسم بالعربية
                    <input required dir="rtl" value={labelAr} onChange={(event) => setLabelAr(event.target.value)} className={input} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    الاسم بالإنجليزية
                    <input required dir="ltr" lang="en" value={labelEn} onChange={(event) => setLabelEn(event.target.value)} className={input} />
                  </label>
                </>
              ) : (
                <p className="font-semibold"><bdi>{entry?.labelAr}</bdi></p>
              )}
              {action.type === "add" && (
                <label className="grid gap-1.5 text-sm font-semibold">
                  الرمز (اختياري)
                  <input dir="ltr" value={customKey} placeholder={defaultKey || "example-key"} autoComplete="off"
                    onChange={(event) => setCustomKey(event.target.value)} className={input} />
                  <span className="text-xs font-normal text-slate-500">يُشتق من الاسم الإنجليزي عند تركه فارغًا، ويظل ثابتًا بعد الإضافة.</span>
                </label>
              )}
              <div className={priceLabels.length === 2 ? "grid grid-cols-2 gap-3" : "grid gap-3"}>
                {priceLabels.map((label, index) => (
                  <label key={label} className="grid gap-1.5 text-sm font-semibold">
                    {label}
                    <input required type="number" min="0" step="any" dir="ltr" value={prices[index]}
                      onChange={(event) => setPrices(prices.map((value, position) => index === position ? event.target.value : value))}
                      className={input} />
                  </label>
                ))}
              </div>
            </>
          )}
          {error && <p role="alert" dir="auto" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </fieldset>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 sm:px-6">
          <button type="button" onClick={onClose} disabled={busy} className={secondary}>إلغاء</button>
          <button type="submit" disabled={busy}
            className={removing ? button + " bg-red-700 text-white hover:bg-red-800" : primary}>
            {removing ? (busy ? "جارٍ الحذف…" : "تأكيد الحذف") : (busy ? "جارٍ الحفظ…" : "حفظ")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function CatalogSection({ kind }: { kind: ApprovalCatalogKind }) {
  const { title, single, prices, icon: Icon } = catalogLabels[kind];
  const [catalog, setCatalog] = useState<ApprovalCatalog | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [action, setAction] = useState<CatalogAction | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void listApprovalCatalog(kind, { signal: controller.signal, admin: true }).then((data) => {
      if (!controller.signal.aborted) setCatalog(data);
    }).catch((cause) => {
      if (!controller.signal.aborted) {
        setLoadError(cause instanceof SecurityApprovalServiceError ? cause.message : "تعذّر تحميل القائمة.");
      }
    });
    return () => controller.abort();
  }, [kind, attempt]);

  function complete(entry: ApprovalCatalogEntry) {
    if (!catalog || !action) return;

    let entries: ApprovalCatalogEntry[];
    if (action.type === "delete") {
      entries = catalog.entries.filter((item) => item.id !== entry.id);
    } else if (action.type === "add") {
      entries = [entry, ...catalog.entries];
    } else {
      entries = catalog.entries.map((item) => item.key === action.entry.key ? entry : item);
    }

    setCatalog({ ...catalog, entries });
    setNotice((action.type === "delete" ? "تم حذف " : "تم حفظ ") + entry.labelAr + ".");
    setAction(null);
  }

  return (
    <section aria-labelledby={kind + "-heading"} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
        <h2 id={kind + "-heading"} className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Icon size={20} className="text-slate-500" aria-hidden="true" />
          {title}
        </h2>
        {catalog?.managed && (
          <button type="button" className={primary} onClick={() => { setNotice(""); setAction({ type: "add" }); }}>
            <Plus size={17} aria-hidden="true" />
            إضافة {single}
          </button>
        )}
      </div>
      {catalog && !catalog.managed && (
        <p className="border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:px-5">
          تعديل الأسعار متاح. تفعيل إدارة الأسماء والإضافة والحذف يتطلب تحديث الخدمة.
        </p>
      )}
      <div role="status" className={notice ? "border-b border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 sm:px-5" : "sr-only"}>{notice}</div>
      {loadError ? (
        <div className="grid justify-items-start gap-3 p-5">
          <p role="alert" dir="auto" className="text-sm text-red-700">{loadError}</p>
          <button type="button" className={secondary} onClick={() => { setLoadError(""); setAttempt((value) => value + 1); }}>
            إعادة المحاولة
          </button>
        </div>
      ) : !catalog ? (
        <p className="p-5 text-sm text-slate-500" role="status">جارٍ تحميل القائمة…</p>
      ) : !catalog.entries.length ? (
        <p className="p-5 text-sm text-slate-500">القائمة فارغة.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {catalog.entries.map((entry) => (
            <li key={entry.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-semibold text-slate-900"><bdi>{entry.labelAr}</bdi></p>
                <p className="break-words text-sm text-slate-500"><bdi lang="en">{entry.labelEn}</bdi></p>
                <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  {prices.map((label, index) => (
                    <div key={label} className="flex gap-1.5">
                      <dt>{label.replace(" ($)", "")}</dt>
                      <dd className="font-semibold text-slate-900" dir="ltr">{formatPriceCode(entry.prices[index])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="flex flex-wrap gap-2">
                {(catalog.managed || entry.key !== "egyptair") && (
                  <button type="button" className={secondary} aria-label={"تعديل " + entry.labelAr}
                    onClick={() => { setNotice(""); setAction({ type: "edit", entry }); }}>
                    <Pencil size={15} aria-hidden="true" />
                    {catalog.managed ? "تعديل" : "تعديل السعر"}
                  </button>
                )}
                {catalog.managed && entry.id && (
                  <button type="button" className={button + " bg-red-50 text-red-700 hover:bg-red-100"}
                    aria-label={"حذف " + entry.labelAr}
                    onClick={() => { setNotice(""); setAction({ type: "delete", entry }); }}>
                    <Trash2 size={15} aria-hidden="true" />
                    حذف
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {catalog && action && (
        <CatalogDialog kind={kind} catalog={catalog} action={action} onClose={() => setAction(null)} onComplete={complete} />
      )}
    </section>
  );
}

export default function SecurityApprovalsPage() {
  return (
    <div className="w-full" dir="rtl">
      <header className="mb-6">
        <h1 className="mb-2 text-2xl font-bold text-[#111] sm:text-3xl">الموافقات الأمنية</h1>
        <p className="text-sm text-slate-600">متابعة طلبات العملاء وإدارة خيارات الخدمة وأسعارها.</p>
      </header>
      {SECURITY_APPROVAL_DEMO && (
        <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          هذه نسخة تجريبية. الطلبات والملفات مؤقتة وتُحذف عند إيقاف خادم التجربة.
        </p>
      )}
      <SecurityApprovalRequests />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <CatalogSection kind="nationality" />
        <CatalogSection kind="airline" />
      </div>
    </div>
  );
}
