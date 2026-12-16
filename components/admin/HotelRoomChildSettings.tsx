import type { ReactNode } from "react";
import HotelCapacityInput from "./HotelCapacityInput";
import { countExemptHotelChildren, fitHotelChildFeePolicy,
  inclusiveHotelChildExemptionCutoffs, isHotelChildExemptionCutoff, normalizeHotelChildRate, validateHotelChildFeePolicy,
  type HotelChildFeePolicy, type HotelChildPricing } from "@/lib/hotel-child-pricing";
import { MAX_HOTEL_ROOM_CAPACITY } from "@/lib/hotel-service";
import { STAY_CHILD_MAX_AGE } from "@/lib/hotel-stay";

const field = "min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-sky-700";
const label = "grid content-start gap-1.5 text-sm font-medium text-slate-800";
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const feeCurrencies = [
  { key: "nightlyRate", label: "الدولار الأمريكي", unit: "دولار" },
  { key: "nightlyRateEgp", label: "الجنيه المصري", unit: "ج.م" },
] as const;
const exemptionLabels = {
  4: "3 سنوات أو أقل",
  7: "6 سنوات أو أقل",
  13: "12 سنة أو أقل",
} as const;

function ageLabel(age: number) {
  if (age === 2) return "سنتين";
  return number.format(age) + (age <= 10 ? " سنوات" : " سنة");
}

function bookingExamples(policy: HotelChildFeePolicy | null | undefined, childCapacity?: number) {
  const cutoffs = policy?.freeUnderBySlot.filter(isHotelChildExemptionCutoff);
  const age = cutoffs?.length ? Math.min(...cutoffs) - 1 : 2;
  if (childCapacity === 1) return [
    { ages: [age], label: "طفل بعمر " + ageLabel(age) },
    { ages: [10], label: "طفل بعمر 10 سنوات" },
  ];
  const olderAge = Math.min(age + 2, STAY_CHILD_MAX_AGE);
  return [
    { ages: [age, age], label: "طفلان بعمر " + ageLabel(age) },
    ...(olderAge > age ? [{ ages: [olderAge, olderAge], label: "طفلان بعمر " + ageLabel(olderAge) }] : []),
    { ages: [age, 10], label: "طفل بعمر " + ageLabel(age) + " وآخر بعمر 10 سنوات" },
  ];
}

function exampleChildFee(ages: number[], policy: HotelChildFeePolicy) {
  const charged = ages.length - countExemptHotelChildren(ages, policy.freeUnderBySlot);
  if (!charged) return "مجانًا";
  return feeCurrencies.map(({ key, label, unit }) => {
    const rate = normalizeHotelChildRate(policy[key]);
    if (rate === undefined) return `${label}: عند الطلب`;
    const total = charged * Number(rate);
    return total ? `${number.format(total)} ${unit}` : `مجانًا (${unit})`;
  }).join(" · ");
}

export default function HotelRoomChildSettings({
  childCapacity, maxChildCapacity, pricing, guestCapacity, onChildCapacityChange, onChildFeePolicyChange,
}: {
  childCapacity?: number;
  maxChildCapacity: number;
  pricing: HotelChildPricing;
  guestCapacity: ReactNode;
  onChildCapacityChange: (value: number | undefined) => void;
  onChildFeePolicyChange: (policy: HotelChildFeePolicy) => void;
}) {
  const validCount = childCapacity !== undefined && Number.isInteger(childCapacity) &&
    childCapacity > 0 && childCapacity <= Math.min(maxChildCapacity, MAX_HOTEL_ROOM_CAPACITY);
  const savedPolicy = fitHotelChildFeePolicy(pricing.childFeePolicy, childCapacity);
  const policy = validCount ? savedPolicy ?? {
    freeUnderBySlot: Array.from({ length: childCapacity }, () => null), nightlyRate: null, nightlyRateEgp: null,
  } : null;
  const previousPricing = !savedPolicy && (Boolean(pricing.childAgeRates?.length) || pricing.freeChildCount != null);
  const examples = bookingExamples(policy, childCapacity);

  function setPolicy(change: Partial<HotelChildFeePolicy>) {
    if (policy) onChildFeePolicyChange({ ...policy, ...change });
  }

  return <section aria-label="سعة الأطفال ورسومهم" className="grid min-w-0 gap-6">
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-2 text-base font-bold text-slate-950">سعة الغرفة</legend>
      {guestCapacity}
      <label className={label}>
        أقصى عدد أطفال
        <HotelCapacityInput min={0} max={maxChildCapacity} className={field}
          value={childCapacity ?? ""} placeholder="حدد عدد الأطفال"
          onChange={value => onChildCapacityChange(value === "" ? undefined : Number(value))} />
        <span className="text-xs font-normal leading-relaxed text-slate-600">يشمل عدد الأطفال المجانيين والمدفوعين ضمن السعة الإجمالية.</span>
      </label>
    </fieldset>

    {policy && <>
      <fieldset className="grid min-w-0 gap-3 border-t border-slate-200 pt-4">
        <legend className="px-1 text-base font-bold text-slate-950">الأطفال المجانيون</legend>
        <p className="text-sm leading-relaxed text-slate-600">كل اختيار يمنح إعفاءً لطفل واحد ضمن العمر المحدد.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {policy.freeUnderBySlot.map((cutoff, index) => (
            <label key={index} className={label}>
              عمر الإعفاء للطفل {number.format(index + 1)}
              <select className={field} value={cutoff ?? ""}
                onChange={event => {
                  const selected = Number(event.target.value);
                  const freeUnderBySlot = [...policy.freeUnderBySlot];
                  freeUnderBySlot[index] = isHotelChildExemptionCutoff(selected) ? selected : null;
                  setPolicy({ freeUnderBySlot });
                }}>
                <option value="">بدون إعفاء</option>
                {cutoff !== null && !Object.hasOwn(exemptionLabels, cutoff) && (
                  <option value={cutoff} hidden disabled>{ageLabel(cutoff - 1)} أو أقل</option>
                )}
                {inclusiveHotelChildExemptionCutoffs.map(age => <option key={age} value={age}>{exemptionLabels[age]}</option>)}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid min-w-0 gap-3 border-t border-slate-200 pt-4">
        <legend className="px-1 text-base font-bold text-slate-950">رسوم الأطفال</legend>
        <p className="text-sm text-slate-700">سعر الطفل غير المشمول بالإعفاء لكل ليلة</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {feeCurrencies.map(({ key, label: currency }) => (
            <label key={key} className={label}>
              {currency}
              <input type="text" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" lang="en" dir="ltr" className={field}
                value={policy[key] ?? ""} placeholder={previousPricing ? "حسب السياسة السابقة" : "عند الطلب"}
                onChange={event => {
                  const amount = event.target.value
                    .replace(/[٠-٩۰-۹]/g, digit => String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit) % 10))
                    .replaceAll("٫", ".");
                  setPolicy({ [key]: amount || null });
                }} />
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-600">أدخل 0 للمجاني. الخانة الفارغة تعني أن السعر عند الطلب بتلك العملة.</p>
      </fieldset>
    </>}
    {previousPricing && policy && <p className="text-xs text-slate-600">السياسة السابقة مطبّقة إلى أن تحفظ إعداد إعفاءات جديدًا.</p>}

    <section aria-label="أمثلة على الرسوم" className="rounded-xl bg-sky-50 px-4 py-4 text-sm text-slate-800">
      <p className="font-bold">أمثلة على الرسوم</p>
      <p className="mt-1 text-slate-700" aria-live="polite">
        {childCapacity === 0 ? "هذه الغرفة للبالغين." : childCapacity === undefined
          ? "حدد أقصى عدد أطفال لإعداد خانات الإعفاء."
          : "الأمثلة تعرض الرسوم لكل ليلة حسب الأعمار والإعفاءات. يخضع الحجز لسعة الغرفة."}
      </p>
      {policy && !previousPricing && validCount && !validateHotelChildFeePolicy(policy, childCapacity) &&
        <dl className="mt-2 grid gap-1.5 border-t border-sky-200 pt-2" aria-live="polite">
          {examples.map(example => <div key={example.label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <dt>{example.label}</dt>
            <dd className="font-semibold">
              {exampleChildFee(example.ages, policy)}
            </dd>
          </div>)}
        </dl>}
    </section>
  </section>;
}
