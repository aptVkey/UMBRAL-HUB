import {createHash} from "node:crypto";
import {z} from "zod";
import {database} from "@/db/raw";
import {clientIp} from "@/lib/auth-server";
import {ingest,loadChannel} from "@/lib/inbox-store";
import {reply,sameOrigin} from "@/lib/reservation-server";
import {isSiteLang,SITE_REGIONS} from "@/lib/site";
export const dynamic="force-dynamic";
/** Chat do website. O visitante identifica-se por um código aleatório guardado no browser dele; na base de dados só fica o resumo. */
const sha=(s:string)=>createHash("sha256").update(s).digest("hex"),TOKEN=/^[a-f0-9]{48}$/;
const key=(r:Request)=>{const t=r.headers.get("x-chat")||"";return TOKEN.test(t)?sha(`umbral-chat:${t}`):""};
const schema=z.object({id:z.string().uuid(),name:z.string().trim().max(120).default(""),email:z.string().trim().toLowerCase().max(180).default(""),message:z.string().trim().min(1).max(4000),lang:z.string().max(5).default("pt"),website:z.string().max(200).default(""),region:z.string().max(40).default(""),property:z.string().max(80).default("")});
/** Há alguém ao serviço agora? (horário definido em Canais, hora de Lisboa) */
function staffed(c:{from?:string,to?:string}){const now=new Date().toLocaleTimeString("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit",hour12:false}),from=c.from||"09:00",to=c.to||"20:00";return from<=to?now>=from&&now<to:now>=from||now<to}
async function conversation(contact:string){
 const db=database(),[,m]=await db.batch([
  db.prepare("UPDATE inbox_threads SET seen_at=now() WHERE channel='chat' AND external_id=?").bind(contact),
  // As notas internas nunca saem daqui. Do nome de quem responde só segue o primeiro.
  db.prepare("SELECT m.id,m.dir,m.body,split_part(m.author,' ',1) AS author,m.at FROM inbox_messages m JOIN inbox_threads t ON t.id=m.thread_id WHERE t.channel='chat' AND t.external_id=? AND (m.dir='in' OR (m.dir='out' AND m.status NOT IN ('failed','sending'))) ORDER BY m.at DESC,m.id LIMIT 100").bind(contact)]);
 return m.results.reverse();
}
export async function GET(request:Request){
 try{const c=await loadChannel("chat");if(!c?.enabled)return reply({enabled:false});const k=key(request);return reply({enabled:true,staffed:staffed(c.config),messages:k?await conversation(k):[]})}
 catch(e){console.error("Site chat",e);return reply({enabled:false})}
}
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"forbidden"},403);
 const k=key(request);let raw:unknown=null;try{const t=await request.text();if(t.length<=20000)raw=JSON.parse(t)}catch{}
 const v=schema.safeParse(raw);if(!k||!v.success)return reply({error:"invalid"},400);
 const f=v.data;if(f.website)return reply({ok:true,messages:[]});
 try{
  const c=await loadChannel("chat");if(!c?.enabled)return reply({error:"closed"},409);
  const db=database(),ip=sha(`umbral-site:${clientIp(request)}`).slice(0,32);
  const n=await db.prepare("SELECT (SELECT id FROM inbox_threads WHERE channel='chat' AND external_id=?) AS thread,(SELECT COUNT(*) FROM inbox_threads WHERE ip_hash=? AND created_at>now()-interval '1 hour')::int AS mine,(SELECT COUNT(*) FROM inbox_threads WHERE channel='chat' AND created_at>now()-interval '1 hour')::int AS total,(SELECT COUNT(*) FROM inbox_messages m JOIN inbox_threads t ON t.id=m.thread_id WHERE t.channel='chat' AND t.external_id=? AND m.dir='in' AND m.at>now()-interval '10 minutes')::int AS recent").bind(k,ip,k).first<{thread:string|null,mine:number,total:number,recent:number}>();
  if(n!.recent>=30||!n!.thread&&(n!.mine>=5||n!.total>=200))return reply({error:"busy"},429);
  // A primeira mensagem traz o contacto: se o visitante sair, a resposta segue por email.
  if(!n!.thread&&(!f.name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)))return reply({error:"contact"},400);
  await ingest({channel:"chat",account:"chat",contact:k,propertyId:f.property,poleId:SITE_REGIONS.some(r=>r.key===f.region)?f.region:"",name:f.name,email:f.email,lang:isSiteLang(f.lang)?f.lang:"pt",ipHash:ip,id:`chat:${k.slice(0,16)}:${f.id}`,dir:"in",body:f.message,at:new Date()});
  return reply({ok:true,messages:await conversation(k)});
 }catch(e){console.error("Site chat",e);return reply({error:"failed"},503)}
}
