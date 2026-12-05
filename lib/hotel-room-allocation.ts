import { missingChildAges, STAY_GUEST_LIMIT, type StayGuests, type StayRoomOccupancy } from "./hotel-stay";

type GuestsByAge = [adults: number, under3: number, ages3To5: number, ages6To12: number];
type Allocation = { cost: number; childCounts: number[] };
const count = (guests: GuestsByAge) => guests[0] + guests[1] + guests[2] + guests[3];

export function allocateHotelRooms(
  guests: StayGuests,
  units: readonly StayRoomOccupancy[],
  surchargeCosts?: readonly (number | null)[],
): Allocation | null {
  const party = guests.adults + guests.children;
  if (guests.adults < 1 || party > STAY_GUEST_LIMIT || units.length < 1 || units.length > party || missingChildAges(guests) ||
      units.reduce((sum, room) => sum + room.capacity, 0) < party) return null;

  const initial: GuestsByAge = [guests.adults, 0, 0, 0];
  for (const age of guests.child_ages ?? []) {
    if (age !== null && guests.children > 0) initial[age < 3 ? 1 : age < 6 ? 2 : 3]++;
  }

  const remainingCapacity = [0];
  for (const room of [...units].reverse()) remainingCapacity.unshift(room.capacity + remainingCapacity[0]);
  const memo = new Map<string, Allocation | null>();

  function assign(index: number, remaining: GuestsByAge): Allocation | null {
    const remainingCount = count(remaining);
    const remainingUnits = units.length - index;
    if (remainingCount < remainingUnits || remainingCount > remainingCapacity[index]) return null;
    if (!remainingUnits) return { cost: 0, childCounts: [] };

    const key = `${index}:${remaining.join(",")}`;
    if (memo.has(key)) return memo.get(key) ?? null;
    const room = units[index];
    const [adults, under3, ages3To5, ages6To12] = remaining;
    const adultLimit = Math.min(adults, room.adult_capacity ?? room.capacity, room.capacity);
    const childLimit = Math.min(room.child_capacity ?? room.capacity, room.capacity);
    const minSize = Math.max(1, remainingCount - remainingCapacity[index + 1]);
    const maxSize = Math.min(room.capacity, remainingCount - remainingUnits + 1);
    let best: Allocation | null = null;

    placements: for (let a = adultLimit; a >= 0; a--) {
      const slots = Math.min(childLimit, maxSize - a);
      for (let b = Math.min(under3, room.children_under_3_capacity ?? slots, slots); b >= 0; b--) {
        for (let c = Math.min(ages3To5, room.children_under_6_capacity ?? slots, slots - b); c >= 0; c--) {
          for (let d = Math.min(ages6To12, room.children_6_to_12_capacity ?? slots, slots - b - c); d >= 0; d--) {
            const children = b + c + d;
            if (a + children < minSize) continue;
            const extra = room.free_child_count == null ? 0 : Math.max(0, children - room.free_child_count);
            const rate = surchargeCosts?.[index];
            if (extra && rate === null) continue;
            const cost = extra * (rate ?? 0);
            if (best && cost >= best.cost) continue;
            const next = assign(index + 1, [adults - a, under3 - b, ages3To5 - c, ages6To12 - d]);
            if (next && (!best || cost + next.cost < best.cost)) {
              best = { cost: cost + next.cost, childCounts: [children, ...next.childCounts] };
              if (best.cost === 0) break placements;
            }
          }
        }
      }
    }

    memo.set(key, best);
    return best;
  }

  return assign(0, initial);
}
