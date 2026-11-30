const HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"};

export async function onRequestGet({env}) {
  const sitekey=String(env.TURNSTILE_SITE_KEY||"").trim();
  const secret=String(env.TURNSTILE_SECRET||"").trim();
  // Keep the public form closed unless both halves of Turnstile are configured.
  // Only the public site key is ever returned to the browser.
  const enabled=Boolean(sitekey&&secret);
  return new Response(JSON.stringify({enabled,sitekey:enabled?sitekey:null}),{headers:HEADERS});
}
