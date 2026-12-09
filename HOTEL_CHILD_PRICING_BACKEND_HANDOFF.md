# Hotel backend handoff for room capacity, child fees, and option photos

Frontend handoff, 2026-12-05. This report covers room capacity, per-room free child allowances and nightly fees, and photo galleries for room types and upgrades.

The admin saves these settings through the existing hotel editor. Dated booking starts with an available room recommendation and accepts a different selection when it accommodates the party every night. Checkout rechecks that selection and asks for confirmation if the quote changes. Guests open a separate gallery from a room or upgrade card without changing the booking selection. The backend owns persistence, availability, guest allocation and prices.

## Implementation brief for Claude

Implement this contract in the hotel backend repository. The frontend already consumes the request fields, response shapes and error codes documented below. Start by tracing the existing hotel writes, room and upgrade models, availability queries, quote and checkout rechecks, and media storage. Identify which behavior is already implemented and extend the existing paths where the contract is incomplete.

Keep the implementation within the backend. Use the repository's migration, authentication, storage and pricing conventions. Preserve existing hotel data and clients that omit the new fields. Match the documented field names and value semantics, especially omitted versus `null` versus zero, room and upgrade identity, and photo upload ownership. Apply the same capacity and fee rules across search, calendar and quote. Use the acceptance scenarios below to verify the changes and report the modified files, migrations, tests run and any remaining integration gaps.

## Compatibility and rollout decisions

- Keep the existing open-by-default calendar policy. `available_units: 0` closes a night, and a positive value opens it. An eligible room type with no calendar row within the booking window is open. For a stay with every occupied night open, use the existing party-size bound of one room per guest. The quote's `max_quantity` communicates that bound for the room type. An explicitly closed occupied night excludes the type for the stay. Room capacity continues to constrain the assignment of guests to each unit.
- Keep age enforcement controlled by the existing `REQUIRE_CHILD_AGES` setting. Enable `REQUIRE_CHILD_AGES=true` on staging and verify search, calendar, room quotes and checkout rechecks with children. Enable it in production after confirming the deployed frontend and any other callers of those endpoints send one valid age per child. The frontend source already checks for complete ages before sending those requests. This evidence covers the frontend code in this repository.

## 1. Store the policy per room type

Extend the room entries in the existing multipart `POST /hotel` and `PATCH /hotel/:hotelId` requests. Store the policy with the room type and return it on hotel reads and all hotel mutation responses that include rooms. Keep room IDs stable.

```json
{
  "id": "room-family-123",
  "capacity": "4",
  "adult_capacity": 2,
  "child_capacity": 2,
  "children_under_3_capacity": 1,
  "children_under_6_capacity": 2,
  "children_6_to_12_capacity": 2,
  "free_child_count": 1,
  "extra_child_nightly_rate": "15.00",
  "extra_child_nightly_rate_egp": "600.00"
}
```

| Field | Validation and meaning |
| --- | --- |
| `capacity` | The existing total guest limit for one physical room. Apply it together with all configured occupancy limits. |
| `adult_capacity` | Optional adult limit. A configured limit is an integer from one through `capacity`. |
| `child_capacity` | Optional child limit. A configured limit is an integer from zero through `capacity`. |
| `children_under_3_capacity` | Independent limit for ages 0–2. |
| `children_under_6_capacity` | Independent limit for ages 3–5. The API keeps its existing field name. |
| `children_6_to_12_capacity` | Independent limit for ages 6–12. |
| `free_child_count` | Nullable integer from zero through the room's child limit. Use total capacity as the upper bound if the child limit is unset. Zero means every assigned child is above the allowance. A missing or null allowance on an existing room preserves its current pricing behavior. |
| `extra_child_nightly_rate` | Nullable USD price for one child above the allowance for one occupied night. Accept decimal strings with at most two fractional digits, including `"0.00"`. |
| `extra_child_nightly_rate_egp` | Independent EGP price with the same validation. A missing rate only affects allocations that need a charge in that tariff. |

Each configured age-band limit is a non-negative integer bounded by the room's child limit, or by its total capacity when the child limit is unset. Zero explicitly disallows that band. Adult, child and age-band limits are independent maxima. Apply all configured limits to the actual guests assigned to each room.

For `rooms_write_mode=by_id`, apply only supplied keys to the identified room. A targeted update can send `rooms=[{"id":"room-family-123","extra_child_nightly_rate":"20.00"}]` as a multipart field. An explicit null optional occupancy limit removes that specific restriction. An explicit null rate clears that tariff. An explicit `free_child_count: null` clears the policy and both tariffs atomically. Validate the resulting room before committing the write, including when a reduced occupancy limit would invalidate an existing allowance. Preserve omitted settings and reject attempts to assign rates to a room without an allowance. Add nullable storage without backfilling legacy rooms with zero. On invalid settings, return the usual `400 INVALID_INPUT` with an actionable `message` and the relevant `field` where supported.

## 2. Allocate the party and include the fees consistently

Apply one allocation rule to `GET /hotel/search`, `GET /hotel/:hotelId/stay-calendar` and `POST /hotel/:hotelId/stay-quote`, including checkout rechecks. Search and calendar accept ages as a comma-separated `child_ages` query value such as `2,7`. Quote and checkout send the integer array `"child_ages": [2, 7]`. With `REQUIRE_CHILD_AGES=true`, require exactly `children` ages from 0 through 12 when children are present. For zero children, accept an omitted or empty list. Filter search results before pagination and calculate totals for the eligible results.

Each guest counts toward total occupancy, and each child with a supplied age counts in exactly one age band. Each selected room must receive a guest. The booking needs at least one adult, and children can occupy another room in that booking. Apply the open-or-closed calendar policy above to every occupied night. For example, a room with one slot for ages 0–2 accepts children aged 2 and 7 when its other limits permit, and rejects two children aged 2.

For every assigned room unit with a configured allowance, compute `max(0, assigned_children - free_child_count)`. Multiply it by the extra-child nightly rate for the requested visitor tariff and the number of occupied nights. Sum this across physical rooms. For example, assigning two children to one room with one child free costs `45.00` USD for three nights at `15.00` per night. A different valid allocation with one child in each of two units of that type uses two separate allowances. Compare recommendation costs with room rates and child fees together. Keep the existing cheapest-fully-priced recommendation rule and stable tie-breakers. If only an on-request allocation is feasible, keep it available and return a null total.

When the client sends `rooms`, find the best distribution within those exact room IDs and quantities. Keep the selected mix even if another combination is cheaper. If there is no valid occupancy distribution, return `409 ROOM_CAPACITY_EXCEEDED`. Use `409 STAY_UNAVAILABLE` for calendar availability and date conflicts. Continue applying the existing validation for malformed selections and upgrades. Search and the guest calendar include child fees in their existing total fields. Use the same end-exclusive dates as room pricing. Apply EGP rates for `egyptian-resident` and USD rates for `other`. Each tariff uses its configured amount directly.

## 3. Return room capacity and child fees in the quote

Include fresh `capacity`, `adult_capacity`, `child_capacity`, `children_under_3_capacity`, `children_under_6_capacity`, and `children_6_to_12_capacity` on each `available_room_types` entry. Use `null` for an unconfigured optional limit. Keep `unit_stay_total` and `rooms[].nightly_rates[].unit_rate` as base room prices. Return `rooms[].extra_children` for room types with children above the allowance, with `count` aggregated across the selected units of that type.

```json
{
  "currency": "USD",
  "nights": 3,
  "room_total": "450.00",
  "addons_total": "60.00",
  "extra_children_total": "45.00",
  "total": "555.00",
  "pricing_status": "PRICED",
  "rooms": [
    {
      "room_id": "room-family-123",
      "quantity": 1,
      "subtotal": "450.00",
      "extra_children": {
        "count": 1,
        "unit_nightly_rate": "15.00",
        "subtotal": "45.00"
      }
    }
  ]
}
```

The example omits existing required quote fields for brevity. `rooms[].subtotal` and `room_total` continue to cover the base rooms. Add the surcharge once in `total = room_total + addons_total + extra_children_total`. Return `extra_children_total: "0.00"` when no fees apply. If any charged child lacks a rate in the selected tariff, return a null affected fee subtotal, `extra_children_total: null`, `total: null` and `pricing_status: "ON_REQUEST"`. If a rate is explicitly zero, return a priced zero. The frontend can read older responses that omit the new fields.

## 4. Upload and return room and upgrade photos

Each room type and upgrade owns an ordered photo gallery. Return `photos: [{ "id": "asset-id", "url": "https://example.com/photo.jpg" }]` on each applicable `rooms[]` and `addons[]` row in the hotel list, hotel detail, the hotel data in dated search, and create/update responses. Return `[]` after clearing a gallery. The frontend uses the media IDs for edits and the URLs for display.

Include the desired gallery in each affected row of the existing multipart `POST /hotel` or `PATCH /hotel/:hotelId` request. `rooms` and `addons` are JSON multipart fields. An existing option uses its stable row `id` through `rooms_write_mode=by_id` or `addons_write_mode=by_id`. A new option omits `id` and receives its gallery as part of creation. A photo-only upgrade edit includes its affected row.

```text
rooms[0].photo_order = [{"asset_id":"room-asset-9"},{"upload_field":"roomPhotos[0][1]"}]
addons[0].photo_order = [{"upload_field":"addonPhotos[0][0]"}]
roomPhotos[0][1] = <binary JPEG file>
addonPhotos[0][0] = <binary WebP file>
```

Each `upload_field` references one exact multipart file part. In `roomPhotos[row][position]` and `addonPhotos[row][position]`, `row` is the index in the submitted JSON array and `position` is the index in the row's `photo_order`. An `asset_id` retains an existing photo at that position. An omitted `photo_order` preserves the gallery, `[]` clears it, and a nonempty list replaces its order and membership. Remove any unlisted asset association once the write succeeds.

Accept JPEG, PNG and WebP. Validate the actual media type, up to 10 photos per room type or upgrade, and up to 5 MiB per uploaded image. A retained asset must belong to the target room or upgrade. Require each file part to be referenced once by its owner. Reject missing, duplicate, unknown or foreign references. Save the option changes and gallery metadata atomically, preserve the previous gallery if the write fails, and clean up staged uploads on failure. Delete detached files only when they have no remaining references. Return the stored photo order and stable asset IDs after saving.

## Staging acceptance checks

1. Create a room with both tariffs, update one tariff using `by_id`, and reload. Verify a room rename or calendar change preserves the policy. Clear one rate, then clear the allowance. Confirm the response distinguishes zero from missing and rejects an allowance above the resulting room capacity.
2. Quote two adults and two children for three nights in the example type. Verify the single-room child subtotal is `45.00` USD or `1800.00` EGP with the sample tariffs. Request two units and confirm the service can split the children across two allowances when eligible rooms are available. The returned room quantity stays two.
3. Test a room with total capacity four and adult capacity two against three adults and one child. With `available_units: 1` on every occupied night, one unit fails the adult limit and a valid two-unit selection of the same type succeeds. Close an occupied night and confirm the room type becomes unavailable for that stay. Repeat with an age-band mismatch. Compare search, calendar and exact quote results.
4. Test an unconfigured tariff with one child within the allowance and with a child above it. Verify only the latter is on request. Apply a zero rate and verify that it produces a priced zero surcharge.
5. Change a surcharge after the guest adds a stay to the plan. Requote the same IDs and quantities at checkout. Confirm the frontend shows the updated fee and requires acceptance, even if a base-rate change offsets the fee change. Check that a saved catalog-only hotel selection gets an exact quote or returns to the booking form when dated availability is enabled.
6. On staging with `REQUIRE_CHILD_AGES=true`, test child ages 0, 2, 3, 5, 6 and 12. Reject ages that are absent for a booking with children, age 13 and mismatched age counts. Accept an omitted list for zero children. Exercise zero child and age-band limits.
7. Create a room and an upgrade with photos in the same request and reload them. Save room capacity and photos together. Verify a photo-only upgrade edit, retaining and reordering an existing asset while adding a file, clearing a gallery, and preserving both galleries on an unrelated edit.
8. Send an invalid file, a reused upload reference and an asset ID from another option. Confirm the write fails and the previous settings and galleries remain intact.

Verify the writes with the authenticated admin editor on staging. Deploy the storage and service changes before enabling the new pricing policy and photo uploads in production. Use the existing `live` availability mode for guest rollout after confirming service consistency. The local frontend tests used demo data and a fixture API. Checkout sends a WhatsApp inquiry after rechecking the quote.
