# Hotel child pricing and room occupancy

Approved on 2026-12-05.

## Outcome

The hotel admin sets a free child allowance and an extra-child nightly rate per room type. Guests choose their dates, adults, children and child ages through the existing dated booking flow. Start with a recommended combination and let guests change room types and quantities. Each selected room must fit the guests assigned to it. Use additional rooms when the party cannot fit in one, subject to availability across the entire stay. Display the child surcharge in the exact quote and carry it into the plan and checkout.

The hotel service remains responsible for availability, allocation and prices. The frontend supplies admin controls, validates selections against the limits reported by the quote service, and displays confirmed quotes. Deliver a repository handoff that a backend developer can implement and test. Guest enforcement ships in `live` availability mode. In that mode, the existing checkout already requires a dated quote for legacy saved hotels and returns guests to the booking form when required details are missing. The catalog-only mode remains available for the existing inquiry workflow before rollout.

## Approaches

| Approach | Trade-off |
| --- | --- |
| Automatic allocation, selected | The server recommends a combination and guests can edit its room types and quantities. The server distributes the guests within the chosen combination and quotes it. The request can keep sending the same party and room selections. |
| Guest assigns every room | Guests can choose who shares each room. The booking flow adds a per-room assignment step and the request must carry each room's allocation. |

## Admin and room data

Reuse the room editor in `/admin/hotels` and the existing room capacity dialog. Keep the total, adult, child and age-band limits. Add an optional free child count and two independent per-child nightly rates in USD and EGP, using the existing visitor pricing categories. Display counts as integers and prices in currency major units.

| Wire field | Behavior |
| --- | --- |
| `free_child_count` | Integer from zero through the effective child limit for one room. If `child_capacity` is unset, cap it at `capacity`. An omitted field preserves the stored setting on update. Explicit `null` clears the policy and both rates. Older rooms with a missing or null count keep their current price. Zero charges every assigned child when the applicable rate is positive. |
| `extra_child_nightly_rate` | USD amount as a nonnegative decimal string with at most two fractional digits, or `null` if the tariff has no configured rate. |
| `extra_child_nightly_rate_egp` | EGP amount with the same rules. Zero is an explicit zero fee in that tariff. A field omitted from a partial write keeps its stored value. |

Validate the resulting whole room configuration when writing a partial change. If lowering the child or total capacity places the allowance above the new limit, ask the admin to revise the allowance in the same save. Preserve stable room IDs, distinguish omitted fields from explicit clears, and confirm persistence on reload using the existing room-by-ID write and read pattern. Create and full edit must round-trip the same fields. Use a saved draft on write errors and report unconfirmed values when the backend has yet to accept the fields.

## Allocation and pricing

1. Keep the existing booking-wide minimum of one adult. The proposed default allows children to occupy a separate room within that booking. Each selected unit must receive at least one guest, and each guest must be assigned once. Existing child ages and age bands still apply.
2. For each physical room, apply the overall limit, adult limit, child limit and each child age-band limit together. Missing optional limits add no separate restriction. The availability service applies the existing nightly availability policy and reports the applicable maximum quantity of each room type. The same allocation must work for every night.
3. Calculate `max(0, assigned_children - free_child_count)` separately for each configured room unit. Each such child incurs the rate for the requested visitor tariff for every occupied night. All children aged 0–12 count toward the allowance. A missing allowance contributes zero surcharge. A missing rate in the selected tariff makes a quote on request only if the allocation has at least one child over the allowance. There is no exchange-rate conversion. Apply the same calculation to search, guest-calendar dates, recommendations, exact quotes and checkout rechecks.
4. Prefer the cheapest fully priced feasible recommendation, then fewer rooms, then stable room ordering, following the current recommendation contract. If only an on-request allocation is feasible, keep it available. Accept any feasible manual selection of room types and quantities, regardless of how it compares in price or room count to the recommendation. For an exact quote, optimize only the distribution of guests within that selection. Keep the same room IDs and quantities. When selected quantities cannot fit the party, return a capacity error. If nightly availability changed, keep the existing unavailable response.

Example: a room fits two adults and two children, with one child free and a USD rate of `15.00`. Two adults and two children in that room for three nights pay `45.00` in child fees. With two available rooms of this type, an exact selection of two rooms can distribute the two children across separate allowances and pay zero child fees. The recommendation compares total cost, including the price of both rooms in the second example.

## Guest flow and quote contract

- Preselect the recommendation when availability loads for a new party and stay. Preserve a matching selection recovered from the plan and allow edits to all selectable room types and quantities. Keep the guest's edited selection visible while it is being checked and editable after a rejected quote. Enable adding to the plan only after a fresh exact quote confirms the current selection.
- Include the independent occupancy limits in `available_room_types` using the existing room field names. Older quotes may omit them. Join by stable room ID to display localized room names; use current quote limits to validate selections. Check whether the selected mix can actually be allocated, including mixed types, zero-child rooms and age bands. When it cannot, explain how to proceed by adding a room or choosing a different type. The server remains authoritative for exact quotes. Use `409 ROOM_CAPACITY_EXCEEDED` for a capacity conflict in an exact selection and preserve `STAY_UNAVAILABLE` for stock or date conflicts. Older responses can continue using `STAY_UNAVAILABLE` for both situations.
- The quote keeps base room rates in `nightly_rates`, base-only room subtotals in `rooms[].subtotal` and `room_total`, and add-on prices in their existing fields. Add `extra_children_total` and an optional `rooms[].extra_children` breakdown with `count`, `unit_nightly_rate` and `subtotal`. The count is the sum of children above the allowance for the units on that room line. Compute `total` as `room_total + addons_total + extra_children_total`. Use `"0.00"` when there are no fees and `null` for unavailable pricing required by the selected allocation. The search offer and one-night calendar continue to return their existing total fields inclusive of fees.
- Show the child charge in the dated quote and plan summary in Arabic and English. When a charge is present but its amount is unavailable, show the existing on-request wording. Keep one canonical total from the server. Checkout must include the surcharge breakdown in the existing quote comparison, even if it changes while the final total stays the same. Keep accepting older quote responses without the new breakdown and recheck the exact selection before the inquiry.

## Acceptance and release

- Persist the allowance and both tariffs through create, edit, explicit clearing and reload. Confirm that existing rooms without the fields and explicit zero prices retain their intended behavior. Confirm an unrelated partial write preserves the policy.
- Cover one child within the allowance, one child over it across multiple nights, exact multi-unit allowances, different USD and EGP rates, and a missing rate that produces an on-request total only when required.
- Cover total capacity that appears sufficient but fails a per-room adult, child or age-band limit, plus a feasible multi-room alternative and a closed occupied night. Change the recommendation to a different feasible selection and verify the exact quote and plan retain the requested room IDs and quantities. Reject a selection with insufficient capacity and leave its quantities editable. Verify that a changed fee causes checkout to request confirmation.
- Use isolated development fixtures for browser verification. Continue supporting older catalog and quote payloads while the backend rolls out the fields. Verify real admin persistence and consistency between search, calendar and exact quote on staging. Enable dated availability when releasing child pricing and room limits to guests. Verify that a saved catalog-only hotel line from before the rollout requires a dated quote or sends the guest back to the booking form.
