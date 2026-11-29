const HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: HEADERS });
}

function validSource(value) {
  try { const u = new URL(value); return u.protocol === "https:" && u.hostname.includes("."); }
  catch { return false; }
}

async function verifyTurnstile(token, secret, ip, hostname) {
  if (!secret || !token) return false;
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  body.set("idempotency_key", crypto.randomUUID());
  if (ip) body.set("remoteip", ip);
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true &&
      result.action === "event_submission" &&
      result.hostname === hostname;
  } catch { return false; }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Submission service is not configured." }, 503);
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin) {
    try { if (new URL(origin).host !== host) return json({ error: "Invalid request origin." }, 403); }
    catch { return json({ error: "Invalid request origin." }, 403); }
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 10000) return json({ error: "Submission is too large." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Send valid JSON." }, 400); }

  // Honeypot field: bots should not receive a successful-looking submission.
  if (String(body.website || "").trim()) return json({ error: "Unable to accept this submission." }, 400);

  const title = String(body.title || "").trim();
  const city = String(body.city || "").trim();
  const state = String(body.state_code || "").trim().toUpperCase();
  const starts = String(body.starts_at || "").trim();
  const source = String(body.source_url || "").trim();
  const email = String(body.submitter_email || "").trim();
  const notes = String(body.notes || "").trim();

  if (title.length < 5 || title.length > 160) return json({ error: "Event title must be 5–160 characters." }, 400);
  if (city.length < 2 || city.length > 100) return json({ error: "Enter a valid city." }, 400);
  if (!/^[A-Z]{2}$/.test(state)) return json({ error: "Choose a valid state." }, 400);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(starts) || Number.isNaN(Date.parse(starts)) || Date.parse(starts) <= Date.now()) return json({ error: "Enter a future event date and time." }, 400);
  if (!validSource(source)) return json({ error: "A public HTTPS source URL is required." }, 400);
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return json({ error: "Enter a valid email address or leave it blank." }, 400);
  if (notes.length > 1500) return json({ error: "Notes must be under 1,500 characters." }, 400);

  const ok = await verifyTurnstile(String(body.turnstile_token || ""), env.TURNSTILE_SECRET, request.headers.get("CF-Connecting-IP"), new URL(request.url).hostname);
  if (!ok) return json({ error: "Please complete the anti-spam check and try again." }, 400);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(`INSERT INTO event_submissions
      (id,title,city,state_code,starts_at,source_url,submitter_email,notes,moderation_status,created_at)
      VALUES (?,?,?,?,?,?,?,?, 'pending', ?)`)
      .bind(id,title,city,state,starts,source,email || null,notes || null,now).run();
    return json({ ok: true, message: "Thank you. Your event has been submitted for review and is not public yet." }, 201);
  } catch {
    return json({ error: "We could not save the submission. Please try again later." }, 500);
  }
}
