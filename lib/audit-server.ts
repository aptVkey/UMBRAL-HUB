import {database} from "@/db/raw";
import {deny,getAccess,type Access} from "./access-server";
import {readFileJson} from "./ai";
import {boundedForm,bucket,fileType} from "./corporate-server";
import {addDay,closeBlockers,DEFAULT_SETTINGS,DETAIL,dayPt,euro,groupOf,FILE_LABEL,GROUPS,plural,toCents,type AuditDay,type AuditSettings,type DayDetail,type DayRow,type DaySummary,type Span,type FileKind,type Issue,type Payout,type PayoutItem,type Period,type SentFile,type Slip,type TerminalName} from "./audit";
import {cellsOf,plain,reconcileDay,reconcileStays,type DayInput,type DayResult,type RawInvoice,type RawLine,type RawMove,type RawStay} from "./audit-engine";
import {parseAuditFile,type Declared,type Parsed} from "./audit-parse";
import {PHOTO_THUMB,photoVariantKey} from "./property";

/** Respostas da Auditoria: nunca guardadas em cache e nunca indexadas. */
export const answer=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow, noarchive"}});
/**
 * Porta única da Auditoria. "view" e "edit" exigem acesso expresso à Auditoria. "send" (o nível "Só envia talões",
 * guardado como "propose") deixa apenas enviar talões e contar a caixa, sem ver valores do PMS. "any" serve as fotografias, que cada rota limita depois ao que a pessoa pode ver.
 */
export async function auditGuard(request:Request,need:"any"|"send"|"view"|"edit"):Promise<{access:Access,sendOnly:boolean}|{response:Response}>{
 const access=await getAccess(request),level=access.areas.audit;
 if(!access.authenticated)return {response:answer({error:"Inicia sessão para continuar."},401)};
 if(access.noAccess||level==="none")return {response:deny("Não tens acesso à Auditoria.")};
 if(need==="edit"&&level!=="edit")return {response:deny("Só tens acesso de consulta à Auditoria.")};
 if(need==="view"&&level==="propose")return {response:deny("O teu acesso à Auditoria é só para enviar talões.")};
 if(need==="send"&&level==="view")return {response:deny("Só tens acesso de consulta à Auditoria.")};
 return {access,sendOnly:level==="propose"};
}
type Fail={ok:false,status:number,error:string};
const fail=(status:number,error:string):Fail=>({ok:false,status,error}),J=JSON.stringify;
const CLOSED="Este dia já está fechado. Um administrador pode reabri-lo.";
const who=(a:Access)=>a.name||a.email;
const logRow=(db:D1Database,a:Access,day:string|null,body:string)=>db.prepare("INSERT INTO audit_log(day,body,by_email,by_name) VALUES(?::date,?,?,?)").bind(day,body.slice(0,500),a.email,who(a));
/** Lista em JSON que se pode usar num IN (...). */
const inList=(n:number)=>`(SELECT jsonb_array_elements_text(?${n}::jsonb))`;

export async function auditSettings():Promise<AuditSettings>{
 const r=await database().prepare("SELECT payload FROM audit_settings WHERE id='main'").first<{payload:Partial<AuditSettings>}>();
 return {...DEFAULT_SETTINGS,...(r?.payload||{})};
}
async function frontiers(){const r=await database().prepare("SELECT (SELECT max(day)::text FROM audit_files WHERE kind='invoices') AS inv,(SELECT max(day)::text FROM audit_files WHERE kind='booking') AS bk").first<{inv:string|null,bk:string|null}>();return {frontier:r?.inv||"",booking:r?.bk||""}}

const SLIP=`s.id,s.file_id,s.kind,s.day::text AS day,s.terminal,s.slip_day::text AS slip_day,s.time,s.cents,s.brand,s.last4,s.resno,s.purchases,s.status,s.dup_of,s.moves,f.sent_name,f.sent_at,f.purged_at,f.type`;
type SlipRow={id:string,file_id:string,kind:"purchase"|"closing",day:string|null,terminal:string,slip_day:string|null,time:string,cents:number|null,brand:string,last4:string,resno:string,purchases:number|null,status:"review"|"confirmed",dup_of:string|null,moves:string[]|null,sent_name:string,sent_at:string,purged_at:string|null,type:string};
const slipOf=(r:SlipRow):Slip=>({id:r.id,fileId:r.file_id,kind:r.kind,day:r.day,terminal:r.terminal,terminalName:"",slipDay:r.slip_day,time:r.time,cents:r.cents===null?null:Number(r.cents),brand:r.brand,last4:r.last4,resno:r.resno,purchases:r.purchases,status:r.status,dupOf:r.dup_of,manual:!!r.moves?.length,moves:r.moves||[],matched:"",sentBy:r.sent_name,sentAt:r.sent_at,hasPhoto:!r.purged_at,pdf:r.type==="application/pdf"});
type FileRow={kind:FileKind,day:string,name:string,rows:number,cents:number,declared:Declared,by_name:string,at:string};
type DayRowDb={day:string,status:"open"|"closed",closed_by:string,closed_at:string|null};

/** O relatório da Booking não diz de que alojamento é: sabe-se pelas reservas que traz. */
async function bookingHouses(){
 const {results}=await database().prepare("SELECT DISTINCT i.house AS house,p.paid_on::text AS day FROM audit_payout_lines l JOIN audit_payouts p ON p.id=l.payout_id JOIN audit_stays st ON st.booking_ref=l.ref JOIN audit_invoices i ON i.resno=st.resno WHERE l.ref<>'' AND i.house<>'' ORDER BY 1,2").all<{house:string,day:string}>(),out=new Map<string,Span[]>();
 // Mais de uma semana sem nenhum pagamento é um relatório que falta, não são dias sem reservas.
 for(const r of results){const l=out.get(r.house)||[],last=l[l.length-1];if(last&&r.day<=addDay(last.until,7))last.until=r.day;else l.push({from:r.day,until:r.day});out.set(r.house,l)}
 return out;
}

/** Junta tudo o que se sabe sobre um conjunto de dias e faz as contas de cada um. */
async function loadDays(days:string[]):Promise<Map<string,DayResult&{input:DayInput,bookingUntil:string,files:FileRow[],state:DayRowDb|null}>>{
 const db=database(),D=J(days),moveDocs=`(SELECT doc FROM audit_moves WHERE day::text IN ${inList(1)} AND doc<>'')`,invFilter=`(i.doc_day::text IN ${inList(1)} OR i.doc IN ${moveDocs})`,refs=`(SELECT DISTINCT st.booking_ref FROM audit_stays st WHERE st.booking_ref<>'' AND st.resno IN (SELECT i.resno FROM audit_invoices i WHERE i.doc IN ${moveDocs} AND i.method IN ${inList(2)}))`;
 const settings=await auditSettings(),bookingMethods=J(Object.entries(settings.methods).filter(([,g])=>g==="booking").map(([m])=>m));
 const q=(sql:string)=>db.prepare(sql).bind(D,bookingMethods);
 const [front,houses,batch]=await Promise.all([frontiers(),bookingHouses(),db.batch([
  q(`SELECT id,day::text AS day,user_code,method,method_name,time,doc,doc_day::text AS doc_day,room,guest,cents,cashbox,reason FROM audit_moves WHERE day::text IN ${inList(1)} ORDER BY time,id`),
  q(`SELECT i.id,i.doc,i.doc_day::text AS doc_day,i.resno,i.house,i.room,i.guest,i.checkin::text AS checkin,i.checkout::text AS checkout,i.cents,i.method FROM audit_invoices i WHERE ${invFilter} ORDER BY i.id`),
  q(`SELECT DISTINCT st.resno,st.booking_ref FROM audit_stays st WHERE st.booking_ref<>'' AND st.resno IN (SELECT i.resno FROM audit_invoices i WHERE i.doc IN ${moveDocs})`),
  // Pelo número da Booking ou, se a reserva ainda não for conhecida, pelas datas da estadia (o motor confirma o nome).
  q(`SELECT l.payout_id,p.paid_on::text AS paid_on,l.ref,l.guest,l.checkin::text AS checkin,l.checkout::text AS checkout,l.gross_cents,l.net_cents,(p.confirmed_at IS NOT NULL) AS confirmed FROM audit_payout_lines l JOIN audit_payouts p ON p.id=l.payout_id WHERE l.ref IN ${refs} OR (l.guest<>'' AND (l.checkin,l.checkout) IN (SELECT i.checkin,i.checkout FROM audit_invoices i WHERE i.doc IN ${moveDocs} AND i.method IN ${inList(2)}))`),
  q(`SELECT x.resno,sum(m.cents)::bigint AS cents FROM audit_moves m JOIN (SELECT DISTINCT doc,resno FROM audit_invoices) x ON x.doc=m.doc WHERE m.method IN ${inList(2)} AND x.resno IN (SELECT i.resno FROM audit_invoices i WHERE i.doc IN ${moveDocs}) GROUP BY 1`),
  q(`SELECT c.move_id,c.by_name FROM audit_checks c JOIN audit_moves m ON m.id=c.move_id WHERE m.day::text IN ${inList(1)}`),
  q(`SELECT ${SLIP} FROM audit_slips s JOIN audit_slip_files f ON f.id=s.file_id WHERE s.day::text IN ${inList(1)} ORDER BY s.time,s.id`),
  q("SELECT id,name,cashboxes FROM audit_terminals"),
  q(`SELECT day::text AS day,cashbox,cents,note,by_name,at FROM audit_cash_counts WHERE day::text IN ${inList(1)}`),
  q("SELECT issue_key FROM audit_notes"),
  q(`SELECT kind,day::text AS day,name,rows,cents,declared,by_name,at FROM audit_files WHERE day::text IN ${inList(1)}`),
  q(`SELECT day::text AS day,status,closed_by,closed_at FROM audit_days WHERE day::text IN ${inList(1)}`)])]);
 const [mv,iv,rf,ln,bt,ck,sl,tm,ct,nt,fl,dy]=batch.map(b=>b.results as unknown[]);
 const moves=(mv as Record<string,string>[]).map((r):RawMove=>({id:r.id,day:r.day,user:r.user_code,method:r.method,methodName:r.method_name,time:r.time,doc:r.doc,docDay:r.doc_day,room:r.room,guest:r.guest,cents:Number(r.cents),cashbox:r.cashbox,reason:r.reason}));
 const invoices=(iv as Record<string,string>[]).map(invoiceOf),docsOf=new Map<string,RawInvoice[]>();for(const i of invoices){const l=docsOf.get(i.doc);if(l)l.push(i);else docsOf.set(i.doc,[i])}
 const lines=(ln as {payout_id:string,paid_on:string,ref:string,guest:string,checkin:string|null,checkout:string|null,gross_cents:number|null,net_cents:number|null,confirmed:boolean}[]).map((l):RawLine=>({payout:l.payout_id,paidOn:l.paid_on,ref:l.ref,guest:l.guest,checkin:l.checkin,checkout:l.checkout,gross:l.gross_cents===null?null:Number(l.gross_cents),net:l.net_cents===null?null:Number(l.net_cents),confirmed:l.confirmed}));
 const common={settings,frontier:front.frontier,bookingHouses:houses,refs:new Map((rf as {resno:string,booking_ref:string}[]).map(r=>[r.resno,r.booking_ref])),lines,bookingTotals:new Map((bt as {resno:string,cents:number}[]).map(r=>[r.resno,Number(r.cents)])),checks:new Map((ck as {move_id:string,by_name:string}[]).map(r=>[r.move_id,r.by_name])),terminals:new Map((tm as {id:string,name:string,cashboxes:string[]}[]).map(r=>[r.id,{name:r.name,cashboxes:r.cashboxes||[]}])),notes:new Set((nt as {issue_key:string}[]).map(r=>r.issue_key))};
 const out=new Map<string,DayResult&{input:DayInput,bookingUntil:string,files:FileRow[],state:DayRowDb|null}>();
 for(const day of days){
  const files=(fl as FileRow[]).filter(f=>f.day===day),own=moves.filter(m=>m.day===day),docs=new Set(own.map(m=>m.doc)),inv=[...new Map([...invoices.filter(i=>i.docDay===day),...[...docs].flatMap(d=>docsOf.get(d)||[])].map(i=>[i.id,i])).values()];
  const input:DayInput={...common,day,files:new Set(files.map(f=>f.kind)),declared:files.find(f=>f.kind==="diary")?.declared||null,moves:own,invoices:inv,slips:(sl as SlipRow[]).filter(s=>s.day===day).map(slipOf),counts:(ct as {day:string,cashbox:string,cents:number,note:string,by_name:string,at:string}[]).filter(c=>c.day===day).map(c=>({cashbox:c.cashbox,cents:Number(c.cents),note:c.note,by:c.by_name,at:c.at}))};
  out.set(day,{...reconcileDay(input),input,bookingUntil:front.booking,files,state:(dy as DayRowDb[]).find(x=>x.day===day)||null});
 }
 return out;
}
const invoiceOf=(r:Record<string,string>):RawInvoice=>({id:r.id,doc:r.doc,docDay:r.doc_day,resno:r.resno,house:r.house,room:r.room,guest:r.guest,checkin:r.checkin||null,checkout:r.checkout||null,cents:Number(r.cents),method:r.method});
const issueRows=(l:{key:string,scope:string,type:string,level:string,day:string,due:string|null,resno:string,cashbox:string,user:string,cents:number,title:string,detail:string}[])=>J(l.map(i=>({...i,user_code:i.user})));
const insertIssues=(db:D1Database,rows:string)=>db.prepare("INSERT INTO audit_issues(key,scope,type,level,day,due,resno,cashbox,user_code,cents,title,detail) SELECT key,scope,type,level,day,due,resno,cashbox,user_code,cents,title,detail FROM jsonb_to_recordset(?::jsonb) AS t(key text,scope text,type text,level text,day date,due date,resno text,cashbox text,user_code text,cents bigint,title text,detail text) ON CONFLICT (key) DO UPDATE SET level=EXCLUDED.level,day=EXCLUDED.day,due=EXCLUDED.due,cents=EXCLUDED.cents,title=EXCLUDED.title,detail=EXCLUDED.detail").bind(rows);

/** Refaz as contas dos dias indicados e guarda o resumo e o que ficou por resolver. */
export async function recomputeDays(list:(string|null|undefined)[]){
 const days=[...new Set(list.filter(Boolean) as string[])].sort(),db=database();
 for(let i=0;i<days.length;i+=8){const part=days.slice(i,i+8),r=await loadDays(part);
  const summaries=part.map(day=>{const x=r.get(day)!,detail:DayDetail={v:DETAIL,cells:cellsOf(x.moves),cash:x.cash,tpa:x.tpa,match:[...new Map(x.moves.filter(m=>m.match).map(m=>[m.match!.payout+"|"+(m.resno||m.id),{payout:m.match!.payout,resno:m.resno||m.id}])).values()]};return {day,summary:{...x.summary,detail}}});
  await db.batch([db.prepare(`DELETE FROM audit_issues WHERE scope='day' AND day::text IN ${inList(1)}`).bind(J(part)),
   insertIssues(db,issueRows(part.flatMap(day=>r.get(day)!.issues))),
   db.prepare("INSERT INTO audit_days(day,summary,updated_at) SELECT day,summary,now() FROM jsonb_to_recordset(?::jsonb) AS t(day date,summary jsonb) ON CONFLICT (day) DO UPDATE SET summary=EXCLUDED.summary,updated_at=now()").bind(J(summaries))]);}
}
/** Volta a seguir todas as reservas que ainda não estão certas. */
export async function recomputeStays(){
 const db=database(),{frontier}=await frontiers();if(!frontier)return;
 const [settings,[st,iv]]=await Promise.all([auditSettings(),db.batch([
  db.prepare("SELECT id,resno,unit,guest,agency,market,booking_ref,pax,checkin::text AS checkin,checkout::text AS checkout,cents,status FROM audit_stays WHERE resno IN (SELECT resno FROM audit_stays WHERE NOT settled) ORDER BY id"),
  db.prepare("SELECT id,doc,doc_day::text AS doc_day,resno,house,room,guest,checkin::text AS checkin,checkout::text AS checkout,cents,method FROM audit_invoices WHERE resno IN (SELECT resno FROM audit_stays WHERE NOT settled)")])]);
 const stays=(st.results as unknown as Record<string,string>[]).map((r):RawStay=>({id:r.id,resno:r.resno,unit:r.unit,guest:r.guest,agency:r.agency,market:r.market,ref:r.booking_ref,pax:Number(r.pax),checkin:r.checkin,checkout:r.checkout,cents:Number(r.cents),status:r.status}));
 const r=reconcileStays(stays,(iv.results as unknown as Record<string,string>[]).map(invoiceOf),settings,frontier);
 await db.batch([db.prepare("DELETE FROM audit_issues WHERE scope='stay'"),insertIssues(db,issueRows(r.issues)),db.prepare(`UPDATE audit_stays SET settled=true WHERE resno IN ${inList(1)}`).bind(J(r.settled))]);
}
/** Dias recentes que ainda não estão todos provados: os prazos deles podem ter passado. */
async function unfinished(before:string){const {results}=await database().prepare("SELECT day::text AS day FROM audit_days WHERE day>=?1::date-60 AND day<=?1::date AND (summary->>'total') IS DISTINCT FROM (summary->>'ok')").bind(before).all<{day:string}>();return results.map(r=>r.day)}

async function dayClosed(day:string){return (await database().prepare("SELECT status FROM audit_days WHERE day=?::date").bind(day).first<{status:string}>())?.status==="closed"}

/** Dias de caixa das reservas que vêm num pagamento da Booking. */
const PAID_DAYS="SELECT DISTINCT m.day::text AS day FROM audit_payout_lines l JOIN audit_invoices i ON (i.resno IN (SELECT resno FROM audit_stays WHERE booking_ref=l.ref) OR (i.checkin=l.checkin AND i.checkout=l.checkout)) JOIN audit_moves m ON m.doc=i.doc";

export async function importFile(access:Access,file:File):Promise<{ok:true,kind:FileKind,day:string,message:string}|Fail>{
 const p:Parsed=parseAuditFile(new Uint8Array(await file.arrayBuffer())),db=database(),name=file.name.replace(/[\/\\\x00-\x1F\x7F]/g,"_").slice(0,160);
 if((p.kind==="diary"||p.kind==="invoices")&&await dayClosed(p.day))return fail(409,`${FILE_LABEL[p.kind]} de ${dayPt(p.day)}: ${CLOSED.toLowerCase()}`);
 const rows=J(p.rows),stmts:D1PreparedStatement[]=[],known=p.kind==="diary"?null:await bookingHouses();let touched:string[]=[p.day];
 if(p.kind==="diary"){
  stmts.push(db.prepare("DELETE FROM audit_moves WHERE day=?1::date AND id NOT IN (SELECT id FROM jsonb_to_recordset(?2::jsonb) AS t(id text))").bind(p.day,rows),
   db.prepare(`INSERT INTO audit_moves(id,day,user_code,method,method_name,time,doc,doc_day,room,guest,cents,cashbox,reason) SELECT id,day,"user",method,"methodName",time,doc,"docDay",room,guest,cents,cashbox,reason FROM jsonb_to_recordset(?::jsonb) AS t(id text,day date,"user" text,method text,"methodName" text,time text,doc text,"docDay" date,room text,guest text,cents bigint,cashbox text,reason text) ON CONFLICT (id) DO UPDATE SET doc=EXCLUDED.doc,doc_day=EXCLUDED.doc_day,guest=EXCLUDED.guest,reason=EXCLUDED.reason,method_name=EXCLUDED.method_name`).bind(rows));
 }else if(p.kind==="invoices"||p.kind==="invoices_checkout"||p.kind==="invoices_checkin"){
  if(p.kind==="invoices")stmts.push(db.prepare("DELETE FROM audit_invoices WHERE doc_day=?1::date AND id NOT IN (SELECT id FROM jsonb_to_recordset(?2::jsonb) AS t(id text))").bind(p.day,rows));
  stmts.push(db.prepare(`INSERT INTO audit_invoices(id,doc,doc_day,resno,house,room,guest,checkin,checkout,cents,method) SELECT id,doc,"docDay",resno,house,room,guest,checkin,checkout,cents,method FROM jsonb_to_recordset(?::jsonb) AS t(id text,doc text,"docDay" date,resno text,house text,room text,guest text,checkin date,checkout date,cents bigint,method text) ON CONFLICT (id) DO NOTHING`).bind(rows),
   // Uma fatura ou nota de crédito nova volta a abrir a reserva, para se confirmar outra vez.
   db.prepare("UPDATE audit_stays SET settled=false WHERE resno IN (SELECT resno FROM jsonb_to_recordset(?::jsonb) AS t(resno text))").bind(rows));
 }else if(p.kind==="checkouts"||p.kind==="checkins"){
  const late=p.kind==="checkins"?" AND s.status<>'Checked Out'":"";
  stmts.push(db.prepare(`DELETE FROM audit_stays s USING jsonb_to_recordset(?2::jsonb) AS t(id text,resno text,unit text) WHERE s.resno=t.resno AND (s.unit=t.unit OR s.${p.kind==="checkouts"?"checkout":"checkin"}=?1::date) AND s.id NOT IN (SELECT id FROM jsonb_to_recordset(?2::jsonb) AS k(id text))${late}`).bind(p.day,rows),
   db.prepare(`INSERT INTO audit_stays AS s(id,resno,unit,guest,agency,market,booking_ref,pax,checkin,checkout,cents,status) SELECT id,resno,unit,guest,agency,market,ref,pax,checkin,checkout,cents,status FROM jsonb_to_recordset(?::jsonb) AS t(id text,resno text,unit text,guest text,agency text,market text,ref text,pax int,checkin date,checkout date,cents bigint,status text) ON CONFLICT (id) DO UPDATE SET agency=EXCLUDED.agency,market=EXCLUDED.market,booking_ref=EXCLUDED.booking_ref,pax=EXCLUDED.pax,checkin=EXCLUDED.checkin,checkout=EXCLUDED.checkout,cents=EXCLUDED.cents,status=EXCLUDED.status,settled=false WHERE true${late}`).bind(rows));
 }else{
  stmts.push(db.prepare(`INSERT INTO audit_payouts(id,paid_on) SELECT payout,max("paidOn") FROM jsonb_to_recordset(?::jsonb) AS t(payout text,"paidOn" date) GROUP BY payout ON CONFLICT (id) DO NOTHING`).bind(rows),
   db.prepare(`INSERT INTO audit_payout_lines(id,payout_id,ref,guest,checkin,checkout,gross_cents,net_cents) SELECT id,payout,ref,guest,checkin,checkout,gross,net FROM jsonb_to_recordset(?::jsonb) AS t(id text,payout text,ref text,guest text,checkin date,checkout date,gross bigint,net bigint) ON CONFLICT (id) DO NOTHING`).bind(rows));
 }
 const declared=p.kind==="diary"?p.declared:{};
 stmts.push(db.prepare("INSERT INTO audit_files(kind,day,name,rows,cents,declared,by_name) VALUES(?,?::date,?,?,?,?::jsonb,?) ON CONFLICT (kind,day) DO UPDATE SET name=EXCLUDED.name,rows=EXCLUDED.rows,cents=EXCLUDED.cents,declared=EXCLUDED.declared,by_name=EXCLUDED.by_name,at=now()").bind(p.kind,p.day,name,p.rows.length,p.cents,J(declared),who(access)),
  logRow(db,access,p.day,`Importou ${FILE_LABEL[p.kind].toLowerCase()} (${plural(p.rows.length,"linha","linhas")})`));
 await db.batch(stmts);
 // Um ficheiro novo pode completar dias anteriores: recalculam-se os que ele toca e os que ainda não estavam certos.
 if(p.kind==="booking"||p.kind==="invoices")touched=touched.concat(await unfinished(p.day));
 if("docDay" in p.rows[0]&&p.kind!=="diary"){const {results}=await db.prepare("SELECT DISTINCT day::text AS day FROM audit_moves WHERE doc IN (SELECT doc FROM jsonb_to_recordset(?::jsonb) AS t(doc text))").bind(rows).all<{day:string}>();touched=touched.concat(results.map(r=>r.day))}
 if(p.kind==="checkouts"||p.kind==="checkins"){const {results}=await db.prepare("SELECT DISTINCT m.day::text AS day FROM audit_moves m JOIN audit_invoices i ON i.doc=m.doc WHERE i.resno IN (SELECT resno FROM jsonb_to_recordset(?::jsonb) AS t(resno text))").bind(rows).all<{day:string}>();touched=results.map(r=>r.day);if(p.kind==="checkouts")touched.push(p.day)}
 // Há reservas faturadas dias depois de a Booking as pagar: esses dias também se recalculam.
 if(p.kind==="booking"){const {results}=await db.prepare(`${PAID_DAYS} WHERE l.payout_id IN (SELECT payout FROM jsonb_to_recordset(?::jsonb) AS t(payout text))`).bind(rows).all<{day:string}>();touched=touched.concat(results.map(r=>r.day))}
 if(p.kind==="booking"){const {results}=await db.prepare("SELECT day::text AS day FROM audit_days WHERE day=?::date").bind(p.day).all<{day:string}>();if(!results.length)touched=touched.filter(d=>d!==p.day)}
 if(p.kind==="invoices_checkout"||p.kind==="invoices_checkin"||p.kind==="checkins"){const {results}=await db.prepare(`SELECT day::text AS day FROM audit_days WHERE day::text IN ${inList(1)}`).bind(J(touched)).all<{day:string}>();touched=results.map(r=>r.day)}
 // Quando os dias cobertos pela Booking mudam num alojamento, muda o que já devia ter sido pago, por mais antigo que seja.
 if(known){const now=await bookingHouses(),changed=[...now].filter(([h,l])=>J(l)!==J(known.get(h)||[])).map(([h])=>h);
  if(changed.length){const {results}=await db.prepare(`SELECT d.day::text AS day FROM audit_days d WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(d.summary#>'{detail,cells}','[]'::jsonb)) AS c WHERE c->>'group'='booking' AND c->>'state' IN ('waiting','missing') AND c->>'house' IN ${inList(1)})`).bind(J(changed)).all<{day:string}>();touched=touched.concat(results.map(r=>r.day))}}
 await recomputeDays(touched);
 if(p.kind!=="diary"&&p.kind!=="booking")await recomputeStays();
 return {ok:true,kind:p.kind,day:p.day,message:`${FILE_LABEL[p.kind]} de ${dayPt(p.day)}: ${plural(p.rows.length,"linha","linhas")}${p.kind==="diary"||p.kind==="invoices"?`, ${euro(p.cents)}`:""}.`};
}

const payoutsSql=`SELECT p.id,p.paid_on::text AS paid_on,p.confirmed_by,(p.confirmed_at IS NOT NULL) AS confirmed,count(l.id)::int AS lines,coalesce(sum(l.gross_cents),0)::bigint AS gross,coalesce(sum(l.net_cents),0)::bigint AS net,(SELECT string_agg(DISTINCT i.house,', ') FROM audit_payout_lines x JOIN audit_stays st ON st.booking_ref=x.ref JOIN audit_invoices i ON i.resno=st.resno WHERE x.payout_id=p.id AND x.ref<>'' AND i.house<>'') AS house,(SELECT count(DISTINCT y->>'resno')::int FROM audit_days ad,jsonb_array_elements(coalesce(ad.summary#>'{detail,match}','[]'::jsonb)) AS y WHERE y->>'payout'=p.id) AS matched FROM audit_payouts p LEFT JOIN audit_payout_lines l ON l.payout_id=p.id`;
const payoutOf=(r:{id:string,paid_on:string,confirmed_by:string,confirmed:boolean,lines:number,gross:number,net:number,house:string|null,matched:number}):Payout=>({id:r.id,matched:Number(r.matched),house:r.house||"",paidOn:r.paid_on,lines:r.lines,gross:Number(r.gross),net:Number(r.net),confirmedBy:r.confirmed?r.confirmed_by||"—":""});
type IssueRow={key:string,scope:"day"|"stay",type:string,level:Issue["level"],day:string,due:string|null,resno:string,cashbox:string,user_code:string,cents:number,title:string,detail:string,note:string|null,note_by:string|null};
const ISSUE="SELECT i.key,i.scope,i.type,i.level,i.day::text AS day,i.due::text AS due,i.resno,i.cashbox,i.user_code,i.cents,i.title,i.detail,n.note,n.by_name AS note_by FROM audit_issues i LEFT JOIN audit_notes n ON n.issue_key=i.key";
const issueOf=(r:IssueRow):Issue=>({key:r.key,scope:r.scope,type:r.type,level:r.level,day:r.day,due:r.due,resno:r.resno,cashbox:r.cashbox,user:r.user_code,cents:Number(r.cents),title:r.title,detail:r.detail,note:r.note||"",noteBy:r.note_by||""});

export async function auditDay(access:Access,day:string):Promise<AuditDay>{
 const db=database(),[all,[stay,notes,pays,log]]=await Promise.all([loadDays([day]),db.batch([
  db.prepare(`${ISSUE} WHERE i.scope='stay' AND i.day=?::date ORDER BY abs(i.cents) DESC`).bind(day),
  db.prepare("SELECT issue_key,note,by_name FROM audit_notes WHERE split_part(issue_key,'|',2)=?").bind(day),
  // Os pagamentos com reservas deste dia vêm todos; dos outros, só os mais recentes por ver no banco.
  db.prepare(`${payoutsSql} WHERE p.id IN (SELECT y->>'payout' FROM audit_days ad,jsonb_array_elements(coalesce(ad.summary#>'{detail,match}','[]'::jsonb)) AS y WHERE ad.day=?1::date) OR p.id IN (SELECT id FROM audit_payouts WHERE confirmed_at IS NULL ORDER BY paid_on DESC,id LIMIT 60) GROUP BY p.id ORDER BY p.paid_on DESC,p.id`).bind(day),
  db.prepare("SELECT body,by_name,at FROM audit_log WHERE day=?::date ORDER BY at DESC LIMIT 40").bind(day)])]),r=all.get(day)!;
 const noted=new Map((notes.results as unknown as {issue_key:string,note:string,by_name:string}[]).map(n=>[n.issue_key,n]));
 const stays=(stay.results as unknown as IssueRow[]).map(issueOf),order={error:0,warn:1,info:2};
 const issues=[...r.issues.map(i=>({...i,note:noted.get(i.key)?.note||"",noteBy:noted.get(i.key)?.by_name||""})),...stays.filter(i=>!i.type.startsWith("wait_"))].sort((a,b)=>order[a.level]-order[b.level]||Math.abs(b.cents)-Math.abs(a.cents));
 return {day,status:r.state?.status||"open",closedBy:r.state?.closed_by||"",closedAt:r.state?.closed_at||null,files:r.files.map(f=>({kind:f.kind,name:f.name,rows:f.rows,cents:Number(f.cents),by:f.by_name,at:f.at})),summary:r.summary,moves:r.moves,slips:r.slips,issues,waiting:stays.filter(i=>i.type.startsWith("wait_")),cash:r.cash,tpa:r.tpa,payouts:(pays.results as unknown as Parameters<typeof payoutOf>[0][]).map(payoutOf),log:(log.results as unknown as {body:string,by_name:string,at:string}[]).map(l=>({body:l.body,by:l.by_name,at:l.at})),bookingUntil:r.bookingUntil,terminals:[...r.input.terminals].map(([id,t])=>({id,name:t.name})),canEdit:access.areas.audit==="edit",isAdmin:access.isAdmin};
}
/** Tudo o que continua em aberto, de qualquer dia, do mais antigo para o mais recente. */
export async function auditOpen(){
 const db=database(),[iss,days,wait]=await db.batch([
  db.prepare(`${ISSUE} WHERE i.level<>'info' ORDER BY i.day,abs(i.cents) DESC LIMIT 600`),
  db.prepare("SELECT d.day::text AS day,d.status,d.summary-'detail' AS summary,(SELECT coalesce(jsonb_agg(f.kind),'[]'::jsonb) FROM audit_files f WHERE f.day=d.day) AS files FROM audit_days d ORDER BY d.day DESC LIMIT 120"),
  db.prepare("SELECT type,count(*)::int AS n,sum(cents)::bigint AS cents,min(due)::text AS due FROM audit_issues WHERE type LIKE 'wait\\_%' GROUP BY 1")]);
 return {issues:(iss.results as unknown as IssueRow[]).map(issueOf),days:(days.results as unknown as {day:string,status:"open"|"closed",summary:DaySummary|null,files:FileKind[]}[]).map((d):DayRow=>({day:d.day,status:d.status,summary:d.summary&&"total" in d.summary?d.summary:null,files:d.files})),waiting:(wait.results as unknown as {type:string,n:number,cents:number,due:string}[]).map(w=>({...w,cents:Number(w.cents)}))};
}

/** Tudo o que se passou num período, já somado por dia. Sem datas, abre no mês do último dia importado. */
export async function auditPeriod(range:{from:string,to:string}|null):Promise<Omit<Period,"canEdit">>{
 const db=database(),edge=await db.prepare("SELECT min(day)::text AS first,max(day)::text AS last FROM audit_files WHERE kind IN ('diary','invoices')").first<{first:string|null,last:string|null}>(),first=edge?.first||"",last=edge?.last||"";
 const month=(last||new Date().toISOString().slice(0,10)).slice(0,8)+"01",{from,to}=range||{from:month,to:addDay(addDay(month,31).slice(0,8)+"01",-1)};
 // Os dias importados antes de existir o Resumo ainda não têm o detalhe guardado: fazem-se agora, uma única vez.
 const {results:old}=await db.prepare("SELECT day::text AS day FROM audit_days WHERE day BETWEEN ?1::date AND ?2::date AND (summary#>>'{detail,v}') IS DISTINCT FROM ?3").bind(from,to,String(DETAIL)).all<{day:string}>();
 if(old.length)await recomputeDays(old.map(d=>d.day));
 const LIMIT=3000;
 const q=[
  "SELECT day::text AS day,status,summary->'detail' AS detail FROM audit_days WHERE day BETWEEN ?1::date AND ?2::date ORDER BY day",
  "SELECT day::text AS day,kind FROM audit_files WHERE kind<>'booking' AND day BETWEEN ?1::date AND ?2::date",
  `${ISSUE.replace(" FROM audit_issues i",",(SELECT v.house FROM audit_invoices v WHERE v.resno=i.resno AND v.house<>'' ORDER BY v.id LIMIT 1) AS house FROM audit_issues i")} WHERE (i.level<>'info' OR i.type LIKE 'wait\\_%') AND i.day BETWEEN ?1::date AND ?2::date ORDER BY i.day,abs(i.cents) DESC,i.key LIMIT ${LIMIT+1}`,
  `${payoutsSql} WHERE p.paid_on BETWEEN ?1::date AND ?2::date GROUP BY p.id ORDER BY p.paid_on DESC`,
  // Só os dias com o ficheiro de faturas do dia: os outros ficheiros trazem faturas soltas de outras datas.
  "SELECT i.doc_day::text AS day,i.method,i.house,sum(i.cents)::bigint AS cents FROM audit_invoices i WHERE i.doc_day BETWEEN ?1::date AND ?2::date AND i.doc_day IN (SELECT f.day FROM audit_files f WHERE f.kind='invoices') GROUP BY 1,2,3",
  "SELECT count(*)::int AS n FROM audit_slips WHERE status='review' AND dup_of IS NULL AND (day IS NULL OR day BETWEEN ?1::date AND ?2::date)"];
 const [settings,houses,terms,b]=await Promise.all([auditSettings(),bookingHouses(),db.prepare("SELECT id,cashboxes FROM audit_terminals").all<{id:string,cashboxes:string[]|null}>(),db.batch(q.map(sql=>db.prepare(sql).bind(from,to)))]);
 const rows=(n:number)=>b[n].results as unknown[];
 const files=new Map<string,FileKind[]>();for(const f of rows(1) as {day:string,kind:FileKind}[])files.set(f.day,[...(files.get(f.day)||[]),f.kind]);
 const iss=rows(2) as (IssueRow&{house:string|null})[];
 return {from,to,first,last,more:iss.length>LIMIT,
  days:(rows(0) as {day:string,status:"open"|"closed",detail:DayDetail|null}[]).map(d=>({day:d.day,status:d.status,files:files.get(d.day)||[],cells:d.detail?.cells||[],cash:d.detail?.cash||[],tpa:d.detail?.tpa||[]})),
  issues:iss.slice(0,LIMIT).map(i=>({...issueOf(i),house:i.house||""})),payouts:(rows(3) as Parameters<typeof payoutOf>[0][]).map(payoutOf),
  billed:(rows(4) as {day:string,method:string,house:string,cents:number}[]).map(r=>({day:r.day,group:groupOf(settings,r.method),house:r.house,cents:Number(r.cents)})),
  review:(rows(5) as {n:number}[])[0]?.n||0,bookingHouses:Object.fromEntries(houses),boxes:Object.fromEntries(terms.results.map(t=>[t.id,t.cashboxes||[]]))};
}

/** Visto (ou retirado) por quem confirmou o dinheiro no banco. Guarda sempre quem e quando. */
export async function setChecks(access:Access,ids:string[],on:boolean):Promise<{ok:true}|Fail>{
 const db=database(),I=J(ids),{results}=await db.prepare(`SELECT day::text AS day,count(*)::int AS n,sum(cents)::bigint AS cents FROM audit_moves WHERE id IN ${inList(1)} GROUP BY 1`).bind(I).all<{day:string,n:number,cents:number}>();
 if(!results.length)return fail(404,"Estes movimentos já não existem.");
 await db.batch([on?db.prepare(`INSERT INTO audit_checks(move_id,by_email,by_name) SELECT id,?2,?3 FROM audit_moves WHERE id IN ${inList(1)} ON CONFLICT (move_id) DO NOTHING`).bind(I,access.email,who(access)):db.prepare(`DELETE FROM audit_checks WHERE move_id IN ${inList(1)}`).bind(I),
  ...results.map(r=>logRow(db,access,r.day,`${on?"Confirmou no banco":"Retirou a confirmação de"} ${plural(r.n,"pagamento","pagamentos")}, ${euro(Number(r.cents))}`))]);
 await recomputeDays(results.map(r=>r.day));return {ok:true};
}
/** As reservas de um pagamento da Booking, cada uma com o que o PMS tem recebido dela. */
export async function payoutItems(id:string):Promise<PayoutItem[]>{
 const db=database(),settings=await auditSettings(),methods=J(Object.entries(settings.methods).filter(([,g])=>g==="booking").map(([m])=>m)),mine="SELECT x.ref,x.checkin,x.checkout FROM audit_payout_lines x WHERE x.payout_id=?1";
 const cand=`(SELECT i.resno,i.guest,i.checkin,i.checkout,i.doc FROM audit_invoices i WHERE i.method IN ${inList(2)} AND (i.resno IN (SELECT st.resno FROM audit_stays st JOIN (${mine}) l ON l.ref=st.booking_ref WHERE l.ref<>'') OR (i.checkin,i.checkout) IN (SELECT l.checkin,l.checkout FROM (${mine}) l)))`;
 const [ln,rf,iv]=await db.batch([
  db.prepare("SELECT l.ref,l.guest,l.checkin::text AS checkin,l.checkout::text AS checkout,coalesce(l.gross_cents,l.net_cents,0)::bigint AS cents,(SELECT sum(coalesce(y.gross_cents,y.net_cents,0))::bigint FROM audit_payout_lines y WHERE y.id=l.id OR (y.ref=l.ref AND l.ref<>'')) AS total FROM audit_payout_lines l WHERE l.payout_id=?1 ORDER BY l.checkout,l.guest,l.id").bind(id),
  db.prepare(`SELECT DISTINCT st.resno,st.booking_ref AS ref FROM audit_stays st JOIN (${mine}) l ON l.ref=st.booking_ref WHERE l.ref<>''`).bind(id),
  db.prepare(`SELECT c.resno,c.guest,c.checkin::text AS checkin,c.checkout::text AS checkout,(SELECT sum(m.cents)::bigint FROM audit_moves m WHERE m.method IN ${inList(2)} AND m.doc IN (SELECT i.doc FROM audit_invoices i WHERE i.resno=c.resno)) AS pms FROM ${cand} AS c GROUP BY 1,2,3,4`).bind(id,methods)]);
 const inv=iv.results as unknown as {resno:string,guest:string,checkin:string|null,checkout:string|null,pms:number|null}[],refs=rf.results as unknown as {resno:string,ref:string}[];
 return (ln.results as unknown as {ref:string,guest:string,checkin:string|null,checkout:string|null,cents:number,total:number}[]).map(l=>{
  const known=refs.filter(r=>r.ref===l.ref&&l.ref).map(r=>r.resno),name=plain(l.guest),hit=inv.filter(i=>known.includes(i.resno)||(name&&plain(i.guest)===name&&i.checkin===l.checkin&&i.checkout===l.checkout)),paid=[...new Map(hit.filter(i=>i.pms!==null).map(i=>[i.resno,Number(i.pms)])).values()];
  return {...l,cents:Number(l.cents),total:Number(l.total),resno:[...new Set([...known,...hit.map(i=>i.resno)])].join(", "),pms:paid.length?paid.reduce((n,x)=>n+x,0):null}});
}
export async function setPayout(access:Access,id:string,on:boolean):Promise<{ok:true}|Fail>{
 const db=database(),row=await db.prepare("SELECT paid_on::text AS day FROM audit_payouts WHERE id=?").bind(id).first<{day:string}>();if(!row)return fail(404,"Este pagamento já não existe.");
 await db.batch([db.prepare(on?"UPDATE audit_payouts SET confirmed_by=?2,confirmed_at=now() WHERE id=?1":"UPDATE audit_payouts SET confirmed_by='',confirmed_at=NULL WHERE id=?1 AND ?2=?2").bind(id,who(access)),logRow(db,access,row.day,`${on?"Confirmou no banco":"Retirou a confirmação do"} pagamento da Booking ${id}`)]);
 const {results}=await db.prepare(`${PAID_DAYS} WHERE l.payout_id=?`).bind(id).all<{day:string}>();
 await recomputeDays(results.map(r=>r.day));return {ok:true};
}
export async function setNote(access:Access,key:string,note:string):Promise<{ok:true}|Fail>{
 const db=database(),row=await db.prepare("SELECT scope,day::text AS day,title FROM audit_issues WHERE key=?").bind(key).first<{scope:string,day:string,title:string}>();if(!row)return fail(404,"Esta diferença já não existe. Atualiza a página.");
 await db.batch([note?db.prepare("INSERT INTO audit_notes(issue_key,note,by_name) VALUES(?,?,?) ON CONFLICT (issue_key) DO UPDATE SET note=EXCLUDED.note,by_name=EXCLUDED.by_name,at=now()").bind(key,note,who(access)):db.prepare("DELETE FROM audit_notes WHERE issue_key=?").bind(key),logRow(db,access,row.day,`${note?"Justificou":"Retirou a justificação de"}: ${row.title}${note?`. ${note}`:""}`)]);
 if(row.scope==="day")await recomputeDays([row.day]);return {ok:true};
}
export async function setDay(access:Access,day:string,close:boolean,reason:string):Promise<{ok:true}|Fail>{
 const db=database();
 if((await dayClosed(day))===close)return fail(409,close?"Este dia já está fechado.":"Este dia já está aberto.");
 if(close){const left=closeBlockers(await auditDay(access,day));
  if(left.length)return fail(409,`Antes de fechar falta ${left.join("; ")}.`);
  await db.batch([db.prepare("UPDATE audit_days SET status='closed',closed_by=?,closed_at=now() WHERE day=?::date").bind(who(access),day),logRow(db,access,day,"Fechou o dia")]);return {ok:true}}
 if(!access.isAdmin)return fail(403,"Só um administrador pode reabrir um dia fechado.");
 if(reason.length<4)return fail(400,"Escreve o motivo da reabertura.");
 await db.batch([db.prepare("UPDATE audit_days SET status='open',closed_by='',closed_at=NULL WHERE day=?::date").bind(day),logRow(db,access,day,`Reabriu o dia: ${reason}`)]);return {ok:true};
}

/** Caixas conhecidas (do diário e dos terminais). Só códigos, sem valores. */
export async function cashboxes(){const {results}=await database().prepare("SELECT DISTINCT cashbox AS c FROM audit_moves WHERE cashbox<>'' AND day>(SELECT max(day)-90 FROM audit_moves) UNION SELECT DISTINCT jsonb_array_elements_text(cashboxes) FROM audit_terminals ORDER BY 1").all<{c:string}>();return results.map(r=>r.c)}
export async function saveCash(access:Access,p:{day:string,cashbox:string,cents:number,counts:Record<string,number>,note:string},sendOnly:boolean):Promise<{ok:true}|Fail>{
 if(await dayClosed(p.day))return fail(409,CLOSED);
 if(!(await cashboxes()).includes(p.cashbox))return fail(400,"Escolhe uma caixa da lista.");
 const db=database(),old=await db.prepare("SELECT by_email FROM audit_cash_counts WHERE day=?::date AND cashbox=?").bind(p.day,p.cashbox).first<{by_email:string}>();
 if(old&&sendOnly&&old.by_email!==access.email)return fail(409,"Esta caixa já foi contada por outra pessoa neste dia. Fala com a Auditoria.");
 await db.batch([db.prepare("INSERT INTO audit_cash_counts(day,cashbox,cents,counts,note,by_email,by_name) VALUES(?::date,?,?,?::jsonb,?,?,?) ON CONFLICT (day,cashbox) DO UPDATE SET cents=EXCLUDED.cents,counts=EXCLUDED.counts,note=EXCLUDED.note,by_email=EXCLUDED.by_email,by_name=EXCLUDED.by_name,at=now()").bind(p.day,p.cashbox,p.cents,J(p.counts),p.note,access.email,who(access)),logRow(db,access,p.day,`Contou a caixa ${p.cashbox}: ${euro(p.cents)}`)]);
 await recomputeDays([p.day]);return {ok:true};
}

// ---------- Talões ----------
const PROMPT=`Vais ler fotografias ou digitalizações de talões de terminais de pagamento (TPA) portugueses, enviadas pelas receções de um grupo hoteleiro. Os valores são cruzados com a contabilidade, por isso um valor errado é pior do que um valor em falta: quando não conseguires ler um campo com segurança, devolve null.

Uma imagem pode ter vários talões. Devolve um registo por talão.

Tipos:
- "purchase": uma transação de cartão. Tem a palavra COMPRA e o número do cartão mascarado.
- "closing": o fecho do terminal ("TOTAIS TPA" ou "FECHO"), que resume as transações do período.
- "other": qualquer outra coisa.

Campos:
- terminal: os algarismos a seguir a "Ident. TPA:", com os zeros à esquerda.
- date: nestes talões vem como AA-MM-DD ("26-10-05" é 5 de outubro de 2026). Devolve AAAA-MM-DD.
- time: HH:MM:SS.
- amount: numa compra, o valor da compra em euros. Num fecho, o total bruto das compras ("Valor"), nunca o "TOTAL A MOVIMENTAR", que já vem sem a comissão. Um fecho sem compras tem o valor 0.
- brand e last4: a marca e os últimos quatro algarismos do cartão, só em compras.
- purchases: num fecho, o número de compras.
- reservation: a receção escreve à mão, na compra, o número da reserva, normalmente com seis algarismos. Só algarismos; vários números separados por vírgulas. Sem número manuscrito, null. Nunca uses números impressos.
- unsure: true se algum algarismo manuscrito ou impresso importante for ambíguo, ou se o talão estiver cortado, desbotado ou desfocado.

Ignora números de conta bancária: não os devolvas em nenhum campo.`;
const text={type:["string","null"]},SCHEMA={type:"object",additionalProperties:false,required:["slips"],properties:{slips:{type:"array",items:{type:"object",additionalProperties:false,required:["kind","terminal","date","time","amount","brand","last4","purchases","reservation","unsure"],properties:{kind:{type:"string",enum:["purchase","closing","other"]},terminal:text,date:text,time:text,amount:{type:["number","null"]},brand:text,last4:text,purchases:{type:["integer","null"]},reservation:text,unsure:{type:"boolean"}}}}}};
type Read={kind:string,terminal:string|null,date:string|null,time:string|null,amount:number|null,brand:string|null,last4:string|null,purchases:number|null,reservation:string|null,unsure:boolean};
const match=(v:unknown,re:RegExp)=>typeof v==="string"&&re.test(v.trim())?v.trim():"";
/** Um fecho tirado de madrugada ou logo de manhã (há receções que o fazem às 7h) pertence ao dia de caixa anterior. */
const cashDay=(kind:string,day:string,time:string)=>kind==="closing"&&time&&time<"10:00"?addDay(day,-1):day;

async function readSlips(access:Access,fileId:string,bytes:ArrayBuffer,type:string):Promise<Fail|{ok:true}>{
 const db=database();
 try{
  const raw=await readFileJson<{slips:Read[]}>({system:PROMPT,user:"Extrai os talões deste ficheiro.",schema:SCHEMA,type,data:Buffer.from(bytes).toString("base64")});
  const list=(raw.slips||[]).filter(s=>s.kind==="purchase"||s.kind==="closing").slice(0,30),today=new Date().toISOString().slice(0,10);
  if(!list.length)throw new Error("NO_SLIPS");
  const {results:known}=await db.prepare("SELECT id FROM audit_terminals").all<{id:string}>(),terminals=new Set(known.map(k=>k.id)),days:string[]=[],stmts:D1PreparedStatement[]=[db.prepare("DELETE FROM audit_slips WHERE file_id=?").bind(fileId)];
  for(const s of list){
   const day=match(s.date,/^20\d\d-\d\d-\d\d$/),time=match(s.time,/^\d\d:\d\d(:\d\d)?$/),terminal=String(s.terminal||"").replace(/\D/g,"").slice(0,12),cents=typeof s.amount==="number"?toCents(s.amount):null,resno=s.kind==="purchase"?String(s.reservation||"").split(/\D+/).filter(n=>n.length>=4&&n.length<=8).join(", "):"";
   const cd=day&&day<=today?cashDay(s.kind,day,time):null;
   // Só passa sem revisão uma leitura completa: terminal conhecido, data, valor e, nas compras, a reserva escrita.
   const sure=!s.unsure&&!!cd&&cents!==null&&terminals.has(terminal)&&(s.kind==="closing"||!!resno);
   if(cd)days.push(cd);
   stmts.push(insertSlip(db,{id:crypto.randomUUID(),fileId,kind:s.kind as Slip["kind"],day:cd,terminal,slipDay:day||null,time,cents,brand:s.kind==="purchase"?String(s.brand||"").slice(0,40):"",last4:s.kind==="purchase"?match(s.last4,/^\d{4}$/):"",resno,purchases:s.kind==="closing"?s.purchases:null,status:sure?"confirmed":"review"}));
  }
  const closed=(await Promise.all([...new Set(days)].map(async d=>await dayClosed(d)?d:""))).filter(Boolean);
  if(closed.length){await db.prepare("UPDATE audit_slip_files SET read_status='failed',read_error=? WHERE id=?").bind(`O dia ${closed.map(dayPt).join(", ")} já está fechado.`,fileId).run();return fail(409,`O dia ${closed.map(dayPt).join(", ")} já está fechado. Fala com a Auditoria.`)}
  stmts.push(db.prepare("UPDATE audit_slip_files SET read_status='done',read_error='' WHERE id=?").bind(fileId),...[...new Set(days)].map(d=>logRow(db,access,d,`Enviou ${plural(list.length,"talão","talões")}`)));
  await db.batch(stmts);await recomputeDays(days);return {ok:true};
 }catch(e){
  const message=e instanceof Error&&e.message==="NO_SLIPS"?"Não encontrei nenhum talão nesta fotografia. Tira outra, com o talão inteiro e bem iluminado.":e instanceof Error&&e.name==="AiError"||e instanceof Error&&"status" in e?e.message:"Não foi possível ler o talão. Tenta outra vez.";
  if(!(e instanceof Error&&(e.message==="NO_SLIPS"||"status" in e)))console.error("Read slip",e instanceof Error?e.message:e);
  await db.prepare("UPDATE audit_slip_files SET read_status='failed',read_error=? WHERE id=?").bind(message.slice(0,300),fileId).run();return fail(422,message);
 }
}
type NewSlip={id:string,fileId:string,kind:Slip["kind"],day:string|null,terminal:string,slipDay:string|null,time:string,cents:number|null,brand:string,last4:string,resno:string,purchases:number|null,status:Slip["status"]};
/** O mesmo talão enviado duas vezes fica marcado como repetido e não conta. */
const twin=(p:{kind:string,terminal:string,slipDay:string|null,time:string,cents:number|null})=>({sql:"(SELECT d.id FROM audit_slips d WHERE d.id<>? AND d.dup_of IS NULL AND ?<>'' AND d.kind=? AND d.terminal=? AND d.slip_day=?::date AND left(d.time,5)=left(?,5) AND d.cents=? ORDER BY d.created_at,d.id LIMIT 1)",args:(id:string)=>[id,p.time,p.kind,p.terminal,p.slipDay,p.time,p.cents]});
function insertSlip(db:D1Database,s:NewSlip){const t=twin(s);return db.prepare(`INSERT INTO audit_slips(id,file_id,kind,day,terminal,slip_day,time,cents,brand,last4,resno,purchases,status,dup_of) SELECT ?,?,?,?::date,?,?::date,?,?::bigint,?,?,?,?::int,?,${t.sql}`).bind(s.id,s.fileId,s.kind,s.day,s.terminal,s.slipDay,s.time,s.cents,s.brand,s.last4,s.resno,s.purchases,s.status,...t.args(s.id))}

export async function uploadSlip(access:Access,request:Request):Promise<{ok:true,id:string}|Fail>{
 let form:FormData;try{form=await boundedForm(request)}catch(e){return fail(400,e instanceof Error&&e.message==="BODY_TOO_LARGE"?"O ficheiro é demasiado grande.":"Não foi possível ler o ficheiro.")}
 const file=form.get("file"),thumb=form.get("thumb");if(!(file instanceof File)||!file.size)return fail(400,"Escolhe uma fotografia ou um PDF.");
 const type=await fileType(file);if(!type||!(type.startsWith("image/")||type==="application/pdf"))return fail(400,"Envia uma fotografia (JPG, PNG ou WEBP) ou um PDF.");
 const db=database(),recent=await db.prepare("SELECT count(*)::int AS n FROM audit_slip_files WHERE sent_email=? AND sent_at>now()-interval '1 hour'").bind(access.email).first<{n:number}>();
 if((recent?.n||0)>=120)return fail(429,"Enviaste muitos talões na última hora. Espera um pouco.");
 const id=crypto.randomUUID(),key=`audit/slips/${id}`,bytes=await file.arrayBuffer();
 await bucket().put(key,bytes,{httpMetadata:{contentType:type}});
 if(thumb instanceof File&&thumb.size<=1024*1024&&await fileType(thumb)==="image/jpeg")await bucket().put(photoVariantKey(key,PHOTO_THUMB),await thumb.arrayBuffer(),{httpMetadata:{contentType:"image/jpeg"}}).catch(e=>console.error("Slip thumb",e));
 try{await db.prepare("INSERT INTO audit_slip_files(id,key,type,size,sent_email,sent_name) VALUES(?,?,?,?,?,?)").bind(id,key,type,file.size,access.email,who(access)).run()}catch(e){await removeFile(key);throw e}
 const r=await readSlips(access,id,bytes,type);return r.ok?{ok:true,id}:{...r,error:r.error};
}
async function removeFile(key:string){await Promise.all([key,photoVariantKey(key,PHOTO_THUMB)].map(k=>bucket().delete(k).catch(e=>console.error("Remove slip",e))))}
async function ownFile(access:Access,id:string,sendOnly:boolean){const f=await database().prepare("SELECT id,key,type,sent_email,purged_at FROM audit_slip_files WHERE id=?").bind(id).first<{id:string,key:string,type:string,sent_email:string,purged_at:string|null}>();return !f||(sendOnly&&f.sent_email!==access.email)?null:f}
export async function rereadSlip(access:Access,id:string,sendOnly:boolean):Promise<{ok:true}|Fail>{
 const f=await ownFile(access,id,sendOnly);if(!f||f.purged_at)return fail(404,"Esta fotografia já não existe.");
 const o=await bucket().get(f.key);if(!o)return fail(503,"A fotografia está indisponível. Tenta novamente.");
 return readSlips(access,id,await new Response(o.body).arrayBuffer(),f.type);
}
export async function slipFile(access:Access,id:string,small:boolean,sendOnly:boolean){
 const f=await ownFile(access,id,sendOnly);if(!f)return fail(404,"Esta fotografia não existe.");if(f.purged_at)return fail(410,"Esta fotografia já foi apagada, por ter passado o prazo.");
 const thumb=small?await bucket().get(photoVariantKey(f.key,PHOTO_THUMB)):null,o=thumb??await bucket().get(f.key);if(!o)return fail(503,"A fotografia está indisponível.");
 return {ok:true as const,body:o.body,type:thumb?"image/jpeg":f.type};
}
/** O que esta pessoa enviou nos últimos dias. Quem só envia talões vê apenas os seus, sem nada do PMS. */
export async function sentFiles(access:Access):Promise<{files:SentFile[],terminals:TerminalName[]}>{
 const db=database(),[files,slips]=await db.batch([db.prepare("SELECT id,sent_at,read_status,read_error,type FROM audit_slip_files WHERE sent_email=? AND sent_at>now()-interval '3 days' ORDER BY sent_at DESC LIMIT 60").bind(access.email),db.prepare(`SELECT ${SLIP} FROM audit_slips s JOIN audit_slip_files f ON f.id=s.file_id WHERE f.sent_email=? AND f.sent_at>now()-interval '3 days'`).bind(access.email)]);
 const {results:t}=await db.prepare("SELECT id,name FROM audit_terminals").all<{id:string,name:string}>(),name=new Map(t.map(x=>[x.id,x.name]));
 return {terminals:t,files:(files.results as unknown as {id:string,sent_at:string,read_status:SentFile["status"],read_error:string,type:string}[]).map(f=>({id:f.id,at:f.sent_at,status:f.read_status,error:f.read_error,pdf:f.type==="application/pdf",slips:(slips.results as unknown as SlipRow[]).filter(s=>s.file_id===f.id).map(s=>({...slipOf(s),moves:[],terminalName:name.get(s.terminal)||""}))}))};
}
export async function myCounts(access:Access,day:string){const {results}=await database().prepare("SELECT cashbox,cents,counts,note FROM audit_cash_counts WHERE day=?::date AND by_email=?").bind(day,access.email).all<{cashbox:string,cents:number,counts:Record<string,number>,note:string}>();return results.map(r=>({...r,cents:Number(r.cents)}))}
/** Talões que precisam de alguém: por confirmar, ou sem dia. */
export async function slipsToReview():Promise<{slips:Slip[],failed:{id:string,at:string,by:string,error:string,pdf:boolean}[]}>{
 const db=database(),[s,f,t]=await db.batch([db.prepare(`SELECT ${SLIP} FROM audit_slips s JOIN audit_slip_files f ON f.id=s.file_id WHERE s.status='review' AND s.dup_of IS NULL ORDER BY f.sent_at LIMIT 200`),db.prepare("SELECT id,sent_at,sent_name,read_error,type FROM audit_slip_files WHERE (read_status='failed' OR (read_status='reading' AND sent_at<now()-interval '3 minutes')) AND purged_at IS NULL ORDER BY sent_at DESC LIMIT 60"),db.prepare("SELECT id,name FROM audit_terminals")]);
 const name=new Map((t.results as unknown as {id:string,name:string}[]).map(x=>[x.id,x.name]));
 return {slips:(s.results as unknown as SlipRow[]).map(x=>({...slipOf(x),terminalName:name.get(x.terminal)||""})),failed:(f.results as unknown as {id:string,sent_at:string,sent_name:string,read_error:string,type:string}[]).map(x=>({id:x.id,at:x.sent_at,by:x.sent_name,error:x.read_error||"A leitura não terminou.",pdf:x.type==="application/pdf"}))};
}
export type SlipInput={id:string,fileId:string,kind:Slip["kind"],day:string,terminal:string,time:string,cents:number,resno:string,moves:string[]};
/** Corrige ou acrescenta (sem id) um talão. Guardar equivale a confirmar a leitura. */
export async function saveSlip(access:Access,p:SlipInput,sendOnly:boolean):Promise<{ok:true}|Fail>{
 const f=await ownFile(access,p.fileId,sendOnly);if(!f)return fail(404,"Este talão já não existe.");
 const db=database(),old=p.id?await db.prepare("SELECT day::text AS day,slip_day::text AS slip_day FROM audit_slips WHERE id=? AND file_id=?").bind(p.id,p.fileId).first<{day:string|null,slip_day:string|null}>():null;
 if(p.id&&!old)return fail(404,"Este talão já não existe.");
 for(const d of new Set([p.day,old?.day].filter(Boolean) as string[]))if(await dayClosed(d))return fail(409,CLOSED);
 const slipDay=old?.slip_day||p.day,t=twin({...p,slipDay}),moves=sendOnly||!p.moves.length?null:J(p.moves);
 if(old)await db.prepare(`UPDATE audit_slips SET kind=?,day=?::date,terminal=?,slip_day=?::date,time=?,cents=?,resno=?,status='confirmed',confirmed_by=?,${sendOnly?"":"moves=?::jsonb,"}dup_of=${t.sql} WHERE id=?`).bind(p.kind,p.day,p.terminal,slipDay,p.time,p.cents,p.resno,who(access),...(sendOnly?[]:[moves]),...t.args(p.id),p.id).run();
 else await db.batch([insertSlip(db,{id:crypto.randomUUID(),fileId:p.fileId,kind:p.kind,day:p.day,terminal:p.terminal,slipDay:p.day,time:p.time,cents:p.cents,brand:"",last4:"",resno:p.resno,purchases:null,status:"confirmed"}),db.prepare("UPDATE audit_slip_files SET read_status='done',read_error='' WHERE id=?").bind(p.fileId)]);
 await db.batch([logRow(db,access,p.day,`Confirmou um talão de ${euro(p.cents)}`)]);
 await recomputeDays([p.day,old?.day]);return {ok:true};
}
export async function deleteSlipFile(access:Access,id:string,sendOnly:boolean):Promise<{ok:true}|Fail>{
 const f=await ownFile(access,id,sendOnly);if(!f)return {ok:true};
 const db=database(),{results}=await db.prepare("SELECT id,day::text AS day,cents FROM audit_slips WHERE file_id=?").bind(id).all<{id:string,day:string|null,cents:number|null}>(),days=[...new Set(results.map(r=>r.day).filter(Boolean) as string[])];
 for(const d of days)if(await dayClosed(d))return fail(409,CLOSED);
 // Os repetidos deste talão deixam de ter original: o primeiro passa a contar.
 const {results:dups}=await db.prepare(`SELECT id,day::text AS day FROM audit_slips WHERE dup_of IN ${inList(1)} AND file_id<>?2`).bind(J(results.map(r=>r.id)),id).all<{id:string,day:string|null}>();
 await db.batch([db.prepare("DELETE FROM audit_slip_files WHERE id=?").bind(id),...(dups.length?[db.prepare("UPDATE audit_slips SET dup_of=NULL WHERE id=?").bind(dups[0].id),...dups.slice(1).map(d=>db.prepare("UPDATE audit_slips SET dup_of=? WHERE id=?").bind(dups[0].id,d.id))]:[]),...days.map(d=>logRow(db,access,d,`Apagou uma fotografia com ${plural(results.length,"talão","talões")}`))]);
 await removeFile(f.key);await recomputeDays([...days,...dups.map(d=>d.day)]);return {ok:true};
}
/** Apaga as fotografias dos dias fechados há mais tempo do que o prazo. Os dados lidos ficam. Corre uma vez por dia. */
export async function purgeSlipPhotos(){
 const s=await auditSettings(),db=database(),{results}=await db.prepare("SELECT f.id,f.key FROM audit_slip_files f WHERE f.purged_at IS NULL AND f.sent_at<now()-(?1||' days')::interval AND NOT EXISTS (SELECT 1 FROM audit_slips x LEFT JOIN audit_days d ON d.day=x.day WHERE x.file_id=f.id AND (d.status IS DISTINCT FROM 'closed' OR d.closed_at>now()-(?1||' days')::interval)) LIMIT 200").bind(String(s.photoDays)).all<{id:string,key:string}>();
 for(const f of results){await removeFile(f.key);await db.prepare("UPDATE audit_slip_files SET purged_at=now() WHERE id=?").bind(f.id).run()}
 return results.length;
}

// ---------- Configuração ----------
export async function auditConfig(){
 const db=database(),[settings,boxes,[t,m,a]]=await Promise.all([auditSettings(),cashboxes(),db.batch([db.prepare("SELECT id,name,cashboxes FROM audit_terminals UNION SELECT DISTINCT s.terminal,'','[]'::jsonb FROM audit_slips s WHERE s.terminal<>'' AND s.terminal NOT IN (SELECT id FROM audit_terminals) ORDER BY 2,1"),db.prepare("SELECT method,max(method_name) AS name,count(*)::int AS n FROM audit_moves GROUP BY 1 ORDER BY 3 DESC"),db.prepare("SELECT agency,count(DISTINCT resno)::int AS n FROM audit_stays WHERE agency<>'' GROUP BY 1 ORDER BY 2 DESC LIMIT 200")])]);
 return {settings,cashboxes:boxes,terminals:t.results as unknown as {id:string,name:string,cashboxes:string[]}[],methods:m.results as unknown as {method:string,name:string,n:number}[],agencies:a.results as unknown as {agency:string,n:number}[]};
}
export async function saveConfig(access:Access,p:{settings:AuditSettings,terminals:{id:string,name:string,cashboxes:string[]}[]}):Promise<{ok:true}|Fail>{
 const db=database(),now=await auditSettings();if(now.version!==p.settings.version)return fail(409,"A configuração foi alterada por outra pessoa. Recarrega a página.");
 const payload={...p.settings,methods:Object.fromEntries(Object.entries(p.settings.methods).filter(([,g])=>(GROUPS as readonly string[]).includes(g))),version:now.version+1};
 await db.batch([db.prepare("INSERT INTO audit_settings(id,payload,updated_by) VALUES('main',?::jsonb,?) ON CONFLICT (id) DO UPDATE SET payload=EXCLUDED.payload,updated_by=EXCLUDED.updated_by,updated_at=now()").bind(J(payload),access.email),
  // O Supabase recusa apagar sem WHERE.
  db.prepare("DELETE FROM audit_terminals WHERE true"),db.prepare("INSERT INTO audit_terminals(id,name,cashboxes) SELECT DISTINCT ON (id) id,name,cashboxes FROM jsonb_to_recordset(?::jsonb) AS t(id text,name text,cashboxes jsonb)").bind(J(p.terminals)),logRow(db,access,null,"Alterou a configuração da Auditoria"),
  // Os prazos podem ter mudado: as reservas em aberto voltam a ser avaliadas.
  db.prepare("UPDATE audit_stays SET settled=false WHERE checkout>=(SELECT max(day)-60 FROM audit_files)")]);
 const {results}=await db.prepare("SELECT day::text AS day FROM audit_days WHERE status='open' ORDER BY day DESC LIMIT 60").all<{day:string}>();
 await recomputeDays(results.map(r=>r.day));await recomputeStays();return {ok:true};
}
