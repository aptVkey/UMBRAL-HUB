import {ingest} from "@/lib/inbox-store";
import {createHash} from "node:crypto";
import {z} from "zod";
import {database} from "@/db/raw";
import {clientIp,sameOrigin} from "@/lib/auth-server";
import {sendEmail,emailShell,emailParts} from "@/lib/email";
import {loadSiteContent} from "@/lib/site-server";
import {SITE_LANGS,SITE_REGIONS} from "@/lib/site";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]!);
const line=(max:number)=>z.string().trim().max(max).transform(v=>v.replace(/[\r\n\t]+/g," "));
const schema=z.object({
 name:line(120).pipe(z.string().min(2)),
 email:z.string().trim().max(180).email(),
 phone:line(40).default(""),
 subject:line(160).default(""),
 region:z.string().default(""),
 message:z.string().trim().min(5).max(5000),
 terms:z.literal(true),
 lang:z.enum(SITE_LANGS).default("pt"),
 website:z.string().max(200).default(""),
 t:z.number().int().default(0),
});
/**
 * Formulário de Contactos do website público. Guarda a mensagem (a equipa vê-a no hub, em Website) e,
 * com o envio de emails configurado, reencaminha-a para o email de reservas com "responder para" o visitante.
 * Antispam: campo escondido (website), tempo mínimo a preencher e limite por endereço IP.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 let raw:unknown;try{const t=await request.text();if(t.length>20000)return reply({error:"Mensagem demasiado grande."},413);raw=JSON.parse(t)}catch{return reply({error:"Dados inválidos."},400)}
 const v=schema.safeParse(raw);if(!v.success)return reply({error:"Revê os campos do formulário.",fields:[...new Set(v.error.issues.map(i=>String(i.path[0])))]},400);
 const f=v.data;
 const age=Date.now()-f.t;
 /** Robôs: preenchem o campo escondido ou enviam em menos de 3 s. Responde "ok" para não lhes dar pistas. */
 if(f.website||age<3000||age>86400000)return reply({ok:true});
 const region=SITE_REGIONS.find(r=>r.key===f.region)?.label.pt||"";
 const db=database(),now=new Date().toISOString();
 const ipHash=createHash("sha256").update(`umbral-site:${clientIp(request)}`).digest("hex").slice(0,32);
 try{
  const hourAgo=new Date(Date.now()-3600000).toISOString();
  const mine=await db.prepare("SELECT count(*)::int AS n FROM site_messages WHERE ip_hash=? AND created_at>?").bind(ipHash,hourAgo).first<{n:number}>();
  const all=await db.prepare("SELECT count(*)::int AS n FROM site_messages WHERE created_at>?").bind(hourAgo).first<{n:number}>();
  if((mine?.n||0)>=5||(all?.n||0)>=200)return reply({error:"Recebemos muitas mensagens deste endereço. Tenta mais tarde ou escreve-nos por email."},429);
  const id=crypto.randomUUID();
  await db.prepare("INSERT INTO site_messages (id,created_at,lang,name,email,phone,subject,region,message,ip_hash) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(id,now,f.lang,f.name,f.email,f.phone,f.subject,region,f.message,ipHash).run();
  // Entra também em Reservas → Comunicação. Se falhar, a mensagem já está guardada e segue por email na mesma.
  await ingest({channel:"form",contact:id,poleId:region?f.region:"",name:f.name,email:f.email,phone:f.phone,subject:f.subject,lang:f.lang,id:`form:${id}`,dir:"in",body:region?`${f.message}\n\nRegião: ${region}`:f.message,at:new Date(now)}).catch(e=>console.error("Inbox form",e));
  const to=(await loadSiteContent()).email;
  if(to){
   const {heading,para}=emailParts;
   const rows:[string,string][]=[["Nome",f.name],["Email",f.email],["Telemóvel",f.phone],["Região",region],["Língua",f.lang.toUpperCase()]];
   const table=`<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 22px;font-size:14px">${rows.filter(r=>r[1]).map(([k,val])=>`<tr><td style="padding:6px 12px 6px 0;color:#808080;white-space:nowrap">${k}</td><td style="padding:6px 0;color:#303030">${esc(val)}</td></tr>`).join("")}</table>`;
   const html=emailShell({title:"Nova mensagem do site",preheader:esc(f.subject||f.message.slice(0,80)),content:heading(esc(f.subject||"Nova mensagem do site"))+table+para(esc(f.message).replace(/\n/g,"<br>")),footerHtml:"Mensagem enviada pelo formulário de Contactos do website. Responde a este email para responder diretamente ao visitante."});
   const text=`Nova mensagem do site\n\n${rows.filter(r=>r[1]).map(([k,val])=>`${k}: ${val}`).join("\n")}\nAssunto: ${f.subject}\n\n${f.message}`;
   const r=await sendEmail({to,subject:`Site · ${f.subject||"Nova mensagem"} · ${f.name}`.slice(0,180),html,text,replyTo:f.email});
   await db.prepare("UPDATE site_messages SET email_status=? WHERE id=?").bind(r.ok?"sent":`error: ${r.error}`.slice(0,300),id).run();
  }
  return reply({ok:true});
 }catch(e){console.error("Site contact",e);return reply({error:"Não foi possível enviar. Tenta novamente ou escreve-nos por email."},503)}
}
