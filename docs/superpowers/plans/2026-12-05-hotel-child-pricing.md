# Hotel Child Pricing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add room-level nightly child pricing and editable room recommendations that respect occupancy limits.

**Architecture:** Share room policy validation between the admin forms and room API adapter. Share guest distribution checks between the dated room selector and local quote demo. Production search, calendar, exact quote and checkout display authoritative service prices.

**Tech Stack:** Next.js, React, TypeScript, Node test runner.

**Spec:** [Hotel child pricing and room occupancy](../specs/2026-12-05-hotel-child-pricing-design.md)

## Global Constraints

- A recommendation is a preselection and any available feasible manual selection is accepted.
- Each selected physical room must receive at least one guest. At least one adult is required across the booking.
- Allowances apply to each physical room. Extra-child fees apply every occupied night in the selected tariff.
- Existing payloads may omit the new room and quote fields. Omission, explicit clear and zero must stay distinct on room writes.
- Use isolated fixtures. Keep the production hotel service and existing inquiry behavior intact during development.

## Review Focus

- A missing tariff for a configured room only affects a quote when a child exceeds the allowance there.
- Lowering room capacity below a saved allowance requires correcting both in the same write.
- Mixed room limits can make a selection impossible even when general capacity covers the party.
- A price breakdown change with the same total still requires checkout confirmation.
- A manual selection survives a rejected quote and a retry.

### Task 1: Admin policy and persistence

**Files:** `lib/hotel-child-pricing.ts`, `lib/hotel-service.ts`, `components/admin/HotelRoomChildPricingFields.tsx`, `components/admin/HotelRoomCapacityDialog.tsx`, `app/admin/hotels/page.tsx`, `scripts/hotel-availability.test.cjs`.

**Interfaces:** `HotelChildPricing` contains `freeChildCount?: number | null`, `extraChildNightlyRate?: string | null`, `extraChildNightlyRateEgp?: string | null`. `validateHotelChildPricing(room)` returns an Arabic validation message or `undefined`. `updateHotelRoomOccupancy(hotelId, roomId, changes)` also accepts the child policy fields.

- [x] Extend the multipart contract test with a two-tariff write, zero allowance, clearing a policy, unconfirmed persistence and unrelated capacity-only writes. Assert capacity 2 with free allowance 3 fails validation.
- [x] Run `npm run test:hotel-availability` and confirm the new assertions fail for missing policy support.
- [x] Implement normalization and validation in `lib/hotel-child-pricing.ts`. Normalize API strings and numbers without conflating zero with null. Map the policy in create, full edit, duplication and targeted room occupancy writes.
- [x] Reuse a child pricing field group in both admin editors. Read the resulting capacities when validating, preserve drafts on a failed write and verify response values before clearing the draft.
- [x] Run `npm run test:hotel-availability` and targeted lint, then commit the admin and service changes.

### Task 2: Distribution and quote demo

**Files:** `lib/hotel-room-allocation.ts`, `lib/hotel-availability-demo.ts`, `lib/hotel-stay.ts`, `scripts/hotel-availability.test.cjs`.

**Interfaces:** `StayRoomOccupancy` supplies quote room capacity limits in snake case. `allocateHotelRooms(guests, units)` returns per-unit child counts or `null`. Its priced mode also excludes missing surcharge rates when seeking a fully priced allocation. `StayQuote` carries optional `extra_children_total` and `rooms[].extra_children`.

- [x] Add assertions for a feasible mixed-room selection, an invalid aggregate-only selection, a one-adult multi-room stay, one or two children on either side of the free allowance, multi-night fees, independent currencies, a missing tariff with and without a fee, and a same-total checkout quote with a changed child-fee breakdown.
- [x] Run `npm run test:hotel-availability` and confirm the new assertions fail for missing allocation and pricing support.
- [x] Implement bounded, memoized allocation by adult count and each age-band count. Use one copy per selected room, require each copy to receive a guest, and stop on the first successful arrangement for feasibility checks. In the demo, compare priced feasible recommendations including fees before falling back to on-request and preserve exact room quantities. Apply the same demo quote function to search and guest calendar.
- [x] Add the optional quote fields and include the normalized surcharge data in `sameStayQuote`, accepting older quotes without a surcharge.
- [x] Run `npm run test:hotel-availability`, `npm run test:cart-hotel` and targeted lint, then commit the domain and demo changes.

### Task 3: Editable selection, quote summary and handoff

**Files:** `components/hotels/HotelStayBooking.tsx`, `components/cart/CartHotelSummaryCard.tsx`, `components/CartDrawer.tsx`, `components/checkout/CheckoutPageClient.tsx`, `lib/cart-hotel-stay.ts`, `HOTEL_CHILD_PRICING_BACKEND_HANDOFF.md`.

**Interfaces:** Consume `allocateHotelRooms` using quote capacity limits. Add `getCartHotelExtraChildrenPrice` for the current stay's surcharge, returning an absent value when the quote has no surcharge line.

- [x] Preview a local dated stay with a surcharge and manually adjust the suggested room quantities. Check unsupported combinations and whether the quote and cart explain the child charge.
- [x] Keep the manual selection editable on a rejected quote. Requote feasible edits, preserve the chosen rooms, and display capacity and stock feedback. Show the surcharge in the dated quote, cart and checkout and use the current quote total for pricing. Handle exact-capacity conflicts in checkout's room editing recovery.
- [x] Write the backend handoff with wire examples, compatibility and error behavior, pricing and allocation decisions, deployment order and measurable staging checks.
- [x] Verify the guest flow in a real browser in Arabic and English, including an invalid edit and correction, multiple rooms, and surcharge display in the cart. Verify an admin save with an isolated API fixture. Run `npm run test:hotel-availability`, `npm run test:cart-hotel`, changed-file lint and `npx tsc --noEmit`. Review the final branch diff and commit the guest flow and handoff.

## Verification

- All 60 repository tests passed. TypeScript and lint for the changed files passed.
- The browser verified the recommended fee, rejected an undersized edit, and saved an alternative two-room selection with its new fee. The fee also rendered in Arabic in a mobile viewport.
- The admin browser check rejected an allowance above the child capacity, saved both tariff fields to the isolated fixture, and reopened the room with the confirmed values.
- Live backend deployment and staging checks are covered by the backend handoff.
