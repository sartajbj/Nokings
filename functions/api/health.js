const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

// Safe deployment diagnostic: never returns secrets, SQL text or event data.
export async function onRequestGet({ env }) {
  if (!env.DB) {
    return json({
      ok: false,
      database: "not_bound",
      message: "Cloudflare Pages D1 binding named DB is missing."
    }, 503);
  }

  try {
    const [events, submissions] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS count FROM events").first(),
      env.DB.prepare("SELECT COUNT(*) AS count FROM event_submissions").first()
    ]);
    const columns = await env.DB.prepare("PRAGMA table_info(events)").all();
    const names = new Set((columns.results || []).map(column => column.name));
    const required = ["latitude", "longitude", "location_precision", "last_checked_at", "timezone"];
    const missing = required.filter(name => !names.has(name));

    if (missing.length) {
      return json({
        ok: false,
        database: "connected",
        schema: "migration_required",
        missingColumns: missing
      }, 503);
    }

    return json({
      ok: true,
      database: "connected",
      schema: "ready",
      eventsTable: "ready",
      submissionsTable: "ready",
      counts: {
        eventRecords: Number(events?.count || 0),
        submissionRecords: Number(submissions?.count || 0)
      }
    });
  } catch (error) {
    console.error("Health check database query failed:", error);
    return json({
      ok: false,
      database: "query_failed",
      message: "D1 is bound, but required tables or queries are unavailable. Check applied migrations."
    }, 503);
  }
}
