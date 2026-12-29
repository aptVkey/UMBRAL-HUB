import {refreshSite} from "./site-refresh";
import {database} from "@/db/raw";
import {propertySchema,propertySlug,type Property} from "./property";
import {siteContentSchema,regionOf,HIGHLIGHTS,type SiteContent,type SiteRegionKey} from "./site";

/** Conteúdo geral do site (uma só linha). Sem registo, devolve os valores vazios. */
export async function loadSiteContent():Promise<SiteContent>{
 const row=await database().prepare("SELECT payload,version FROM site_content WHERE id='main'").first<{payload:string,version:number}>();
 if(!row)return siteContentSchema.parse({});
 const parsed=siteContentSchema.safeParse({...JSON.parse(row.payload),version:row.version});
 return parsed.success?parsed.data:{...siteContentSchema.parse({}),version:row.version};
}
export type SaveResult={ok:true,content:SiteContent}|{ok:false,status:number,error:string};
/** Grava com verificação de versão (duas janelas abertas não se sobrepõem em silêncio). */
export async function saveSiteContent(input:unknown,who:string):Promise<SaveResult>{
 const parsed=siteContentSchema.safeParse(input);
 if(!parsed.success)return {ok:false,status:400,error:parsed.error.issues[0]?.message||"Dados inválidos."};
 const c=parsed.data,db=database(),now=new Date().toISOString(),{version,...payload}=c;
 const res=version===0
  ?await db.prepare("INSERT INTO site_content (id,payload,version,updated_at,updated_by) VALUES ('main',?,1,?,?) ON CONFLICT (id) DO NOTHING").bind(JSON.stringify(payload),now,who).run()
  :await db.prepare("UPDATE site_content SET payload=?,version=version+1,updated_at=?,updated_by=? WHERE id='main' AND version=?").bind(JSON.stringify(payload),now,who,version).run();
 if(!res.meta.changes)return {ok:false,status:409,error:"O conteúdo do site foi alterado noutra janela. Copia as tuas alterações e recarrega a página."};
 refreshSite();
 return {ok:true,content:{...c,version:version+1}};
}

export type SitePhoto={id:string,roomId:string};
export type SiteProperty={p:Property,slug:string,region:SiteRegionKey|null,photos:string[],roomPhotos:Record<string,string[]>,cover:string|null,checkin:string,checkinEnd:string,checkout:string};
type PhotoRow={id:string,property_id:string,room_id:string};
/** Alojamentos publicados no site (e ativos no hub), com as fotos pela ordem das tipologias. */
export async function loadSiteProperties():Promise<SiteProperty[]>{
 const db=database();
 const [props,photos]=await db.batch([
  db.prepare("SELECT payload,version FROM properties WHERE (payload::jsonb->'site'->>'published')='true' AND coalesce(payload::jsonb->>'status','')<>'Inativo'"),
  db.prepare("SELECT f.id,f.property_id,f.room_id FROM property_room_photos f JOIN properties p ON p.id=f.property_id WHERE (p.payload::jsonb->'site'->>'published')='true' ORDER BY f.property_id,f.position,f.uploaded_at,f.id")]);
 const byProperty=new Map<string,PhotoRow[]>();
 for(const r of photos.results as PhotoRow[]){const l=byProperty.get(r.property_id)||[];l.push(r);byProperty.set(r.property_id,l)}
 const seen=new Set<string>(),out:SiteProperty[]=[];
 for(const row of props.results as {payload:string,version:number}[]){
  const parsed=propertySchema.safeParse({...JSON.parse(row.payload),version:row.version});if(!parsed.success)continue;
  const p=parsed.data,slug=p.site.slug||propertySlug(p.name);if(!slug||seen.has(slug))continue;seen.add(slug);
  const roomOrder=new Map(p.rooms.map((r,i)=>[r.id,i]));
  const list=(byProperty.get(p.id)||[]).slice().sort((a,b)=>(roomOrder.get(a.room_id)??999)-(roomOrder.get(b.room_id)??999)).map(r=>r.id);
  const roomPhotos:Record<string,string[]>={};for(const r of byProperty.get(p.id)||[])if(r.room_id)(roomPhotos[r.room_id]??=[]).push(r.id);
  const cover=p.site.coverPhotoId&&list.includes(p.site.coverPhotoId)?p.site.coverPhotoId:list[0]||null;
  const photosOrdered=cover?[cover,...list.filter(x=>x!==cover)]:list;
  const pol=p.policies||{};
  out.push({p,slug,region:regionOf(p.region),photos:photosOrdered,roomPhotos,cover,checkin:pol.checkin_alta||pol.checkin_baixa||"",checkinEnd:pol.checkinEnd_alta||pol.checkinEnd_baixa||"",checkout:pol.checkout_alta||pol.checkout_baixa||""});
 }
 return out.sort((a,b)=>Number(b.p.site.featured)-Number(a.p.site.featured)||a.p.name.localeCompare(b.p.name,"pt"));
}
/** Destaques efetivos: os escolhidos na ficha + os que resultam das comodidades ativas no hub. */
export function highlightsOf(p:Property):string[]{
 const on=new Set(p.amenities.filter(a=>a.enabled).map(a=>a.label.toLowerCase()));
 return HIGHLIGHTS.filter(h=>p.site.highlights.includes(h.key)||(h.hub&&on.has(h.hub.toLowerCase()))).map(h=>h.key);
}
export type SiteReview={author:string,body:string,property:string,slug:string,rating:number};
/** Avaliações de 5 estrelas, com texto, dos alojamentos publicados (a mais recente de cada um). */
export async function loadSiteReviews(props:SiteProperty[],limit=8):Promise<SiteReview[]>{
 if(!props.length)return [];
 const ids=props.map(x=>x.p.id);
 const {results}=await database().prepare("SELECT DISTINCT ON (property_id) property_id,author,body,rating FROM reviews WHERE rating=5 AND length(body) BETWEEN 70 AND 240 AND property_id IN (SELECT jsonb_array_elements_text(?::jsonb)) ORDER BY property_id,review_date DESC").bind(JSON.stringify(ids)).all<{property_id:string,author:string,body:string,rating:number}>();
 const byId=new Map(props.map(x=>[x.p.id,x]));
 return results.flatMap(r=>{const x=byId.get(r.property_id);return x?[{author:r.author.split(/\s+/)[0]||"",body:r.body.trim(),property:x.p.name.replace(/\s+by umbral$/i,""),slug:x.slug,rating:r.rating}]:[]}).slice(0,limit);
}
export async function siteStats(props:SiteProperty[]){
 const row=await database().prepare("SELECT count(*)::int AS n FROM reviews").first<{n:number}>();
 return {properties:props.length,units:props.reduce((n,x)=>n+x.p.rooms.reduce((m,r)=>m+(r.units||0),0),0),reviews:row?.n||0,cities:new Set(props.map(x=>x.p.city.trim().toLowerCase()).filter(Boolean)).size};
}

export type SiteRating={avg:number,count:number};
/** Média e número de avaliações guardadas no hub, por alojamento (a chave é o id da ficha). */
export async function loadSiteRatings():Promise<Map<string,SiteRating>>{
 const {results}=await database().prepare("SELECT property_id,avg(rating)::float8 AS avg,count(*)::int AS n FROM reviews WHERE rating>0 GROUP BY property_id").all<{property_id:string,avg:number,n:number}>();
 return new Map(results.map(r=>[r.property_id,{avg:Number(r.avg),count:Number(r.n)}]));
}
export type SiteQuote={author:string,body:string,date:string};
/** Comentários de 5 estrelas mais recentes de um alojamento. */
export async function loadPropertyQuotes(propertyId:string,limit=3):Promise<SiteQuote[]>{
 const {results}=await database().prepare("SELECT author,body,review_date FROM reviews WHERE property_id=? AND rating=5 AND length(body) BETWEEN 50 AND 420 ORDER BY review_date DESC LIMIT ?").bind(propertyId,limit).all<{author:string,body:string,review_date:string}>();
 return results.map(r=>({author:r.author.trim().split(/\s+/)[0]||"",body:r.body.trim(),date:String(r.review_date).slice(0,10)}));
}
