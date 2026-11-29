const SOURCE="https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/0/query";
const STATES={AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming"};
const NAME_TO_CODE=Object.fromEntries(Object.entries(STATES).map(([code,name])=>[name.toLowerCase(),code]));
const FIPS_TO_CODE={"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};
function stateCode(properties={}) {
  const direct=String(properties.STATE_ABBR||properties.STUSPS||properties.STUSAB||properties.STATE||properties.state_abbr||properties.postal||"").trim().toUpperCase();
  if(STATES[direct])return direct;
  const name=String(properties.STATE_NAME||properties.BASENAME||properties.NAME||properties.name||"").trim().toLowerCase();
  if(NAME_TO_CODE[name])return NAME_TO_CODE[name];
  const fips=String(properties.STATE_FIPS||properties.STATEFP||properties.STATE||properties.GEOID||properties.FIPS||"").trim().padStart(2,"0");
  return FIPS_TO_CODE[fips]||"";
}
function response(data,status=200,cache="public, max-age=86400, s-maxage=86400") {
  return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/geo+json; charset=utf-8","cache-control":cache,"x-content-type-options":"nosniff"}});
}
export async function onRequestGet() {
  const url=new URL(SOURCE);
  url.search=new URLSearchParams({where:"1=1",outFields:"*",returnGeometry:"true",outSR:"4326",f:"geojson"}).toString();
  try {
    const upstream=await fetch(url.toString(),{headers:{"accept":"application/geo+json, application/json"},cf:{cacheTtl:86400,cacheEverything:true}});
    if(!upstream.ok)return response({error:"The map boundary provider returned HTTP "+upstream.status+"."},502,"no-store");
    const raw=await upstream.json();
    if(raw.error)return response({error:"The map boundary provider reported an error."},502,"no-store");
    if(!Array.isArray(raw.features))return response({error:"The map boundary provider did not return GeoJSON features."},502,"no-store");
    const seen=new Set();
    const features=raw.features.flatMap(feature=>{
      if(!feature||!feature.geometry||!feature.properties)return [];
      const code=stateCode(feature.properties);
      if(!STATES[code]||seen.has(code))return [];
      seen.add(code);
      return [{...feature,properties:{...feature.properties,STATE_ABBR:code,STATE_NAME:STATES[code]}}];
    });
    if(features.length!==50)return response({error:"Expected 50 state boundaries but received "+features.length+". The map data source may have changed."},502,"no-store");
    return response({type:"FeatureCollection",features,source:"U.S. Census Bureau TIGERweb State_County, States layer (2026 vintage)"});
  } catch {
    return response({error:"Could not retrieve U.S. state boundaries. Please retry shortly."},502,"no-store");
  }
}
