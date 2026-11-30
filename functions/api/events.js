const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=60, s-maxage=120",
  "x-content-type-options": "nosniff"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Event service is not configured." }, 503);

  const url = new URL(request.url);
  const state = (url.searchParams.get("state") || "").trim().toUpperCase();
  const city = (url.searchParams.get("city") || "").trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 100);

  if (state && !/^[A-Z]{2}$/.test(state)) {
    return json({ error: "Use a valid two-letter state code." }, 400);
  }

  let query = `SELECT id, slug, title, summary, city, state_code, venue_name,
    public_address, starts_at, ends_at, timezone, organizer_name,
    source_url, source_label, status, verified_at, last_checked_at, latitude, longitude, location_precision,
    published_at, updated_at
    FROM events
    WHERE status IN ('verified','updated') AND julianday(starts_at) >= julianday('now')`;
  const values = [];

  if (state) {
    query += " AND state_code = ?";
    values.push(state);
  }
  if (city) {
    query += " AND lower(city) = lower(?)";
    values.push(city.slice(0, 100));
  }
  query += " ORDER BY starts_at ASC LIMIT ?";
  values.push(limit);

  try {
    let result;
    try {
      result = await env.DB.prepare(query).bind(...values).all();
    } catch (schemaError) {
      // Keep event search available while the coordinate migration is being applied.
      const legacyQuery = query.replace(", latitude, longitude, location_precision", "");
      result = await env.DB.prepare(legacyQuery).bind(...values).all();
    }
    return json({
      events: result.results || [],
      count: (result.results || []).length,
      filters: { state: state || null, city: city || null },
      note: "Only published event records with verified or updated status are returned."
    });
  } catch (error) {
    console.error("Public events query failed:", error);
    return json({ error: "Could not load event listings. The database schema or D1 binding may need attention." }, 500);
  }
}
