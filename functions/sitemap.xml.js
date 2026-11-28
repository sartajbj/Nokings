const xmlEscape=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[ch]));
export async function onRequestGet({env}) {
  const base="https://nokingsprotestmap.com";
  const fixed=["/","/about/","/editorial-policy/","/privacy/","/terms/","/guide/what-is-no-kings-protest/","/resources/","/archive/"];
  const entries=new Map(fixed.map(path=>[path,null]));
  if(env.DB){
    try{
      const [events,states]=await Promise.all([
        env.DB.prepare("SELECT slug,updated_at FROM events WHERE status IN ('verified','updated','completed','cancelled') ORDER BY updated_at DESC LIMIT 5000").all(),
        env.DB.prepare("SELECT state_code,MAX(updated_at) AS lastmod FROM events WHERE status IN ('verified','updated') AND julianday(starts_at)>=julianday('now') GROUP BY state_code").all()
      ]);
      for(const row of states.results||[])entries.set("/state/"+encodeURIComponent(row.state_code)+"/",row.lastmod||null);
      for(const row of events.results||[])entries.set("/event/"+encodeURIComponent(row.slug)+"/",row.updated_at||null);
    }catch{
      // Keep core pages available in the sitemap if D1 is temporarily unavailable.
    }
  }
  const safeLastmod=value=>{
    if(!value)return "";
    const date=new Date(value);
    return Number.isNaN(date.getTime())?"":'<lastmod>'+date.toISOString().slice(0,10)+'</lastmod>';
  };
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
    [...entries].map(([path,lastmod])=>'<url><loc>'+xmlEscape(base+path)+'</loc>'+safeLastmod(lastmod)+'</url>').join("")+
    '</urlset>';
  return new Response(xml,{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public, max-age=300","x-content-type-options":"nosniff"}});
}