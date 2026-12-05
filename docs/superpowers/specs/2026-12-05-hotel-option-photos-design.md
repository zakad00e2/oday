# Hotel room and upgrade photos

The approved approach uses a dedicated photo button on rooms and upgrades so guests can preview each option while editing their booking. The room and upgrade editors support multiple photo uploads, previews and removal. Use the existing hotel photo viewer for keyboard and dialog behavior, with a thumbnail strip and option details for these galleries. Apply the existing site styles in Arabic and English.

Only the frontend and backend handoff are in scope. An option owns its photos. Its persisted photo data uses IDs for edits and URLs for display. The hotel multipart write associates each uploaded file with its room or upgrade row. Missing photo data remains valid for older responses. The viewer applies to the regular and dated booking flows.
