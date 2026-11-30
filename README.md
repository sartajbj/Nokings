# No Kings Protest Map

An independent directory for publicly announced event information. This project is not the official No Kings organization and does not organize events.

## Current foundation

- Static, mobile-first homepage in `index.html` with a real 50-state geographic map and city/state/ZIP search.
- The map uses pinned MapLibre GL JS 5.6.1 and the OpenFreeMap Liberty style, with same-origin U.S. state GeoJSON, clustered event markers, and a state-selector fallback when WebGL or map tiles are unavailable.
- Cloudflare Pages Functions API in `functions/api/`.
- D1 schema migrations in `migrations/0001_initial_schema.sql` and `migrations/0002_map_coordinates_and_seed_event.sql` (map coordinates plus the source-checked Dec. 5, 2026 Surprise listing).
- Event records are private by default (`pending`) and only `verified` or `updated` future records are returned by the public API.
- Status changes are recorded in `event_audit_log`.

## Cloudflare Pages setup

1. Connect this repository to Cloudflare Pages and deploy the `main` branch.
2. Create a Cloudflare D1 database for this project.
3. In Pages project **Settings → Functions → D1 database bindings**, bind the database to the variable name `DB`.
4. Apply migrations in order: `0001_initial_schema.sql`, then `0002_map_coordinates_and_seed_event.sql`, using Wrangler or the Cloudflare dashboard. Do not skip or re-run the `ALTER TABLE` migration.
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

### Public event submissions

`POST /api/submissions` accepts future event suggestions only after successful Cloudflare Turnstile verification. It stores suggestions in the moderation queue; it does not publish them. The homepage reads the public site key from `GET /api/submission-config`; set `TURNSTILE_SITE_KEY` as a Pages environment variable and `TURNSTILE_SECRET` as a Pages secret. The API verifies the token with Cloudflare and checks the expected `event_submission` action and request hostname. The form remains disabled until the site key is present; submissions remain pending until an editor independently verifies them.

### Admin dashboard

Open `/admin/` on the deployed site. The dashboard uses the `ADMIN_TOKEN` secret and keeps the entered token in page memory only. It supports reviewing pending event records, reviewing community submissions, and adding new pending records. Protect the route further with Cloudflare Access before public launch.

### Create a pending event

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
  "source_label": "Organizer event page",
  "latitude": 34.0522,
  "longitude": -118.2437,
  "location_precision": "city"
}
```

New records are always saved as `pending`. They are not public until reviewed. Optional map coordinates must be supplied as a valid latitude/longitude pair. Set `location_precision` to `city`, `venue`, or `exact`; city-level markers must never imply an exact meeting point.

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
- Map markers are shown only for records with coordinates. Clearly label city-level coordinates as approximate; never infer or expose RSVP-only/private meeting locations.
- Re-check event status before its scheduled date and record meaningful changes.
- Publish only public venue information. Never collect or expose private gathering locations.
- Keep cancelled, completed and rejected records out of the upcoming public feed.
- Do not imply affiliation with or endorsement by the No Kings organization.
- Before launch, add rate limiting and a stronger admin access layer (such as Cloudflare Access), and review privacy/terms/contact/retention details against the deployed service.

## Map data and attribution

The homepage map uses MapLibre GL JS 5.6.1 with the OpenFreeMap Liberty style. The style URL is kept in one constant in `index.html`; it requires no API key. State boundaries come from the same-origin `/api/map-states` endpoint. Verified future events with valid saved coordinates are rendered as navy pins and clustered at lower zoom levels; records without coordinates remain in the event list and are never assigned invented locations. The map starts on the contiguous United States and includes reset, Alaska and Hawaii shortcuts. Attribution names OpenFreeMap, OpenMapTiles and OpenStreetMap contributors. If WebGL, the style or tiles are blocked, the map area shows a clear fallback and the state selector and verified event list remain available.

## Additional public pages

- `/state/CA/` — server-rendered state directory (replace CA with a valid state code).
- `/event/{slug}/` — server-rendered event detail page; only reviewed event statuses are exposed.
- `/archive/` — completed and cancelled event archive.
- `/guide/what-is-no-kings-protest/` — neutral, sourced explainer.
- `/resources/` — practical visitor checklist and a client-side blank sign-printing template.
- `/sitemap.xml` — generated from core pages and eligible event/state records.

## Launch checklist

- Verify Cloudflare Pages deployment and custom-domain routing.
- Bind D1 as `DB` and apply the migration.
- Set `ADMIN_TOKEN` as a Pages secret (32+ random characters).
- Configure Cloudflare Access in front of `/admin/*` and rate limits for public APIs.
- Configure Turnstile site and secret keys before enabling public submissions.
- Review privacy, terms, contact/correction process and retention details against actual services before launch.
- Confirm upstream boundary API and ZIP lookup service availability; test the map, ZIP search, state pages, event pages and sitemap on mobile and desktop.
- Run `npm run validate` locally before pushing; it checks the public API JavaScript syntax and runs the Node regression tests. API regression tests also run through GitHub Actions on pushes and pull requests (`npm test`). Review the Actions result after each change and monitor Cloudflare error logs before opening submissions.
