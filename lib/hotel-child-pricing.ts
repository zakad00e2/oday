export type HotelChildPricing = {
  freeChildCount?: number | null;
  extraChildNightlyRate?: string | null;
  extraChildNightlyRateEgp?: string | null;
};

export const hotelChildPricingFields = {
  freeChildCount: "free_child_count",
  extraChildNightlyRate: "extra_child_nightly_rate",
  extraChildNightlyRateEgp: "extra_child_nightly_rate_egp",
} as const;

export const hotelChildPricingKeys = Object.keys(hotelChildPricingFields) as (keyof HotelChildPricing)[];

export function normalizeHotelChildRate(value: string | number | null | undefined) {
  if (value == null) return undefined;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match || !Number.isSafeInteger(Math.round(Number(value) * 100))) return undefined;
  return `${match[1].replace(/^0+(?=\d)/, "")}.${(match[2] ?? "").padEnd(2, "0")}`;
}

export function validateHotelChildPricing(room: HotelChildPricing & { capacity?: number; childCapacity?: number }) {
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

export function pickHotelChildPricing({ freeChildCount, extraChildNightlyRate, extraChildNightlyRateEgp }: HotelChildPricing): HotelChildPricing {
  return { freeChildCount, extraChildNightlyRate, extraChildNightlyRateEgp };
}

type NamedHotelRoom = HotelChildPricing & { id?: string; nameAr: string; nameEn: string };

export function restoreHotelChildPricingDraft<T extends NamedHotelRoom>(
  savedRooms: T[], pendingRooms: NamedHotelRoom[], requireRoomIds: boolean,
): T[] | null {
  const drafts = new Map<T, HotelChildPricing>();
  for (const draft of pendingRooms) {
    const matches = savedRooms.filter(room => requireRoomIds && draft.id
      ? room.id === draft.id
      : room.nameAr === draft.nameAr && room.nameEn === draft.nameEn);
    const [room] = matches;
    if (matches.length !== 1 || (requireRoomIds && !room.id) || drafts.has(room)) return null;
    drafts.set(room, Object.fromEntries(hotelChildPricingKeys.flatMap(key =>
      draft[key] === undefined ? [] : [[key, draft[key]]])));
  }
  return savedRooms.map(room => drafts.has(room) ? { ...room, ...pickHotelChildPricing(room), ...drafts.get(room) } : room);
}
