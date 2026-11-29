const SOURCE="https://services1.arcgis.com/PMShNXB1carltgVf/ArcGIS/rest/services/USA_States/FeatureServer/0/query";
export async function onRequestGet() {
  const url=new URL(SOURCE);
  url.search=new URLSearchParams({
    where:"1=1",
    outFields:"STATE_ABBR,STATE_NAME",
    returnGeometry:"true",
    outSR:"4326",
    f:"geojson"
  }).toString();
  try {
    const upstream=await fetch(url.toString(),{
      headers:{"accept":"application/geo+json, application/json"},
      cf:{cacheTtl:86400,cacheEverything:true}
    });
    if(!upstream.ok) return new Response(JSON.stringify({error:"Map boundary source unavailable."}),{
      status:502,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}
    });
    const geo=await upstream.json();
    if(!Array.isArray(geo.features)||geo.features.length<50) {
      return new Response(JSON.stringify({error:"Map boundary source returned incomplete geometry."}),{
        status:502,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}
      });
    }
    return new Response(JSON.stringify(geo),{
      headers:{
        "content-type":"application/geo+json; charset=utf-8",
        "cache-control":"public, max-age=86400, s-maxage=86400",
        "x-content-type-options":"nosniff"
      }
    });
  } catch {
    return new Response(JSON.stringify({error:"Could not load U.S. map boundaries."}),{
      status:502,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}
    });
  }
}