const SOURCE="https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2025/State_County/MapServer/9/query";
const STATES={AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming"};
const NAME_TO_CODE=Object.fromEntries(Object.entries(STATES).map(([code,name])=>[name.toLowerCase(),code]));
const FIPS_TO_CODE={"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};
function stateCode(properties={}) {
  const abbreviation=String(properties.STUSPS||properties.STUSAB||properties.STATE_ABBR||"").trim().toUpperCase();
  if(STATES[abbreviation])return abbreviation;
  const fips=String(properties.STATE||properties.STATE_FIPS||properties.STATEFP||properties.GEOID||"").trim().padStart(2,"0");
  if(FIPS_TO_CODE[fips])return FIPS_TO_CODE[fips];
  const name=String(properties.BASENAME||properties.STATE_NAME||properties.NAME||properties.name||"").trim().toLowerCase();
  return NAME_TO_CODE[name]||"";
}
function response(data,status=200,cache="public, max-age=86400, s-maxage=86400") {
  return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/geo+json; charset=utf-8","cache-control":cache,"x-content-type-options":"nosniff"}});
}
export async function onRequestGet() {
  const url=new URL(SOURCE);
  url.search=new URLSearchParams({where:"1=1",outFields:"STATE,BASENAME,NAME,GEOID",returnGeometry:"true",outSR:"4326",f:"geojson"}).toString();
  try {
    const upstream=await fetch(url.toString(),{headers:{"accept":"application/geo+json, application/json"},cf:{cacheTtl:86400,cacheEverything:true}});
    if(!upstream.ok)return response({error:"The Census map service returned HTTP "+upstream.status+"."},502,"no-store");
    const raw=await upstream.json();
    if(raw.error)return response({error:"The Census map service returned a boundary error."},502,"no-store");
    if(!Array.isArray(raw.features))return response({error:"The Census map service did not return GeoJSON features."},502,"no-store");
    const byCode=new Map();
    for(const feature of raw.features){
      if(!feature||!feature.geometry||!feature.properties)continue;
      const code=stateCode(feature.properties);
      if(STATES[code]&&!byCode.has(code)){
        byCode.set(code,{...feature,properties:{...feature.properties,STATE_ABBR:code,STATE_NAME:STATES[code]}});
      }
    }
    const features=Object.keys(STATES).map(code=>byCode.get(code)).filter(Boolean);
    if(features.length!==50)return response({error:"The Census map service returned "+features.length+" of the 50 required state boundaries."},502,"no-store");
    return response({type:"FeatureCollection",features,source:"U.S. Census Bureau, Generalized ACS 2025 TIGERweb state boundaries."});
  } catch {
    return response({error:"The Census map service could not be reached. Please retry shortly."},502,"no-store");
  }
}
