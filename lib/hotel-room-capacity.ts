import { legacyHotelChildAgeLimitKeys } from "./hotel-child-occupancy";
import { STAY_CHILD_MAX_AGE } from "./hotel-stay";
import type { HotelRoomRecord } from "./hotel-service";

type RoomCapacity = Pick<HotelRoomRecord, "capacity" | "adultCapacity" | "childCapacity" |
  "childrenUnder3Capacity" | "childrenUnder6Capacity" | "children6To12Capacity" | "freeChildCount" | "childAgeSlots" |
  "childAgeRates" | "childFeePolicy">;

function guestCount(count: number, child: boolean, ar: boolean) {
  if (!ar) return `${count} ${child ? (count === 1 ? "child" : "children") : (count === 1 ? "guest" : "guests")}`;
  if (count === 1) return child ? "طفل واحد" : "ضيف واحد";
  if (count === 2) return child ? "طفلان" : "ضيفان";
  const few = count % 100 >= 3 && count % 100 <= 10;
  return `${count} ${child ? (few ? "أطفال" : "طفلًا") : (few ? "ضيوف" : "ضيفًا")}`;
}

function throughAge(age: number, ar: boolean) {
  if (!ar) return `aged ${age} and under`;
  return `بعمر ${age} ${age <= 10 ? "سنوات" : "سنة"} أو أقل`;
}

function formatChildFees(room: RoomCapacity, ar: boolean) {
  if (room.childFeePolicy) {
    const exemptions = new Map<number, number>();
    for (const cutoff of room.childFeePolicy.freeUnderBySlot) {
      if (cutoff !== null) exemptions.set(cutoff, (exemptions.get(cutoff) ?? 0) + 1);
    }
    if (!exemptions.size) return null;
    const groups = [...exemptions].sort(([a], [b]) => a - b)
      .map(([cutoff, count]) => {
        const children = guestCount(count, true, ar);
        const freeChildren = ar
          ? count === 1 ? "طفل مجاني" : count === 2 ? "طفلان مجانيان" : `${children} مجانًا`
          : children;
        return `${freeChildren} ${throughAge(cutoff - 1, ar)}`;
      });
    return ar ? `${groups.join("، و")} لكل غرفة.` : `Child fee exemptions per room: ${groups.join(" and ")}.`;
  }
  if (room.childAgeRates?.length) {
    return ar ? "تُحسب رسوم الأطفال حسب العمر." : "Child fees are based on age.";
  }
  if (room.freeChildCount && room.freeChildCount > 0) {
    const children = guestCount(room.freeChildCount, true, ar);
    return ar ? `${children} مجانًا لكل غرفة.` : `${children} free per room.`;
  }
  return null;
}

function formatChildAgeNote(room: RoomCapacity, bandLimits: (number | undefined)[], ar: boolean) {
  const { capacity, childCapacity, childAgeSlots } = room;
  const byAge = ar ? "عدد الأطفال المسموح به يعتمد على أعمارهم." : "The number of children allowed depends on their ages.";
  if (childAgeSlots?.length) {
    if (!childAgeSlots.some(cutoff => cutoff !== null && cutoff <= STAY_CHILD_MAX_AGE)) return null;
    const cutoff = childAgeSlots[0];
    if (cutoff !== null && childAgeSlots.every(limit => limit === cutoff)) {
      const age = throughAge(cutoff - 1, ar);
      return ar ? `تستقبل الغرفة أطفالًا ${age}.` : `This room accepts children ${age}.`;
    }
    return byAge;
  }

  const childLimit = childCapacity ?? (capacity > 0 ? capacity : Infinity);
  if (!bandLimits.some(limit => limit !== undefined && limit < childLimit)) return null;
  if (bandLimits.every(limit => limit !== undefined) && bandLimits.filter(Boolean).length === 1) {
    const bandLabels = ar ? ["دون 3 سنوات", "من 3 إلى 5 سنوات", "من 6 إلى 12 سنة"]
      : ["under 3 years old", "aged 3 to 5", "aged 6 to 12"];
    const age = bandLabels[bandLimits.findIndex(Boolean)];
    return ar ? `تستقبل الغرفة أطفالًا ${age}.` : `This room accepts children ${age}.`;
  }
  return byAge;
}

export function formatHotelRoomCapacity(room: RoomCapacity, ar: boolean) {
  const { capacity, adultCapacity, childCapacity, childAgeSlots } = room;
  const bandLimits = legacyHotelChildAgeLimitKeys.map(key => room[key]);
  const adultsOnly = childCapacity === 0 || (!childAgeSlots?.length && bandLimits.every(limit => limit === 0));
  const childLimit = adultsOnly ? 0 : childCapacity;
  const maxGuests = adultCapacity !== undefined && childLimit !== undefined
    ? Math.min(capacity, adultCapacity + childLimit) : capacity;
  const limits = [];
  if (maxGuests > 0) limits.push(`${guestCount(maxGuests, false, ar)} ${ar ? "كحد أقصى" : "max"}`);
  if (adultCapacity !== undefined && adultCapacity > 0 && (!adultsOnly || maxGuests === 0)) {
    limits.push(ar ? `البالغون حتى ${adultCapacity}` : `Up to ${adultCapacity} ${adultCapacity === 1 ? "adult" : "adults"}`);
  }
  if (adultsOnly) limits.push(ar ? "للبالغين فقط" : "Adults only");
  else if (childCapacity !== undefined) limits.push(ar ? `الأطفال حتى ${childCapacity}` : `Up to ${guestCount(childCapacity, true, ar)}`);

  const summary = limits.length ? limits.join(" · ") : null;
  if (adultsOnly) return { summary, ageNote: null, feeNote: null };
  return { summary, ageNote: formatChildAgeNote(room, bandLimits, ar), feeNote: formatChildFees(room, ar) };
}
