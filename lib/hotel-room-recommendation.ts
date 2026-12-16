import { stayMoney, type StayAmount, type StayQuote, type StayRoom } from "./hotel-stay";

const MAX_ALTERNATIVE_QUOTES = 6;
const MAX_COMBINATIONS_CHECKED = 1500;

const roomCount = (rooms: StayRoom[]) => rooms.reduce((sum, room) => sum + room.quantity, 0);

function priceOrInfinity(amount: StayAmount) {
  const price = stayMoney(amount);
  return Number.isFinite(price) ? price : Infinity;
}

function alternatives(initial: StayQuote, roomLimit: number, roomIds: ReadonlySet<string>) {
  const currentBase = priceOrInfinity(initial.room_total);
  const rooms = initial.available_room_types.filter(room =>
    roomIds.has(room.room_id) && room.max_quantity > 0 && room.capacity > 0);
  const guests = initial.adults + initial.children;
  const combinations: { rooms: StayRoom[]; count: number; base: number }[] = [];
  let remainingChecks = MAX_COMBINATIONS_CHECKED;

  function collect(start: number, remaining: number, count: number, roomsSoFar: StayRoom[], capacity: number,
    adults: number, children: number, base: number) {
    if (--remainingChecks < 0) return;
    if (remaining === 0) {
      if (capacity >= guests && adults >= initial.adults && children >= initial.children &&
          (count < roomLimit || base < currentBase)) {
        combinations.push({ rooms: roomsSoFar, count, base });
      }
      return;
    }

    for (let index = start; index < rooms.length && remainingChecks > 0; index++) {
      const room = rooms[index];
      for (let quantity = Math.min(remaining, room.max_quantity); quantity >= 1 && remainingChecks > 0; quantity--) {
        collect(index + 1, remaining - quantity, count, [...roomsSoFar, { room_id: room.room_id, quantity }],
          capacity + quantity * room.capacity,
          adults + quantity * (room.adult_capacity ?? room.capacity),
          children + quantity * (room.child_capacity ?? room.capacity),
          base + quantity * priceOrInfinity(room.unit_stay_total));
      }
    }
  }

  for (let count = 1; count <= roomLimit && remainingChecks > 0 && combinations.length < MAX_ALTERNATIVE_QUOTES; count++) {
    collect(0, count, count, [], 0, 0, 0, 0);
  }
  return combinations.sort((a, b) => a.count - b.count || a.base - b.base).slice(0, MAX_ALTERNATIVE_QUOTES);
}

function compareQuotes(a: StayQuote, b: StayQuote) {
  return roomCount(a.rooms) - roomCount(b.rooms) ||
    priceOrInfinity(a.total) - priceOrInfinity(b.total) ||
    priceOrInfinity(a.room_total) - priceOrInfinity(b.room_total);
}

export async function recommendHotelRooms(initial: StayQuote, roomIds: ReadonlySet<string>,
  quoteSelection: (rooms: StayRoom[]) => Promise<StayQuote>) {
  const count = roomCount(initial.rooms);
  if (!initial.children || count <= 1) return initial;

  const candidates = alternatives(initial, count, roomIds);
  // Only exact quotes can confirm an allocation with the configured ages and rates.
  const results = await Promise.allSettled(candidates.map(candidate => quoteSelection(candidate.rooms)));
  return results.reduce((best, result) =>
    result.status === "fulfilled" && compareQuotes(result.value, best) < 0 ? result.value : best, initial);
}
