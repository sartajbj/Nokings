export async function onRequestGet({env}) {
  const base="https://nokingsprotestmap.com";
  const urls=["/","/about/","/editorial-policy/","/privacy/","/terms/","/guide/what-is-no-kings-protest/","/resources/","/archive/"];
  if(env.DB){
    try{
      const [events,states]=await Promise.all([
        env.DB.prepare("SELECT slug,updated_at FROM events WHERE status IN ('verified','updated','completed','cancelled') ORDER BY updated_at DESC LIMIT 5000").all(),
        env.DB.prepare("SELECT DISTINCT state_code FROM events WHERE status IN ('verified','updated') AND julianday(starts_at)>=julianday('now')").all()
      ]);
      for(const row of states.results||[])urls.push("/state/"+encodeURIComponent(row.state_code)+"/");
      for(const row of events.results||[])urls.push("/event/"+encodeURIComponent(row.slug)+"/");
    }catch{}
  }
  const unique=[...new Set(urls)];
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+unique.map(path=>'<url><loc>'+base+path+'</loc></url>').join("")+'</urlset>';
  return new Response(xml,{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public, max-age=300","x-content-type-options":"nosniff"}});
}