# Hotel child occupancy, age-based exemptions, and prices

The dashboard configures room capacity, one age-qualified exemption per child, and a nightly charge per non-exempt child. The backend owns persistence, allocation, and guest prices. The existing room and quote contracts are in [HOTEL_CHILD_PRICING_BACKEND_HANDOFF.md](HOTEL_CHILD_PRICING_BACKEND_HANDOFF.md).

The dashboard shows the total guest limit and the adult limit before the child limit, fee exemptions, and separate USD and EGP nightly tariffs. Increasing the child count adds an exemption slot with no exemption. Prior pricing policies remain readable through the existing contract.

**Integration status:** [Backend PR #10](https://github.com/AbdelqaderSafi/Oday-Tourism/pull/10) was merged on December 13, 2026. Before enabling rules on live rooms, confirm the target database migration and deployment, and verify the dashboard save and guest booking with a staging room. The dated guest flow uses `NEXT_PUBLIC_HOTEL_AVAILABILITY=live`.

The dashboard examples preview fees from the current age exemptions and nightly rate.

## Accept children of any booking age within room capacity

On save, the dashboard writes an occupancy cutoff of `13` for every place in a positive `child_capacity`. A room with `child_capacity: 2` saves `child_age_slots: [13, 13]`, so two children of the same age can share it. For rooms with no explicit child capacity, the dashboard clears restrictive legacy age bands to use the total-capacity fallback. Three zero age-band limits on such a room mean adults-only, as does an explicit child capacity of zero. Acceptance uses total capacity, adult and child counts, room stock, and the selected dates. Exemptions and nightly tariffs apply separately.

Rooms saved under the previous default still use their stored age restrictions until the dashboard saves them or the backend backfills them. To apply the default across existing inventory, backfill positive child capacities with the corresponding number of `13` cutoffs. For rooms using the total-capacity fallback, clear active legacy band restrictions after preserving any adults-only cases. Leave fee rules and tariffs as stored. Verify a case with two adults and three children aged 10, selecting two available double rooms with a child capacity of two each.

## Exemption policy

Accept the optional `child_fee_policy` object on each room in the existing multipart hotel writes. Return it on room reads and mutation responses. Save it atomically with any child-capacity changes.

```json
{
  "child_capacity": 2,
  "child_fee_policy": {
    "free_under_by_slot": [4, 7],
    "nightly_rate": "40.00",
    "nightly_rate_egp": null
  }
}
```

- Each entry in `free_under_by_slot` supplies at most one exemption and may be `null` or an exclusive cutoff of 3, 4, 6, 7, 12, or 13. The selectable dashboard options **3 and under**, **6 and under**, and **12 and under** send 4, 7, and 13 respectively. Previously stored cutoffs of 3, 6, or 12 retain their original age boundaries and can be submitted when another setting changes. Allow repeated cutoffs. The list length must match the resulting positive `child_capacity`. Slot order carries no pricing meaning.
- Use integer ages in completed years and maximize the number of valid exemptions among the eligible children assigned to a room. A child may use one exemption and qualifies only when their age is less than its cutoff. An ascending pass through child ages and non-null cutoffs can assign the youngest unmatched qualifying child at each cutoff. Price each remaining child using the requested currency's nightly rate.
- Apply room occupancy separately. Paid and exempt children share the same maximum capacity. An exemption cutoff has no effect on whether a child fits the room. A separate occupancy constraint may still limit the ages or group that the room can accommodate.
- For an active exemption policy, bypass previous age-based and count-based pricing. Preserve those stored fields for a future switch back. An omitted `child_fee_policy` preserves the stored policy. An explicit `null` clears it. Return explicit `null` after a clear so the dashboard can confirm it.
- Return both price keys. Allow a nonnegative decimal with up to two fractional digits or `null` for each. A missing tariff leaves the rate on request only for bookings with a paid child. An eligible party with all children exempt has zero child fees. Prices are per paid child per night, including a child occupying the room without other children.
- Use the same calculation in search, calendar, exact quote and checkout. Include the total in `extra_children_total` and count it once in the quote total. Use the existing on-request totals when a paid child has no price in the corresponding currency.

With the sample policy and existing occupancy that accepts each party below, the expected charge for one night is:

| Ages of children | Free children | USD child fees |
| --- | ---: | ---: |
| 2 and 2 | 2 | 0.00 |
| 3 and 6 | 2 | 0.00 |
| 4 and 4 | 1 | 40.00 |
| 3 and 10 | 1 | 40.00 |
| 10 alone | 0 | 40.00 |
| Three children | Over room capacity | No valid allocation in this room |

For staging, repeat the cases with reversed age order. Verify that age 3 qualifies for cutoff 4, age 6 qualifies for cutoff 7, age 4 cannot use cutoff 4, and age 7 cannot use cutoff 7. Check a null exemption slot, unrelated room edits, changing the number of children, clearing the policy, and retrying a write whose policy was silently dropped.

For the inclusive boundary example, use a room with a total capacity of four, two adults allowed, and two child places that accept ages three and ten. Save `free_under_by_slot: [4, 4]` and `nightly_rate: "40.00"`. Verify that children aged three and three add USD 0 per night, and children aged three and ten add USD 40 per night. Test age four against cutoff 4, age six against cutoff 7, and age twelve against cutoff 13. The added cutoffs apply to exemptions only. The `child_age_slots` occupancy contract below keeps its existing choices.

## Compatibility for previously stored age settings

Accept `child_age_slots` and `child_age_rates` on each `rooms` row in multipart `POST /hotel` and `PATCH /hotel/:hotelId`. The **Capacity and fees** dialog uses `rooms_write_mode=by_id` and sends a targeted room row. Return both stored lists on room entries in hotel reads and mutation responses. The dashboard checks the detail response before confirming a save.

```json
{
  "id": "0c79babd-ad17-49e3-bfae-0ee256237fe6",
  "child_capacity": 2,
  "child_age_slots": [3, 12],
  "child_age_rates": [
    { "age": 0, "nightly_rate": "0.00", "nightly_rate_egp": "0.00" },
    { "age": 1, "nightly_rate": "0.00", "nightly_rate_egp": "0.00" },
    { "age": 2, "nightly_rate": "0.00", "nightly_rate_egp": "0.00" },
    { "age": 3, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 4, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 5, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 6, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 7, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 8, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 9, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 10, "nightly_rate": "40.00", "nightly_rate_egp": null },
    { "age": 11, "nightly_rate": "40.00", "nightly_rate_egp": null }
  ]
}
```

- A nonempty `child_age_slots` list must have exactly `child_capacity` entries after patch values are merged. Each entry is an exclusive integer cutoff of 3, 6, 12, or 13. The cutoff of 13 supports rooms that accept age 12. Duplicate entries represent distinct slots, and their order is immaterial.
- Previously stored age-price rules contain at most one rule per integer age from 0 through 12. Match the guest's age in completed years.
- The two tariff values are independent. Each is `null` or a nonnegative decimal with up to two fractional digits. Require at least one price per rule. Store and return explicit zero as a price. Return both tariff keys on every rule, even when one is `null`.
- A supplied array replaces its respective setting atomically. An empty array clears that setting and restores its legacy behavior. An omitted key on update preserves the setting. Reject `null` for either array. The dashboard accepts omitted fields in legacy reads and expects an explicit `[]` to confirm a clear. A room with a child capacity of zero accepts no children.
- Store the lists by stable room ID and migrate existing room types without assigning new slots or prices. Preserve existing room settings on unrelated `by_id` writes. Validate the resulting occupancy policy and tariff values before committing the combined write. Return the usual `400 INVALID_INPUT` response for invalid settings.

## Apply during room allocation and pricing

Use the same eligibility and pricing rules in search, the stay calendar, quotes, and checkout rechecks. Require valid child ages when evaluating a room with child occupancy slots, an exemption policy, or age-based prices, regardless of the general `REQUIRE_CHILD_AGES` setting.

Without ages, age-rule rooms are excluded from search and selecting one in a quote returns `400 INVALID_INPUT`. If the allocation search reaches its step limit, the backend returns `409 STAY_UNAVAILABLE`. The booking UI shows an availability message for this code.

- Include current `child_age_slots` in the quote's `available_room_types` entries. For a selection using slots, the frontend uses the exact quote to confirm occupancy and uses the room record when older quote responses omit the slot list.
- Keep total, adult, and child occupancy limits. With a nonempty slot list, give every assigned child a distinct compatible slot whose cutoff is greater than the child's age. A slot can remain unused. Compare ages and cutoffs from highest to lowest to check a room's assignment independently of guest or slot order. The slot list supersedes the legacy independent age-band limits on that room.
- The pricing precedence is `child_fee_policy`, then a nonempty `child_age_rates` list, then the legacy free count and extra-child rate. With age rates active, price each assigned child by age and tariff on every night. Slot choice has no effect on the price. A missing age rule or a `null` price for the selected tariff makes that assignment on request. A configured zero is a fully priced zero.
- Use the legacy independent age-band occupancy limits when the occupancy slot list is empty or absent. Dormant legacy settings remain available for rooms switching back. Validate legacy constraints when they become active. Compare candidate assignments using the complete price, including child fees. For explicit room IDs and quantities, price the best valid assignment within that selection.
- Keep the existing quote totals. Include all child fees once in `extra_children_total` and in the quote `total`. Propagate a missing applicable fee as `extra_children_total: null`, `total: null`, and `pricing_status: "ON_REQUEST"`. Search and the stay calendar should include fees in their existing totals.
- Omit the optional per-room `extra_children` block for age-priced room types. Its existing single `unit_nightly_rate` can describe a legacy surcharge shared by all charged children. The current frontend displays the age-based fee through the quote's aggregate `extra_children_total`.

## Compatibility with the previous Tanoak age-based policy

The target is Tanoak Resort Ain Sokhna, hotel ID `01c84873-20ea-4319-b33e-f4ce01d24bb6`, room **Superior Double Room – Pool View**, room ID shown above. Configure two child slots with cutoffs of three and twelve. Configure ages from zero to under three at zero in both currencies, and ages from three to under twelve at USD 40 per child per night. The EGP price for the second range remains on request until the business supplies it. Apply the rules once the backend paths are deployed.

| Guests in the selected room | Occupied nights | USD child fees |
| --- | ---: | ---: |
| Two adults and children aged 1 and 2 | 1 | 0.00 |
| Two adults and a 3-year-old | 1 | 40.00 |
| Two adults and one 10-year-old | 1 | 40.00 |
| Two adults and children aged 2 and 10 | 2 | 80.00 |
| Two adults and children aged 4 and 10 | 1 | No valid allocation in this room |
| Two adults and a 12-year-old | 1 | No valid allocation in this room |

These legacy age-price examples describe compatibility behavior. They do not define the current requested Tanoak exemption policy above. On staging, verify pre-existing lists survive unrelated edits and that the active `child_fee_policy` takes precedence when present. Test invalid cutoffs, missing currency tariffs, price changes after a saved quote, and write acknowledgement.
