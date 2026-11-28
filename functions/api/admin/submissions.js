const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
function reply(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: HEADERS }); }
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function authorized(request, env) {
  const expected = env.ADMIN_TOKEN || "";
  return expected.length >= 32 && safeEqual(request.headers.get("authorization") || "", `Bearer ${expected}`);
}
function slugify(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
}

export async function onRequestGet({ request, env }) {
  if (!authorized(request, env)) return reply({ error: "Unauthorized." }, 401);
  if (!env.DB) return reply({ error: "Database is not configured." }, 503);
  const url = new URL(request.url);
  const status = url.searchParams.get("status") || "pending";
  if (!["pending","reviewing","accepted","rejected"].includes(status)) return reply({ error: "Invalid status." }, 400);
  try {
    const rows = await env.DB.prepare(`SELECT id,title,city,state_code,starts_at,source_url,
      submitter_email,notes,moderation_status,created_at FROM event_submissions
      WHERE moderation_status = ? ORDER BY created_at ASC LIMIT 100`).bind(status).all();
    return reply({ submissions: rows.results || [], count: (rows.results || []).length });
  } catch { return reply({ error: "Could not load submissions." }, 500); }
}

export async function onRequestPatch({ request, env }) {
  if (!authorized(request, env)) return reply({ error: "Unauthorized." }, 401);
  if (!env.DB) return reply({ error: "Database is not configured." }, 503);
  let body;
  try { const raw = await request.text(); if (raw.length > 5000) throw new Error(); body = JSON.parse(raw); }
  catch { return reply({ error: "Send valid JSON." }, 400); }

  const id = String(body.id || "").trim();
  const action = String(body.action || "").trim();
  if (!id || !["accept","reject"].includes(action)) return reply({ error: "Provide a submission ID and accept or reject action." }, 400);

  try {
    const item = await env.DB.prepare("SELECT * FROM event_submissions WHERE id = ?").bind(id).first();
    if (!item) return reply({ error: "Submission not found." }, 404);
    if (item.moderation_status !== "pending" && item.moderation_status !== "reviewing") {
      return reply({ error: "This submission has already been reviewed." }, 409);
    }
    const now = new Date().toISOString();
    if (action === "reject") {
      await env.DB.prepare("UPDATE event_submissions SET moderation_status='rejected' WHERE id=?").bind(id).run();
      return reply({ ok: true, status: "rejected" });
    }

    const eventId = crypto.randomUUID();
    const slug = `${slugify(item.title + "-" + item.city + "-" + item.starts_at.slice(0,10))}-${eventId.slice(0,8)}`;
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO events
        (id,slug,title,summary,city,state_code,starts_at,source_url,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,'pending',?,?)`)
        .bind(eventId,slug,item.title,"Submitted event details awaiting independent verification.",item.city,item.state_code,item.starts_at,item.source_url,now,now),
      env.DB.prepare("UPDATE event_submissions SET moderation_status='accepted' WHERE id=?").bind(id),
      env.DB.prepare(`INSERT INTO event_audit_log
        (id,event_id,action,new_status,note,actor,created_at)
        VALUES (?,?,'submission_accepted','pending','Accepted from public submission; verification still required.','admin',?)`)
        .bind(crypto.randomUUID(),eventId,now)
    ]);
    return reply({ ok: true, status: "accepted", event_id: eventId, event_status: "pending" });
  } catch { return reply({ error: "Could not process this submission." }, 500); }
}
