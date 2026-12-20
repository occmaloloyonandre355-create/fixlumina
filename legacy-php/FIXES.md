# What was fixed and added

## Bugs fixed
- **Blank line before `<?php` in 15 API files.** That output is sent before the headers, so session cookies
  (login) and JSON headers could fail on servers without output buffering. All files now start with `<?php`.
- **Editing a concern with `PUT` + multipart** needs PHP 8.4 (`request_parse_body`). Edits are now sent as
  `POST` with `action=edit`, which works on every PHP version. `PUT` still works on 8.4+.
- **Residents could see other residents' concerns on the map** (`open-concerns.php` returned everything).
  It is now limited by role: admin = all, staff = assigned, resident = own.
- Removed stray endpoints `concerns-backup.php` and `concerns-before-edit.php` (old copies with old rules)
  and the unused `App.before-demo-accounts.jsx`.
- Session expiry now sends the user back to the login page instead of leaving a broken dashboard.
- Pins are drawn with CSS, so the map no longer depends on marker images from a CDN.

## Added (frontend)
- **Resident:** "+ Add concern", edit (only while Received), map preview of own open concerns, assigned
  staff shown, status history with the staff review, notifications with the review text.
- **Staff:** map of assigned open concerns, Active / Resolved / All tabs, status update with a **review**
  (required when marking Resolved), resident name shown.
- **Admin:** map of all open concerns, assign / reassign staff, **delete** button on resolved concerns,
  filter tabs (Needs staff, Received, In progress, Resolved), **category manager** (add, edit, delete,
  restore), status-history edit and delete.

## Added (backend)
- `concerns.php`: returns resident and assigned staff names; review required to resolve; staff cannot
  re-open a resolved concern; first history entry is written when a concern is submitted.
- `categories.php`: admin `?all=1` lists deleted categories with usage counts; `is_active` can restore one.
- `database.sql`: three sample concerns (received, in progress, resolved with review) so the dashboards and
  map are not empty. Still safe to import twice.

## Rebuild the frontend
`frontend/dist` was built here with esbuild. For the official build run, from `frontend/`:
`npm install` then `npm run build`, and commit `frontend/dist`.
