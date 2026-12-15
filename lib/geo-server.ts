import {database} from "@/db/raw";

export type Point={lat:number,lng:number};
/** Uma pesquisa de coordenadas com cache: `key` identifica-a na tabela geo_cache, `run` faz a pesquisa. */
export type GeoTask={key:string,run:()=>Promise<Point|null>};
const UA="UmbralHub/1.0 (livro de informacoes; distancias)";
const RETRY_MISS_MS=30*24*3600*1000;
const norm=(q:string)=>q.normalize("NFC").toLowerCase().replace(/\s+/g," ").trim().slice(0,300);
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));

/** Coordenadas escritas no próprio link do Google Maps (!3d…!4d… · @lat,lng · ?q=lat,lng), quando existem. */
export function coordsFromMapsUrl(url:string):Point|null{
 const m=url.match(/!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/)||url.match(/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/)||url.match(/[?&](?:q|query|ll|destination)=(-?\d{1,3}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i);
 if(!m)return null;const lat=Number(m[1]),lng=Number(m[2]);
 return Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
}

/** Distância em linha reta, em metros. */
export function distanceM(a:Point,b:Point){
 const R=6371000,rad=(d:number)=>d*Math.PI/180,dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
 const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
 return 2*R*Math.asin(Math.sqrt(h));
}

/**
 * Pesquisa no OpenStreetMap (Nominatim). Com `near`, só procura estabelecimentos/locais (não ruas) num raio de ~30 km
 * e escolhe o resultado mais próximo do alojamento (numa cadeia, a loja mais perto).
 */
async function nominatim(q:string,near?:Point):Promise<Point|null>{
 const params:Record<string,string>={q,format:"jsonv2",limit:near?"20":"1",countrycodes:"pt"};
 if(near)Object.assign(params,{viewbox:[near.lng-0.35,near.lat+0.28,near.lng+0.35,near.lat-0.28].map(n=>n.toFixed(4)).join(","),bounded:"1",layer:"poi,natural,manmade"});
 const r=await fetch("https://nominatim.openstreetmap.org/search?"+new URLSearchParams(params),{headers:{"User-Agent":UA,"Accept-Language":"pt"},signal:AbortSignal.timeout(4000)});
 if(!r.ok)throw Error("Nominatim "+r.status);
 const d=(await r.json() as {lat:string,lon:string}[]).map(x=>({lat:Number(x.lat),lng:Number(x.lon)}));
 if(!near)return d[0]||null;
 return d.sort((a,b)=>distanceM(near,a)-distanceM(near,b))[0]||null;
}

export const addressTask=(q:string):GeoTask=>({key:norm(q),run:()=>nominatim(q)});

/** Um local pelo nome perto do alojamento; se falhar, tenta sem "Restaurante" à frente (o OSM costuma ter só "Bailote"). */
export function placeTask(name:string,address:string,near:Point):GeoTask{
 const q=[name,address].filter(Boolean).join(", "),short=name.replace(/^restaurante\s+/i,"").trim();
 return {key:`${norm(q)} @${near.lat.toFixed(2)},${near.lng.toFixed(2)}`,run:async()=>{
  const p=await nominatim(q,near);if(p||short===name||!short)return p;
  await wait(1100);return nominatim([short,address].filter(Boolean).join(", "),near);
 }};
}

const GOOGLE_HOST=/^(?:maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.)?google\.[a-z.]{2,6})$/i;
/** Links curtos do Google Maps (maps.app.goo.gl/…) não trazem coordenadas: segue os redirecionamentos (só para a Google) e lê-as do endereço final. */
export function mapsLinkTask(url:string):GeoTask|null{
 let u:URL;try{u=new URL(url)}catch{return null}
 if(u.protocol!=="https:"||!GOOGLE_HOST.test(u.hostname))return null;
 return {key:"url:"+url.trim().slice(0,290),run:async()=>{
  let next=url;
  for(let i=0;i<5;i++){
   const r=await fetch(next,{redirect:"manual",headers:{"User-Agent":UA},signal:AbortSignal.timeout(4000)});
   const loc=r.headers.get("location");if(!loc)return coordsFromMapsUrl(next);
   const n=new URL(loc,next);if(n.protocol!=="https:"||!GOOGLE_HOST.test(n.hostname))return null;
   next=n.toString();const p=coordsFromMapsUrl(next);if(p)return p;
  }
  return null;
 }};
}

/**
 * Resolve várias pesquisas: primeiro a cache; das que faltam faz no máximo `budget` pesquisas novas
 * (o OpenStreetMap pede no máximo 1 pedido por segundo) e guarda o resultado, mesmo quando não encontra.
 * Devolve o ponto, null (não encontrado) ou undefined (ainda não pesquisado), e quantas pesquisas fez.
 */
export async function resolvePoints(tasks:GeoTask[],budget=1,gapMs=0){
 const points=new Map<string,Point|null|undefined>();let spent=0;
 const uniq=[...new Map(tasks.map(t=>[t.key,t])).values()];if(!uniq.length)return {points,spent};
 const db=database();
 const {results}=await db.prepare(`SELECT query,lat,lng,updated_at FROM geo_cache WHERE query IN (${uniq.map(()=>"?").join(",")})`).bind(...uniq.map(t=>t.key)).all<{query:string,lat:number|null,lng:number|null,updated_at:string}>();
 const now=Date.now();
 for(const r of results){
  if(r.lat!=null&&r.lng!=null)points.set(r.query,{lat:Number(r.lat),lng:Number(r.lng)});
  else if(now-Date.parse(r.updated_at)<RETRY_MISS_MS)points.set(r.query,null);
 }
 for(const t of uniq){
  if(points.has(t.key))continue;
  if(spent>=budget){points.set(t.key,undefined);continue}
  if(spent&&gapMs)await wait(gapMs);
  spent++;
  try{
   const p=await t.run();
   await db.prepare("INSERT INTO geo_cache (query,lat,lng,updated_at) VALUES (?,?,?,?) ON CONFLICT (query) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,updated_at=excluded.updated_at").bind(t.key,p?.lat??null,p?.lng??null,new Date().toISOString()).run();
   points.set(t.key,p);
  }catch(e){console.error("Geocode",e);points.set(t.key,undefined);budget=spent}
 }
 return {points,spent};
}
