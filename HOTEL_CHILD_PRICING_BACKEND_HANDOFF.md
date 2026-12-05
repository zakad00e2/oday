# Backend handoff for hotel room occupancy and nightly child fees

Room type and upgrade photo uploads use the same hotel multipart writes. See the [room and upgrade photo contract](./HOTEL_IMAGE_BACKEND_SPEC.md#room-and-upgrade-photos).

Frontend handoff, 2026-12-05. The admin can configure a free child allowance and nightly prices per room type. Dated booking starts with a recommendation. Guests can choose other room types or quantities and continue when the exact selection can accommodate their party for every night. Checkout rechecks the same selection and asks for confirmation if the price or fee breakdown changes.

This extends the [room occupancy contract](HOTEL_OCCUPANCY_BACKEND_HANDOFF.md) and the [dated availability contract](HOTEL_AVAILABILITY_BACKEND_HANDOFF.md). The backend owns allocation, room availability and all quoted prices. Implement and verify the following service changes on staging.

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
| `free_child_count` | Nullable integer from zero through the room's child limit. Use total capacity as the upper bound if the child limit is unset. Zero means every assigned child is above the allowance. A missing or null allowance on an existing room preserves its current pricing behavior. |
| `extra_child_nightly_rate` | Nullable USD price for one child above the allowance for one occupied night. Accept decimal strings with at most two fractional digits, including `"0.00"`. |
| `extra_child_nightly_rate_egp` | Independent EGP price with the same validation. A missing rate only affects allocations that need a charge in that tariff. |

For `rooms_write_mode=by_id`, apply only supplied keys to the identified room. A targeted update can send `rooms=[{"id":"room-family-123","extra_child_nightly_rate":"20.00"}]` as a multipart field. An explicit null rate clears that tariff. An explicit `free_child_count: null` clears the policy and both tariffs atomically. Validate the resulting room before committing the write, including when a reduced occupancy limit would invalidate an existing allowance. Preserve omitted settings and reject attempts to assign rates to a room without an allowance. Add nullable storage without backfilling legacy rooms with zero. On invalid settings, return the usual `400 INVALID_INPUT` with an actionable `message` and the relevant `field` where supported.

## 2. Allocate the party and include the fees consistently

Apply one allocation rule to `GET /hotel/search`, `GET /hotel/:hotelId/stay-calendar` and `POST /hotel/:hotelId/stay-quote`, including checkout rechecks. Keep the same guest payload, including `child_ages`. Use the existing ages and occupancy rules. Each guest counts toward total occupancy, and each child also counts in exactly one age band. Each selected room must receive a guest. The booking needs at least one adult, and children can occupy another room in that booking. Respect each room type's available quantity for every occupied night.

For every assigned room unit with a configured allowance, compute `max(0, assigned_children - free_child_count)`. Multiply it by the extra-child nightly rate for the requested visitor tariff and the number of occupied nights. Sum this across physical rooms. For example, assigning two children to one room with one child free costs `45.00` USD for three nights at `15.00` per night. A different valid allocation with one child in each of two units of that type uses two separate allowances. Compare recommendation costs with room rates and child fees together. Keep the existing cheapest-fully-priced recommendation rule and stable tie-breakers. If only an on-request allocation is feasible, keep it available and return a null total.

When the client sends `rooms`, find the best distribution within those exact room IDs and quantities. Keep the selected mix even if another combination is cheaper. If there is no valid occupancy distribution, return `409 ROOM_CAPACITY_EXCEEDED`. Use `409 STAY_UNAVAILABLE` for stock and date conflicts. Continue applying the existing validation for malformed selections and upgrades. Search and the guest calendar include child fees in their existing total fields. Reuse the same end-exclusive dates, tariff mapping and no-conversion rules as room pricing.

## 3. Extend the exact quote without changing the existing subtotals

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

## Staging acceptance checks

1. Create a room with both tariffs, update one tariff using `by_id`, and reload. Verify a room rename or calendar change preserves the policy. Clear one rate, then clear the allowance. Confirm the response distinguishes zero from missing and rejects an allowance above the resulting room capacity.
2. Quote two adults and two children for three nights in the example type. Verify the single-room child subtotal is `45.00` USD or `1800.00` EGP with the sample tariffs. Request two units and confirm the service can split the children across two allowances when eligible rooms are available. The returned room quantity stays two.
3. Test a room with total capacity four and adult capacity two against three adults and one child. One unit must fail and a valid two-room combination must be available if stock permits. Repeat with an age-band mismatch and with a closed occupied night. Compare search, calendar and exact quote results.
4. Test an unconfigured tariff with one child within the allowance and with a child above it. Verify only the latter is on request. Apply a zero rate and verify that it produces a priced zero surcharge.
5. Change a surcharge after the guest adds a stay to the plan. Requote the same IDs and quantities at checkout. Confirm the frontend shows the updated fee and requires acceptance, even if a base-rate change offsets the fee change. Check that a saved catalog-only hotel selection gets an exact quote or returns to the booking form when dated availability is enabled.

Deploy the room storage and service changes before using the new policy for guest-facing pricing. Verify writes on staging with the authenticated admin editor. The local frontend demo runs on mock hotel data, including two visitor tariffs, a missing tariff and independent age limits. Use the existing `live` availability mode for guest rollout after confirming service consistency. The checkout remains a WhatsApp inquiry.
