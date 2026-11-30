import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet as publicEventsGet } from "../functions/api/events.js";
import { onRequestPatch as adminEventsPatch } from "../functions/api/admin/events.js";
import { onRequestPost as publicSubmissionPost } from "../functions/api/submissions.js";
import { onRequestGet as sitemapGet } from "../functions/sitemap.xml.js";
import { onRequestGet as mapStatesGet } from "../functions/api/map-states.js";

const token="test-admin-token-that-is-at-least-32-characters-long";
const jsonRequest=(url,body,headers={})=>new Request(url,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});
const auth={"authorization":`Bearer ${token}`};

test("public event API rejects malformed state filters",async()=>{
  const response=await publicEventsGet({request:new Request("https://example.test/api/events?state=California"),env:{DB:{}}});
  assert.equal(response.status,400);
});

test("public event API returns only rows from its verified future-event query",async()=>{
  let sql="";
  const DB={prepare(query){sql=query;return{bind(){return{all:async()=>({results:[{id:"e1",status:"verified"}]})}}}}};
  const response=await publicEventsGet({request:new Request("https://example.test/api/events?state=CA"),env:{DB}});
  const body=await response.json();
  assert.equal(response.status,200);
  assert.match(sql,/status IN \('verified','updated'\)/);
  assert.match(sql,/julianday\(starts_at\) >= julianday\('now'\)/);
  assert.match(sql,/latitude, longitude, location_precision/);
  assert.equal(body.events.length,1);
});

test("admin cannot publish an event whose start time has passed",async()=>{
  const DB={prepare(query){return{bind(){return{first:async()=>({id:"e1",status:"pending",source_url:"https://organizer.example/event",starts_at:"2020-01-01T10:00:00Z"})}}}}};
  const response=await adminEventsPatch({request:jsonRequest("https://example.test/api/admin/events",{id:"e1",status:"verified",confirmed_source:true},{...auth}),env:{DB,ADMIN_TOKEN:token}});
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/past start time/);
});

test("admin publication requires explicit source confirmation",async()=>{
  const response=await adminEventsPatch({request:jsonRequest("https://example.test/api/admin/events",{id:"e1",status:"verified"},{...auth}),env:{DB:{},ADMIN_TOKEN:token}});
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/Confirm/);
});

test("public submission rejects malformed ISO dates before Turnstile",async()=>{
  const response=await publicSubmissionPost({request:jsonRequest("https://example.test/api/submissions",{title:"Community public event",city:"Example City",state_code:"CA",starts_at:"not-a-date",source_url:"https://organizer.example/event"}),env:{DB:{},TURNSTILE_SECRET:"test"}});
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/future event date/);
});

test("public submission rejects malformed email addresses",async()=>{
  const response=await publicSubmissionPost({request:jsonRequest("https://example.test/api/submissions",{title:"Community public event",city:"Example City",state_code:"CA",starts_at:"2099-01-15T10:00:00Z",source_url:"https://organizer.example/event",submitter_email:"bad@"}),env:{DB:{},TURNSTILE_SECRET:"test"}});
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/valid email address/);
});

test("sitemap safely escapes event slugs and ignores invalid last-modified dates",async()=>{
  const DB={prepare(query){return{all:async()=>query.includes("SELECT slug")?{results:[{slug:"event-a&b",updated_at:"not-a-date"}]}:{results:[{state_code:"CA",lastmod:"not-a-date"}]}}}};
  const response=await sitemapGet({env:{DB}});
  const xml=await response.text();
  assert.equal(response.status,200);
  assert.match(xml,/event-a%26b/);
  assert.match(xml,/\/state\/CA\//);
  assert.doesNotMatch(xml,/Invalid Date/);
  assert.match(xml,/\/guide\/what-is-no-kings-protest\//);
});

test("map boundary API returns exactly 50 normalized state features",async()=>{
  const originalFetch=globalThis.fetch;
  const stateNames={AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming"};
  globalThis.fetch=async()=>new Response(JSON.stringify({features:Object.entries(stateNames).map(([code,name])=>({type:"Feature",properties:{STATE:String(({AL:"01",AK:"02",AZ:"04",AR:"05",CA:"06",CO:"08",CT:"09",DE:"10",FL:"12",GA:"13",HI:"15",ID:"16",IL:"17",IN:"18",IA:"19",KS:"20",KY:"21",LA:"22",ME:"23",MD:"24",MA:"25",MI:"26",MN:"27",MS:"28",MO:"29",MT:"30",NE:"31",NV:"32",NH:"33",NJ:"34",NM:"35",NY:"36",NC:"37",ND:"38",OH:"39",OK:"40",OR:"41",PA:"42",RI:"44",SC:"45",SD:"46",TN:"47",TX:"48",UT:"49",VT:"50",VA:"51",WA:"53",WV:"54",WI:"55",WY:"56"})[code]),BASENAME:name},geometry:{type:"Polygon",coordinates:[[[-100,30],[-99,30],[-99,31],[-100,31],[-100,30]]]}}))}),{status:200,headers:{"content-type":"application/geo+json"}});
  try{
    const response=await mapStatesGet();
    const body=await response.json();
    assert.equal(response.status,200);
    assert.equal(body.features.length,50);
    assert.equal(new Set(body.features.map(feature=>feature.properties.STATE_ABBR)).size,50);
  }finally{globalThis.fetch=originalFetch;}
});

test("map boundary API fails closed when fewer than 50 states are returned",async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({features:[]}),{status:200});
  try{
    const response=await mapStatesGet();
    assert.equal(response.status,502);
    assert.match((await response.json()).error,/returned 0 of the 50 required/);
  }finally{globalThis.fetch=originalFetch;}
});

test("submission config stays closed unless both Turnstile keys exist",async()=>{
  const {onRequestGet}=await import("../functions/api/submission-config.js");
  const missingSecret=await onRequestGet({env:{TURNSTILE_SITE_KEY:"public-site-key"}});
  const closed=await missingSecret.json();
  assert.equal(closed.enabled,false);
  assert.equal(closed.sitekey,null);

  const response=await onRequestGet({env:{TURNSTILE_SITE_KEY:"public-site-key",TURNSTILE_SECRET:"private-secret"}});
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.enabled,true);
  assert.equal(body.sitekey,"public-site-key");
  assert.equal(JSON.stringify(body).includes("private-secret"),false);
});
test("submission rejects a Turnstile token with the wrong action or hostname",async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({success:true,action:"login",hostname:"wrong.example"}),{status:200});
  const DB={prepare(){return{bind(){return{run:async()=>({success:true})}}}}};
  try{
    const response=await publicSubmissionPost({request:jsonRequest("https://nokingsprotestmap.com/api/submissions",{title:"Community public event",city:"Example City",state_code:"CA",starts_at:"2099-01-15T10:00:00Z",source_url:"https://organizer.example/event",turnstile_token:"token"}),env:{DB,TURNSTILE_SECRET:"secret"}});
    assert.equal(response.status,400);
    assert.match((await response.json()).error,/anti-spam check/);
  }finally{globalThis.fetch=originalFetch;}
});
