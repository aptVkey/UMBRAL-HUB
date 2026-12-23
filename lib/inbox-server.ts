import {database} from "@/db/raw";
import type {Access} from "./access-server";
import {emailConfigured,emailParts,emailShell,sendEmail} from "./email";
import {CHANNEL_NAME,channelLabel,MAX_TEXT,replyWindow,VIEWS,type Boot,type ChannelInput,type ChannelState,type GuestInfo,type InChannel,type Message,type Reply,type Thread,type ThreadList,type View} from "./inbox";
import {dropChannel,GUEST_MATCH,InboxError,isUp,loadChannel,loadChannels,mark,needChannel,noteChannel,oneLine,placeChannel,storeChannel,unmark,type ChannelRow,type Place} from "./inbox-store";
import {mailFile,sendMail,testEmail} from "./inbox-email";
import {loadDesk,responsible,seesAll,teamFilter,teamsOf,visible,type Desk} from "./inbox-desk";
import {connect360,connectMeta,hook360,metaFile,sendMeta} from "./inbox-meta";
import {newId} from "./property";
import {guestScope,PLAIN,scope,words} from "./reservation-server";
import {saveLead,teamNames} from "./crm-server";
import {loadSiteContent} from "./site-server";

/** Reservas → Comunicação: o que a equipa vê e faz. */
const GONE="Esta conversa já não existe ou não tens acesso a ela.";
const VIEW_SQL:Record<View,string>={open:"NOT t.auto AND t.status='open'",mine:"NOT t.auto AND t.status<>'done' AND t.assignee=?",waiting:"NOT t.auto AND t.status='waiting'",done:"NOT t.auto AND t.status='done'",auto:"t.auto"};
const THREAD=`SELECT t.id,t.channel,t.name,t.email,t.phone,t.handle,t.subject,t.status,t.auto,t.unread,t.assignee,COALESCE((SELECT m.name FROM team_members m WHERE m.email=t.assignee LIMIT 1),t.assignee) AS "assigneeName",COALESCE(t.property_id,'') AS "propertyId",COALESCE((SELECT p.name FROM properties p WHERE p.id=t.property_id),'') AS property,COALESCE(t.guest_id,'') AS "guestId",COALESCE(t.lead_id,'') AS "leadId",COALESCE(t.channel_id,'') AS "channelId",COALESCE(t.pole_id,'') AS "poleId",COALESCE(t.team_id,'') AS "teamId",t.preview,t.last_dir AS "lastDir",t.last_at AS "lastAt",t.last_in_at AS "lastInAt" FROM inbox_threads t`;

export async function listThreads(a:Access,q:{view:View,channel:InChannel|"",account:string,team:string,query:string,limit:number}):Promise<ThreadList>{
 const db=database(),desk=await loadDesk(),v=visible(a,desk),find=words(q.query),mine=q.view==="mine"?[a.email]:[];
 const hay=PLAIN("t.name||' '||t.email||' '||t.phone||' '||t.handle||' '||t.subject||' '||regexp_replace(t.phone,'[^0-9+]','','g')"),team=teamFilter(desk,q.team),ch={sql:`${q.channel?"t.channel=?":"TRUE"} AND ${q.account?"t.channel_id=?":"TRUE"} AND ${team.sql}`,params:[...(q.channel?[q.channel]:[]),...(q.account?[q.account]:[]),...team.params]};
 // A pesquisa procura em todas as pastas: quem procura um nome não sabe em que estado ficou a conversa.
 const where=find.length?find.map(()=>`(strpos(${hay},?)>0 OR EXISTS(SELECT 1 FROM inbox_messages m WHERE m.thread_id=t.id AND strpos(${PLAIN("m.body")},?)>0))`).join(" AND "):VIEW_SQL[q.view],params=find.length?find.flatMap(w=>[w,w]):mine;
 const [list,counts]=await db.batch([
  db.prepare(`${THREAD} WHERE ${v.sql} AND ${ch.sql} AND ${where} ORDER BY t.last_at DESC,t.id LIMIT ${q.limit+1}`).bind(...v.params,...ch.params,...params),
  db.prepare(`SELECT ${VIEWS.map(k=>`COUNT(*) FILTER (WHERE ${VIEW_SQL[k]})::int AS ${k==="open"?"n_open":k}`).join(",")} FROM inbox_threads t WHERE ${v.sql} AND ${ch.sql}`).bind(a.email,...v.params,...ch.params)]);
 const c=counts.results[0] as Record<string,number>,rows=(list.results as unknown as Thread[]).map(t=>({...t,teams:responsible(desk,t)}));
 return {threads:rows.slice(0,q.limit),more:rows.length>q.limit,counts:{open:c.n_open,mine:c.mine,waiting:c.waiting,done:c.done,auto:c.auto}};
}
/** Conversas por responder com mensagens por ler: o número ao lado de "Comunicação" no menu. */
export async function unreadCount(a:Access){const v=visible(a,await loadDesk());return (await database().prepare(`SELECT COUNT(*)::int AS n FROM inbox_threads t WHERE NOT t.auto AND t.status='open' AND t.unread>0 AND ${v.sql}`).bind(...v.params).first<{n:number}>())?.n||0}
async function findThread(a:Access,id:string,desk?:Desk):Promise<Thread|null>{const d=desk||await loadDesk(),v=visible(a,d),t=await database().prepare(`${THREAD} WHERE t.id=? AND ${v.sql}`).bind(id,...v.params).first<Thread>();return t&&{...t,teams:responsible(d,t)}}
type MessageRow=Message&{attachments:{name:string,type:string,size:number,index:number}[]};
export async function threadDetail(a:Access,id:string):Promise<{thread:Thread,messages:Message[],guest:GuestInfo|null}|null>{
 const t=await findThread(a,id);if(!t)return null;
 const db=database(),s=guestScope(a),r=scope(a,"rr.property_id"),stay=(cond:string,order:string)=>`(SELECT jsonb_build_object('number',x.number,'property',(SELECT p.name FROM properties p WHERE p.id=rr.property_id),'arrival',rr.arrival::text,'departure',rr.departure::text) FROM reservations x JOIN reservation_rooms rr ON rr.reservation_id=x.id WHERE x.guest_id=g.id AND rr.status<>'cancelled' AND ${cond} AND ${r.sql} ORDER BY ${order} LIMIT 1)`;
 const [m,g]=await db.batch([
  db.prepare("SELECT * FROM (SELECT id,dir,body,attachments,author,status,error,at FROM inbox_messages WHERE thread_id=? ORDER BY at DESC,id DESC LIMIT 300) z ORDER BY z.at,z.id").bind(id),
  // A ficha pode ter sido criada depois da conversa: procura-se sempre pelo contacto.
  db.prepare(`SELECT g.id,trim(g.first_name||' '||g.last_name) AS name,(SELECT COUNT(DISTINCT x.id) FROM reservations x JOIN reservation_rooms rr ON rr.reservation_id=x.id WHERE x.guest_id=g.id AND rr.status<>'cancelled' AND ${r.sql})::int AS stays,${stay("rr.departure>=current_date","rr.arrival")} AS next,${stay("rr.departure<current_date","rr.departure DESC")} AS last FROM guests g WHERE g.id=COALESCE((SELECT z.guest_id FROM inbox_threads z WHERE z.id=?),${GUEST_MATCH}) AND ${s.sql}`)
   .bind(...r.params,...r.params,...r.params,id,t.email,t.email,t.phone,t.phone,...s.params)]);
 return {thread:t,guest:(g.results[0] as unknown as GuestInfo)||null,messages:(m.results as unknown as MessageRow[]).map(x=>({...x,attachments:x.attachments.map(({name,type,size,index})=>({name,type,size,index}))}))};
}
type Fail={ok:false,status:number,error:string};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
export async function patchThread(a:Access,p:{id:string,status?:string,assignee?:string,propertyId?:string,teamId?:string,auto?:boolean,unread?:boolean}):Promise<{ok:true,/** Ainda está à vista de quem a mudou. */visible:boolean}|Fail>{
 const desk=await loadDesk(),before=await findThread(a,p.id,desk);if(!before)return fail(404,GONE);
 const team=p.teamId?desk.teams.find(t=>t.id===p.teamId):null;if(p.teamId&&!team)return fail(409,"Esta equipa já não existe. Atualiza a página.");
 if(p.propertyId&&a.propertyIds&&!a.propertyIds.includes(p.propertyId))return fail(403,"O teu acesso está limitado a alguns alojamentos.");
 if(p.assignee&&!(await teamNames("inbox")).some(m=>m.email===p.assignee))return fail(400,"Esta pessoa não tem acesso à Comunicação.");
 const set:string[]=[],v:unknown[]=[];
 if(p.status!==undefined){set.push("status=?");v.push(p.status);if(p.status==="done")set.push("unread=0")}
 if(p.assignee!==undefined){set.push("assignee=?");v.push(p.assignee)}
 if(p.propertyId!==undefined){set.push("property_id=?");v.push(p.propertyId||null)}
 if(p.auto!==undefined){set.push("auto=?");v.push(p.auto)}
 if(p.unread!==undefined)set.push(p.unread?"unread=GREATEST(unread,1)":"unread=0");
 if(p.teamId!==undefined){set.push("team_id=?");v.push(p.teamId||null)}
 const db=database(),moved=team&&team.id!==before.teamId;
 // Ao mudar de equipa, deixa de estar entregue a quem não faz parte dela.
 if(moved&&p.assignee===undefined&&before.assignee&&!team.emails.includes(before.assignee))set.push("assignee=''");
 if(set.length)await db.batch([db.prepare(`UPDATE inbox_threads SET ${set.join(",")} WHERE id=?`).bind(...v,p.id),
  ...(moved?[db.prepare("INSERT INTO inbox_messages(id,thread_id,dir,body,author) VALUES(?,?,'note',?,?)").bind(crypto.randomUUID(),p.id,`Conversa passada para a equipa ${team.name}.`,oneLine(a.name,160))]:[])]);
 return {ok:true,visible:p.teamId===undefined&&p.propertyId===undefined&&p.assignee===undefined||!!await findThread(a,p.id,desk)};
}

const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]!);
/** Responde por email: pela caixa de reservas se estiver ligada; se não, pelo serviço de envio do Hub, com as respostas a irem para o email do site. */
async function byEmail(t:Thread,body:string,messageId:string,mailbox:ChannelRow|null){
 if(!t.email)throw new InboxError("Esta conversa não tem email para onde responder.",400);
 const subject=/^(re|fw|fwd|enc)\s*:/i.test(t.subject)?t.subject:`Re: ${t.subject||"A sua mensagem à Umbral"}`;
 if(mailbox){
  const {results}=await database().prepare("SELECT external_id AS id FROM inbox_messages WHERE thread_id=? AND external_id LIKE '%<%>' AND external_id<>? AND status<>'failed' ORDER BY at DESC LIMIT 15").bind(t.id,mark(mailbox.id,messageId)).all<{id:string}>();
  return sendMail(mailbox,{to:t.email,name:t.name,subject,body,refs:results.map(r=>unmark(mailbox.id,r.id)).filter(x=>x.startsWith("<")).reverse(),messageId});
 }
 if(!emailConfigured())throw new InboxError("Ainda não há email ligado. Um administrador pode ligar a caixa de reservas em Canais.",409);
 const r=await sendEmail({to:t.email,subject:oneLine(subject,180),html:emailShell({title:esc(subject),preheader:esc(oneLine(body,80)),content:emailParts.para(esc(body).replace(/\n/g,"<br>")),footerHtml:"Umbral"}),text:body,replyTo:(await loadSiteContent()).email||undefined,fromName:"Umbral",idempotencyKey:messageId});
 if(!r.ok)throw new InboxError("O email não foi enviado. Tenta novamente.");
}
/**
 * Caixa por onde sai a resposta. Um email responde sempre pela caixa onde entrou. O formulário e o chat do site respondem pela caixa do alojamento
 * ou da equipa responsável; se não houver, por uma caixa geral (sem equipa nem alojamento). Nunca pela caixa de outra equipa.
 */
async function mailboxFor(t:Thread,desk:Desk):Promise<ChannelRow|null>{
 if(t.channel==="email")return needChannel(t.channelId,"Email");
 const all=(await loadChannels()).filter(c=>c.kind==="email"&&isUp(c)),of=(c:ChannelRow)=>desk.channels.get(c.id)||[];
 return all.find(c=>t.propertyId&&c.propertyId===t.propertyId)||all.find(c=>!c.propertyId&&of(c).some(x=>t.teams.includes(x)))||all.find(c=>!c.propertyId&&!of(c).length)||null;
}
/** Visitante ausente do chat há mais de minuto e meio: a resposta segue também por email. */
const CHAT_AWAY="90 seconds";
export async function sendMessage(a:Access,p:{id:string,threadId:string,body:string,note:boolean}):Promise<{ok:true}|Fail>{
 const desk=await loadDesk(),t=await findThread(a,p.threadId,desk);if(!t)return fail(404,GONE);
 const db=database(),me=oneLine(a.name,160);
 if(p.note){await db.prepare("INSERT INTO inbox_messages(id,thread_id,dir,body,author) VALUES(?,?,'note',?,?) ON CONFLICT (id) DO NOTHING").bind(p.id,t.id,p.body,me).run();return {ok:true}}
 if(p.body.length>MAX_TEXT[t.channel])return fail(400,`No canal ${CHANNEL_NAME[t.channel]} cada mensagem pode ter até ${MAX_TEXT[t.channel].toLocaleString("pt-PT")} caracteres.`);
 if(!replyWindow(t).open)return fail(409,"Já passou o prazo para responder a esta conversa. O cliente tem de voltar a escrever.");
 let mailbox:ChannelRow|null=null;
 if(t.channel==="email"||t.channel==="form"||t.channel==="chat")try{mailbox=await mailboxFor(t,desk)}catch(e){if(e instanceof InboxError)return fail(e.status,e.message);throw e}
 const messageId=`<${p.id}@${mailbox?.config.address.split("@")[1]||"umbral-hub"}>`,mail=t.channel==="email"||t.channel==="form",mailId=mark(mailbox?.id||"",messageId);
 // Reserva a mensagem antes de enviar: um segundo clique, ou outra janela, não a envia outra vez. Só uma que falhou pode ser repetida.
 const claim=await db.prepare("INSERT INTO inbox_messages(id,thread_id,external_id,dir,body,author,status) VALUES(?,?,?,'out',?,?,'sending') ON CONFLICT (id) DO UPDATE SET status='sending',error='',at=now(),body=EXCLUDED.body WHERE inbox_messages.status='failed' AND inbox_messages.thread_id=EXCLUDED.thread_id").bind(p.id,t.id,mail?mailId:null,p.body,me).run();
 if(!claim.meta.changes)return fail(409,"Esta mensagem já foi enviada.");
 let external="",author=me;
 try{
  if(mail)await byEmail(t,p.body,messageId,mailbox);
  else if(t.channel==="chat"){
   const away=await db.prepare(`SELECT COALESCE(seen_at<now()-interval '${CHAT_AWAY}',true) AS away FROM inbox_threads WHERE id=?`).bind(t.id).first<{away:boolean}>();
   if(away?.away){author=`${me} · visitante ausente`;if(t.email&&(mailbox||emailConfigured())){await byEmail(t,p.body,messageId,mailbox);external=mailId;author=`${me} · também por email`}}
  }else{
   const to=await db.prepare("SELECT external_id AS id FROM inbox_threads WHERE id=?").bind(t.id).first<{id:string}>();
   external=await sendMeta(t.channelId,t.channel as "whatsapp"|"instagram"|"facebook",unmark(t.channelId,to!.id),p.body,t.lastInAt?Date.parse(t.lastInAt):0);
  }
 }catch(e){
  const error=e instanceof InboxError?e.message:"Não foi possível enviar. Tenta novamente.";if(!(e instanceof InboxError))console.error("Inbox send",e);
  await db.prepare("UPDATE inbox_messages SET status='failed',error=? WHERE id=?").bind(error.slice(0,400),p.id).run();
  return fail(e instanceof InboxError?e.status:502,error);
 }
 await db.batch([
  // O aviso da própria plataforma pode ter chegado primeiro e criado uma cópia desta mensagem.
  ...(external?[db.prepare("DELETE FROM inbox_messages WHERE external_id=? AND id<>? AND dir='out'").bind(external,p.id),db.prepare("UPDATE inbox_messages SET external_id=? WHERE id=?").bind(external,p.id)]:[]),
  db.prepare("UPDATE inbox_messages SET status=CASE WHEN status='sending' THEN 'sent' ELSE status END,author=? WHERE id=?").bind(author,p.id),
  db.prepare("UPDATE inbox_threads SET status='waiting',auto=false,unread=0,last_dir='out',last_at=now(),preview=?,assignee=CASE WHEN assignee='' THEN ? ELSE assignee END WHERE id=?").bind(oneLine(p.body,160),a.email,t.id)]);
 return {ok:true};
}
/** Passa o pedido para o quadro de leads do CRM, com o contacto já preenchido. */
export async function threadToLead(a:Access,threadId:string):Promise<{ok:true}|Fail>{
 if(a.areas.crm!=="edit")return fail(403,"Precisas de acesso de edição ao CRM para criar um lead.");
 const t=await findThread(a,threadId);if(!t)return fail(404,GONE);if(t.leadId)return fail(409,"Esta conversa já tem um lead.");
 const db=database(),x=await db.prepare("SELECT t.external_id AS ext,(SELECT m.body FROM inbox_messages m WHERE m.thread_id=t.id AND m.dir='in' ORDER BY m.at LIMIT 1) AS body FROM inbox_threads t WHERE t.id=?").bind(t.id).first<{ext:string,body:string|null}>();
 const id=newId(),r=await saveLead(a,{id,version:0,name:t.name||t.email||t.phone||t.handle||"Sem nome",company:"",email:t.email,phone:t.phone,stage:"new",source:t.channel==="whatsapp"?"WhatsApp":t.channel==="email"?"Email":t.channel==="instagram"||t.channel==="facebook"?"Redes sociais":"Site",propertyId:t.propertyId,arrival:"",departure:"",people:null,valueCents:null,notes:[t.subject,x?.body||""].filter(Boolean).join("\n\n").slice(0,5000),owner:a.email,siteMessageId:t.channel==="form"?x!.ext:null});
 if(!r.ok)return r;
 await db.prepare("UPDATE inbox_threads SET lead_id=? WHERE id=?").bind(id,t.id).run();return {ok:true};
}
export async function attachment(a:Access,messageId:string,index:number):Promise<{name:string,type:string,data:Uint8Array}|null>{
 const m=await database().prepare("SELECT thread_id,attachments,source FROM inbox_messages WHERE id=?").bind(messageId).first<{thread_id:string,attachments:{name:string,type:string,index:number,ref?:string}[],source:{account?:string,path:string,validity:string,uid:number}|null}>();
 const t=m&&await findThread(a,m.thread_id),f=m?.attachments.find(x=>x.index===index);if(!m||!t||!f)return null;
 if(t.channel==="email"||m.source){if(!m.source)throw new InboxError("Este anexo só existe na caixa de email.",404);return mailFile(m.source,index)}
 if(!f.ref)throw new InboxError("Este ficheiro só pode ser visto na aplicação de origem.",404);
 const d=await metaFile(t.channelId,t.channel,f.ref);return {name:f.name,type:d.type||f.type,data:d.data};
}

/* ---------- Respostas rápidas ---------- */
const replies=async()=>(await database().prepare("SELECT id,title,body FROM inbox_replies ORDER BY lower(title)").all<Reply>()).results;
export async function saveReply(a:Access,r:Reply):Promise<{replies:Reply[]}>{await database().prepare("INSERT INTO inbox_replies(id,title,body,updated_by) VALUES(?,?,?,?) ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title,body=EXCLUDED.body,updated_by=EXCLUDED.updated_by,updated_at=now()").bind(r.id,r.title,r.body,a.email).run();return {replies:await replies()}}
export async function deleteReply(id:string):Promise<{replies:Reply[]}>{await database().prepare("DELETE FROM inbox_replies WHERE id=?").bind(id).run();return {replies:await replies()}}

/* ---------- Canais ---------- */
/** O endereço ou o número identificam o canal para a equipa; o resto da ligação só segue para administradores. */
const shown=(c:ChannelRow,full:boolean):Record<string,string>=>full||c.kind==="chat"?c.config:Object.fromEntries(Object.entries(c.config).filter(([k])=>["address","number","name","via"].includes(k)));
export async function channelStates(full:boolean,desk?:Desk):Promise<ChannelState[]>{
 const [rows,d,used]=await Promise.all([loadChannels(),desk||loadDesk(),database().prepare("SELECT DISTINCT channel_id AS id FROM inbox_threads WHERE channel_id IS NOT NULL").all<{id:string}>()]);
 const out=rows.map((c):ChannelState=>({id:c.id,kind:c.kind,name:c.name,enabled:c.enabled,ready:c.enabled&&(c.kind==="chat"||isUp(c)),config:shown(c,full),teamIds:d.channels.get(c.id)||[],propertyId:c.propertyId,okAt:c.okAt,error:c.enabled?c.error:"",used:used.results.some(u=>u.id===c.id)}));
 return out.some(c=>c.kind==="chat")?out:[...out,{id:"chat",kind:"chat",name:"",enabled:false,ready:false,config:{},teamIds:[],propertyId:"",okAt:null,error:"",used:false}];
}
export async function boot(a:Access):Promise<Boot>{
 const desk=await loadDesk(),[team,rs,channels]=await Promise.all([teamNames("inbox"),replies(),channelStates(a.isAdmin,desk)]),all=seesAll(a,desk),mine=all?[]:teamsOf(desk,a.email).map(t=>t.id);
 return {me:a.email,canEdit:a.areas.inbox==="edit",canLead:a.areas.crm==="edit",isAdmin:a.isAdmin,team,replies:rs,poles:desk.poles,wide:all&&desk.teams.length>0,
  properties:desk.props.filter(p=>p.active&&(a.propertyIds===null||a.propertyIds.includes(p.id))).map(({id,name,poleId})=>({id,name,poleId})),
  teams:desk.teams.map(t=>({id:t.id,name:t.name,poleId:t.poleId,emails:t.emails,mine:mine.includes(t.id)})),
  // Quem está em equipas só vê os canais que lhes pertencem e os que são de todos.
  channels:!all?channels.filter(c=>{const r=responsible(desk,{propertyId:c.propertyId,channelId:c.id,poleId:""});return !r.length||r.some(x=>mine.includes(x))}):channels};
}
const KEY:Record<ChannelInput["kind"],string>={email:"address",whatsapp:"phoneId",meta:"pageId",chat:""};
/** Testa a ligação antes de guardar. Um segredo em branco mantém o que já está guardado, mas nunca é enviado para outro servidor. */
export async function connectChannel(a:Access,v:ChannelInput,origin=""):Promise<void>{
 const all=await loadChannels(),old=all.find(c=>c.id===v.id),place:Place={name:v.name,propertyId:v.propertyId,teamIds:v.teamIds};
 if(old&&old.kind!==v.kind)throw new InboxError("Este canal é de outro tipo.",400);
 if(v.kind==="chat")return storeChannel("chat","chat",{...place,name:"",propertyId:""},{from:v.from,to:v.to},null,a.email,v.enabled);
 const sameNumber=(n:string)=>{const d=n.replace(/\D/g,""),t=d&&all.find(c=>c.id!==v.id&&c.kind==="whatsapp"&&c.enabled&&(c.config.number||"").replace(/\D/g,"")===d);if(t)throw new InboxError(`Este número já está ligado em “${channelLabel(t)}”. Podes pôr várias equipas no mesmo canal.`,409)};
 if(v.kind==="whatsapp"&&v.via==="360dialog"){
  const token=v.token||(old?.config.via==="360dialog"?old.secret.token:"")||"";if(!token)throw new InboxError("Falta a chave da API da 360dialog.",400);
  const config=await connect360(token);sameNumber(config.number);
  // Primeiro guarda-se: o histórico do telemóvel começa a chegar assim que a 360dialog souber o endereço, e só é enviado uma vez.
  await storeChannel(v.id,"whatsapp",place,config,{token},a.email);
  try{await hook360(v.id,token,origin)}catch(e){if(old)await noteChannel(v.id,"A 360dialog não aceitou o endereço do Hub. Volta a testar a ligação.");else await dropChannel(v.id,a.email);throw e}
  return;
 }
 const twin=all.find(c=>c.id!==v.id&&c.kind===v.kind&&c.enabled&&c.config[KEY[v.kind]]===(v as unknown as Record<string,string>)[KEY[v.kind]]);
 if(twin)throw new InboxError(`${v.kind==="email"?"Esta caixa":v.kind==="whatsapp"?"Este número":"Esta página"} já está ligada em “${channelLabel(twin)}”. Podes pôr várias equipas no mesmo canal.`.replace("Este número já está ligada","Este número já está ligado"),409);
 if(v.kind==="email"){
  const same=!!old&&old.config.imapHost===v.imapHost&&old.config.smtpHost===v.smtpHost&&(old.config.user||old.config.address)===(v.user||v.address),password=v.password||(same?old.secret.password:"");
  if(!password)throw new InboxError(old?.secret.password?"Mudaste o servidor ou o utilizador: escreve outra vez a palavra-passe.":"Escreve a palavra-passe da caixa de email.",400);
  await testEmail(v,password);
  return storeChannel(v.id,"email",place,{address:v.address,fromName:v.fromName,user:v.user,imapHost:v.imapHost,smtpHost:v.smtpHost,smtpPort:v.smtpPort,signature:v.signature},{password},a.email,true,!same);
 }
 // O token de uma página só serve para ela; o do WhatsApp e o segredo da app podem ser os mesmos de outro canal.
 const src=v.from?all.find(c=>c.id===v.from&&(c.kind==="whatsapp"||c.kind==="meta")):undefined;
 const kept=old?.config.via==="360dialog"?undefined:old;
 const token=v.token||kept?.secret.token||(v.kind==="whatsapp"&&src?.kind==="whatsapp"&&src.config.via!=="360dialog"?src.secret.token:"")||"",appSecret=v.appSecret||kept?.secret.appSecret||src?.secret.appSecret||"";
 if(!token||!appSecret)throw new InboxError(token?"Falta o segredo da app da Meta.":"Falta o token de acesso da Meta.",400);
 const config=await connectMeta(v,token);if(v.kind==="whatsapp")sameNumber(config.number);await storeChannel(v.id,v.kind,place,config,{token,appSecret},a.email);
}
/** Muda o nome, as equipas ou o alojamento sem mexer na ligação. */
export async function setPlace(a:Access,v:{id:string}&Place){if(!await loadChannel(v.id))throw new InboxError("Este canal já não existe.",404);await placeChannel(v.id,v,a.email)}
export const disconnectChannel=(a:Access,id:string)=>dropChannel(id,a.email);
