import {database} from "@/db/raw";
import {landingSchema,type Landing} from "./landing";
import {refreshSite} from "./site-refresh";

type Row={id:string,payload:string,version:number};
const KEY="lp:";
function parse(r:Row):Landing|null{
 try{const p=landingSchema.safeParse({...JSON.parse(r.payload),id:r.id.slice(KEY.length),version:r.version});if(p.success)return p.data;console.error("Landing inválida",r.id,p.error.issues[0]?.message)}catch(e){console.error("Landing ilegível",r.id,e)}
 return null;
}
export async function listLandings():Promise<Landing[]>{
 const {results}=await database().prepare("SELECT id,payload,version FROM site_content WHERE id LIKE 'lp:%' ORDER BY updated_at DESC").all<Row>();
 return results.map(parse).filter(l=>l!==null);
}
export async function getLanding(id:string){const r=await database().prepare("SELECT id,payload,version FROM site_content WHERE id=?").bind(KEY+id).first<Row>();return r?parse(r):null}
/** Página publicada com este endereço (as em rascunho não existem para o público). */
export async function publishedLanding(slug:string){
 const r=await database().prepare("SELECT id,payload,version FROM site_content WHERE id LIKE 'lp:%' AND payload::jsonb->>'slug'=? AND payload::jsonb->>'published'='true' LIMIT 1").bind(slug).first<Row>();
 return r?parse(r):null;
}
export type LandingSave={ok:true,landing:Landing}|{ok:false,status:number,error:string,path?:string};
/** Grava com verificação de versão, como o resto do conteúdo do site. */
export async function saveLanding(input:unknown,who:string):Promise<LandingSave>{
 const parsed=landingSchema.safeParse(input);
 if(!parsed.success)return {ok:false,status:400,error:parsed.error.issues[0]?.message||"Dados inválidos.",path:parsed.error.issues[0]?.path.join(".")};
 const l=parsed.data,db=database(),{version,id,...payload}=l,key=KEY+id,now=new Date().toISOString();
 /** O endereço tem de ser único: a verificação vai no próprio comando, para duas gravações ao mesmo tempo não o repetirem. */
 const free="NOT EXISTS (SELECT 1 FROM site_content o WHERE o.id LIKE 'lp:%' AND o.id<>? AND o.payload::jsonb->>'slug'=?)";
 const res=version===0
  ?await db.prepare(`INSERT INTO site_content (id,payload,version,updated_at,updated_by) SELECT ?,?,1,?,? WHERE ${free} ON CONFLICT (id) DO NOTHING`).bind(key,JSON.stringify(payload),now,who,key,l.slug).run()
  :await db.prepare(`UPDATE site_content SET payload=?,version=version+1,updated_at=?,updated_by=? WHERE id=? AND version=? AND ${free}`).bind(JSON.stringify(payload),now,who,key,version,key,l.slug).run();
 if(!res.meta.changes){
  const used=await db.prepare("SELECT 1 AS n FROM site_content WHERE id LIKE 'lp:%' AND id<>? AND payload::jsonb->>'slug'=?").bind(key,l.slug).first();
  return used?{ok:false,status:409,error:"Já existe uma landing page com este endereço.",path:"slug"}:{ok:false,status:409,error:"Esta página foi alterada noutra janela. Copia as tuas alterações e recarrega."};
 }
 refreshSite();
 return {ok:true,landing:{...l,version:version+1}};
}
export async function deleteLanding(id:string,version:number){
 const r=await database().prepare("DELETE FROM site_content WHERE id=? AND version=?").bind(KEY+id,version).run();
 if(r.meta.changes)refreshSite();return !!r.meta.changes;
}
