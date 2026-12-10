import type { HotelChildPricing } from "@/lib/hotel-child-pricing";

const rates = [
  { key: "extraChildNightlyRate", label: "رسوم الطفل الإضافي لليلة بالدولار" },
  { key: "extraChildNightlyRateEgp", label: "رسوم الطفل الإضافي لليلة بالجنيه" },
] as const;

const field = "min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-sky-700";

export default function HotelRoomChildPricingFields({ pricing, childLimit, onChange }: {
  pricing: HotelChildPricing;
  childLimit: number;
  onChange: (change: HotelChildPricing) => void;
}) {
  const { freeChildCount } = pricing;
  const showExtraChildRates = freeChildCount != null && freeChildCount < childLimit;

  return <fieldset className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
    <legend className="px-1 text-sm font-bold">رسوم الأطفال</legend>
    <label className="grid max-w-xs gap-1.5 text-sm font-medium">
      عدد الأطفال المجانيين للغرفة
      <input type="number" min={0} step={1} value={freeChildCount ?? ""} className={field}
        onChange={event => onChange(event.target.value === ""
          ? { freeChildCount: null, extraChildNightlyRate: null, extraChildNightlyRateEgp: null }
          : { freeChildCount: Number(event.target.value) })} />
    </label>
    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
      {childLimit === 0
        ? "سعة هذه الغرفة لا تشمل أطفالًا."
        : freeChildCount != null && freeChildCount === childLimit
          ? "جميع الأطفال ضمن سعة الغرفة مجانًا."
          : "اترك العدد فارغًا لإلغاء الرسوم، أو أدخل صفرًا لتطبيقها على كل طفل."}
    </p>
    {showExtraChildRates && <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {rates.map(({ key, label }) => <label key={key} className="grid content-start gap-1.5 text-sm font-medium">
        {label}
        <input type="number" min={0} step="0.01" dir="ltr"
          value={pricing[key] ?? ""} onChange={event => onChange({ [key]: event.target.value || null })} className={field} />
      </label>)}
      <p className="text-xs leading-relaxed text-slate-600 sm:col-span-2">
        ترك السعر فارغًا يعني أن رسوم الطفل الإضافي «عند الطلب».
      </p>
    </div>}
  </fieldset>;
}
