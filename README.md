# No Kings Protest Map

An independent directory for publicly announced event information. This project is not the official No Kings organization and does not organize events.

## Current foundation

- Static, mobile-first homepage in `index.html`.
- Cloudflare Pages Functions API in `functions/api/`.
- D1 schema migration in `migrations/0001_initial_schema.sql`.
- Event records are private by default (`pending`) and only `verified` or `updated` future records are returned by the public API.
- Status changes are recorded in `event_audit_log`.

## Cloudflare Pages setup

1. Connect this repository to Cloudflare Pages and deploy the `main` branch.
2. Create a Cloudflare D1 database for this project.
3. In Pages project **Settings → Functions → D1 database bindings**, bind the database to the variable name `DB`.
4. Apply `migrations/0001_initial_schema.sql` to that D1 database using Wrangler or the Cloudflare dashboard.
5. Add a Pages secret named `ADMIN_TOKEN`. Use a long random value of at least 32 characters. Never commit this value to Git.
6. Redeploy after configuring the binding and secret.

## API

### Public event list

`GET /api/events`

Optional query parameters:
- `state=CA` — two-letter state code.
- `city=Los%20Angeles` — exact city match, case-insensitive.
- `limit=50` — maximum 100.

Only future events in `verified` or `updated` status are returned.

### Public event submissions\n\n\`POST /api/submissions\` accepts future event suggestions only after successful Cloudflare Turnstile verification. It stores suggestions in the moderation queue; it does not publish them. Configure the Turnstile site key in the browser form and `TURNSTILE_SECRET` as a Pages secret before opening submissions. The form is intentionally closed until both are configured.\n\n### Admin dashboard\n\nOpen `/admin/` on the deployed site. The dashboard uses the `ADMIN_TOKEN` secret and keeps the entered token in page memory only. It supports reviewing pending event records, reviewing community submissions, and adding new pending records. Protect the route further with Cloudflare Access before public launch.\n\n### Create a pending event

`POST /api/admin/events`

Header: `Authorization: Bearer <ADMIN_TOKEN>`

Example JSON:

```json
{
  "title": "Public event title",
  "summary": "A factual description based on the public organizer source.",
  "city": "Example City",
  "state_code": "CA",
  "starts_at": "2027-01-15T10:00:00-08:00",
  "ends_at": "2027-01-15T12:00:00-08:00",
  "timezone": "America/Los_Angeles",
  "venue_name": "Public venue",
  "public_address": "Public venue address",
  "organizer_name": "Organizer name",
  "source_url": "https://example.org/public-event-page",
  "source_label": "Organizer event page"
}
```

New records are always saved as `pending`. They are not public until reviewed.

### Change event status

`PATCH /api/admin/events`

Header: `Authorization: Bearer <ADMIN_TOKEN>`

Example verification request:

```json
{
  "id": "EVENT_RECORD_ID",
  "status": "verified",
  "confirmed_source": true,
  "note": "Checked the organizer's public listing and reconfirmed date, time and venue."
}
```

Allowed review statuses: `verified`, `updated`, `cancelled`, `completed`, `rejected`.

Publishing requires an explicit source-confirmation flag and a valid HTTPS source URL. The API refuses to publish an event whose start time is in the past.

## Editorial and data rules

- Do not invent events, dates, locations, attendance figures or organizer details.
- Record a public source for every event.
- Verify event date, time, city and public venue before publishing.
- Re-check event status before its scheduled date and record meaningful changes.
- Publish only public venue information. Never collect or expose private gathering locations.
- Keep cancelled, completed and rejected records out of the upcoming public feed.
- Do not imply affiliation with or endorsement by the No Kings organization.
- Before launch, add rate limiting, a stronger admin access layer (such as Cloudflare Access), privacy/terms/editorial pages and automated tests.

## Attribution

The current homepage design and application code are original project work. Any third-party datasets or map geometry added later must have their source and license reviewed and documented before use.
