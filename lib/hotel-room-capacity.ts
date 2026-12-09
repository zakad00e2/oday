import type { HotelRoomRecord } from "./hotel-service";

type RoomCapacity = Pick<HotelRoomRecord, "capacity" | "adultCapacity" | "childCapacity" |
  "childrenUnder3Capacity" | "childrenUnder6Capacity" | "children6To12Capacity" | "freeChildCount">;

const arabicGuests = {
  adult: ["بالغ واحد", "بالغان", "بالغين", "بالغًا"],
  child: ["طفل واحد", "طفلان", "أطفال", "طفلًا"],
  guest: ["ضيف واحد", "ضيفان", "ضيوف", "ضيفًا"],
};

const englishPlurals = { adult: "adults", child: "children", guest: "guests" };

function guestCount(count: number, guest: keyof typeof arabicGuests, ar: boolean) {
  if (!ar) return `${count} ${count === 1 ? guest : englishPlurals[guest]}`;

  const [one, two, few, many] = arabicGuests[guest];
  if (count === 1) return one;
  if (count === 2) return two;
  const remainder = count % 100;
  return `${count} ${remainder >= 3 && remainder <= 10 ? few : many}`;
}

export function formatHotelRoomCapacity(room: RoomCapacity, ar: boolean) {
  const { capacity, adultCapacity, childCapacity, childrenUnder3Capacity, childrenUnder6Capacity, children6To12Capacity, freeChildCount } = room;
  const ageLimits = [
    { limit: childrenUnder3Capacity, label: ar ? "أقل من 3 سنوات" : "under 3 years", range: "0–2" },
    { limit: childrenUnder6Capacity, label: ar ? "من 3 إلى 5 سنوات" : "aged 3 to 5", range: "3–5" },
    { limit: children6To12Capacity, label: ar ? "من 6 إلى 12 سنة" : "aged 6 to 12", range: "6–12" },
  ];
  const childAges = ageLimits.flatMap(({ limit, ...age }) => limit !== undefined && limit > 0 ? [{ ...age, limit }] : []);
  const numberRun = (value: string) => ar ? `\u2066${value}\u2069` : value;
  const parts: string[] = [];

  if (capacity > 0 && (adultCapacity === undefined || childCapacity === undefined || adultCapacity + childCapacity !== capacity)) {
    const total = guestCount(capacity, "guest", ar);
    parts.push(adultCapacity !== undefined && childCapacity !== undefined ? `${total} ${ar ? "إجمالًا" : "total"}` : total);
  }
  if (adultCapacity !== undefined && adultCapacity > 0) {
    parts.push(guestCount(adultCapacity, "adult", ar));
  }
  if (childCapacity !== 0) {
    const separator = ar ? "، " : ", ";
    const uniformLimit = childAges.length > 1 && childAges.every(({ limit }) => limit === childAges[0].limit);
    let ageDetails = "";
    if (uniformLimit) {
      const { limit } = childAges[0];
      const children = ar && limit === 1 ? "طفل" : guestCount(limit, "child", ar);
      const ranges = childAges.map(({ range }) => numberRun(range)).join(separator);
      ageDetails = ar ? `${children} لكل فئة: ${ranges} سنة` : `${children} per age band: ${ranges}`;
    } else if (childAges.length > 0) {
      const ranges = childAges.map(({ limit, range }) => numberRun(`${range}: ${limit}`)).join(separator);
      ageDetails = `${ar ? "حسب العمر" : "by age"}: ${ranges}`;
    }
    if (childCapacity === undefined) {
      if (ageDetails) parts.push(`${ar ? "الأطفال" : "Children"} (${ageDetails})`);
    } else {
      const children = guestCount(childCapacity, "child", ar);
      const onlyAge = childAges.length === 1 && childAges[0].limit === childCapacity && ageLimits.every(({ limit }) => limit !== undefined);
      if (onlyAge) {
        parts.push(`${children} ${childAges[0].label}`);
      } else {
        parts.push(ageDetails ? `${children} (${ageDetails})` : children);
      }
    }
    if (freeChildCount != null) {
      parts.push(ar
        ? `${freeChildCount} ${freeChildCount === 1 ? "طفل مجاني" : "أطفال مجانًا"} لكل غرفة`
        : `${guestCount(freeChildCount, "child", false)} free per room`);
    }
  }

  return parts.length ? `${ar ? "السعة" : "Capacity"}: ${parts.join(" · ")}` : null;
}
