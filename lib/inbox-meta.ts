import {createHmac,timingSafeEqual} from "node:crypto";
import {database} from "@/db/raw";
import type {Attachment,ChannelInput} from "./inbox";
import {importHistory,ingest,InboxError,mark,needChannel,noteNames,oneLine,type ChannelRow,type Old} from "./inbox-store";

/** WhatsApp, Instagram e Facebook pela API oficial da Meta: um só endereço recebe as mensagens dos três. */
const GRAPH="https://graph.facebook.com/v26.0";
export const verifyToken=()=>createHmac("sha256",process.env.INTEGRATIONS_KEY||"").update("umbral-inbox-webhook").digest("hex").slice(0,40);
/**
 * 360dialog: parceiro da Meta ("coexistência"). O número continua na app WhatsApp Business do telemóvel e o Hub lê e escreve pelo mesmo número.
 * As mensagens têm o mesmo formato da Meta; mudam o endereço, a chave e a forma de confirmar quem envia os avisos.
 */
const D360="https://waba-v2.360dialog.io";
const by360=(c:ChannelRow)=>c.config.via==="360dialog";
type Err={error?:{message?:string,code?:number,error_subcode?:number,error_data?:{details?:string}},meta?:{developer_message?:string}};
const graph=<T>(path:string,token:string,body?:unknown)=>ask<T>("A Meta",`${GRAPH}/${path}`,{Authorization:`Bearer ${token}`},body);
const d360=<T>(path:string,key:string,body?:unknown)=>ask<T>("A 360dialog",`${D360}/${path}`,{"D360-API-KEY":key},body);
/** Pedido à API do WhatsApp do canal, direta ou pelo parceiro. */
const wa=<T>(c:ChannelRow,path:string,body?:unknown)=>by360(c)?d360<T>(path.replace(/^\d+\/messages$/,"messages"),c.secret.token,body):graph<T>(path,c.secret.token,body);
async function ask<T>(who:string,url:string,headers:Record<string,string>,body?:unknown):Promise<T>{
 let r:Response;try{r=await fetch(url,{method:body===undefined?"GET":"POST",headers:{...headers,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)})}catch{throw new InboxError(`${who} não respondeu. Tenta novamente.`)}
 const d=await r.json().catch(()=>({})) as T&Err;if(r.ok&&!d.error)return d;
 const code=d.error?.code;console.error(who,new URL(url).pathname.replace(/\d{6,}/g,"…"),r.status,code,d.error?.message||d.meta?.developer_message);
 if(url.startsWith(D360)&&(r.status===401||r.status===403))throw new InboxError("A 360dialog não aceitou a chave da API. Confirma-a, ou cria uma nova na página do número.");
 if(code===190)throw new InboxError("A Meta diz que o token expirou ou foi revogado. Um administrador tem de o renovar em Canais.");
 if(code===131047||code===10&&/window/i.test(d.error?.message||"")||d.error?.error_subcode===2018278)throw new InboxError("Já passou o prazo para responder a esta conversa. O cliente tem de voltar a escrever.");
 throw new InboxError(`${who} recusou o pedido: ${oneLine(d.error?.error_data?.details||d.error?.message||d.meta?.developer_message||`erro ${r.status}`,240)}`);
}
/** Confirma os dados junto da Meta e pede-lhe para enviar as mensagens novas ao Hub. */
export async function connectMeta(v:Extract<ChannelInput,{kind:"whatsapp"|"meta"}>,token:string):Promise<Record<string,string>>{
 if(v.kind==="whatsapp"){
  const n=await graph<{display_phone_number?:string,verified_name?:string}>(`${v.phoneId}?fields=display_phone_number,verified_name`,token);
  await graph(`${v.wabaId}/subscribed_apps`,token,{});
  return {via:"meta",phoneId:v.phoneId,wabaId:v.wabaId,number:n.display_phone_number||"",name:n.verified_name||""};
 }
 const p=await graph<{name?:string,instagram_business_account?:{id:string,username?:string}}>(`${v.pageId}?fields=name,instagram_business_account{id,username}`,token);
 await graph(`${v.pageId}/subscribed_apps`,token,{subscribed_fields:["messages","message_echoes"]});
 return {pageId:v.pageId,name:p.name||"",igId:p.instagram_business_account?.id||"",instagram:p.instagram_business_account?.username||""};
}
/** Confirma a chave e diz que número é, e se também está na app do telemóvel. */
export async function connect360(key:string):Promise<Record<string,string>>{
 const n=await d360<{display_phone_number?:string,verified_name?:string,is_on_biz_app?:boolean}>("health_status?fields=display_phone_number,verified_name,is_on_biz_app",key);
 return {via:"360dialog",number:n.display_phone_number||"",name:n.verified_name||"",phone:n.is_on_biz_app===undefined?"":n.is_on_biz_app?"yes":"no"};
}
/** Senha que a 360dialog devolve em cada aviso: diferente por canal e calculada, por isso continua a servir para reconhecer avisos de um canal já desligado. */
const pass360=(id:string)=>"Bearer "+createHmac("sha256",process.env.INTEGRATIONS_KEY||"").update("umbral-inbox-360dialog:"+id).digest("hex");
export function from360(id:string,header:string){const a=Buffer.from(header),b=Buffer.from(pass360(id));return !!process.env.INTEGRATIONS_KEY&&a.length===b.length&&timingSafeEqual(a,b)}
/** Diz à 360dialog para onde enviar as mensagens. Ao guardar, ela começa logo a enviar o histórico do telemóvel, por isso o canal já tem de existir. */
export const hook360=(id:string,key:string,origin:string)=>d360("v1/configs/webhook",key,{url:`${origin}/api/inbox/webhook?c=${encodeURIComponent(id)}`,headers:{Authorization:pass360(id)}});
/** Quem usa nome de utilizador no WhatsApp pode não mostrar o número: nesse caso escreve-se para o identificador que a Meta dá. */
const isUserId=(s:string)=>/^[A-Z]{2}\.[A-Za-z0-9.]+$/.test(s);
export async function sendMeta(account:string,channel:"whatsapp"|"instagram"|"facebook",to:string,text:string,lastIn:number):Promise<string>{
 if(channel==="whatsapp"){
  const c=await needChannel(account,"WhatsApp"),r=await wa<{messages?:{id:string}[]}>(c,`${c.config.phoneId||0}/messages`,{messaging_product:"whatsapp",recipient_type:"individual",...(isUserId(to)?{recipient:to}:{to}),type:"text",text:{body:text,preview_url:true}});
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
type WaMessage={id:string,from?:string,from_user_id?:string,to?:string,to_user_id?:string,history_context?:{status?:string},timestamp:string,type:string,text?:{body:string},button?:{text:string},interactive?:{button_reply?:{title:string},list_reply?:{title:string}},location?:{latitude:number,longitude:number,name?:string,address?:string},contacts?:{name?:{formatted_name?:string},phones?:{phone?:string}[]}[]}&Record<string,unknown>;
const KIND:Record<string,string>={image:"Imagem",video:"Vídeo",audio:"Áudio",voice:"Áudio",document:"Documento",sticker:"Autocolante",file:"Ficheiro",share:"Publicação partilhada",story_mention:"Menção numa história",ig_reel:"Reel",reel:"Reel"};
export function readWa(m:WaMessage):{body:string,attachments:Attachment[]}{
 const media=m[m.type] as Media|undefined;
 if(media?.id&&KIND[m.type]){const type=(media.mime_type||"application/octet-stream").split(";")[0];return {body:media.caption||"",attachments:[{name:oneLine(media.filename||`${KIND[m.type]}.${type.split("/")[1]||"bin"}`,160),type,size:0,ref:media.id,index:0}]}}
 const body=m.text?.body||m.button?.text||m.interactive?.button_reply?.title||m.interactive?.list_reply?.title||(m.location?`Localização: ${[m.location.name,m.location.address].filter(Boolean).join(", ")} https://maps.google.com/?q=${m.location.latitude},${m.location.longitude}`:"")||(m.contacts?`Contacto: ${m.contacts.map(c=>[c.name?.formatted_name,c.phones?.[0]?.phone].filter(Boolean).join(" ")).join(", ")}`:"");
 return {body:body||"Mensagem de um tipo que só se vê no WhatsApp.",attachments:[]};
}
type Messaging={sender?:{id:string},recipient?:{id:string},timestamp?:number,message?:{mid:string,text?:string,is_echo?:boolean,is_deleted?:boolean,attachments?:{type:string,payload?:{url?:string,title?:string}}[]},postback?:{mid?:string,title?:string}};
type History={threads?:{id?:string,messages?:WaMessage[]}[]};
type WaValue={metadata?:{phone_number_id?:string},history?:History[],state_sync?:{type?:string,action?:string,contact?:{full_name?:string,first_name?:string,phone_number?:string,user_id?:string}}[],contacts?:{wa_id?:string,user_id?:string,profile?:{name?:string,username?:string}}[],messages?:WaMessage[],message_echoes?:WaMessage[],statuses?:{id:string,status:string,errors?:{title?:string,error_data?:{details?:string}}[]}[]};
type Hook={object?:string,/** Formato próprio da 360dialog para o histórico e os contactos. */event?:string,data?:WaValue,entry?:{id:string,changes?:{field:string,value:WaValue}[],messaging?:Messaging[]}[]};
const when=(s:string)=>new Date(Number(s)*1000);
const digits=(s?:string)=>(s||"").replace(/\D/g,"");
/** Cliente de uma mensagem do WhatsApp: o número ou, sem ele, o identificador. Quem começou sem número e depois o mostrou continua na mesma conversa. */
async function waPerson(account:string,phone?:string,user?:string){
 const n=digits(phone),contact=mark(account,n||user||"");if(!n&&!user)return null;
 const threadId=n&&user?(await database().prepare("SELECT id FROM inbox_threads WHERE channel='whatsapp' AND external_id=?").bind(mark(account,user)).first<{id:string}>())?.id:undefined;
 return {contact,phone:n?"+"+n:"",threadId};
}
/** `own`: aviso da 360dialog, já confirmado como sendo deste canal. Sem ele, é da Meta e procura-se o número. */
export async function handleHook(b:Hook,channels:ChannelRow[],own?:ChannelRow){
 const entries=own&&b.event&&b.data?[{id:"",changes:[{field:b.event,value:b.data}]}]:b.entry||[];
 for(const e of entries as NonNullable<Hook["entry"]>){
  if(own||b.object==="whatsapp_business_account")for(const {field,value:v} of e.changes||[]){
   // O mesmo endereço recebe as mensagens de todos os números: cada uma entra no seu.
   const wa=own||channels.find(c=>c.kind==="whatsapp"&&c.enabled&&!by360(c)&&!!c.config.phoneId&&c.config.phoneId===v.metadata?.phone_number_id);if(!wa)continue;const from={channel:"whatsapp" as const,account:wa.id,propertyId:wa.propertyId};
   if(field==="messages"){
    for(const m of v.messages||[]){if(m.type==="reaction")continue;const who=await waPerson(wa.id,m.from,m.from_user_id);if(!who)continue;const p=v.contacts?.find(c=>m.from?c.wa_id===m.from:c.user_id===m.from_user_id)?.profile;await ingest({...from,...who,name:p?.name||p?.username||"",handle:p?.username?"@"+p.username:"",id:m.id,dir:"in",...readWa(m),at:when(m.timestamp)})}
    for(const s of v.statuses||[])await setStatus(s.id,s.status,oneLine(s.errors?.[0]?.error_data?.details||s.errors?.[0]?.title||"",240));
   }
   // Respostas dadas no telemóvel, quando o número também está na aplicação WhatsApp Business.
   if(field==="smb_message_echoes")for(const m of v.message_echoes||[]){if(m.type==="reaction")continue;const who=await waPerson(wa.id,m.to,m.to_user_id);if(who)await ingest({...from,...who,id:m.id,dir:"out",...readWa(m),at:when(m.timestamp),author:"No telemóvel"})}
   // Conversas que já estavam no telemóvel quando o número foi ligado (se quem o ligou aceitou partilhá-las), e os ficheiros delas, que chegam à parte.
   if(field==="history"){
    const old=(m:WaMessage,person:string,out:boolean):Old[]=>{if(!m.id||!person||m.type==="reaction"||m.type==="errors")return [];const s=(m.history_context?.status||"").toLowerCase(),user=isUserId(person);
     return [{contact:mark(wa.id,user?person:digits(person)),phone:user?"":"+"+digits(person),id:m.id,dir:out?"out":"in",...(m.type==="media_placeholder"?{body:"Ficheiro anterior à ligação ao Hub. Vê-se no telemóvel.",attachments:[]}:readWa(m)),at:when(m.timestamp),status:!out?"":s==="read"||s==="played"?"read":s==="delivered"?"delivered":"sent"}]};
    await importHistory(wa,[...(v.history||[]).flatMap(h=>h.threads||[]).flatMap(t=>(t.messages||[]).flatMap(m=>{const p=t.id||"";return old(m,p,!m.from_user_id&&digits(m.from)!==digits(p))})),
     ...(v.messages||[]).flatMap(m=>old(m,m.from||m.from_user_id||"",false)),...(v.message_echoes||[]).flatMap(m=>old(m,m.to||m.to_user_id||"",true))]);
   }
   if(field==="smb_app_state_sync")await noteNames((v.state_sync||[]).flatMap(({type,action,contact:c})=>type==="contact"&&action!=="remove"&&(c?.phone_number||c?.user_id)?[{contact:mark(wa.id,digits(c.phone_number)||c.user_id||""),name:oneLine(c.full_name||c.first_name,160)}]:[]));
  }
  if(own)continue;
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
 if(channel==="whatsapp"){const c=await needChannel(account,"WhatsApp");url=(await wa<{url:string}>(c,encodeURIComponent(ref))).url;headers={Authorization:`Bearer ${c.secret.token}`};
  // O parceiro entrega o ficheiro pelo próprio endereço, com a chave dele.
  if(by360(c)){const x=URL.canParse(url)?new URL(url):null;if(!x||!CDN.test(x.hostname))throw new InboxError("Este ficheiro já não está disponível.",404);return download(D360+x.pathname+x.search,{"D360-API-KEY":c.secret.token})}}
 let u:URL;try{u=new URL(url)}catch{throw new InboxError("Este ficheiro já não está disponível.",404)}
 if(u.protocol!=="https:"||!CDN.test(u.hostname))throw new InboxError("Este ficheiro só pode ser visto na aplicação de origem.",404);
 return download(u.href,headers);
}
/** Só segue um redirecionamento dentro do mesmo servidor, para a chave nunca ir parar a outro. */
async function download(url:string,headers:Record<string,string>,again=true):Promise<{type:string,data:Uint8Array}>{
 const r=await fetch(url,{headers,redirect:"manual",signal:AbortSignal.timeout(25000)}).catch(()=>null),to=r&&r.status>=300&&r.status<400?r.headers.get("location"):null;
 if(to&&again){const next=new URL(to,url);if(next.origin===new URL(url).origin)return download(next.href,headers,false)}
 if(!r?.ok)throw new InboxError("O WhatsApp ou a Meta já não têm este ficheiro.",404);
 return {type:(r.headers.get("content-type")||"").split(";")[0],data:new Uint8Array(await r.arrayBuffer())};
}
