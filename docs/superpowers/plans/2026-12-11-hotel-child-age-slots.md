# Hotel child occupancy slots and age prices implementation plan

The approved dashboard design assigns one age cutoff to each child occupancy slot and prices each eligible child by their age. The Tanoak case allows two children under three to stay for free. A child aged three through eleven costs USD 40 per night. A qualifying child can occupy any compatible slot.

1. Add contract tests for a room with two independent slot cutoffs and two price ranges. Cover missing server acknowledgement, invalid slots, overlapping price ranges, and compatibility with existing exact-age prices.
2. Add optional per-room `child_age_slots` through the existing multipart hotel write, read, and acknowledgement paths. Keep legacy occupancy settings available when the slot list is empty. Preserve interrupted drafts and stable room IDs.
3. Show one age selector for each configured child slot in both room editors. Use price ranges in the pricing section and expand them to the existing `child_age_rates` contract. Display saved contiguous rates as ranges.
4. Update the backend handoff with slot eligibility, independent per-age pricing, and acceptance cases. Run the automated suite, static checks, and the dashboard flow against local fixtures.

## Approved simplified editor

1. Verify that the simple editor can read and write Tanoak's two ranges without losing the currency values or replacing custom pricing. When adding a slot to a configured room, reuse its broadest existing cutoff.
2. Reuse the same child settings editor in both dashboard flows. Surface the child count, the free-age cutoff, the USD nightly fee, and a booking summary. Place detailed capacity, slot ages, other currencies, and custom rates in the advanced section.
3. Check round trips with the existing API contract and verify the visible settings, advanced controls, and live summary in a local browser fixture.

## Approved exemption per child slot

1. Verify distinct age cutoffs, maximum matching regardless of guest order, and policy acknowledgement after saving.
2. Give each child slot one optional exemption cutoff and apply a shared rate to the remaining children. Keep occupancy limits and older pricing policies available in the advanced editor.
3. Exercise both admin save paths, check the approved examples in the local booking summary, and update the backend handoff.
