# Hotel Option Photos Implementation Plan

**Goal:** Let admins attach photos per room and upgrade and let guests open their galleries from booking cards.

**Spec:** [Hotel room and upgrade photos](../specs/2026-12-05-hotel-option-photos-design.md)

- [x] Read option images from hotel responses and encode ordered retained assets and file parts on the associated multipart row. Test a photo-only upgrade edit, an upload for a new room and clearing all photos.
- [x] Add an upload, preview and removal field to both admin editors. Reuse the normal save flow and confirm the resulting photo lists before clearing the draft.
- [x] Reuse the hotel's photo dialog, add thumbnails and translated option labels, and connect both booking flows. Populate the existing demo with local photos.
- [x] Extend the hotel image backend report. Verify the payload, lint, types and browser interactions, including keeping the selected room when opening and closing the viewer.

The browser checks covered the room thumbnail and preserved selection, the Arabic upgrade viewer at mobile width, and a hotel save for both option galleries against a local API fixture.
