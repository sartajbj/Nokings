const HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"};
export async function onRequestGet({env}) {
  const sitekey=String(env.TURNSTILE_SITE_KEY||"").trim();
  return new Response(JSON.stringify({enabled:Boolean(sitekey),sitekey:sitekey||null}),{headers:HEADERS});
}
