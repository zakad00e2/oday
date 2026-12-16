export const unrestrictedHotelChildAgeCutoff = 13;
export const hotelChildAgeSlotLimits = [3, 6, 12, unrestrictedHotelChildAgeCutoff] as const;
type HotelChildAgeSlotLimit = (typeof hotelChildAgeSlotLimits)[number];

export type HotelChildAgeSlots = (HotelChildAgeSlotLimit | null)[];

export function isHotelChildAgeSlotLimit(value: unknown): value is HotelChildAgeSlotLimit {
  return hotelChildAgeSlotLimits.some(limit => limit === value);
}

export function validateHotelChildAgeSlots(slots?: HotelChildAgeSlots, childCapacity?: number | null) {
  if (!slots?.length) return;
  if (childCapacity !== undefined && slots.length !== childCapacity) {
    return "اضبط عدد خانات الأعمار حسب أقصى عدد أطفال للغرفة.";
  }
  if (!slots.every(isHotelChildAgeSlotLimit)) return "حدّد الحد العمري لكل خانة طفل.";
}

export function sameHotelChildAgeSlots(first?: readonly (number | null)[], second?: readonly (number | null)[]) {
  if (first === undefined || second === undefined) return first === second;
  const ordered = (slots: readonly (number | null)[]) => [...slots].sort((a, b) => (a ?? 0) - (b ?? 0));
  return JSON.stringify(ordered(first)) === JSON.stringify(ordered(second));
}

export const legacyHotelChildAgeLimitKeys = ["childrenUnder3Capacity", "childrenUnder6Capacity", "children6To12Capacity"] as const;
type LegacyHotelChildAgeLimit = (typeof legacyHotelChildAgeLimitKeys)[number];

export function unrestrictedHotelChildOccupancy(
  room: { childAgeSlots?: HotelChildAgeSlots } & Partial<Record<LegacyHotelChildAgeLimit, number | null>>,
  childCapacity?: number,
): { childAgeSlots?: HotelChildAgeSlots } & Partial<Record<LegacyHotelChildAgeLimit, null>> {
  if (childCapacity !== undefined && childCapacity > 0) {
    return { childAgeSlots: Array.from({ length: childCapacity }, () => unrestrictedHotelChildAgeCutoff) };
  }
  const clearedAgeLimits = childCapacity === undefined &&
    !legacyHotelChildAgeLimitKeys.every(key => room[key] === 0)
    ? Object.fromEntries(legacyHotelChildAgeLimitKeys.filter(key => room[key] != null).map(key => [key, null])) : {};
  return {
    childAgeSlots: room.childAgeSlots?.length ? [] : room.childAgeSlots,
    ...clearedAgeLimits,
  };
}
const legacyHotelChildLimitKeys = [...legacyHotelChildAgeLimitKeys, "freeChildCount"] as const;
type LegacyHotelChildLimit = (typeof legacyHotelChildLimitKeys)[number];

export function fitLegacyHotelChildLimits(
  room: Partial<Record<LegacyHotelChildLimit | "capacity" | "childCapacity", number | null>> | undefined,
  capacity: number, childCapacity?: number,
): Partial<Record<LegacyHotelChildLimit, number>> {
  const limit = Math.min(capacity, childCapacity ?? capacity);
  const previousLimit = Math.min(room?.capacity ?? Infinity, room?.childCapacity ?? Infinity);
  if (!room || !Number.isSafeInteger(limit) || limit < 1 || limit >= previousLimit) return {};
  return Object.fromEntries(legacyHotelChildLimitKeys.flatMap(key => {
    const value = room[key];
    return value != null && value > limit ? [[key, limit]] : [];
  }));
}
