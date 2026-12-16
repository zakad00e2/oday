import { STAY_CHILD_MAX_AGE } from "./hotel-stay";
import { sameHotelChildAgeSlots, type HotelChildAgeSlots } from "./hotel-child-occupancy";

export const inclusiveHotelChildExemptionCutoffs = [4, 7, 13] as const;
const exclusiveHotelChildExemptionCutoffs = [3, 6, 12] as const;
const hotelChildExemptionCutoffs = [...inclusiveHotelChildExemptionCutoffs, ...exclusiveHotelChildExemptionCutoffs] as const;
type HotelChildExemptionCutoff = (typeof hotelChildExemptionCutoffs)[number];
export type HotelChildExemptionSlots = (HotelChildExemptionCutoff | null)[];

export function isHotelChildExemptionCutoff(value: unknown): value is HotelChildExemptionCutoff {
  return hotelChildExemptionCutoffs.some(cutoff => cutoff === value);
}

export type HotelChildAgeRate = {
  age: number | null;
  untilAge?: number | null;
  nightlyRate: string | null;
  nightlyRateEgp: string | null;
};

export type HotelChildPricing = {
  freeChildCount?: number | null;
  extraChildNightlyRate?: string | null;
  extraChildNightlyRateEgp?: string | null;
  childAgeRates?: HotelChildAgeRate[];
  childFeePolicy?: HotelChildFeePolicy | null;
};

export type HotelChildFeePolicy = {
  freeUnderBySlot: HotelChildExemptionSlots;
  nightlyRate: string | null;
  nightlyRateEgp: string | null;
};

export const hotelChildPricingFields = {
  freeChildCount: "free_child_count",
  extraChildNightlyRate: "extra_child_nightly_rate",
  extraChildNightlyRateEgp: "extra_child_nightly_rate_egp",
  childAgeRates: "child_age_rates",
  childFeePolicy: "child_fee_policy",
} as const;

export const hotelChildPricingKeys = Object.keys(hotelChildPricingFields) as (keyof HotelChildPricing)[];
export const legacyHotelChildPricingKeys = ["freeChildCount", "extraChildNightlyRate", "extraChildNightlyRateEgp"] as const;

export function normalizeHotelChildRate(value: string | number | null | undefined) {
  if (value == null) return undefined;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match || !Number.isSafeInteger(Math.round(Number(value) * 100))) return undefined;
  return `${match[1].replace(/^0+(?=\d)/, "")}.${(match[2] ?? "").padEnd(2, "0")}`;
}

export function validateHotelChildAgeRates(rules: HotelChildAgeRate[]) {
  const ages = new Set<number>();
  for (const { age, untilAge = (age ?? -1) + 1, nightlyRate, nightlyRateEgp } of rules) {
    if (age == null || !Number.isInteger(age) || age < 0 || age > STAY_CHILD_MAX_AGE) {
      return "أدخل عمرًا صحيحًا من ٠ إلى ١٢ سنة لكل سعر.";
    }
    if (untilAge == null || !Number.isInteger(untilAge) || untilAge <= age || untilAge > STAY_CHILD_MAX_AGE + 1) {
      return "حدّد نهاية صحيحة للفئة العمرية. يجب أن يكون العمر الأخير أكبر من بدايتها.";
    }
    for (let year = age; year < untilAge; year++) {
      if (ages.has(year)) return "أدخل سعرًا واحدًا لكل عمر. الفئات العمرية يجب أن تكون منفصلة.";
      ages.add(year);
    }
    const rates = [nightlyRate, nightlyRateEgp];
    if (rates.every(rate => rate == null)) return "أدخل سعرًا بعملة واحدة على الأقل لكل عمر.";
    if (rates.some(rate => rate != null && normalizeHotelChildRate(rate) === undefined)) {
      return "أدخل رسومًا غير سالبة بمنزلتين عشريتين كحد أقصى.";
    }
  }
}

export function normalizeHotelChildAgeRates(rules: HotelChildAgeRate[]) {
  return rules.flatMap(rule => {
    const age = rule.age ?? 0;
    const until = rule.untilAge ?? age + 1;
    return Array.from({ length: until - age }, (_, index) => ({
      age: age + index,
      nightlyRate: normalizeHotelChildRate(rule.nightlyRate) ?? null,
      nightlyRateEgp: normalizeHotelChildRate(rule.nightlyRateEgp) ?? null,
    }));
  }).sort((a, b) => a.age - b.age);
}

export function groupHotelChildAgeRates(rules: HotelChildAgeRate[]) {
  const ranges: HotelChildAgeRate[] = [];
  for (const rule of normalizeHotelChildAgeRates(rules)) {
    const previous = ranges.at(-1);
    if (previous && (previous.untilAge ?? (previous.age ?? 0) + 1) === rule.age &&
        previous.nightlyRate === rule.nightlyRate && previous.nightlyRateEgp === rule.nightlyRateEgp) {
      previous.untilAge = rule.age + 1;
    } else {
      ranges.push(rule);
    }
  }
  return ranges;
}

export function countExemptHotelChildren(ages: readonly number[], freeUnderBySlot: readonly (HotelChildExemptionCutoff | null)[]) {
  const children = [...ages].sort((a, b) => a - b);
  const cutoffs = freeUnderBySlot.filter(isHotelChildExemptionCutoff).sort((a, b) => a - b);
  let exempt = 0;
  for (const cutoff of cutoffs) {
    if (exempt === children.length) break;
    if (children[exempt] < cutoff) exempt++;
  }
  return exempt;
}

export function fitHotelChildFeePolicy(policy: HotelChildFeePolicy | null | undefined, childCapacity?: number) {
  if (!policy) return policy;
  if (childCapacity === undefined || childCapacity === 0) return null;
  if (!Number.isSafeInteger(childCapacity) || childCapacity < 1 || childCapacity > 50) return policy;
  return { ...policy, freeUnderBySlot: Array.from({ length: childCapacity }, (_, index) => policy.freeUnderBySlot[index] ?? null) };
}

export function validateHotelChildFeePolicy(policy?: HotelChildFeePolicy | null, childCapacity?: number | null) {
  if (!policy) return;
  const { freeUnderBySlot, nightlyRate, nightlyRateEgp } = policy;
  if (!Array.isArray(freeUnderBySlot) || !freeUnderBySlot.length || freeUnderBySlot.length > 50 ||
      (childCapacity !== undefined && freeUnderBySlot.length !== childCapacity)) {
    return "اضبط عدد خانات الإعفاء حسب أقصى عدد أطفال للغرفة.";
  }
  if (!freeUnderBySlot.every(cutoff => cutoff === null || isHotelChildExemptionCutoff(cutoff))) {
    return "حدّد عمر الإعفاء أو اختر خانة مدفوعة.";
  }
  if ([nightlyRate, nightlyRateEgp].some(rate => rate != null && normalizeHotelChildRate(rate) === undefined)) {
    return "أدخل رسومًا غير سالبة بمنزلتين عشريتين كحد أقصى.";
  }
}

export function hotelChildPricingFieldMatches(saved: HotelChildPricing, expected: HotelChildPricing, key: keyof HotelChildPricing) {
  if (key === "childFeePolicy") {
    const actual = saved.childFeePolicy;
    const requested = expected.childFeePolicy;
    if (!actual || !requested) return actual === requested;
    return !validateHotelChildFeePolicy(requested) &&
      sameHotelChildAgeSlots(actual.freeUnderBySlot, requested.freeUnderBySlot) &&
      normalizeHotelChildRate(actual.nightlyRate) === normalizeHotelChildRate(requested.nightlyRate) &&
      normalizeHotelChildRate(actual.nightlyRateEgp) === normalizeHotelChildRate(requested.nightlyRateEgp);
  }
  if (key === "childAgeRates") {
    const actual = saved.childAgeRates;
    const requested = expected.childAgeRates;
    if (!actual || !requested) return actual === requested;
    return !validateHotelChildAgeRates(requested) &&
      JSON.stringify(normalizeHotelChildAgeRates(actual)) === JSON.stringify(normalizeHotelChildAgeRates(requested));
  }
  const value = expected[key];
  return (saved[key] ?? null) === (typeof value === "string" ? normalizeHotelChildRate(value) : value ?? null);
}

export function validateHotelChildPricing(room: HotelChildPricing & { capacity?: number; childCapacity?: number }) {
  if (room.childFeePolicy) return validateHotelChildFeePolicy(room.childFeePolicy, room.childCapacity ?? null);
  if (room.childCapacity === 0) return;
  if (room.childAgeRates?.length) return validateHotelChildAgeRates(room.childAgeRates);
  const { freeChildCount, capacity, childCapacity } = room;
  const childLimit = Math.min(capacity ?? Infinity, childCapacity ?? Infinity);
  if (freeChildCount != null && (!Number.isSafeInteger(freeChildCount) || freeChildCount < 0 || freeChildCount > childLimit)) {
    return "أدخل عددًا صحيحًا للأطفال المجانيين ضمن سعة الأطفال للغرفة.";
  }
  const rates = [room.extraChildNightlyRate, room.extraChildNightlyRateEgp];
  if (rates.some(rate => rate != null && normalizeHotelChildRate(rate) === undefined)) {
    return "أدخل رسومًا غير سالبة بمنزلتين عشريتين كحد أقصى.";
  }
  if (freeChildCount == null && rates.some(rate => rate != null)) {
    return "حدّد عدد الأطفال المجانيين قبل إدخال الرسوم. أدخل صفرًا لتطبيق الرسم على كل طفل.";
  }
}

export function pickHotelChildPricing({ freeChildCount, extraChildNightlyRate, extraChildNightlyRateEgp, childAgeRates, childFeePolicy }: HotelChildPricing): HotelChildPricing {
  return { freeChildCount, extraChildNightlyRate, extraChildNightlyRateEgp,
    ...(childAgeRates !== undefined ? { childAgeRates } : {}),
    ...(childFeePolicy !== undefined ? { childFeePolicy } : {}) };
}

type NamedHotelRoom = HotelChildPricing & { childAgeSlots?: HotelChildAgeSlots; id?: string; nameAr: string; nameEn: string };

export function matchSavedHotelRooms<T extends NamedHotelRoom>(
  savedRooms: T[], pendingRooms: NamedHotelRoom[], requireRoomIds: boolean,
) {
  const available = new Set(savedRooms);
  const matched = new Map<NamedHotelRoom, T>();
  const pending = requireRoomIds
    ? [...pendingRooms.filter(room => room.id), ...pendingRooms.filter(room => !room.id)]
    : pendingRooms;
  for (const submitted of pending) {
    const candidates = [...available].filter(room => requireRoomIds && submitted.id
      ? room.id === submitted.id
      : room.nameAr === submitted.nameAr && room.nameEn === submitted.nameEn);
    if (candidates.length !== 1) continue;
    const [room] = candidates;
    if (requireRoomIds && !room.id) continue;
    matched.set(submitted, room);
    available.delete(room);
  }
  return matched;
}

export function restoreHotelRoomChildSettingsDraft<T extends NamedHotelRoom>(
  savedRooms: T[], pendingRooms: NamedHotelRoom[], requireRoomIds: boolean,
): T[] | null {
  const matched = matchSavedHotelRooms(savedRooms, pendingRooms, requireRoomIds);
  if (matched.size !== pendingRooms.length) return null;
  const drafts = new Map<T, HotelChildPricing & Pick<NamedHotelRoom, "childAgeSlots">>();
  for (const [draft, room] of matched) {
    drafts.set(room, Object.fromEntries([...hotelChildPricingKeys, "childAgeSlots" as const].flatMap(key =>
      draft[key] === undefined ? [] : [[key, draft[key]]])));
  }
  return savedRooms.map(room => drafts.has(room) ? { ...room, ...pickHotelChildPricing(room), ...drafts.get(room) } : room);
}
