import {database} from "@/db/raw";
import type {ImapFlow} from "imapflow";
import type {Attachment as MailFile,Email} from "postal-mime";
import {isRelay} from "./messaging";
import {stripQuoted,type Attachment,type ChannelInput} from "./inbox";
import {clean,ingest,InboxError,loadChannel,mark,needChannel,noteChannel,oneLine,threadByRefs,type ChannelRow,type Incoming} from "./inbox-store";

/** Caixa de email de reservas: lê por IMAP e responde por SMTP, sempre com ligação cifrada. */
type Login={imapHost:string,smtpHost:string,smtpPort:string,user:string,password:string,address:string,fromName:string,signature:string};
const loginOf=(c:ChannelRow):Login=>({imapHost:c.config.imapHost,smtpHost:c.config.smtpHost,smtpPort:c.config.smtpPort,user:c.config.user||c.config.address,password:c.secret.password,address:c.config.address,fromName:c.config.fromName||"",signature:c.config.signature||""});
const FIRST_DAYS=7,BATCH=40,MAX_SOURCE=4_000_000;
export function mailProblem(e:unknown,what:"ler"|"enviar"){
 const x=e as {authenticationFailed?:boolean,code?:string,responseText?:string,message?:string},t=`${x?.code||""} ${x?.message||""} ${x?.responseText||""}`;
 if(x?.authenticationFailed||/EAUTH|authenticat|invalid login|535/i.test(t))return "O servidor de email não aceitou o utilizador ou a palavra-passe.";
 if(/ENOTFOUND|EAI_AGAIN|EDNS/i.test(t))return "O servidor de email não foi encontrado. Confirma o endereço do servidor.";
 if(/certificate|CERT_|altname|self.signed/i.test(t))return "O certificado de segurança do servidor de email não corresponde ao endereço escrito. Usa o nome que o alojamento indica.";
 if(/ETIMEDOUT|ECONNREFUSED|ECONNRESET|timeout|ESOCKET|NoConnection/i.test(t))return "O servidor de email não respondeu. Confirma o endereço e se aceita ligações de fora.";
 return `Não foi possível ${what} o email agora.`;
}
async function connect(l:Login):Promise<ImapFlow>{
 const {ImapFlow}=await import("imapflow");
 const c=new ImapFlow({host:l.imapHost,port:993,secure:true,auth:{user:l.user,pass:l.password},logger:false,connectionTimeout:12000,greetingTimeout:8000,socketTimeout:30000});
 // Uma quebra de ligação a meio não pode deitar o servidor abaixo: o erro chega pelo pedido em curso.
 c.on("error",()=>{});await c.connect();return c;
}
async function mailer(l:Login){
 const {createTransport}=await import("nodemailer");
 return createTransport({host:l.smtpHost,port:Number(l.smtpPort),secure:l.smtpPort==="465",requireTLS:l.smtpPort!=="465",auth:{user:l.user,pass:l.password},connectionTimeout:12000,greetingTimeout:8000,socketTimeout:25000});
}
export async function testEmail(v:Extract<ChannelInput,{kind:"email"}>,password:string){
 const l:Login={...v,user:v.user||v.address,password};
 try{const c=await connect(l);await c.logout().catch(()=>{})}catch(e){throw new InboxError(`Receber (IMAP): ${mailProblem(e,"ler")}`,400)}
 try{const t=await mailer(l);await t.verify();t.close()}catch(e){throw new InboxError(`Enviar (SMTP): ${mailProblem(e,"enviar")}`,400)}
}
export const htmlToText=(h:string)=>h.replace(/<(style|script|head|title)[\s\S]*?<\/\1>/gi,"").replace(/<!--[\s\S]*?-->/g,"").replace(/\s+/g," ").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|div|tr|h[1-6]|li|table|blockquote)>/gi,"\n").replace(/<li[^>]*>/gi,"• ").replace(/<\/t[dh]>/gi," ").replace(/<[^>]+>/g,"")
 .replace(/&nbsp;/gi," ").replace(/&#(\d+);/g,(_,n)=>{try{return String.fromCodePoint(Number(n))}catch{return ""}}).replace(/&#x([0-9a-f]+);/gi,(_,n)=>{try{return String.fromCodePoint(parseInt(n,16))}catch{return ""}}).replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&(apos|#39);/gi,"'").replace(/&amp;/gi,"&").split("\n").map(l=>l.replace(/[ \t]+/g," ").trim()).join("\n").replace(/\n{3,}/g,"\n\n").trim();
const parse=async(raw:Uint8Array):Promise<Email>=>new (await import("postal-mime")).default().parse(raw);
const size=(f:MailFile)=>typeof f.content==="string"?f.content.length:f.content.byteLength;
/** Imagens de assinaturas não contam como anexos. */
const filesOf=(m:Email):Attachment[]=>m.attachments.flatMap((f,index)=>f.disposition==="inline"&&f.contentId||f.related?[]:[{name:oneLine(f.filename||"anexo",160),type:f.mimeType||"application/octet-stream",size:size(f),index}]);
type Got={folder:"in"|"out",path:string,validity:string,uid:number,flags:Set<string>,date:Date,raw:Uint8Array};
/** Transforma um email numa mensagem da caixa de entrada, ou null quando não interessa (avisos do próprio Hub, por exemplo). */
export async function toIncoming(g:Omit<Got,"path"|"validity"|"uid">&Partial<Got>,own:string,c?:ChannelRow):Promise<Incoming|null>{
 const m=await parse(g.raw),head=(k:string)=>m.headers.find(h=>h.key===k)?.value||"",from=(m.from?.address||"").toLowerCase(),out=g.folder==="out"||from===own;
 const hub=process.env.EMAIL_FROM?.match(/<([^>]+)>/)?.[1]||process.env.EMAIL_FROM||"";
 if(!out&&hub&&hub.toLowerCase()!==own&&from===hub.toLowerCase())return null;
 const person=out?m.to?.[0]:(m.replyTo?.[0]?.address?m.replyTo[0]:m.from),email=(person?.address||"").toLowerCase();if(!email||email===own)return null;
 const refs=[...(m.references||"").split(/\s+/),m.inReplyTo||""].map(x=>x.trim()).filter(x=>/^<.+>$/.test(x)),account=c?.id||"email",threadId=await threadByRefs(account,refs);
 const auto=!out&&!threadId&&!isRelay(from)&&(!!head("list-unsubscribe")||!!head("list-id")||/bulk|junk|list/i.test(head("precedence"))||/^auto-/i.test(head("auto-submitted"))||/^(no-?reply|nao-?responder|do-?not-?reply|mailer-daemon|postmaster|newsletter|notifica)/i.test(from));
 const text=m.text?.trim()||htmlToText(m.html||""),id=mark(account,m.messageId||`${g.path}:${g.validity}:${g.uid}`);
 return {channel:"email",account,propertyId:c?.propertyId,threadId:threadId||undefined,contact:id,name:(!out&&m.from?.name)||person?.name||"",email,subject:m.subject||"",auto,id,dir:out?"out":"in",body:clean(stripQuoted(text)),attachments:filesOf(m),
  source:g.path?{account,path:g.path,validity:g.validity,uid:g.uid}:null,at:g.date,seen:g.flags.has("\\Seen"),answered:g.flags.has("\\Answered"),author:out?m.from?.name||"":""};
}
/**
 * Traz os emails novos. Corre quando alguém tem a Comunicação aberta, no máximo uma vez a cada 40 segundos por caixa, para toda a equipa.
 * Só lê: não marca nada como lido nem apaga nada na caixa.
 */
export async function syncEmail(force=false):Promise<{ran:boolean,more:boolean}>{
 const due=`COALESCE(NULLIF(kind,''),id)='email' AND enabled AND secret_enc<>'' AND (sync_at IS NULL OR sync_at<now()-interval '${force?5:40} seconds')`;
 const {results}=await database().prepare(`SELECT id FROM inbox_channels WHERE ${due} ORDER BY sync_at NULLS FIRST,id`).all<{id:string}>(),out={ran:false,more:false},began=Date.now();
 // Quatro caixas de cada vez. As que não couberem no tempo do pedido são as primeiras do próximo.
 for(let i=0;i<results.length;i+=4){
  if(Date.now()-began>20_000){out.more=true;break}
  for(const r of await Promise.all(results.slice(i,i+4).map(x=>syncBox(x.id,due)))){out.ran||=r.ran;out.more||=r.more}
 }
 return out;
}
async function syncBox(id:string,due:string):Promise<{ran:boolean,more:boolean}>{
 const db=database(),claim=await db.prepare(`UPDATE inbox_channels SET sync_at=now() WHERE id=? AND ${due}`).bind(id).run();
 if(!claim.meta.changes)return {ran:false,more:false};
 const c=await loadChannel(id);if(!c?.secret.password)return {ran:false,more:false};
 const l=loginOf(c),cursor={...c.cursor};let box:ImapFlow|null=null,more=false;
 try{
  box=await connect(l);
  const sent=(await box.list()).find(f=>f.specialUse==="\\Sent")?.path,got:Got[]=[];
  for(const [folder,path] of [["in","INBOX"],["out",sent]] as const){
   if(!path)continue;
   const open=await box.mailboxOpen(path,{readOnly:true}),validity=String(open.uidValidity),known=cursor[folder+"_validity"]===validity?Number(cursor[folder]||0):0;
   let uids=known?open.uidNext>known+1?await box.search({uid:`${known+1}:*`},{uid:true}):[]:await box.search({since:new Date(Date.now()-FIRST_DAYS*864e5)},{uid:true});
   uids=(uids||[]).filter(u=>u>known).sort((a,b)=>a-b);
   const take=uids.slice(0,BATCH);if(uids.length>take.length)more=true;
   if(take.length)for await(const m of box.fetch(take,{uid:true,flags:true,internalDate:true,source:{start:0,maxLength:MAX_SOURCE}},{uid:true}))if(m.source)got.push({folder,path,validity,uid:m.uid,flags:m.flags||new Set(),date:new Date(m.internalDate||Date.now()),raw:m.source});
   cursor[folder+"_validity"]=validity;cursor[folder]=take.length?take[take.length-1]:Math.max(known,open.uidNext-1);
  }
  await box.logout().catch(()=>{});box=null;
  // Por ordem de data, para uma resposta já enviada fechar a pergunta que a originou. Um email estragado não pára os outros.
  for(const g of got.sort((a,b)=>a.date.getTime()-b.date.getTime())){
   let m:Incoming|null=null;try{m=await toIncoming(g,l.address.toLowerCase(),c)}catch(e){console.error("Inbox email parse",g.path,g.uid,e instanceof Error?e.message:e)}
   if(m)await ingest(m);
  }
  await db.prepare("UPDATE inbox_channels SET cursor=?::jsonb,ok_at=now(),last_error='' WHERE id=?").bind(JSON.stringify(cursor),id).run();
  return {ran:true,more};
 }catch(e){console.error("Inbox email",e instanceof Error?e.message:e);await noteChannel(id,mailProblem(e,"ler"));return {ran:true,more:false}}
 finally{box?.close()}
}
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]!);
/** Envia pela própria caixa e deixa uma cópia nos Enviados, para aparecer também no Outlook ou no telemóvel. */
export async function sendMail(c:ChannelRow,o:{to:string,name:string,subject:string,body:string,refs:string[],messageId:string}):Promise<void>{
 const l=loginOf(c),text=l.signature?`${o.body}\n\n${l.signature}`:o.body,last=o.refs[o.refs.length-1];
 const {default:MailComposer}=await import("nodemailer/lib/mail-composer");
 const raw=await new MailComposer({from:{name:l.fromName||"Umbral",address:l.address},to:{name:o.name,address:o.to},subject:o.subject,text,html:`<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5">${esc(text).replace(/\n/g,"<br>")}</div>`,messageId:o.messageId,...(last?{inReplyTo:last,references:o.refs.join(" ")}:{})}).compile().build();
 try{const t=await mailer(l);await t.sendMail({envelope:{from:l.address,to:[o.to]},raw});t.close()}catch(e){console.error("Inbox SMTP",e instanceof Error?e.message:e);throw new InboxError(mailProblem(e,"enviar"))}
 try{const c=await connect(l);const sent=(await c.list()).find(f=>f.specialUse==="\\Sent")?.path;if(sent)await c.append(sent,raw,["\\Seen"]);await c.logout().catch(()=>{})}catch(e){console.error("Inbox sent copy",e instanceof Error?e.message:e)}
}
/** Vai buscar um anexo ao email original. */
export async function mailFile(source:{account?:string,path:string,validity:string,uid:number},index:number){
 const l=loginOf(await needChannel(source.account||"email","Email"));let c:ImapFlow|null=null;
 try{
  c=await connect(l);const box=await c.mailboxOpen(source.path,{readOnly:true});
  if(String(box.uidValidity)!==source.validity)throw new InboxError("Este email já não está no mesmo sítio da caixa. Abre-o no teu programa de email.",404);
  const m=await c.fetchOne(String(source.uid),{source:true},{uid:true});if(!m||!m.source)throw new InboxError("Este email já foi apagado ou mudado de pasta. Abre-o no teu programa de email.",404);
  const f=(await parse(m.source)).attachments[index];if(!f)throw new InboxError("Este anexo já não existe.",404);
  return {name:f.filename||"anexo",type:f.mimeType,data:typeof f.content==="string"?new TextEncoder().encode(f.content):new Uint8Array(f.content as ArrayBuffer)};
 }catch(e){if(e instanceof InboxError)throw e;throw new InboxError(mailProblem(e,"ler"))}finally{c?.close()}
}
