const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function authorized(request, env) {
  const expected = env.ADMIN_TOKEN;
  const supplied = request.headers.get("authorization") || "";
  if (!expected || expected.length < 32) return false;
  return safeEqual(supplied, `Bearer ${expected}`);
}

async function readBody(request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error("Request body is too large.");
  return JSON.parse(text);
}

function validSource(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch { return false; }
}

function slugify(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 75);
}

export async function onRequestPost({ request, env }) {
  if (!authorized(request, env)) return reply({ error: "Unauthorized." }, 401);
  if (!env.DB) return reply({ error: "Database is not configured." }, 503);

  let body;
  try { body = await readBody(request); }
  catch { return reply({ error: "Send valid JSON under 20 KB." }, 400); }

  const title = String(body.title || "").trim();
  const summary = String(body.summary || "").trim();
  const city = String(body.city || "").trim();
  const state = String(body.state_code || "").trim().toUpperCase();
  const starts = String(body.starts_at || "").trim();
  const source = String(body.source_url || "").trim();
  const ends = body.ends_at ? String(body.ends_at).trim() : null;
  const latitude = body.latitude === undefined || body.latitude === null || body.latitude === "" ? null : Number(body.latitude);
  const longitude = body.longitude === undefined || body.longitude === null || body.longitude === "" ? null : Number(body.longitude);
  const locationPrecision = String(body.location_precision || (latitude !== null ? "venue" : "unspecified"));
  if ((latitude === null) !== (longitude === null) ||
      (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
       !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) ||
      !["exact","venue","city","unspecified"].includes(locationPrecision)) {
    return reply({ error: "Provide a valid latitude/longitude pair and location precision." }, 400);
  }

  if (title.length < 5 || title.length > 160) return reply({ error: "Title must be 5–160 characters." }, 400);
  if (summary.length < 20 || summary.length > 2000) return reply({ error: "Summary must be 20–2,000 characters." }, 400);
  if (!city || city.length > 100) return reply({ error: "A valid city is required." }, 400);
  if (!/^[A-Z]{2}$/.test(state)) return reply({ error: "A two-letter state code is required." }, 400);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(starts) || Number.isNaN(Date.parse(starts))) return reply({ error: "Provide a valid ISO date and time." }, 400);
  if (ends && (Number.isNaN(Date.parse(ends)) || Date.parse(ends) < Date.parse(starts))) return reply({ error: "End time must be after the start time." }, 400);
  if (!validSource(source)) return reply({ error: "A public HTTPS source URL is required." }, 400);

  const id = crypto.randomUUID();
  const base = slugify(`${title}-${city}-${starts.slice(0,10)}`) || id;
  const now = new Date().toISOString();
  const slug = `${base}-${id.slice(0,8)}`;

  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO events
        (id, slug, title, summary, city, state_code, venue_name, public_address,
         starts_at, ends_at, timezone, organizer_name, source_url, source_label,
         status, created_at, updated_at, latitude, longitude, location_precision)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`)
        .bind(id, slug, title, summary, city, state,
          body.venue_name ? String(body.venue_name).slice(0,160) : null,
          body.public_address ? String(body.public_address).slice(0,240) : null,
          starts, ends, body.timezone ? String(body.timezone).slice(0,80) : null,
          body.organizer_name ? String(body.organizer_name).slice(0,160) : null,
          source, body.source_label ? String(body.source_label).slice(0,160) : null, now, now, latitude, longitude, locationPrecision),
      env.DB.prepare(`INSERT INTO event_audit_log (id,event_id,action,new_status,note,actor,created_at)
        VALUES (?,?,'created','pending','Created for review','admin',?)`)
        .bind(crypto.randomUUID(), id, now)
    ]);
    return reply({ ok: true, id, slug, status: "pending", message: "Saved for review; not public until verified." }, 201);
  } catch {
    return reply({ error: "Could not save this event." }, 500);
  }
}

export async function onRequestPatch({ request, env }) {
  if (!authorized(request, env)) return reply({ error: "Unauthorized." }, 401);
  if (!env.DB) return reply({ error: "Database is not configured." }, 503);

  let body;
  try { body = await readBody(request); }
  catch { return reply({ error: "Send valid JSON under 20 KB." }, 400); }

  const id = String(body.id || "").trim();
  const status = String(body.status || "").trim();
  const note = String(body.note || "").trim().slice(0,1000);
  if (!id || !["verified","updated","cancelled","completed","rejected"].includes(status)) {
    return reply({ error: "Provide an event ID and an allowed review status." }, 400);
  }
  if (["verified","updated"].includes(status) && body.confirmed_source !== true) {
    return reply({ error: "Confirm that the public source and event details were checked." }, 400);
  }

  const now = new Date().toISOString();
  try {
    const current = await env.DB.prepare("SELECT id,status,source_url,starts_at FROM events WHERE id = ?").bind(id).first();
    if (!current) return reply({ error: "Event not found." }, 404);
    if (["verified","updated"].includes(status) && (!validSource(current.source_url) || Date.parse(current.starts_at) <= Date.now())) {
      return reply({ error: "Cannot publish an event with an invalid source or a past start time." }, 400);
    }

    await env.DB.batch([
      env.DB.prepare(`UPDATE events SET status = ?, updated_at = ?,
        verified_at = CASE WHEN ? IN ('verified','updated') THEN ? ELSE verified_at END,
        last_checked_at = CASE WHEN ? IN ('verified','updated') THEN ? ELSE last_checked_at END,
        published_at = CASE WHEN ? IN ('verified','updated') THEN COALESCE(published_at, ?) ELSE published_at END,
        archived_at = CASE WHEN ? IN ('completed','cancelled','rejected') THEN ? ELSE archived_at END
        WHERE id = ?`)
        .bind(status, now, status, now, status, now, status, now, status, now, id),
      env.DB.prepare(`INSERT INTO event_audit_log
        (id,event_id,action,previous_status,new_status,note,actor,created_at)
        VALUES (?,?,?,?,?,?, 'admin', ?)`)
        .bind(crypto.randomUUID(), id, "status_changed", current.status, status, note || null, now)
    ]);
    return reply({ ok: true, id, status, updated_at: now });
  } catch {
    return reply({ error: "Could not update event status." }, 500);
  }
}


export async function onRequestGet({ request, env }) {
  if (!authorized(request, env)) return reply({ error: "Unauthorized." }, 401);
  if (!env.DB) return reply({ error: "Database is not configured." }, 503);
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "pending";
  if (!["pending","verified","updated","cancelled","completed","rejected"].includes(status)) {
    return reply({ error: "Invalid status filter." }, 400);
  }
  try {
    const rows = await env.DB.prepare(`SELECT id,slug,title,summary,city,state_code,venue_name,
      public_address,starts_at,ends_at,timezone,organizer_name,source_url,source_label,
      status,created_at,updated_at,latitude,longitude,location_precision
      FROM events WHERE status = ? ORDER BY starts_at ASC LIMIT 100`).bind(status).all();
    return reply({ events: rows.results || [], count: (rows.results || []).length });
  } catch {
    return reply({ error: "Could not load the review queue." }, 500);
  }
}
