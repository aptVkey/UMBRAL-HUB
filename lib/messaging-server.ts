import {z} from "zod";
import {database} from "@/db/raw";
import {matchingIds} from "./crm-server";
import type {Access} from "./access-server";
import {appUrl,emailConfigured,logoUrl,sendEmail} from "./email";
import {branchSchema,checkinSchema,contentSchema,guestLang,historySchema,isRelay,listFilterSchema,needsBooking,needsCheckinLink,showsCodes,waPhone,type Channel,type Content,type Flow,type FlowInput,type ListFilter,type ListInput,type MsgLang,type Person,type SavedList,type SendStatus,type Sent,type Template,type TemplateInput,type Upcoming} from "./messaging";
import {dueMessages,lisbonDate,overall,type Booking,type Cleaning,type Due} from "./messaging-engine";
import {hideCodes,renderMessage,sampleCtx,waLink,type Ctx} from "./messaging-render";
import {journeyBranches,SEED_TEMPLATES} from "./messaging-seed";
import {brochurePath,newId} from "./property";
import {addDays,nightsBetween,type Status} from "./reservation";

type Fail={ok:false,status:number,error:string};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
const CHANGED="Isto foi alterado noutra janela. Atualiza a página para veres a versão atual.";
/** Alojamentos a que a pessoa está limitada, em JSON; vazio quando vê todos. */
const scopeOf=(a:Access)=>a.propertyIds===null?"":JSON.stringify(a.propertyIds);

/* ---------- Modelos ---------- */
type TemplateRow={id:string,name:string,channel:Channel,content:unknown,version:number,updated_at:string,used:number};
const toTemplate=(r:TemplateRow):Template=>({id:r.id,name:r.name,channel:r.channel,content:contentSchema.parse(r.content),version:r.version,updatedAt:r.updated_at,used:r.used});
const USED="(SELECT COUNT(*) FROM msg_flows f,jsonb_array_elements(f.branches) b,jsonb_array_elements(b->'steps') s WHERE s->>'templateId'=t.id)::int";
export async function listTemplates():Promise<Template[]>{
 const {results}=await database().prepare(`SELECT t.id,t.name,t.channel,t.content,t.version,t.updated_at,${USED} AS used FROM msg_templates t ORDER BY t.channel,t.name`).all<TemplateRow>();
 return results.map(toTemplate);
}
export async function saveTemplate(a:Access,t:TemplateInput):Promise<{ok:true}|Fail>{
 const db=database(),v=[t.name,t.channel,JSON.stringify(t.content),a.email];
 const r=t.version===0?await db.prepare("INSERT INTO msg_templates(name,channel,content,updated_by,id) VALUES(?,?,?::jsonb,?,?) ON CONFLICT (id) DO NOTHING").bind(...v,t.id).run()
  :await db.prepare("UPDATE msg_templates SET name=?,channel=?,content=?::jsonb,updated_by=?,updated_at=now(),version=version+1 WHERE id=? AND version=?").bind(...v,t.id,t.version).run();
 return r.meta.changes?{ok:true}:fail(409,CHANGED);
}
export async function deleteTemplate(id:string):Promise<{ok:true}|Fail>{
 const r=await database().prepare(`DELETE FROM msg_templates t WHERE t.id=? AND ${USED}=0`).bind(id).run();
 return r.meta.changes?{ok:true}:fail(409,"Este modelo está a ser usado num fluxo. Retira-o primeiro do fluxo.");
}

/* ---------- Fluxos ---------- */
type FlowRow={id:string,name:string,description:string,active:boolean,activated_at:string|null,property_ids:string[],branches:unknown,version:number};
const toFlow=(r:FlowRow,sent:Record<string,number>={}):Flow=>({id:r.id,name:r.name,description:r.description,active:r.active,activatedAt:r.activated_at,propertyIds:r.property_ids||[],branches:z.array(branchSchema).parse(r.branches),version:r.version,sent});
const FLOW="id,name,description,active,activated_at,property_ids,branches,version";
export async function listFlows():Promise<Flow[]>{
 const db=database(),[flows,counts]=await db.batch([db.prepare(`SELECT ${FLOW} FROM msg_flows ORDER BY created_at`),db.prepare("SELECT flow_id,step_id,COUNT(*)::int AS n FROM msg_sends WHERE status='sent' AND flow_id IS NOT NULL GROUP BY 1,2")]);
 return (flows.results as unknown as FlowRow[]).map(f=>toFlow(f,Object.fromEntries((counts.results as {flow_id:string,step_id:string,n:number}[]).filter(c=>c.flow_id===f.id).map(c=>[c.step_id,c.n]))));
}
export async function saveFlow(a:Access,f:FlowInput):Promise<{ok:true}|Fail>{
 const db=database(),used=[...new Set(f.branches.flatMap(b=>b.steps.map(s=>s.templateId)))];
 if(used.length){const row=await db.prepare("SELECT COUNT(*)::int AS n FROM msg_templates WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb))").bind(JSON.stringify(used)).first<{n:number}>();if(row?.n!==used.length)return fail(409,"Um dos modelos já não existe. Escolhe outro.")}
 const v=[f.name,f.description,JSON.stringify(f.propertyIds),JSON.stringify(f.branches),a.email];
 const r=f.version===0?await db.prepare("INSERT INTO msg_flows(name,description,property_ids,branches,updated_by,id) VALUES(?,?,?::jsonb,?::jsonb,?,?) ON CONFLICT (id) DO NOTHING").bind(...v,f.id).run()
  :await db.prepare("UPDATE msg_flows SET name=?,description=?,property_ids=?::jsonb,branches=?::jsonb,updated_by=?,updated_at=now(),version=version+1 WHERE id=? AND version=?").bind(...v,f.id,f.version).run();
 return r.meta.changes?{ok:true}:fail(409,CHANGED);
}
/** Ativar marca o momento a partir do qual o fluxo conta: nada do que já passou é enviado. */
export async function setFlowActive(a:Access,id:string,version:number,active:boolean):Promise<{ok:true}|Fail>{
 // Regista primeiro o estado atual das reservas, para mudanças antigas não parecerem novas.
 if(active)await loadBookings();
 const r=await database().prepare(`UPDATE msg_flows SET active=?,activated_at=${active?"now()":"NULL"},updated_by=?,updated_at=now(),version=version+1 WHERE id=? AND version=?`).bind(active,a.email,id,version).run();
 return r.meta.changes?{ok:true}:fail(409,CHANGED);
}
export async function deleteFlow(id:string):Promise<{ok:true}|Fail>{
 const r=await database().prepare("DELETE FROM msg_flows WHERE id=? AND NOT active").bind(id).run();
 return r.meta.changes?{ok:true}:fail(409,"Pausa o fluxo antes de o apagar.");
}
/** Cria o fluxo «Jornada do hóspede», pausado, com os seus modelos. */
export async function createJourney(a:Access):Promise<{ok:true,id:string}>{
 const db=database(),ids=new Map(SEED_TEMPLATES.map(t=>[t.key,newId()])),id=newId();
 await db.batch([
  ...SEED_TEMPLATES.map(t=>db.prepare("INSERT INTO msg_templates(id,name,channel,content,updated_by) VALUES(?,?,?,?::jsonb,?)").bind(ids.get(t.key),"Jornada · "+t.name,t.channel,JSON.stringify(t.content),a.email)),
  db.prepare("INSERT INTO msg_flows(id,name,description,branches,updated_by) VALUES(?,?,?,?::jsonb,?)").bind(id,"Jornada do hóspede","Confirmação, check-in online, chegada, códigos de acesso, acompanhamento, véspera de saída e avaliação.",JSON.stringify(journeyBranches(k=>ids.get(k)!,newId)),a.email)]);
 return {ok:true,id};
}

/* ---------- Reservas ---------- */
type PropertyInfo={id:string,name:string,city:string,address:string,phone:string,email:string,review:string,guide:boolean,policies:Record<string,string>};
async function loadProperties(ids:string[]):Promise<Map<string,PropertyInfo>>{
 if(!ids.length)return new Map();
 const {results}=await database().prepare("SELECT id,name,payload::jsonb->>'city' AS city,payload::jsonb->>'address' AS address,payload::jsonb->>'postal' AS postal,payload::jsonb->>'phone' AS phone,payload::jsonb->>'email' AS email,payload::jsonb->>'reviewLink' AS review,COALESCE((payload::jsonb->'guestbook'->>'published')::boolean,false) AS guide,payload::jsonb->'policies' AS policies FROM properties WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb))").bind(JSON.stringify(ids)).all<Omit<PropertyInfo,"policies">&{postal:string|null,policies:Record<string,string>|null}>();
 return new Map(results.map(p=>[p.id,{id:p.id,name:p.name,city:p.city||"",address:[p.address,[p.postal,p.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),phone:p.phone||"",email:p.email||"",review:/^https:\/\//.test(p.review||"")?p.review:"",guide:p.guide,policies:p.policies||{}}]));
}
/** Hora da ficha para a época da data (alta: abril a outubro). Sem hora na ficha, 15:00 e 11:00. */
function clock(p:PropertyInfo|undefined,key:"checkin"|"checkout",day:string){
 const m=Number(day.slice(5,7)),season=m>=4&&m<=10?"alta":"baixa",v=p?.policies[`${key}_${season}`]||p?.policies[key]||"";
 return /^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:key==="checkin"?"15:00":"11:00";
}
type RoomRow={reservation_id:string,property_id:string,unit_id:string,unit_number:string,arrival:string,departure:string,status:Status};
type HeadRow={id:string,number:number,created_at:string,email:string,phone:string,first_name:string,last_name:string,state:Status|null,since:string|null,confirmed_at:string|null,checkin_at:string|null};
type Loaded=Booking&{number:number,guest:string,phone:string};
/** Reservas recentes e futuras, com o estado atual registado. Um estado diferente do da última vez conta como mudança a partir de agora. */
async function loadBookings():Promise<Loaded[]>{
 const db=database(),since=addDays(lisbonDate(Date.now()),-100);
 const [heads,rooms]=await db.batch([
  db.prepare("SELECT r.id,r.number,r.created_at,g.email,g.phone,g.first_name,g.last_name,s.status AS state,s.since,s.confirmed_at,c.completed_at AS checkin_at FROM reservations r JOIN guests g ON g.id=r.guest_id LEFT JOIN msg_reservation_state s ON s.reservation_id=r.id LEFT JOIN online_checkins c ON c.reservation_id=r.id WHERE EXISTS(SELECT 1 FROM reservation_rooms x WHERE x.reservation_id=r.id AND x.departure>=?::date)").bind(since),
  db.prepare("SELECT rr.reservation_id,rr.property_id,rr.unit_id,rr.unit_number,rr.arrival,rr.departure,rr.status FROM reservation_rooms rr WHERE rr.reservation_id IN (SELECT x.reservation_id FROM reservation_rooms x WHERE x.departure>=?::date)").bind(since)]);
 const byRes=new Map<string,RoomRow[]>();for(const r of rooms.results as unknown as RoomRow[]){const l=byRes.get(r.reservation_id);if(l)l.push(r);else byRes.set(r.reservation_id,[r])}
 const props=await loadProperties([...new Set((rooms.results as unknown as RoomRow[]).map(r=>r.property_id))]),now=new Date().toISOString(),changed:{reservation_id:string,status:Status,since:string,confirmed_at:string|null}[]=[];
 const out=(heads.results as unknown as HeadRow[]).map((h):Loaded=>{
  const list=byRes.get(h.id)||[],status=overall(list.map(r=>r.status)),firm=status==="confirmed"||status==="checked_in"||status==="checked_out";
  let at=h.since||h.created_at,confirmed=h.confirmed_at;
  if(status!==h.state){at=h.state?now:h.created_at;confirmed=confirmed||(firm?at:null);changed.push({reservation_id:h.id,status,since:at,confirmed_at:confirmed})}
  const places=[...new Set(list.map(r=>r.property_id))].map(id=>{const own=list.filter(r=>r.property_id===id),p=props.get(id),first=own.reduce((m,r)=>r.arrival<m?r.arrival:m,own[0].arrival),last=own.reduce((m,r)=>r.departure>m?r.departure:m,own[0].departure);
   return {propertyId:id,inAt:clock(p,"checkin",first),outAt:clock(p,"checkout",last),rooms:own.map(r=>({unitId:r.unit_id,unitNumber:r.unit_number,arrival:r.arrival,departure:r.departure,status:r.status}))}});
  return {id:h.id,number:h.number,guest:`${h.first_name} ${h.last_name}`.trim(),phone:h.phone,createdAt:h.created_at,status,since:at,confirmedAt:confirmed,checkinAt:h.checkin_at,hasEmail:!!h.email,places};
 });
 if(changed.length)await db.prepare("INSERT INTO msg_reservation_state(reservation_id,status,since,confirmed_at) SELECT w.reservation_id,w.status,w.since,w.confirmed_at FROM jsonb_to_recordset(?::jsonb) AS w(reservation_id text,status text,since timestamptz,confirmed_at timestamptz) ON CONFLICT (reservation_id) DO UPDATE SET status=excluded.status,since=excluded.since,confirmed_at=excluded.confirmed_at").bind(JSON.stringify(changed)).run();
 return out;
}
async function loadCleanings():Promise<Cleaning[]>{
 const {results}=await database().prepare("SELECT id,unit_id,day,CASE WHEN status='done' THEN done_at END AS done_at FROM room_tasks WHERE kind='cleaning' AND unit_id<>'' AND day>=?::date").bind(addDays(lisbonDate(Date.now()),-3)).all<{id:string,unit_id:string,day:string,done_at:string|null}>();
 return results.map(r=>({id:r.id,unitId:r.unit_id,day:r.day,doneAt:r.done_at}));
}
async function loadCodes(properties:string[]){
 const db=database(),ids=JSON.stringify(properties),[units,general]=await db.batch([db.prepare("SELECT unit_id,code FROM unit_keysafes WHERE property_id IN (SELECT jsonb_array_elements_text(?::jsonb))").bind(ids),db.prepare("SELECT property_id,code FROM property_keysafe_general WHERE code<>'' AND property_id IN (SELECT jsonb_array_elements_text(?::jsonb))").bind(ids)]);
 return {units:new Map((units.results as {unit_id:string,code:string}[]).map(r=>[r.unit_id,r.code])),general:new Map((general.results as {property_id:string,code:string}[]).map(r=>[r.property_id,r.code]))};
}

/* ---------- Envio ---------- */
type SendRow={id:string,channel:Channel,template_id:string|null,flow_id:string|null,list_id:string|null,reservation_id:string|null,property_id:string|null,recipient:string,recipient_name:string,lang:MsgLang,attempts:number,provider_id:string};
/** Endereço pessoal do check-in online desta reserva; cria-o na primeira vez. */
async function checkinUrl(reservationId:string){
 const token=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join(""),db=database();
 const [,row]=await db.batch([db.prepare("INSERT INTO online_checkins(reservation_id,token) VALUES(?,?) ON CONFLICT (reservation_id) DO NOTHING").bind(reservationId,token),db.prepare("SELECT token,completed_at FROM online_checkins WHERE reservation_id=?").bind(reservationId)]);
 const r=row.results[0] as {token:string,completed_at:string|null};return {url:`${base()}/checkin/${r.token}`,pending:!r.completed_at};
}
const base=()=>appUrl()||"https://umbral-hub.vercel.app";
const spaced=(name:string)=>{const parts=name.trim().split(/\s+/);return {nome:parts[0]||"",apelido:parts.slice(1).join(" ")}};
/** Dados da reserva para a mensagem, sempre lidos no momento do envio. */
async function bookingCtx(reservationId:string,propertyId:string,c:Content):Promise<{ctx:Ctx,email:string,phone:string,lang:MsgLang,property:PropertyInfo,missing:string}|null>{
 const db=database(),[head,rooms]=await db.batch([
  db.prepare("SELECT r.number,r.adults,r.children,g.first_name,g.last_name,g.email,g.phone,g.nationality,g.country FROM reservations r JOIN guests g ON g.id=r.guest_id WHERE r.id=?").bind(reservationId),
  db.prepare("SELECT reservation_id,property_id,unit_id,unit_number,arrival,departure,status FROM reservation_rooms WHERE reservation_id=? AND property_id=? ORDER BY arrival,unit_number").bind(reservationId,propertyId)]);
 const h=head.results[0] as {number:number,adults:number,children:number,first_name:string,last_name:string,email:string,phone:string,nationality:string,country:string}|undefined,all=rooms.results as unknown as RoomRow[];
 const property=(await loadProperties([propertyId])).get(propertyId);if(!h||!all.length||!property)return null;
 const live=all.filter(r=>r.status!=="cancelled"&&r.status!=="no_show"),list=live.length?live:all;
 const arrival=list.reduce((m,r)=>r.arrival<m?r.arrival:m,list[0].arrival),departure=list.reduce((m,r)=>r.departure>m?r.departure:m,list[0].departure);
 const units=[...new Map(list.map(r=>[r.unit_id,r.unit_number]))];
 let general="",codes:{room:string,code:string}[]=[],missing="";
 if(showsCodes(c)&&live.length){
  const k=await loadCodes([propertyId]);general=k.general.get(propertyId)||"";
  codes=units.flatMap(([id,room])=>{const code=k.units.get(id);return code?[{room,code}]:[]});
  if(!general)missing=units.filter(([id])=>!k.units.get(id)).map(([,room])=>room).join(", ");
 }
 const link=needsCheckinLink(c)?await checkinUrl(reservationId):{url:"",pending:false},lang=guestLang({nationality:h.nationality,country:h.country,phone:h.phone});
 return {email:h.email,phone:h.phone,lang,property,missing,ctx:{nome:h.first_name.split(/\s+/)[0]||"",apelido:h.last_name,booking:{property:property.name,city:property.city,address:property.address,phone:property.phone,email:property.email,arrival,departure,inAt:clock(property,"checkin",arrival),outAt:clock(property,"checkout",departure),nights:nightsBetween(arrival,departure),people:h.adults+h.children,rooms:units.map(([,room])=>room),number:h.number,general,codes,
  checkinUrl:link.url,checkinPending:link.pending,guideUrl:property.guide?`${base()}${brochurePath(property.name)}?lang=${lang}`:"",reviewUrl:property.review,mapsUrl:`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([property.name,property.address].filter(Boolean).join(", "))}`}}};
}
type Outcome={status:SendStatus,error?:string,provider?:string,recipient?:string,name?:string,lang?:MsgLang,subject?:string,body?:string,retry?:boolean};
async function compose(row:Pick<SendRow,"channel"|"template_id"|"reservation_id"|"property_id"|"recipient"|"recipient_name"|"lang"|"id">){
 const t=row.template_id?await database().prepare("SELECT content FROM msg_templates WHERE id=?").bind(row.template_id).first<{content:unknown}>():null;
 if(!t)return {problem:{status:"error",error:"O modelo desta mensagem foi apagado."} as Outcome};
 const c=contentSchema.parse(t.content);
 if(!row.reservation_id){
  if(needsBooking(c))return {problem:{status:"error",error:"Este modelo usa dados da reserva e não serve para enviar a uma lista."} as Outcome};
  const ctx=spaced(row.recipient_name),unsubscribeUrl=`${base()}/cancelar/${row.id}`,r=renderMessage(row.channel,c,row.lang,ctx,{logo:logoUrl(),unsubscribeUrl});
  return {to:row.recipient,name:row.recipient_name,lang:row.lang,rendered:r,shown:r.text,fromName:"UMBRAL",replyTo:undefined as string|undefined,unsubscribeUrl};
 }
 const b=row.property_id?await bookingCtx(row.reservation_id,row.property_id,c):null;
 if(!b)return {problem:{status:"error",error:"A reserva já não existe."} as Outcome};
 const to=row.channel==="email"?b.email:b.phone,who={recipient:to,name:`${b.ctx.nome} ${b.ctx.apelido}`.trim(),lang:b.lang};
 if(row.channel==="email"&&!to)return {problem:{...who,status:"skipped",error:"O hóspede não tem email na reserva."} as Outcome};
 if(row.channel==="whatsapp"&&!waPhone(to))return {problem:{...who,status:"skipped",error:to?"O telefone do hóspede não tem indicativo do país.":"O hóspede não tem telefone na reserva."} as Outcome};
 if(b.missing)return {problem:{...who,status:"error",error:`Falta o código de acesso na ficha de ${b.property.name} (quarto ${b.missing}). Preenche-o em Keysafes e tenta novamente.`} as Outcome};
 if(c.button==="review"&&!b.property.review)return {problem:{...who,status:"error",error:`Falta o link de avaliações na ficha de ${b.property.name}.`} as Outcome};
 const o={logo:logoUrl()};
 return {to,name:who.name,lang:b.lang,rendered:renderMessage(row.channel,c,b.lang,b.ctx,o),shown:renderMessage(row.channel,c,b.lang,hideCodes(b.ctx),o).text,fromName:b.property.name,replyTo:b.property.email||undefined,unsubscribeUrl:undefined as string|undefined};
}
const MAX_ATTEMPTS=5;
async function deliverOne(row:SendRow):Promise<Outcome>{
 const m=await compose(row);if("problem" in m)return m.problem!;
 const info={recipient:m.to,name:m.name,lang:m.lang,subject:m.rendered.subject,body:m.shown};
 // O WhatsApp fica pronto para alguém da equipa enviar com um clique.
 if(row.channel==="whatsapp")return {...info,status:"manual"};
 if(row.list_id&&await database().prepare("SELECT 1 AS x FROM msg_optouts WHERE email=?").bind(m.to).first())return {...info,status:"skipped",error:"Pediu para não receber campanhas."};
 if(!emailConfigured())return {...info,status:"error",error:"O envio de emails não está configurado."};
 const r=await sendEmail({to:m.to,subject:m.rendered.subject,html:m.rendered.html,text:m.rendered.text,replyTo:m.replyTo,fromName:m.fromName,idempotencyKey:`msg-${row.id}${row.provider_id}`,
  headers:m.unsubscribeUrl?{"List-Unsubscribe":`<${base()}/api/messaging/unsubscribe?id=${row.id}>`,"List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}:undefined});
 return r.ok?{...info,status:"sent",provider:r.id}:{...info,status:r.retry&&row.attempts+1<MAX_ATTEMPTS?"pending":"error",error:r.error,retry:r.retry};
}
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
/** Envia o que está na fila, uma a uma, dentro do tempo disponível. O resto fica para a próxima passagem. */
async function deliverQueue(until:number){
 const db=database();
 // Uma passagem interrompida a meio volta à fila; a chave de idempotência evita repetir um email que já tenha seguido.
 await db.prepare("UPDATE msg_sends SET status='pending',updated_at=now() WHERE status='sending' AND updated_at<now()-interval '10 minutes'").run();
 const {results}=await db.prepare("SELECT id,channel,template_id,flow_id,list_id,reservation_id,property_id,recipient,recipient_name,lang,attempts,provider_id FROM msg_sends WHERE status='pending' AND due_at<=now() ORDER BY (list_id IS NOT NULL),due_at LIMIT 60").all<SendRow>();
 let sent=0;
 for(const row of results){
  if(Date.now()>until)break;
  const claimed=await db.prepare("UPDATE msg_sends SET status='sending',updated_at=now() WHERE id=? AND status='pending'").bind(row.id).run();if(!claimed.meta.changes)continue;
  let o:Outcome;try{o=await deliverOne(row)}catch(e){console.error("Message",row.id,e);o={status:row.attempts+1<MAX_ATTEMPTS?"pending":"error",error:"Ocorreu um erro ao preparar a mensagem."}}
  await db.prepare("UPDATE msg_sends SET status=?,error=?,attempts=attempts+1,recipient=COALESCE(?,recipient),recipient_name=COALESCE(?,recipient_name),lang=COALESCE(?,lang),subject=COALESCE(?,subject),body=COALESCE(?,body),provider_id=CASE WHEN ?='sent' THEN ? ELSE provider_id END,sent_at=CASE WHEN ?='sent' THEN now() END,updated_at=now() WHERE id=?")
   .bind(o.status,o.error||"",o.recipient??null,o.name??null,o.lang??null,o.subject??null,o.body??null,o.status,o.provider||"",o.status,row.id).run();
  if(o.status==="sent"){sent++;await pause(550)}
  // Limite de envios do fornecedor: para e continua na próxima passagem.
  else if(o.retry)break;
 }
 return sent;
}
/** Se o agendamento falhar durante umas horas, ainda recupera estas; mais antigas já não fariam sentido. */
const CATCH_UP=12*3600_000;
async function activeFlows(){const {results}=await database().prepare(`SELECT ${FLOW} FROM msg_flows WHERE active`).all<FlowRow>();return results.map(r=>toFlow(r))}
/** Sem `to`, conta até agora, já com as mudanças de estado detetadas nesta leitura. */
async function plan(flows:Flow[],from:number,to?:number){
 const [bookings,cleanings,templates]=await Promise.all([loadBookings(),loadCleanings(),listTemplates()]);
 const codes=new Set(templates.filter(t=>showsCodes(t.content)).map(t=>t.id));
 return {bookings,templates,due:dueMessages({flows,bookings,cleanings,codes,from,to:to??Date.now()})};
}
export async function runMessaging(){
 const start=Date.now(),db=database(),flows=await activeFlows();let queued=0;
 await db.prepare("UPDATE msg_settings SET last_run_at=now() WHERE id='main'").run();
 if(flows.length){
  const {due,templates}=await plan(flows,start-CATCH_UP),name=new Map(templates.map(t=>[t.id,t])),flow=new Map(flows.map(f=>[f.id,f.name]));
  const rows=due.flatMap(d=>{const t=name.get(d.templateId);return t?[{id:newId(),dedupe_key:d.key,flow_id:d.flowId,flow_name:flow.get(d.flowId)||"",step_id:d.stepId,template_id:t.id,template_name:t.name,reservation_id:d.reservationId,property_id:d.propertyId,channel:t.channel,due_at:new Date(d.at).toISOString()}]:[]});
  if(rows.length)queued=(await db.prepare("INSERT INTO msg_sends(id,dedupe_key,flow_id,flow_name,step_id,template_id,template_name,reservation_id,property_id,channel,due_at) SELECT w.* FROM jsonb_to_recordset(?::jsonb) AS w(id text,dedupe_key text,flow_id text,flow_name text,step_id text,template_id text,template_name text,reservation_id text,property_id text,channel text,due_at timestamptz) ON CONFLICT (dedupe_key) DO NOTHING").bind(JSON.stringify(rows)).run()).meta.changes;
 }
 const sent=await deliverQueue(start+45_000);
 return {queued,sent};
}
/** O agendamento da base de dados identifica-se com a chave criada na migração. */
export async function runnerAllowed(request:Request){
 const given=(request.headers.get("authorization")||"").replace(/^Bearer /,"");if(given.length<20)return false;
 const row=await database().prepare("SELECT runner_key FROM msg_settings WHERE id='main'").first<{runner_key:string}>(),hash=async(s:string)=>Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))).toString("hex");
 return !!row&&await hash(given)===await hash(row.runner_key);
}
/** O que vai seguir nos próximos dias, com os problemas que já se conseguem ver. `flowId` mostra também um fluxo ainda pausado. */
export async function upcoming(flowId:string,days=7):Promise<Upcoming[]>{
 const {results}=await database().prepare(`SELECT ${FLOW} FROM msg_flows WHERE id=?`).bind(flowId).all<FlowRow>();if(!results[0])return [];
 const now=Date.now(),flow={...toFlow(results[0]),active:true,activatedAt:new Date(now).toISOString()},{bookings,templates,due}=await plan([flow],now,now+days*86400_000);
 const byId=new Map(bookings.map(b=>[b.id,b])),tpl=new Map(templates.map(t=>[t.id,t])),props=await loadProperties([...new Set(due.map(d=>d.propertyId))]),codes=await loadCodes([...props.keys()]);
 const problem=(d:Due)=>{const b=byId.get(d.reservationId)!,t=tpl.get(d.templateId);if(!t)return "O modelo já não existe";
  if(t.channel==="email"&&!b.hasEmail)return "Sem email";if(t.channel==="whatsapp"&&!waPhone(b.phone))return "Sem telefone com indicativo";
  if(showsCodes(t.content)&&!codes.general.get(d.propertyId)&&b.places.find(p=>p.propertyId===d.propertyId)?.rooms.some(r=>r.status!=="cancelled"&&r.status!=="no_show"&&!codes.units.get(r.unitId)))return "Falta o código de acesso na ficha";
  return t.content.button==="review"&&!props.get(d.propertyId)?.review?"Falta o link de avaliações na ficha":""};
 return due.slice(0,200).map(d=>{const b=byId.get(d.reservationId)!,t=tpl.get(d.templateId);return {key:d.key,at:new Date(d.at).toISOString(),channel:t?.channel||"email",template:t?.name||"",flow:flow.name,guest:b.guest,reservation:b.number,property:props.get(d.propertyId)?.name||"",problem:problem(d)}});
}
export async function sendTest(a:Access,templateId:string,lang:MsgLang):Promise<{ok:true}|Fail>{
 const t=(await listTemplates()).find(x=>x.id===templateId);if(!t)return fail(404,"Este modelo já não existe.");
 if(t.channel!=="email")return fail(400,"O teste só está disponível para emails. No WhatsApp, usa a pré-visualização.");
 const m=renderMessage("email",t.content,lang,sampleCtx(base(),needsBooking(t.content)),{logo:logoUrl()});
 const r=await sendEmail({to:a.email,subject:`[Teste] ${m.subject}`,html:m.html,text:m.text,fromName:"UMBRAL"});
 return r.ok?{ok:true}:fail(502,"O email de teste não seguiu: "+r.error);
}

/* ---------- Histórico ---------- */
export async function history(a:Access,q:z.infer<typeof historySchema>):Promise<{sends:Sent[],total:number,counts:Partial<Record<SendStatus,number>>}>{
 const db=database(),scope=scopeOf(a),own="(?='' OR m.property_id IN (SELECT jsonb_array_elements_text(NULLIF(?,'')::jsonb)))",like=q.query.trim().toLowerCase();
 const [rows,counts]=await db.batch([
  db.prepare(`SELECT m.id,m.channel,m.status,m.recipient_name,m.recipient,m.subject,m.body,m.template_name,m.flow_name,l.name AS list_name,p.name AS property_name,m.reservation_id,r.number,g.first_name,g.last_name,m.error,m.sent_by,COALESCE(m.sent_at,m.due_at) AS at,(COUNT(*) OVER())::int AS total
   FROM msg_sends m LEFT JOIN msg_lists l ON l.id=m.list_id LEFT JOIN properties p ON p.id=m.property_id LEFT JOIN reservations r ON r.id=m.reservation_id LEFT JOIN guests g ON g.id=r.guest_id
   WHERE ${own} AND (?='' OR m.status=?) AND (?='' OR m.channel=?) AND (?='' OR strpos(lower(m.recipient_name||' '||m.recipient||' '||m.subject||' '||m.template_name||' '||COALESCE(p.name,'')||' '||COALESCE(g.first_name||' '||g.last_name,'')||' #'||COALESCE(r.number::text,'')),?)>0)
   ORDER BY COALESCE(m.sent_at,m.due_at) DESC,m.id LIMIT 50 OFFSET ${q.offset}`).bind(scope,scope,q.status,q.status,q.channel,q.channel,like,like),
  db.prepare(`SELECT m.status,COUNT(*)::int AS n FROM msg_sends m WHERE ${own} GROUP BY 1`).bind(scope,scope)]);
 type R={id:string,channel:Channel,status:SendStatus,recipient_name:string,recipient:string,subject:string,body:string,template_name:string,flow_name:string,list_name:string|null,property_name:string|null,reservation_id:string|null,number:number|null,first_name:string|null,last_name:string|null,error:string,sent_by:string,at:string,total:number};
 const list=rows.results as unknown as R[];
 return {total:list[0]?.total||0,counts:Object.fromEntries((counts.results as {status:string,n:number}[]).map(c=>[c.status,c.n])),
  sends:list.map(r=>({id:r.id,channel:r.channel,status:r.status,name:r.recipient_name||`${r.first_name||""} ${r.last_name||""}`.trim(),recipient:r.recipient,subject:r.subject,body:r.body,template:r.template_name,flow:r.flow_name,list:r.list_name||"",property:r.property_name||"",reservationId:r.reservation_id,reservation:r.number,error:r.error,sentBy:r.sent_by,at:r.at}))};
}
async function ownSend(a:Access,id:string){
 const row=await database().prepare("SELECT id,channel,template_id,flow_id,list_id,reservation_id,property_id,recipient,recipient_name,lang,attempts,provider_id,status FROM msg_sends WHERE id=?").bind(id).first<SendRow&{status:SendStatus}>();
 return row&&(a.propertyIds===null||(row.property_id&&a.propertyIds.includes(row.property_id)))?row:null;
}
/** Endereço do WhatsApp com a mensagem já escrita, com os dados e códigos atuais. */
export async function whatsappLink(a:Access,id:string):Promise<{ok:true,url:string}|Fail>{
 const row=await ownSend(a,id);if(!row||row.channel!=="whatsapp")return fail(404,"Esta mensagem já não existe.");
 const m=await compose(row);if("problem" in m)return fail(409,m.problem!.error||"Não foi possível preparar a mensagem.");
 return {ok:true,url:waLink(m.to,m.rendered.text)};
}
export async function updateSend(a:Access,id:string,action:"sent"|"dismiss"|"retry"):Promise<{ok:true}|Fail>{
 const row=await ownSend(a,id);if(!row)return fail(404,"Esta mensagem já não existe.");
 const db=database();
 const r=action==="retry"?await db.prepare("UPDATE msg_sends SET status='pending',error='',attempts=0,provider_id=?,due_at=now(),updated_at=now() WHERE id=? AND status IN ('error','skipped')").bind("-"+Date.now(),id).run()
  :action==="sent"?await db.prepare("UPDATE msg_sends SET status='sent',sent_at=now(),sent_by=?,updated_at=now() WHERE id=? AND status='manual'").bind(a.name||a.email,id).run()
  :await db.prepare("UPDATE msg_sends SET status='skipped',error='Dispensada pela equipa.',sent_by=?,updated_at=now() WHERE id=? AND status='manual'").bind(a.name||a.email,id).run();
 if(!r.meta.changes)return fail(409,"Esta mensagem já mudou de estado. Atualiza a página.");
 if(action==="retry")await deliverQueue(Date.now()+20_000);
 return {ok:true};
}

/* ---------- Listas ---------- */
/** Clientes que cumprem os filtros, mais os contactos à mão. Fora quem pediu para não receber e os endereços temporários das plataformas. */
async function people(f:ListFilter,contacts:{name:string,email:string}[]):Promise<Person[]>{
 const db=database(),today=lisbonDate(Date.now()),out=new Map<string,Person>();
 const outs=new Set((await db.prepare("SELECT email FROM msg_optouts").all<{email:string}>()).results.map(r=>r.email));
 if(f.guests){
  const live="rr.status NOT IN ('cancelled','no_show')",when=f.when==="upcoming"?" AND rr.arrival>?::date":f.when==="inhouse"?" AND rr.arrival<=?::date AND rr.departure>?::date":f.when==="past"?" AND rr.departure<=?::date":"";
  const months=f.months?` AND rr.departure BETWEEN ?::date-interval '${f.months} months' AND ?::date`:"";
  // Numa lista que segue um segmento do CRM, quem nunca ficou connosco também conta, desde que não haja outros filtros de estadia.
  const min=f.crm&&f.minStays===1&&!when&&!months&&!f.propertyIds.length&&!f.channels.length?0:f.minStays,only=f.crm?JSON.stringify(await matchingIds(f.crm)):"";
  const {results}=await db.prepare(`SELECT g.first_name,g.last_name,lower(g.email) AS email,g.nationality,g.country,g.phone FROM guests g WHERE g.email<>'' AND (?='' OR g.id IN (SELECT jsonb_array_elements_text(NULLIF(?,'')::jsonb))) AND (SELECT COUNT(DISTINCT r.id) FROM reservations r JOIN reservation_rooms rr ON rr.reservation_id=r.id WHERE r.guest_id=g.id AND ${live}${when}${months}
   AND (?='[]' OR rr.property_id IN (SELECT jsonb_array_elements_text(?::jsonb))) AND (?='[]' OR r.channel IN (SELECT jsonb_array_elements_text(?::jsonb))))>=${min} ORDER BY g.updated_at DESC`)
   .bind(only,only,...(when?f.when==="inhouse"?[today,today]:[today]:[]),...(months?[today,today]:[]),JSON.stringify(f.propertyIds),JSON.stringify(f.propertyIds),JSON.stringify(f.channels),JSON.stringify(f.channels)).all<{first_name:string,last_name:string,email:string,nationality:string,country:string,phone:string}>();
  for(const r of results){const lang=guestLang(r);if(!out.has(r.email)&&(!f.langs.length||f.langs.includes(lang)))out.set(r.email,{name:`${r.first_name} ${r.last_name}`.trim(),email:r.email,lang})}
 }
 for(const c of contacts)if(!out.has(c.email))out.set(c.email,{...c,lang:/\.(pt|br)$/.test(c.email)?"pt":/\.(es|mx|ar)$/.test(c.email)?"es":/\.fr$/.test(c.email)?"fr":/\.(uk|de|nl|ie|it)$/.test(c.email)?"en":"pt"});
 return [...out.values()].filter(p=>!outs.has(p.email)&&!isRelay(p.email));
}
type ListRow={id:string,name:string,filter:unknown,contacts:{name:string,email:string}[],version:number,updated_at:string};
export async function listLists():Promise<SavedList[]>{
 const {results}=await database().prepare("SELECT id,name,filter,contacts,version,updated_at FROM msg_lists ORDER BY lower(name)").all<ListRow>();
 return Promise.all(results.map(async r=>{const filter=listFilterSchema.parse(r.filter);return {id:r.id,name:r.name,filter,contacts:r.contacts,version:r.version,updatedAt:r.updated_at,count:(await people(filter,r.contacts)).length}}));
}
export const previewList=async(l:Pick<ListInput,"filter"|"contacts">)=>{const all=await people(l.filter,l.contacts);return {count:all.length,sample:all.slice(0,50)}};
export async function saveList(a:Access,l:ListInput):Promise<{ok:true}|Fail>{
 const db=database(),v=[l.name,JSON.stringify(l.filter),JSON.stringify(l.contacts),a.email];
 const r=l.version===0?await db.prepare("INSERT INTO msg_lists(name,filter,contacts,updated_by,id) VALUES(?,?::jsonb,?::jsonb,?,?) ON CONFLICT (id) DO NOTHING").bind(...v,l.id).run()
  :await db.prepare("UPDATE msg_lists SET name=?,filter=?::jsonb,contacts=?::jsonb,updated_by=?,updated_at=now(),version=version+1 WHERE id=? AND version=?").bind(...v,l.id,l.version).run();
 return r.meta.changes?{ok:true}:fail(409,CHANGED);
}
export async function deleteList(id:string){await database().prepare("DELETE FROM msg_lists WHERE id=?").bind(id).run()}
/** Põe na fila um email para cada pessoa da lista. `campaign` é criado no ecrã: repetir o mesmo pedido não envia duas vezes. `expected` é o número que a pessoa viu e confirmou. */
export async function sendToList(a:Access,o:{listId:string,templateId:string,campaign:string,expected:number}):Promise<{ok:true,queued:number}|Fail>{
 const db=database(),list=await db.prepare("SELECT id,name,filter,contacts,version,updated_at FROM msg_lists WHERE id=?").bind(o.listId).first<ListRow>(),t=(await listTemplates()).find(x=>x.id===o.templateId);
 if(!list||!t)return fail(404,"A lista ou o modelo já não existe.");
 if(t.channel!=="email")return fail(400,"Só é possível enviar emails a uma lista.");
 if(needsBooking(t.content))return fail(400,"Este modelo usa dados da reserva e não serve para enviar a uma lista.");
 const to=await people(listFilterSchema.parse(list.filter),list.contacts);if(!to.length)return fail(400,"Esta lista não tem ninguém a quem enviar.");
 if(to.length!==o.expected)return fail(409,`A lista mudou: tem agora ${to.length} pessoas. Confirma de novo antes de enviar.`);
 const rows=to.map(p=>({id:newId(),dedupe_key:`c|${o.campaign}|${p.email}`,list_id:list.id,template_id:t.id,template_name:t.name,recipient_name:p.name,recipient:p.email,lang:p.lang,sent_by:a.name||a.email}));
 const r=await db.prepare("INSERT INTO msg_sends(id,dedupe_key,list_id,template_id,template_name,recipient_name,recipient,lang,sent_by,channel) SELECT w.*,'email' FROM jsonb_to_recordset(?::jsonb) AS w(id text,dedupe_key text,list_id text,template_id text,template_name text,recipient_name text,recipient text,lang text,sent_by text) ON CONFLICT (dedupe_key) DO NOTHING").bind(JSON.stringify(rows)).run();
 return {ok:true,queued:r.meta.changes};
}
/** O link de cada campanha identifica o envio, não o email. */
export async function unsubscribe(id:string){
 const r=await database().prepare("INSERT INTO msg_optouts(email) SELECT recipient FROM msg_sends WHERE id=? AND list_id IS NOT NULL AND recipient<>'' ON CONFLICT (email) DO NOTHING").bind(id).run();return r.meta.changes>0;
}

/* ---------- Check-in online ---------- */
type CheckinRow={reservation_id:string,completed_at:string|null,adults:number,children:number,guest_id:string,first_name:string,last_name:string,nationality:string,country:string,phone:string,rooms:{p:string,a:string,d:string,s:Status}[]};
async function checkinRow(token:string){
 return database().prepare("SELECT c.reservation_id,c.completed_at,r.adults,r.children,g.id AS guest_id,g.first_name,g.last_name,g.nationality,g.country,g.phone,(SELECT jsonb_agg(jsonb_build_object('p',rr.property_id,'a',rr.arrival,'d',rr.departure,'s',rr.status) ORDER BY rr.arrival) FROM reservation_rooms rr WHERE rr.reservation_id=r.id) AS rooms FROM online_checkins c JOIN reservations r ON r.id=c.reservation_id JOIN guests g ON g.id=r.guest_id WHERE c.token=?").bind(token).first<CheckinRow>();
}
/** O que a página do hóspede mostra. Nunca devolve documentos nem datas de nascimento: quem tiver o link não os consegue ler. */
export async function publicCheckin(token:string){
 const r=/^[a-f0-9]{48}$/.test(token)?await checkinRow(token):null,live=r?.rooms?.filter(x=>x.s!=="cancelled"&&x.s!=="no_show")||[];if(!r||!live.length)return null;
 const arrival=live[0].a,departure=live.reduce((m,x)=>x.d>m?x.d:m,live[0].d);if(departure<lisbonDate(Date.now()))return null;
 const p=(await loadProperties([live[0].p])).get(live[0].p),lang=guestLang(r);
 return {done:!!r.completed_at,lang,property:p?.name||"",city:p?.city||"",arrival,departure,inAt:clock(p,"checkin",arrival),people:Math.min(60,r.adults+r.children),firstName:r.first_name,lastName:r.last_name,phone:p?.phone||"",guideUrl:p?.guide?`${brochurePath(p.name)}?lang=${lang}`:""};
}
const same=(a:string,b:string)=>a.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase()===b.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export async function submitCheckin(input:z.infer<typeof checkinSchema>):Promise<{ok:true}|Fail>{
 const open=await publicCheckin(input.token),r=open?await checkinRow(input.token):null;if(!open||!r)return fail(404,"gone");if(open.done)return fail(409,"done");
 if(input.guests.length>open.people)return fail(400,"people");
 const db=database(),g=input.guests[0],done=await db.prepare("UPDATE online_checkins SET completed_at=now(),arrival_time=?,notes=?,guests=?::jsonb WHERE reservation_id=? AND completed_at IS NULL").bind(input.arrivalTime,input.notes,JSON.stringify(input.guests),r.reservation_id).run();
 if(!done.meta.changes)return fail(409,"done");
 // Completa a ficha do cliente só com o que falta e só se for a mesma pessoa: o link nunca substitui dados que a equipa já tem.
 if(same(g.firstName.split(/\s+/)[0],r.first_name.split(/\s+/)[0])){
  const blank=(c:string)=>`${c}=CASE WHEN ${c}='' THEN ? ELSE ${c} END`;
  await db.prepare(`UPDATE guests SET ${["last_name","nationality","country"].map(blank).join(",")}${g.documentNumber?`,birth_date=COALESCE(birth_date,?::date),document_type=CASE WHEN document_number='' THEN ? ELSE document_type END,document_country=CASE WHEN document_number='' THEN ? ELSE document_country END,document_number=CASE WHEN document_number='' THEN ? ELSE document_number END`:""},version=version+1,updated_at=now() WHERE id=?`)
   .bind(g.lastName,g.nationality,g.country,...(g.documentNumber?[g.birthDate||null,g.documentType,g.documentCountry,g.documentNumber]:[]),r.guest_id).run();
 }
 return {ok:true};
}
