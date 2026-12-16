/* eslint-disable @typescript-eslint/no-require-imports -- Transpile TS with the repo's existing test toolchain. */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  module._compile(outputText, filename);
};

const { addStayDays, cairoToday, missingChildAges, readStayQuery, stayIssue, stayQuery, stayNights, formatStayNights, sameStayQuote, exactStayRequest } = require("../lib/hotel-stay.ts");
const { getDemoCalendar, saveDemoCalendar, demoSearch, demoQuote, demoHotel } = require("../lib/hotel-availability-demo.ts");
const stay = { check_in: "2026-11-20", check_out: "2026-11-22", adults: 4, children: 1 };
const agedStay = { ...stay, child_ages: [7] };
const category = "egyptian-resident";
const today = "2026-11-20";

test("option photos are attached to their multipart row, including photo-only upgrade edits", async (t) => {
  const { createEmptyHotelInput, createHotelRecord, updateHotel } = require("../lib/hotel-service.ts");
  const { addons } = createHotelRecord({ ...demoHotel, addons: [{ ...demoHotel.addons[0], photos: [{ id: "old", url: "/images/hotel-booking.jpeg" }] }] });
  assert.deepEqual(addons[0].photos, [{ id: "old", url: "/images/hotel-booking.jpeg" }]);
  const option = { price: 30, priceEgp: 100, nameAr: "غرفة", nameEn: "Room", descriptionAr: "", descriptionEn: "" };
  const upgrade = { ...option, id: "upgrade" };
  const file = new File(["image"], "room.jpg", { type: "image/jpeg" });
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json(demoHotel));
  await updateHotel(demoHotel.id, {
    ...createEmptyHotelInput(),
    rooms: [{ ...option, capacity: 2, photoOrder: [{ file, url: "blob:draft" }] }],
    addons: [{ ...upgrade, photoOrder: [] }],
  }, undefined, { deleteRoomIds: [], previousAddons: [upgrade] });
  const body = fetchMock.mock.calls[0].arguments[1].body;
  assert.deepEqual(JSON.parse(body.get("rooms"))[0].photo_order, [{ upload_field: "roomPhotos[0][0]" }]);
  assert.equal(body.get("roomPhotos[0][0]").name, "room.jpg");
  assert.equal(body.get("addons_write_mode"), "by_id");
  assert.deepEqual(JSON.parse(body.get("addons"))[0].photo_order, []);
});

test("room capacity separates the guest limits from age restrictions and free places", () => {
  const { createHotelRecord } = require("../lib/hotel-service.ts");
  const { formatHotelRoomCapacity } = require("../lib/hotel-room-capacity.ts");
  const { rooms } = createHotelRecord({ ...demoHotel, rooms: [
    { ...demoHotel.rooms[0], capacity: 4, adult_capacity: 3, child_capacity: 1,
      children_under_3_capacity: 1, children_under_6_capacity: 0, children_6_to_12_capacity: 0 },
    { ...demoHotel.rooms[1], capacity: 3, adult_capacity: 2, child_capacity: 1,
      children_under_3_capacity: 0, children_under_6_capacity: 1, children_6_to_12_capacity: 0 },
    { ...demoHotel.rooms[1], capacity: 1, adult_capacity: 1, child_capacity: 0 },
  ] });

  assert.deepEqual(rooms.map(room => formatHotelRoomCapacity(room, true)), [
    { summary: "4 ضيوف كحد أقصى · البالغون حتى 3 · الأطفال حتى 1",
      ageNote: "تستقبل الغرفة أطفالًا دون 3 سنوات.", feeNote: null },
    { summary: "3 ضيوف كحد أقصى · البالغون حتى 2 · الأطفال حتى 1",
      ageNote: "تستقبل الغرفة أطفالًا من 3 إلى 5 سنوات.", feeNote: "طفل واحد مجانًا لكل غرفة." },
    { summary: "ضيف واحد كحد أقصى · للبالغين فقط", ageNote: null, feeNote: null },
  ]);
  assert.equal(formatHotelRoomCapacity(rooms[0], false).summary, "4 guests max · Up to 3 adults · Up to 1 child");
  assert.equal(formatHotelRoomCapacity(rooms[1], false).feeNote, "1 child free per room.");
});

test("room capacity retains the overall limit and never guesses missing occupancy details", () => {
  const { formatHotelRoomCapacity } = require("../lib/hotel-room-capacity.ts");
  assert.deepEqual(formatHotelRoomCapacity({ capacity: 4 }, true),
    { summary: "4 ضيوف كحد أقصى", ageNote: null, feeNote: null });
  assert.equal(formatHotelRoomCapacity({ capacity: 4, adultCapacity: 3 }, false).summary, "4 guests max · Up to 3 adults");
  assert.equal(formatHotelRoomCapacity({ capacity: 3, adultCapacity: 1, childCapacity: 1 }, true).summary,
    "ضيفان كحد أقصى · البالغون حتى 1 · الأطفال حتى 1");
  assert.equal(formatHotelRoomCapacity({ capacity: 4, adultCapacity: 3, childCapacity: 2,
    childrenUnder3Capacity: 1, childrenUnder6Capacity: 2, children6To12Capacity: 1 }, false).summary,
    "4 guests max · Up to 3 adults · Up to 2 children");
});

test("guest room labels skip dormant legacy limits and allowances", () => {
  const { formatHotelRoomCapacity } = require("../lib/hotel-room-capacity.ts");
  const room = { capacity: 4, adultCapacity: 2, childCapacity: 2, childrenUnder3Capacity: 1, freeChildCount: 1 };
  assert.deepEqual(formatHotelRoomCapacity({
    ...room, childAgeSlots: [3, 12],
    childAgeRates: [{ age: 0, untilAge: 3, nightlyRate: "0", nightlyRateEgp: "0" }],
  }, false), {
    summary: "4 guests max · Up to 2 adults · Up to 2 children",
    ageNote: "The number of children allowed depends on their ages.",
    feeNote: "Child fees are based on age.",
  });
  assert.deepEqual(formatHotelRoomCapacity({
    ...room, childAgeSlots: [13, 13],
    childFeePolicy: { freeUnderBySlot: [4, 4], nightlyRate: "40.00", nightlyRateEgp: null },
  }, true), {
    summary: "4 ضيوف كحد أقصى · البالغون حتى 2 · الأطفال حتى 2",
    ageNote: null,
    feeNote: "طفلان مجانيان بعمر 3 سنوات أو أقل لكل غرفة.",
  });
  const mixedExemptions = formatHotelRoomCapacity({
    ...room, childAgeSlots: [6, 6],
    childFeePolicy: { freeUnderBySlot: [4, 7], nightlyRate: "40.00", nightlyRateEgp: null },
  }, true);
  assert.equal(mixedExemptions.ageNote, "تستقبل الغرفة أطفالًا بعمر 5 سنوات أو أقل.");
  assert.equal(mixedExemptions.feeNote, "طفل مجاني بعمر 3 سنوات أو أقل، وطفل مجاني بعمر 6 سنوات أو أقل لكل غرفة.");
});

test("stay duration excludes checkout across months and uses natural labels", () => {
  assert.equal(stayNights("2026-11-16", "2026-11-20"), 4);
  assert.equal(stayNights("2026-11-16", "2026-11-22"), 6);
  assert.equal(stayNights("2026-12-30", "2027-01-02"), 3);
  assert.deepEqual([1, 2, 3, 4, 11].map(n => formatStayNights(n, true)), ["ليلة واحدة", "ليلتان", "3 ليالٍ", "4 ليالٍ", "11 ليلة"]);
  assert.equal(formatStayNights(2, false), "2 nights");
});

test("Cairo midnight and a leap day do not shift calendar dates", () => {
  assert.equal(cairoToday(new Date("2026-11-19T22:01:00Z")), today);
  assert.equal(addStayDays("2028-02-28", 1), "2028-02-29");
  assert.equal(stayIssue({ ...stay, check_in: "2026-11-31" }, today), "dates");
  assert.equal(stayIssue({ ...stay, check_out: "2026-12-21" }, today), "duration");
  assert.equal(stayIssue({ ...stay, children: 17 }, today), "party");
});

test("a shared result URL preserves the exact stay and rejects malformed quantities", () => {
  const query = stayQuery(stay);
  assert.equal(query.toString(), "check_in=2026-11-20&check_out=2026-11-22&adults=4&children=1");
  assert.deepEqual(readStayQuery(query), stay);
  query.set("adults", "2e0");
  assert.equal(readStayQuery(query).adults, -1);
});

test("child ages survive a stay link including an unselected age", () => {
  const family = { ...stay, children: 2, child_ages: [5, null] };
  assert.deepEqual(readStayQuery(stayQuery(family)), family);
  assert.deepEqual(readStayQuery(new URLSearchParams("children=2&child_ages=12,13")).child_ages, [12, null]);
});

test("each child needs an age from zero through twelve", () => {
  assert.equal(missingChildAges({ adults: 2, children: 2, child_ages: [0, 12] }), false);
  assert.equal(missingChildAges({ adults: 2, children: 2, child_ages: [0, null] }), true);
  assert.equal(missingChildAges({ adults: 2, children: 1, child_ages: [13] }), true);
  assert.equal(missingChildAges({ adults: 2, children: 1 }), true);
});

test("demo search excludes a stay when just one occupied night closes and prices independent tariffs", () => {
  const storage = new Map();
  const calendar = getDemoCalendar("demo-double", today, "2026-11-23", storage, today);
  saveDemoCalendar("demo-double", calendar.revision, [
    { from: "2026-11-21", to: "2026-11-22", rate_override: { EGP: "7000.00" } },
    { from: "2026-11-22", to: "2026-11-23", available_units: 0 },
  ], storage, today);
  saveDemoCalendar("demo-family", 0, [{ from: "2026-11-22", to: "2026-11-23", available_units: 0 }], storage, today);
  const results = demoSearch("SHARM_EL_SHEIKH", agedStay, category, 1, storage, today);
  assert.equal(results.data[0].stay_offer.total, "26400.00");
  assert.equal(demoSearch("SHARM_EL_SHEIKH", agedStay, "other", 1, storage, today).data[0].stay_offer.total, "500.00");
  assert.equal(demoSearch("SHARM_EL_SHEIKH", { ...agedStay, check_out: "2026-11-23" }, category, 1, storage, today).meta.total, 0);
  const quoted = demoQuote(demoHotel.id, agedStay, category, results.data[0].stay_offer.rooms, [{ addon_id: "demo-upgrade", quantity: 1 }], storage, today);
  assert.equal(quoted.total, "28200.00");
  assert.equal(quoted.available_room_types.find(r => r.room_id === "demo-double").max_quantity, 5);
});

test("demo nights are open by default and reopening retains the nightly price override", () => {
  const storage = new Map();
  const night = { from: "2027-02-15", to: "2027-02-16" };
  const readNight = () => getDemoCalendar("demo-double", night.from, night.to, storage, today).days[0];
  assert.equal(readNight().available_units, 1);
  saveDemoCalendar("demo-double", 0, [{ ...night, available_units: 0 }], storage, today);
  saveDemoCalendar("demo-double", 1, [{ ...night, rate_override: { EGP: "7300.00" } }], storage, today);
  assert.equal(readNight().available_units, 0);
  saveDemoCalendar("demo-double", 2, [{ ...night, available_units: 1 }], storage, today);
  assert.equal(readNight().available_units, 1);
  assert.equal(readNight().rate_override.EGP, "7300.00");
});

test("six guests can use two open rooms with capacity three", () => {
  const storage = new Map();
  const party = { check_in: "2026-11-20", check_out: "2026-11-21", adults: 6, children: 0 };
  const results = demoSearch("SHARM_EL_SHEIKH", party, category, 1, storage, today);
  assert.equal(results.meta.total, 1);
  assert.deepEqual(results.data[0].stay_offer.rooms, [{ room_id: "demo-family", quantity: 2 }]);
  const quote = demoQuote(demoHotel.id, party, category, undefined, [], storage, today);
  assert.equal(quote.available_room_types.find(r => r.room_id === "demo-family").max_quantity, 6);
  assert.equal(quote.total, "14400.00");
});

test("calendar partial override updates and clears one currency and stale saves are atomic", () => {
  const storage = new Map();
  saveDemoCalendar("demo-double", 0, [{ from: today, to: "2026-11-22", available_units: 2, rate_override: { USD: "140.00", EGP: "7500.00" } }], storage, today);
  saveDemoCalendar("demo-double", 1, [{ from: today, to: "2026-11-21", rate_override: { EGP: null } }], storage, today);
  assert.throws(() => saveDemoCalendar("demo-double", 1, [{ from: today, to: "2026-11-22", available_units: 0 }], storage, today), { code: "CALENDAR_CONFLICT" });
  const calendar = getDemoCalendar("demo-double", today, "2026-11-22", storage, today);
  assert.equal(calendar.revision, 2);
  assert.deepEqual(calendar.days.map(d => [d.available_units, d.rate_override.USD, d.rate_override.EGP]), [[2, "140.00", null], [2, "140.00", "7500.00"]]);
});

test("revalidation detects a changed nightly price even when the total is unchanged", () => {
  const quote = demoQuote(demoHotel.id, agedStay, category, undefined, undefined, new Map(), today);
  assert.ok(sameStayQuote(quote, { ...quote, quoted_at: "2026-11-21T00:00:00Z", rooms: [...quote.rooms].reverse() }));
  const changed = structuredClone(quote);
  changed.rooms[0].nightly_rates[0].unit_rate = "4500.00";
  changed.rooms[0].nightly_rates[1].unit_rate = "5500.00";
  assert.equal(sameStayQuote(quote, changed), false);
  assert.equal(sameStayQuote(quote, { ...quote, total: null, pricing_status: "ON_REQUEST" }), false);
});

test("cart revalidation never substitutes a synthetic legacy room ID or a missing party", () => {
  const line = { checkIn: stay.check_in, checkOut: stay.check_out, stayGuests: { adults: 4, children: 1, child_ages: [12] }, selectedRooms: [{ id: "demo-family", count: 2 }] };
  assert.deepEqual(exactStayRequest(line, today), { ...stay, child_ages: [12], rooms: [{ room_id: "demo-family", quantity: 2 }], addons: [] });
  assert.equal(exactStayRequest({ ...line, selectedRooms: [{ id: "legacy-room", count: 1 }] }, today), null);
  assert.equal(exactStayRequest({ ...line, stayGuests: undefined }, today), null);
  const legacy = { ...line, slug: "demo-coast", requiresStayQuote: true, stayGuests: { adults: 4, children: 1 } };
  assert.equal(exactStayRequest(legacy, today), null);
  const { cartHotelEditHref } = require("../lib/cart-hotel-stay.ts");
  const editUrl = new URL(cartHotelEditHref(legacy, "ar"), "https://example.com");
  assert.equal(editUrl.hash, "#booking");
  assert.deepEqual(readStayQuery(editUrl.searchParams), stay);
});

test("a checkout quote with different child ages requires review even when the price is unchanged", () => {
  const family = { ...stay, children: 2, child_ages: [0, 12] };
  const quote = demoQuote(demoHotel.id, family, category, undefined, undefined, new Map(), today);
  assert.equal(sameStayQuote(quote, { ...quote, child_ages: [12, 0] }), true);
  assert.equal(sameStayQuote(quote, { ...quote, child_ages: [0, 11] }), false);
  assert.equal(sameStayQuote(quote, { ...quote, child_ages: undefined }), false);
});

test("a calendar-aware content update sends existing room IDs and explicit deletions", async t => {
  const { updateHotel, createEmptyHotelInput } = require("../lib/hotel-service.ts");
  const room = { id: "saved-type", capacity: 4, price: 100, priceEgp: 5000, nameAr: "غرفة", nameEn: "Room", descriptionAr: "", descriptionEn: "" };
  const input = { ...createEmptyHotelInput(), rooms: [room, { ...room, id: undefined }] };
  let body;
  t.mock.method(globalThis, "fetch", async (_, init) => { body = init.body; return Response.json(demoHotel); });
  await updateHotel(demoHotel.id, input, undefined, { deleteRoomIds: ["removed-type"] });
  assert.equal(body.get("rooms_write_mode"), "by_id");
  assert.deepEqual(JSON.parse(body.get("delete_room_ids")), ["removed-type"]);
  assert.deepEqual(JSON.parse(body.get("rooms")).map(room => room.id), ["saved-type", undefined]);
  await updateHotel(demoHotel.id, input);
  assert.equal(body.has("rooms_write_mode"), false);
  assert.equal(JSON.parse(body.get("rooms"))[0].id, undefined);
});

test("a dated cart uses the quote once and never uses an old rate or another currency", () => {
  const { calculateHotelLineCost } = require("../lib/cart-pricing.ts");
  const quote = demoQuote(demoHotel.id, agedStay, category, undefined, undefined, new Map(), today);
  const hotel = { pricePerNight: 500, stayQuote: quote, stayQuoteCurrent: true };
  assert.equal(calculateHotelLineCost(hotel, 99), 24400);
  assert.ok(Number.isNaN(calculateHotelLineCost({ ...hotel, stayQuoteCurrent: false }, 2)));
  assert.ok(Number.isNaN(calculateHotelLineCost({ pricePerNight: 500, requiresStayQuote: true }, 2)));
});

test("a larger family gets the lower-priced two-room combination confirmed for its ages", async () => {
  const { recommendHotelRooms } = require("../lib/hotel-room-recommendation.ts");
  const double = { room_id: "double", capacity: 4, adult_capacity: 2, child_capacity: 2,
    max_quantity: 3, unit_stay_total: "100.00" };
  const single = { room_id: "single", capacity: 2, adult_capacity: 1, child_capacity: 1,
    max_quantity: 1, unit_stay_total: "70.00" };
  const initial = { adults: 2, children: 3, child_ages: [2, 3, 10], available_room_types: [double, single],
    rooms: [{ room_id: "double", quantity: 3 }], total: "300.00", room_total: "300.00" };
  const roomIds = new Set(["double", "single"]);
  const mixed = [{ room_id: "double", quantity: 1 }, { room_id: "single", quantity: 1 }];
  const doubles = [{ room_id: "double", quantity: 2 }];
  const options = [];
  const best = await recommendHotelRooms(initial, roomIds, async rooms => {
    options.push(rooms);
    const total = rooms.length === 2 ? "210.00" : "240.00";
    return { ...initial, rooms, total };
  });
  assert.deepEqual(best.rooms, mixed);
  assert.deepEqual(options.slice(0, 2), [mixed, doubles]);
  assert.ok(options.every(rooms => rooms.every(room => room.room_id !== "single" || room.quantity === 1)));

  const sameCount = await recommendHotelRooms({ ...initial, rooms: doubles, total: "240.00", room_total: "200.00" },
    roomIds, async rooms => ({ ...initial, rooms, total: "210.00" }));
  assert.deepEqual(sameCount.rooms, mixed);
});

test("an unsuitable single room falls back to two doubles or the verified original allocation", async () => {
  const { recommendHotelRooms } = require("../lib/hotel-room-recommendation.ts");
  const { HotelAvailabilityError } = require("../lib/hotel-stay.ts");
  const initial = { adults: 2, children: 3, child_ages: [3, 3, 10], rooms: [{ room_id: "double", quantity: 3 }],
    total: "300.00", room_total: "300.00", available_room_types: [
      { room_id: "double", capacity: 4, adult_capacity: 2, child_capacity: 2, max_quantity: 3, unit_stay_total: "100.00" },
      { room_id: "single", capacity: 2, adult_capacity: 1, child_capacity: 1, max_quantity: 1, unit_stay_total: "70.00" },
    ] };
  const roomIds = new Set(["double", "single"]);
  const best = await recommendHotelRooms(initial, roomIds, async rooms => {
    if (rooms.some(room => room.room_id === "single")) {
      throw new HotelAvailabilityError("Children do not fit", 409, "ROOM_CAPACITY_EXCEEDED");
    }
    return { ...initial, rooms, total: null, room_total: "200.00" };
  });
  assert.deepEqual(best.rooms, [{ room_id: "double", quantity: 2 }]);
  assert.equal(await recommendHotelRooms(initial, roomIds, async () => {
    throw new HotelAvailabilityError("Room unavailable", 409, "STAY_UNAVAILABLE");
  }), initial);
});

test("public search and quote send exact criteria without admin credentials; calendar reads and saves authenticate", async t => {
  const service = require("../lib/hotel-availability-service.ts");
  const family = { ...stay, child_ages: [7] };
  const prevWindow = globalThis.window;
  const prevStorage = globalThis.localStorage;
  globalThis.window = { dispatchEvent() {} };
  globalThis.localStorage = { getItem: () => "test-calendar-token" };
  t.after(() => { globalThis.window = prevWindow; globalThis.localStorage = prevStorage; });
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url);
    seen.push({ path, init });
    if (path.pathname.endsWith("/search")) return Response.json(demoSearch("SHARM_EL_SHEIKH", family, category, 1, new Map(), today));
    if (path.pathname.endsWith("/stay-quote")) return Response.json(demoQuote(demoHotel.id, family, category, undefined, undefined, new Map(), today));
    if (path.pathname.endsWith("/stay-calendar")) return Response.json({ currency: "EGP", days: [] });
    if (init.method === "PATCH") return Response.json({ code: "CALENDAR_CONFLICT", message: "Conflict" }, { status: 409 });
    return Response.json(getDemoCalendar("demo-double", today, stay.check_out, new Map(), today));
  });
  await assert.rejects(service.searchHotelStays("SHARM_EL_SHEIKH", stay, category, 1), { code: "INVALID_INPUT" });
  await assert.rejects(service.quoteHotelStay(demoHotel.id, stay, category), { code: "INVALID_INPUT" });
  await assert.rejects(service.getHotelStayCalendar(demoHotel.id, today, stay.check_out, stay, category), { code: "INVALID_INPUT" });
  assert.equal(seen.length, 0);
  const results = await service.searchHotelStays("SHARM_EL_SHEIKH", family, category, 1);
  const quote = await service.quoteHotelStay(demoHotel.id, family, category, { rooms: results.items[0].offer.rooms, addons: [] });
  await service.getHotelRoomCalendar(demoHotel.id, "demo-double", today, stay.check_out);
  await assert.rejects(service.saveHotelRoomCalendar(demoHotel.id, "demo-double", 0, [{ from: today, to: stay.check_out, available_units: 0 }]), { code: "CALENDAR_CONFLICT", status: 409 });
  await service.getHotelStayCalendar(demoHotel.id, today, stay.check_out, family, category);
  assert.equal(seen[0].path.searchParams.get("destination"), "SHARM_EL_SHEIKH");
  assert.equal(seen[0].path.searchParams.get("visitor_category"), category);
  assert.equal(seen[0].path.searchParams.get("check_out"), stay.check_out);
  assert.equal(seen[0].path.searchParams.get("child_ages"), "7");
  assert.deepEqual(JSON.parse(seen[1].init.body), { ...family, visitor_category: category, rooms: results.items[0].offer.rooms, addons: [] });
  assert.deepEqual(quote.child_ages, [7]);
  assert.equal(seen[2].path.searchParams.get("to"), stay.check_out);
  assert.equal(seen[4].path.searchParams.get("child_ages"), "7");
  assert.deepEqual(seen.map(({ init }) => new Headers(init.headers).get("Authorization")),
    [null, null, "Bearer test-calendar-token", "Bearer test-calendar-token", null]);
});

test("demo mode keeps the demo calendar local and routes real hotels to the server", async t => {
  const servicePath = require.resolve("../lib/hotel-availability-service.ts");
  const previous = { nodeEnv: process.env.NODE_ENV, mode: process.env.NEXT_PUBLIC_HOTEL_AVAILABILITY, window: globalThis.window, storage: globalThis.localStorage };
  process.env.NODE_ENV = "development";
  process.env.NEXT_PUBLIC_HOTEL_AVAILABILITY = "demo";
  delete require.cache[servicePath];
  const service = require(servicePath);
  const saved = new Map();
  globalThis.window = { localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) } };
  globalThis.localStorage = { getItem: () => "test-calendar-token" };
  t.after(() => {
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous.nodeEnv;
    if (previous.mode === undefined) delete process.env.NEXT_PUBLIC_HOTEL_AVAILABILITY; else process.env.NEXT_PUBLIC_HOTEL_AVAILABILITY = previous.mode;
    globalThis.window = previous.window; globalThis.localStorage = previous.storage; delete require.cache[servicePath];
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, init });
    return Response.json(init.method === "PATCH" ? { revision: 1 } : { hotel_id: "real-hotel", room_id: "real-room", revision: 0, base_rates: { USD: "10", EGP: "500" }, days: [] });
  });
  assert.equal(service.hotelCalendarEnabled, true);
  const current = cairoToday();
  const end = addStayDays(current, 1);
  const local = await service.getHotelRoomCalendar(demoHotel.id, "demo-double", current, end);
  await service.saveHotelRoomCalendar(demoHotel.id, "demo-double", local.revision, [{ from: current, to: end, available_units: 0 }]);
  assert.equal((await service.getHotelRoomCalendar(demoHotel.id, "demo-double", current, end)).days[0].available_units, 0);
  const family = await service.getHotelRoomCalendar(demoHotel.id, "demo-family", current, end);
  await service.saveHotelRoomCalendar(demoHotel.id, "demo-family", family.revision, [{ from: current, to: end, available_units: 0 }]);
  assert.equal((await service.searchHotelStays("SHARM_EL_SHEIKH", { check_in: current, check_out: end, adults: 2, children: 0 }, category, 1)).items.length, 0);
  assert.equal(calls.length, 0);
  assert.equal((await service.getHotelRoomCalendar("real-hotel", "real-room", current, end)).hotel_id, "real-hotel");
  await service.saveHotelRoomCalendar("real-hotel", "real-room", 0, [{ from: current, to: end, available_units: 0 }]);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].init.method, "PATCH");
  assert.equal(new Headers(calls[1].init.headers).get("Authorization"), "Bearer test-calendar-token");
});

test("calendar-aware edits omit untouched addons and send only addon upserts and explicit archives", async t => {
  const { updateHotel, createEmptyHotelInput } = require("../lib/hotel-service.ts");
  const addon = { id: "saved-addon", price: 20, priceEgp: 900, nameAr: "إطلالة", nameEn: "View", descriptionAr: "", descriptionEn: "" };
  const original = [addon, { ...addon, id: "unchanged-addon" }, { ...addon, id: "removed-addon" }];
  const input = createEmptyHotelInput();
  let body;
  const fetchMock = t.mock.method(globalThis, "fetch", async (_, init) => { body = init.body; return Response.json(demoHotel); });
  const options = { deleteRoomIds: [], previousAddons: original };

  await updateHotel(demoHotel.id, { ...input, addons: original }, undefined, options);
  assert.equal(body.has("addons"), false);
  assert.equal(body.has("addons_write_mode"), false);

  await updateHotel(demoHotel.id, { ...input, addons: [
    { ...addon, priceEgp: 950 }, original[1], { ...addon, id: undefined, nameEn: "New upgrade" },
  ] }, undefined, options);
  assert.equal(body.get("addons_write_mode"), "by_id");
  assert.deepEqual(JSON.parse(body.get("addons")).map(line => [line.id, line.price_egp, line.translations[1].name]),
    [["saved-addon", 950, "View"], [undefined, 900, "New upgrade"]]);
  assert.deepEqual(JSON.parse(body.get("delete_addon_ids")), ["removed-addon"]);

  await updateHotel(demoHotel.id, { ...input, addons: [] }, undefined, options);
  assert.equal(body.has("addons"), false);
  assert.deepEqual(JSON.parse(body.get("delete_addon_ids")), ["saved-addon", "unchanged-addon", "removed-addon"]);

  await assert.rejects(
    updateHotel(demoHotel.id, { ...input, addons: [] }, undefined, { deleteRoomIds: [], previousAddons: [{ ...addon, id: undefined }] }),
    { status: 400 },
  );
  assert.equal(fetchMock.mock.callCount(), 3);
});

test("setting a room capacity sends only the room ID and capacity, and confirms it was saved", async t => {
  const { updateHotelRoomCapacity } = require("../lib/hotel-service.ts");
  const requests = [];
  const hotel = structuredClone(demoHotel);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push({ pathname: new URL(url).pathname, method: init.method, body: init.body });
    if (init.method === "PATCH") return Response.json({ id: hotel.id });
    return Response.json(hotel);
  });

  await assert.rejects(updateHotelRoomCapacity(demoHotel.id, "demo-double", 51), { status: 400 });
  assert.equal(requests.length, 0);
  await assert.rejects(updateHotelRoomCapacity(demoHotel.id, "demo-double", 3), { status: 409 });
  hotel.rooms[0].capacity = 3;
  assert.equal(await updateHotelRoomCapacity(demoHotel.id, "demo-double", 3), 3);
  const patch = requests[2];
  assert.equal(patch.pathname, "/hotel/demo-coast");
  assert.equal(patch.method, "PATCH");
  assert.deepEqual([...patch.body.keys()].sort(), ["rooms", "rooms_write_mode"]);
  assert.equal(patch.body.get("rooms_write_mode"), "by_id");
  assert.deepEqual(JSON.parse(patch.body.get("rooms")), [{ id: "demo-double", capacity: 3 }]);
});

test("editing occupancy patches only changed room limits and verifies zero and cleared limits", async t => {
  const { updateHotelRoomOccupancy } = require("../lib/hotel-service.ts");
  const hotel = structuredClone(demoHotel);
  Object.assign(hotel.rooms[0], { adult_capacity: 2, child_capacity: 1, children_under_3_capacity: 1 });
  const writes = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    if (init.method === "PATCH") {
      writes.push(init.body);
      return Response.json({ id: hotel.id });
    }
    return Response.json(hotel);
  });

  const change = { childCapacity: 0, childrenUnder3Capacity: null };
  await assert.rejects(updateHotelRoomOccupancy(hotel.id, "demo-double", change), { status: 409 });
  Object.assign(hotel.rooms[0], { child_capacity: 0, children_under_3_capacity: null });
  const room = await updateHotelRoomOccupancy(hotel.id, "demo-double", change);
  assert.equal(room.capacity, 2);
  assert.equal(room.adultCapacity, 2);
  assert.equal(room.childCapacity, 0);
  assert.equal(room.childrenUnder3Capacity, undefined);
  assert.deepEqual([...writes[1].keys()].sort(), ["rooms", "rooms_write_mode"]);
  assert.equal(writes[1].get("rooms_write_mode"), "by_id");
  assert.deepEqual(JSON.parse(writes[1].get("rooms")), [{ id: "demo-double", child_capacity: 0, children_under_3_capacity: null }]);
});

test("room pricing writes distinguish zero, omitted tariffs, and clearing the policy", async t => {
  const { updateHotelRoomOccupancy } = require("../lib/hotel-service.ts");
  const hotel = structuredClone(demoHotel);
  const room = hotel.rooms[0];
  Object.assign(room, { free_child_count: null, extra_child_nightly_rate: null, extra_child_nightly_rate_egp: null });
  const writes = [];
  let persist = false;
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    if (init.method !== "PATCH") return Response.json(hotel);
    const [entry] = JSON.parse(init.body.get("rooms"));
    writes.push(entry);
    if (persist) Object.assign(room, entry, entry.free_child_count === null ? {
      extra_child_nightly_rate: null, extra_child_nightly_rate_egp: null,
    } : {});
    return Response.json({ id: hotel.id });
  });

  const change = { freeChildCount: 0, extraChildNightlyRate: "15", extraChildNightlyRateEgp: "0" };
  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, change), { status: 409 });
  persist = true;
  const saved = await updateHotelRoomOccupancy(hotel.id, room.id, change);
  assert.equal(saved.freeChildCount, 0);
  assert.equal(saved.extraChildNightlyRate, "15.00");
  assert.equal(saved.extraChildNightlyRateEgp, "0.00");
  assert.deepEqual(writes[1], { id: room.id, free_child_count: 0, extra_child_nightly_rate: "15.00", extra_child_nightly_rate_egp: "0.00" });
  assert.equal((await updateHotelRoomOccupancy(hotel.id, room.id, { capacity: 3 })).extraChildNightlyRate, "15.00");
  assert.deepEqual(writes[2], { id: room.id, capacity: 3 });
  const cleared = await updateHotelRoomOccupancy(hotel.id, room.id, { freeChildCount: null });
  assert.equal(cleared.extraChildNightlyRate, undefined);
  assert.equal(cleared.freeChildCount, undefined);
  assert.deepEqual(writes[3], { id: room.id, free_child_count: null });
});

test("room pricing rejects an allowance above the effective child capacity", () => {
  const { validateHotelChildPricing } = require("../lib/hotel-child-pricing.ts");
  assert.ok(validateHotelChildPricing({ capacity: 4, childCapacity: 2, freeChildCount: 3 }));
  assert.ok(validateHotelChildPricing({ capacity: 2, freeChildCount: 3 }));
  assert.ok(validateHotelChildPricing({ capacity: 4, freeChildCount: 0, extraChildNightlyRate: "1.999" }));
  assert.equal(validateHotelChildPricing({ capacity: 2, childCapacity: 0, freeChildCount: 0 }), undefined);
});

test("exact-age prices persist explicit zero and reject an unconfirmed write or clear", async t => {
  const { updateHotelRoomOccupancy } = require("../lib/hotel-service.ts");
  const hotel = structuredClone(demoHotel);
  const room = hotel.rooms[0];
  const childAgeRates = [
    { age: 10, nightlyRate: "40", nightlyRateEgp: null },
    { age: 3, nightlyRate: "0", nightlyRateEgp: "0" },
  ];
  const writes = [];
  let persist = false;
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    if (init.method !== "PATCH") return Response.json(hotel);
    assert.equal(init.body.get("rooms_write_mode"), "by_id");
    const [entry] = JSON.parse(init.body.get("rooms"));
    writes.push(entry);
    if (persist && Object.hasOwn(entry, "child_age_rates")) {
      room.child_age_rates = entry.child_age_rates.toReversed();
    }
    if (persist && Object.hasOwn(entry, "capacity")) room.capacity = entry.capacity;
    return Response.json({ id: hotel.id });
  });

  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, { childAgeRates }), { status: 409 });
  persist = true;
  const saved = await updateHotelRoomOccupancy(hotel.id, room.id, { childAgeRates });
  assert.deepEqual(writes[1], { id: room.id, child_age_rates: [
    { age: 3, nightly_rate: "0.00", nightly_rate_egp: "0.00" },
    { age: 10, nightly_rate: "40.00", nightly_rate_egp: null },
  ] });
  assert.deepEqual(saved.childAgeRates, [
    { age: 3, nightlyRate: "0.00", nightlyRateEgp: "0.00" },
    { age: 10, nightlyRate: "40.00", nightlyRateEgp: null },
  ]);
  assert.deepEqual((await updateHotelRoomOccupancy(hotel.id, room.id, { capacity: 3 })).childAgeRates, saved.childAgeRates);
  assert.deepEqual(writes[2], { id: room.id, capacity: 3 });
  persist = false;
  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, { childAgeRates: [] }), { status: 409 });
  persist = true;
  assert.deepEqual((await updateHotelRoomOccupancy(hotel.id, room.id, { childAgeRates: [] })).childAgeRates, []);
  assert.deepEqual(writes[4], { id: room.id, child_age_rates: [] });
});

test("the room editor rejects incomplete, repeated or invalid age prices", () => {
  const { validateHotelChildPricing } = require("../lib/hotel-child-pricing.ts");
  const rule = { age: 3, nightlyRate: "0", nightlyRateEgp: null };
  for (const childAgeRates of [
    [rule, rule], [{ ...rule, age: null }], [{ ...rule, age: 13 }],
    [{ ...rule, age: 3.5 }], [{ ...rule, nightlyRate: null }],
    [{ ...rule, nightlyRate: "-1" }], [{ ...rule, nightlyRate: "1.001" }],
  ]) {
    assert.ok(validateHotelChildPricing({ childAgeRates }));
  }
  assert.equal(validateHotelChildPricing({ childAgeRates: [rule, { ...rule, age: 12 }] }), undefined);
});

test("age price ranges stay independent of slot cutoffs and survive the hotel write", async t => {
  const { updateHotelRoomOccupancy } = require("../lib/hotel-service.ts");
  const hotel = structuredClone(demoHotel);
  const room = hotel.rooms[0];
  const edit = {
    childCapacity: 2,
    childAgeSlots: [3, 12],
    childAgeRates: [
      { age: 0, untilAge: 3, nightlyRate: "0", nightlyRateEgp: "0" },
      { age: 3, untilAge: 12, nightlyRate: "40", nightlyRateEgp: null },
    ],
  };
  const writes = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    if (init.method === "PATCH") {
      const [entry] = JSON.parse(init.body.get("rooms"));
      writes.push(entry);
      const { child_age_slots, ...otherFields } = entry;
      Object.assign(room, otherFields);
      if (writes.length > 1) room.child_age_slots = child_age_slots.toReversed();
    }
    return Response.json(hotel);
  });

  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, edit), { status: 409 });
  const saved = await updateHotelRoomOccupancy(hotel.id, room.id, edit);
  assert.deepEqual(writes[1].child_age_slots, [3, 12]);
  assert.deepEqual(writes[1].child_age_rates.map(rule => rule.nightly_rate),
    ["0.00", "0.00", "0.00", "40.00", "40.00", "40.00", "40.00", "40.00", "40.00", "40.00", "40.00", "40.00"]);
  assert.equal(writes[1].child_age_rates[11].age, 11);
  assert.deepEqual(saved.childAgeSlots, [3, 12]);
  assert.deepEqual(saved.childAgeRates, [
    { age: 0, untilAge: 3, nightlyRate: "0.00", nightlyRateEgp: "0.00" },
    { age: 3, untilAge: 12, nightlyRate: "40.00", nightlyRateEgp: null },
  ]);
  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, { childCapacity: 2, childAgeSlots: [3, null] }), { status: 400 });
  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, { childCapacity: 2, childAgeSlots: [3] }), { status: 400 });
  assert.equal(writes.length, 2);
  const cleared = await updateHotelRoomOccupancy(hotel.id, room.id, { childAgeSlots: [] });
  assert.deepEqual(writes[2], { id: room.id, child_age_slots: [] });
  assert.deepEqual(cleared.childAgeSlots, []);
  assert.deepEqual(cleared.childAgeRates, saved.childAgeRates);
  const { unrestrictedHotelChildAgeCutoff } = require("../lib/hotel-child-occupancy.ts");
  room.children_6_to_12_capacity = 1;
  const allAges = await updateHotelRoomOccupancy(hotel.id, room.id, {
    childAgeSlots: Array.from({ length: 2 }, () => unrestrictedHotelChildAgeCutoff),
  });
  assert.deepEqual(writes[3], { id: room.id, child_age_slots: [13, 13] });
  assert.deepEqual(allAges.childAgeSlots, [13, 13]);
  assert.equal(allAges.children6To12Capacity, 1);
  assert.deepEqual(allAges.childAgeRates, saved.childAgeRates);
});

test("dashboard room writes accept all child ages within the saved capacity", () => {
  const { unrestrictedHotelChildOccupancy } = require("../lib/hotel-child-occupancy.ts");
  const oldRoom = { childAgeSlots: [3, 12], children6To12Capacity: 1 };
  assert.deepEqual(unrestrictedHotelChildOccupancy({}, 2), { childAgeSlots: [13, 13] });
  assert.deepEqual(unrestrictedHotelChildOccupancy(oldRoom, 3), { childAgeSlots: [13, 13, 13] });
  assert.deepEqual(unrestrictedHotelChildOccupancy(oldRoom, 0), { childAgeSlots: [] });
  assert.deepEqual(unrestrictedHotelChildOccupancy(oldRoom), {
    childAgeSlots: [], children6To12Capacity: null,
  });
  assert.deepEqual(unrestrictedHotelChildOccupancy({ childrenUnder3Capacity: 0, childrenUnder6Capacity: 0, children6To12Capacity: 0 }),
    { childAgeSlots: undefined });
});

test("reducing room capacity keeps saved legacy child limits within the new aggregate limit", () => {
  const { fitLegacyHotelChildLimits } = require("../lib/hotel-child-occupancy.ts");
  const room = { capacity: 4, childCapacity: 3, childrenUnder3Capacity: 3, childrenUnder6Capacity: 1,
    children6To12Capacity: null, freeChildCount: 3 };
  assert.deepEqual(fitLegacyHotelChildLimits(room, 4, 3), {});
  assert.deepEqual(fitLegacyHotelChildLimits(room, 4, 2), { childrenUnder3Capacity: 2, freeChildCount: 2 });
  assert.deepEqual(fitLegacyHotelChildLimits(room, 4, 0), {});
});

test("age-qualified exemptions apply to one child each, regardless of child order", () => {
  const { countExemptHotelChildren, fitHotelChildFeePolicy } = require("../lib/hotel-child-pricing.ts");
  assert.equal(countExemptHotelChildren([2, 2], [3, 6]), 2);
  assert.equal(countExemptHotelChildren([4, 2], [3, 6]), 2);
  assert.equal(countExemptHotelChildren([4, 4], [3, 6]), 1);
  assert.equal(countExemptHotelChildren([10, 2], [3, 6]), 1);
  assert.equal(countExemptHotelChildren([3, 6], [3, 6]), 1);
  assert.equal(countExemptHotelChildren([10], [3, 6]), 0);
  assert.equal(countExemptHotelChildren([2, 2], [null, 3]), 1);
  const policy = { freeUnderBySlot: [3, 6], nightlyRate: "40.00", nightlyRateEgp: null };
  assert.deepEqual(fitHotelChildFeePolicy(policy, 3).freeUnderBySlot, [3, 6, null]);
  assert.deepEqual(fitHotelChildFeePolicy(policy, 1).freeUnderBySlot, [3]);
  assert.equal(fitHotelChildFeePolicy(policy, 0), null);
});

test("inclusive exemption options cover ages three, six, and twelve at their boundaries", () => {
  const { countExemptHotelChildren, validateHotelChildFeePolicy } = require("../lib/hotel-child-pricing.ts");
  const policy = { freeUnderBySlot: [4, 4], nightlyRate: "40", nightlyRateEgp: null };
  assert.equal(validateHotelChildFeePolicy(policy, 2), undefined);
  assert.equal(countExemptHotelChildren([3, 10], policy.freeUnderBySlot), 1);
  assert.equal(countExemptHotelChildren([3, 3], policy.freeUnderBySlot), 2);
  assert.equal(countExemptHotelChildren([4], [4]), 0);
  assert.equal(countExemptHotelChildren([6, 7], [7, 7]), 1);
  assert.equal(countExemptHotelChildren([12, 13], [13, 13]), 1);
});

test("the editor persists a separate exemption policy and rejects unconfirmed settings", async t => {
  const { updateHotelRoomOccupancy } = require("../lib/hotel-service.ts");
  const hotel = structuredClone(demoHotel);
  const room = hotel.rooms[0];
  room.child_capacity = 2;
  room.child_age_slots = [6, 12];
  const childFeePolicy = { freeUnderBySlot: [3, 6], nightlyRate: "40", nightlyRateEgp: null };
  const writes = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    if (init.method === "PATCH") {
      const [entry] = JSON.parse(init.body.get("rooms"));
      writes.push(entry);
      if (writes.length > 1) Object.assign(room, entry);
    }
    return Response.json(hotel);
  });

  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, { childFeePolicy }), { status: 409 });
  const saved = await updateHotelRoomOccupancy(hotel.id, room.id, { childFeePolicy });
  assert.deepEqual(writes[1], { id: room.id, child_fee_policy: {
    free_under_by_slot: [3, 6], nightly_rate: "40.00", nightly_rate_egp: null,
  } });
  assert.deepEqual(saved.childAgeSlots, [6, 12]);
  assert.deepEqual(saved.childFeePolicy, { ...childFeePolicy, nightlyRate: "40.00" });
  await assert.rejects(updateHotelRoomOccupancy(hotel.id, room.id, {
    childCapacity: 1, childFeePolicy,
  }), { status: 400 });
  const cleared = await updateHotelRoomOccupancy(hotel.id, room.id, { childFeePolicy: null });
  assert.equal(cleared.childFeePolicy, null);
  assert.equal(writes[2].child_fee_policy, null);
  const inclusive = await updateHotelRoomOccupancy(hotel.id, room.id, {
    childFeePolicy: { ...childFeePolicy, freeUnderBySlot: [4, 7] },
  });
  assert.deepEqual(writes[3].child_fee_policy.free_under_by_slot, [4, 7]);
  assert.deepEqual(inclusive.childFeePolicy.freeUnderBySlot, [4, 7]);

  const egyptianRate = await updateHotelRoomOccupancy(hotel.id, room.id, {
    childFeePolicy: { ...inclusive.childFeePolicy, nightlyRateEgp: "2000.5" },
  });
  assert.deepEqual(writes[4].child_fee_policy, {
    free_under_by_slot: [4, 7], nightly_rate: "40.00", nightly_rate_egp: "2000.50",
  });
  assert.equal(egyptianRate.childFeePolicy.nightlyRateEgp, "2000.50");
});

test("room policy acknowledgement never reuses a saved room for a different submitted room", () => {
  const { matchSavedHotelRooms } = require("../lib/hotel-child-pricing.ts");
  const first = { nameAr: "غرفة", nameEn: "Pool View" };
  const second = { nameAr: "غرفة", nameEn: "Garden View" };
  const saved = [{ ...first, id: "room-a" }, { ...second, id: "room-b" }];
  const matched = matchSavedHotelRooms(saved, [second, first], true);
  assert.equal(matched.get(first)?.id, "room-a");
  assert.equal(matched.get(second)?.id, "room-b");
  const missing = matchSavedHotelRooms(saved.slice(0, 1), [second, first, { ...first }], true);
  assert.equal(missing.size, 1);
  assert.equal(missing.get(second), undefined);
});

test("overlapping age bands cannot assign two prices to the same child", () => {
  const { validateHotelChildPricing } = require("../lib/hotel-child-pricing.ts");
  assert.ok(validateHotelChildPricing({ childAgeRates: [
    { age: 0, untilAge: 4, nightlyRate: "0", nightlyRateEgp: "0" },
    { age: 3, untilAge: 12, nightlyRate: "40", nightlyRateEgp: null },
  ] }));
});

test("a child pricing retry uses the room ID assigned by the accepted save", () => {
  const { restoreHotelRoomChildSettingsDraft: restoreHotelChildPricingDraft } = require("../lib/hotel-child-pricing.ts");
  const draft = { nameAr: "غرفة عائلية", nameEn: "Family room", freeChildCount: 1, extraChildNightlyRate: "15.00" };
  const saved = { id: "assigned-room", nameAr: draft.nameAr, nameEn: draft.nameEn, freeChildCount: undefined };
  assert.deepEqual(restoreHotelChildPricingDraft([saved], [draft], true), [{ ...draft, id: "assigned-room", extraChildNightlyRateEgp: undefined }]);
  assert.equal(restoreHotelChildPricingDraft([saved, { ...saved, id: "another-room" }], [draft], true), null);
  assert.equal(restoreHotelChildPricingDraft([{ ...saved, id: undefined }], [draft], true), null);
  assert.equal(restoreHotelChildPricingDraft([saved], [{ ...draft, id: "stale-room" }], true), null);
});

test("demo exact quotes apply the free allowance to each room every night", () => {
  const request = { ...stay, adults: 1, children: 2, child_ages: [4, 8] };
  const oneRoom = [{ room_id: "demo-family", quantity: 1 }];
  const usd = demoQuote(demoHotel.id, request, "other", oneRoom, [], new Map(), today);
  assert.equal(usd.extra_children_total, "30.00");
  assert.equal(usd.total, "330.00");
  assert.deepEqual(usd.rooms[0].extra_children, { count: 1, unit_nightly_rate: "15.00", subtotal: "30.00" });
  const egp = demoQuote(demoHotel.id, request, category, oneRoom, [], new Map(), today);
  assert.equal(egp.extra_children_total, "1200.00");
  const twoRooms = [{ room_id: "demo-family", quantity: 2 }];
  const override = demoQuote(demoHotel.id, request, "other", twoRooms, [], new Map(), today);
  assert.equal(override.extra_children_total, "0.00");
  assert.equal(override.total, "600.00");
  assert.equal(override.rooms[0].quantity, 2);
  assert.equal(demoQuote(demoHotel.id, request, "other", undefined, [], new Map(), today).total, "330.00");
});

test("exact room limits reject unsafe distributions even if total capacity covers the party", () => {
  const selection = [{ room_id: "demo-double", quantity: 1 }, { room_id: "demo-family", quantity: 1 }];
  const request = { ...stay, adults: 2, children: 3, child_ages: [0, 0, 0] };
  assert.throws(() => demoQuote(demoHotel.id, request, category, selection, [], new Map(), today), { code: "ROOM_CAPACITY_EXCEEDED" });
  const mixed = demoQuote(demoHotel.id, { ...request, child_ages: [0, 0, 8] }, category, selection, [], new Map(), today);
  assert.deepEqual(mixed.rooms.map(({ room_id, quantity }) => ({ room_id, quantity })), selection);
});

test("a missing surcharge tariff only affects stays with a child over the allowance", () => {
  const selection = [{ room_id: "demo-double", quantity: 1 }];
  const noChildren = { ...stay, adults: 2, children: 0 };
  const withChild = { ...stay, adults: 1, children: 1, child_ages: [4] };
  assert.equal(demoQuote(demoHotel.id, noChildren, category, selection, [], new Map(), today).total, "10000.00");
  const missing = demoQuote(demoHotel.id, withChild, category, selection, [], new Map(), today);
  assert.equal(missing.extra_children_total, null);
  assert.equal(missing.total, null);
  assert.equal(missing.pricing_status, "ON_REQUEST");
  assert.equal(demoQuote(demoHotel.id, withChild, category, undefined, [], new Map(), today).total, "14400.00");
  assert.equal(demoQuote(demoHotel.id, withChild, "other", selection, [], new Map(), today).total, "220.00");
});

test("demo calendar reuses nightly allocations only when rates and room availability match", () => {
  const { demoStayCalendar } = require("../lib/hotel-availability-demo.ts");
  const storage = new Map();
  saveDemoCalendar("demo-family", 0, [{ from: "2026-11-21", to: "2026-11-22", available_units: 0 }], storage, today);
  saveDemoCalendar("demo-double", 0, [{ from: "2026-11-24", to: "2026-11-25", rate_override: { USD: "60.00" } }], storage, today);
  const party = { adults: 1, children: 2, child_ages: [4, 8] };
  const calendar = demoStayCalendar(demoHotel.id, today, "2026-11-25", party, "other", storage, today);
  assert.deepEqual(calendar.map(day => day.total), ["165.00", "220.00", "165.00", "165.00", "140.00"]);
});

test("checkout detects changed child fees even when the exact total is unchanged", () => {
  const quote = demoQuote(demoHotel.id, { ...stay, children: 0 }, category, undefined, [], new Map(), today);
  assert.equal(sameStayQuote(quote, { ...quote, extra_children_total: "0.00" }), true);
  assert.equal(sameStayQuote(quote, { ...quote, extra_children_total: "10.00" }), false);
});
