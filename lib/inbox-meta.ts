import {createHmac,timingSafeEqual} from "node:crypto";
import {database} from "@/db/raw";
import type {Attachment,ChannelInput} from "./inbox";
import {ingest,InboxError,mark,needChannel,oneLine,type ChannelRow} from "./inbox-store";

/** WhatsApp, Instagram e Facebook pela API oficial da Meta: um só endereço recebe as mensagens dos três. */
const GRAPH="https://graph.facebook.com/v26.0";
export const verifyToken=()=>createHmac("sha256",process.env.INTEGRATIONS_KEY||"").update("umbral-inbox-webhook").digest("hex").slice(0,40);
type Err={error?:{message?:string,code?:number,error_subcode?:number,error_data?:{details?:string}}};
async function graph<T>(path:string,token:string,body?:unknown):Promise<T>{
 let r:Response;try{r=await fetch(`${GRAPH}/${path}`,{method:body===undefined?"GET":"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)})}catch{throw new InboxError("A Meta não respondeu. Tenta novamente.")}
 const d=await r.json().catch(()=>({})) as T&Err;if(r.ok&&!d.error)return d;
 const code=d.error?.code;console.error("Meta",path.replace(/\d{6,}/g,"…"),r.status,code,d.error?.message);
 if(code===190)throw new InboxError("A Meta diz que o token expirou ou foi revogado. Um administrador tem de o renovar em Canais.");
 if(code===131047||code===10&&/window/i.test(d.error?.message||"")||d.error?.error_subcode===2018278)throw new InboxError("Já passou o prazo para responder a esta conversa. O cliente tem de voltar a escrever.");
 throw new InboxError(`A Meta recusou o pedido: ${oneLine(d.error?.error_data?.details||d.error?.message||`erro ${r.status}`,240)}`);
}
/** Confirma os dados junto da Meta e pede-lhe para enviar as mensagens novas ao Hub. */
export async function connectMeta(v:Extract<ChannelInput,{kind:"whatsapp"|"meta"}>,token:string):Promise<Record<string,string>>{
 if(v.kind==="whatsapp"){
  const n=await graph<{display_phone_number?:string,verified_name?:string}>(`${v.phoneId}?fields=display_phone_number,verified_name`,token);
  await graph(`${v.wabaId}/subscribed_apps`,token,{});
  return {phoneId:v.phoneId,wabaId:v.wabaId,number:n.display_phone_number||"",name:n.verified_name||""};
 }
 const p=await graph<{name?:string,instagram_business_account?:{id:string,username?:string}}>(`${v.pageId}?fields=name,instagram_business_account{id,username}`,token);
 await graph(`${v.pageId}/subscribed_apps`,token,{subscribed_fields:["messages","message_echoes"]});
 return {pageId:v.pageId,name:p.name||"",igId:p.instagram_business_account?.id||"",instagram:p.instagram_business_account?.username||""};
}
export async function sendMeta(account:string,channel:"whatsapp"|"instagram"|"facebook",to:string,text:string,lastIn:number):Promise<string>{
 if(channel==="whatsapp"){
  const c=await needChannel(account,"WhatsApp"),r=await graph<{messages?:{id:string}[]}>(`${c.config.phoneId}/messages`,c.secret.token,{messaging_product:"whatsapp",recipient_type:"individual",to,type:"text",text:{body:text,preview_url:true}});
  return r.messages?.[0]?.id||"";
 }
 const c=await needChannel(account,"Instagram e Facebook"),late=Date.now()-lastIn>=24*36e5;
 // Depois de 24 horas, a Meta só aceita respostas escritas por uma pessoa, até 7 dias.
 const r=await graph<{message_id?:string}>(`${c.config.pageId}/messages`,c.secret.token,{recipient:{id:to},...(late?{messaging_type:"MESSAGE_TAG",tag:"HUMAN_AGENT"}:{messaging_type:"RESPONSE"}),message:{text}});
 return r.message_id||"";
}
/** Só a Meta conhece o segredo da app: sem assinatura certa, o pedido é ignorado. */
export function signed(raw:string,header:string,channels:ChannelRow[]){
 const got=Buffer.from(header.replace(/^sha256=/,""),"hex");
 return got.length===32&&channels.some(c=>c.enabled&&c.secret.appSecret&&timingSafeEqual(createHmac("sha256",c.secret.appSecret).update(raw).digest(),got));
}
type Media={id?:string,mime_type?:string,caption?:string,filename?:string};
type WaMessage={id:string,from:string,to?:string,timestamp:string,type:string,text?:{body:string},button?:{text:string},interactive?:{button_reply?:{title:string},list_reply?:{title:string}},location?:{latitude:number,longitude:number,name?:string,address?:string},contacts?:{name?:{formatted_name?:string},phones?:{phone?:string}[]}[]}&Record<string,unknown>;
const KIND:Record<string,string>={image:"Imagem",video:"Vídeo",audio:"Áudio",voice:"Áudio",document:"Documento",sticker:"Autocolante",file:"Ficheiro",share:"Publicação partilhada",story_mention:"Menção numa história",ig_reel:"Reel",reel:"Reel"};
export function readWa(m:WaMessage):{body:string,attachments:Attachment[]}{
 const media=m[m.type] as Media|undefined;
 if(media?.id&&KIND[m.type]){const type=(media.mime_type||"application/octet-stream").split(";")[0];return {body:media.caption||"",attachments:[{name:oneLine(media.filename||`${KIND[m.type]}.${type.split("/")[1]||"bin"}`,160),type,size:0,ref:media.id,index:0}]}}
 const body=m.text?.body||m.button?.text||m.interactive?.button_reply?.title||m.interactive?.list_reply?.title||(m.location?`Localização: ${[m.location.name,m.location.address].filter(Boolean).join(", ")} https://maps.google.com/?q=${m.location.latitude},${m.location.longitude}`:"")||(m.contacts?`Contacto: ${m.contacts.map(c=>[c.name?.formatted_name,c.phones?.[0]?.phone].filter(Boolean).join(" ")).join(", ")}`:"");
 return {body:body||"Mensagem de um tipo que só se vê no WhatsApp.",attachments:[]};
}
type Messaging={sender?:{id:string},recipient?:{id:string},timestamp?:number,message?:{mid:string,text?:string,is_echo?:boolean,is_deleted?:boolean,attachments?:{type:string,payload?:{url?:string,title?:string}}[]},postback?:{mid?:string,title?:string}};
type Hook={object?:string,entry?:{id:string,changes?:{field:string,value:{metadata?:{phone_number_id?:string},contacts?:{wa_id?:string,profile?:{name?:string}}[],messages?:WaMessage[],message_echoes?:WaMessage[],statuses?:{id:string,status:string,errors?:{title?:string,error_data?:{details?:string}}[]}[]}}[],messaging?:Messaging[]}[]};
const when=(s:string)=>new Date(Number(s)*1000);
export async function handleHook(b:Hook,channels:ChannelRow[]){
 for(const e of b.entry||[]){
  if(b.object==="whatsapp_business_account")for(const {field,value:v} of e.changes||[]){
   // O mesmo endereço recebe as mensagens de todos os números: cada uma entra no seu.
   const wa=channels.find(c=>c.kind==="whatsapp"&&c.enabled&&c.config.phoneId===v.metadata?.phone_number_id);if(!wa)continue;const from={channel:"whatsapp" as const,account:wa.id,propertyId:wa.propertyId};
   if(field==="messages"){
    for(const m of v.messages||[]){if(m.type==="reaction")continue;const name=v.contacts?.find(c=>c.wa_id===m.from)?.profile?.name||"";await ingest({...from,contact:mark(wa.id,m.from),name,phone:"+"+m.from,id:m.id,dir:"in",...readWa(m),at:when(m.timestamp)})}
    for(const s of v.statuses||[])await setStatus(s.id,s.status,oneLine(s.errors?.[0]?.error_data?.details||s.errors?.[0]?.title||"",240));
   }
   // Respostas dadas no telemóvel, quando o número também está na aplicação WhatsApp Business.
   if(field==="smb_message_echoes")for(const m of v.message_echoes||[])if(m.to&&m.type!=="reaction")await ingest({...from,contact:mark(wa.id,m.to),phone:"+"+m.to,id:m.id,dir:"out",...readWa(m),at:when(m.timestamp),author:"No telemóvel"});
  }
  const ig=b.object==="instagram",page=ig||b.object==="page"?channels.find(c=>c.kind==="meta"&&c.enabled&&!!e.id&&(ig?c.config.igId:c.config.pageId)===e.id):undefined;
  if(page)for(const x of e.messaging||[]){
   const m=x.message,out=!!m?.is_echo,who=(out?x.recipient:x.sender)?.id,mid=m?.mid||x.postback?.mid;if(!who||!mid||m?.is_deleted)continue;
   const files:Attachment[]=(m?.attachments||[]).map((a,index)=>({name:KIND[a.type]||"Anexo",type:a.type==="image"?"image/jpeg":a.type==="video"?"video/mp4":a.type==="audio"?"audio/mpeg":"application/octet-stream",size:0,ref:a.payload?.url||"",index}));
   const channel=ig?"instagram" as const:"facebook" as const,r=await ingest({channel,account:page.id,propertyId:page.propertyId,contact:mark(page.id,who),id:mid,dir:out?"out":"in",body:m?.text||x.postback?.title||"",attachments:files,at:new Date(x.timestamp||Date.now()),author:out?ig?"No Instagram":"No Facebook":""});
   if(r.fresh)await learnName(r.threadId,channel,who,page);
  }
 }
}
/** O nome não vem na mensagem: pede-se à Meta uma vez. Se falhar, a conversa fica sem nome mas não se perde. */
async function learnName(thread:string,channel:"instagram"|"facebook",who:string,page:ChannelRow){
 const db=database();if((await db.prepare("SELECT name FROM inbox_threads WHERE id=?").bind(thread).first<{name:string}>())?.name)return;
 try{const p=await graph<{name?:string,username?:string,first_name?:string,last_name?:string}>(`${who}?fields=${channel==="instagram"?"name,username":"first_name,last_name"}`,page.secret.token);
  await db.prepare("UPDATE inbox_threads SET name=?,handle=? WHERE id=?").bind(oneLine(p.name||[p.first_name,p.last_name].filter(Boolean).join(" ")||p.username,160),p.username?"@"+oneLine(p.username,100):"",thread).run()}catch{}
}
/** Os avisos podem chegar fora de ordem: "lida" nunca volta a "entregue". */
const setStatus=(id:string,status:string,error:string)=>["sent","delivered","read","failed"].includes(status)?database().prepare("UPDATE inbox_messages SET status=?,error=? WHERE external_id=? AND dir='out' AND array_position(ARRAY['sending','sent','failed','delivered','read'],status)<array_position(ARRAY['sending','sent','failed','delivered','read'],?)").bind(status,status==="failed"?error||"Não foi entregue.":"",id,status).run():null;
const CDN=/(^|\.)(fbcdn\.net|fbsbx\.com|cdninstagram\.com|whatsapp\.net)$/;
export async function metaFile(account:string,channel:string,ref:string){
 let url=ref,headers:Record<string,string>={};
 if(channel==="whatsapp"){const c=await needChannel(account,"WhatsApp");url=(await graph<{url:string}>(encodeURIComponent(ref),c.secret.token)).url;headers={Authorization:`Bearer ${c.secret.token}`}}
 let u:URL;try{u=new URL(url)}catch{throw new InboxError("Este ficheiro já não está disponível.",404)}
 if(u.protocol!=="https:"||!CDN.test(u.hostname))throw new InboxError("Este ficheiro só pode ser visto na aplicação de origem.",404);
 const r=await fetch(u,{headers,redirect:"error",signal:AbortSignal.timeout(25000)}).catch(()=>null);if(!r?.ok)throw new InboxError("A Meta já não tem este ficheiro.",404);
 return {type:(r.headers.get("content-type")||"").split(";")[0],data:new Uint8Array(await r.arrayBuffer())};
}
