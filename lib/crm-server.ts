import {database} from "@/db/raw";
import {areasFor,type Access} from "./access-server";
import type {AreaKey,Member,Role} from "./access";
import {DEFAULT_RULES,DIRECT_CHANNELS,EMPTY_FILTER,FIELDS,filterSchema,isFiltered,OTA_CHANNELS,rulesSchema,SEGMENTS,SIGNALS,VIP_MIN,
 type Audience,type ClientDetail,type ClientQuery,type ClientRow,type Filter,type Lead,type LeadInput,type MessageLine,type Note,type Overview,type ProfileField,type Rules,type SavedSegment,type Segment,type SegmentInput,type Signal,type SiteLead,type Sort,type StayLine,type Task,type TaskInput,type TeamName} from "./crm";
import {guestName,type FoundGuest,type Guest} from "./reservation";
import {GUEST_COLUMNS,guestFields,guestScope,guestSelect,guestValues,PLAIN,sameGuest,scope,words,type GuestRow} from "./reservation-server";

type Fail={ok:false,status:number,error:string,duplicate?:FoundGuest};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
const CHANGED="Este registo foi alterado noutra janela. Fecha-o e volta a abrir para veres a versão atual.",GONE="Este cliente já não existe ou não tens acesso a ele.";
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon"}).format(new Date());
const quoted=(l:readonly string[])=>l.map(x=>`'${x}'`).join(",");
export const canManage=(a:Access)=>a.areas.crm==="edit"&&a.propertyIds===null;
const canCampaign=(a:Access)=>a.areas.emailing==="edit"&&a.propertyIds===null;
/** O segmento de uma lista é avaliado sobre todos os alojamentos: só quem os vê todos gere listas. */
const EVERYTHING={propertyIds:null,email:""} as unknown as Access;

export async function loadRules():Promise<Rules>{
 const r=await database().prepare("SELECT payload FROM crm_settings WHERE id='main'").first<{payload:unknown}>(),p=rulesSchema.safeParse({...DEFAULT_RULES,...(r?.payload as object||{})});
 return p.success?p.data:DEFAULT_RULES;
}
export async function saveRules(a:Access,r:Rules):Promise<{ok:true}>{
 await database().prepare("INSERT INTO crm_settings(id,payload,updated_by) VALUES('main',?::jsonb,?) ON CONFLICT (id) DO UPDATE SET payload=excluded.payload,updated_by=excluded.updated_by,updated_at=now()").bind(JSON.stringify(r),a.email).run();return {ok:true};
}

/* ---------- Base de todas as contas ---------- */
/** Endereços temporários das plataformas (o mesmo que isRelay). Sem pontos de interrogação, que aqui são parâmetros. */
const RELAY="g.email ~* '@(.+\\.|)(guest\\.booking\\.com|expediapartnercentral\\.com|guest\\.airbnb\\.com|reply\\.airbnb\\.com|guest\\.trip\\.com)$'";
class Q{readonly params:unknown[]=[];
 /** Junta um parâmetro e devolve a posição dele, para poder aparecer várias vezes e por qualquer ordem. */
 add(v:unknown){this.params.push(v);return `?${this.params.length}`}
 list(v:string[]){return `(SELECT jsonb_array_elements_text(${this.add(JSON.stringify(v))}::jsonb))`}
 /** Os filtros partilhados com as reservas usam `?` simples: aqui passam a posições. */
 embed(s:{sql:string,params:string[]}){let i=0;return s.sql.replace(/\?/g,()=>this.add(s.params[i++]))}
}
/**
 * `room`: quartos de reservas não canceladas. `res`: uma linha por reserva, com o valor na proporção das noites
 * passadas nos alojamentos que a pessoa pode ver. `client`: uma linha por cliente, com métricas, segmento e sinais.
 */
function base(q:Q,a:Access,r:Rules){
 const D=`${q.add(today())}::date`,ago=(n:number)=>`(${D}-interval '${n} months')`;
 const flag=(sql:string,f:ProfileField)=>`CASE WHEN ${sql} THEN '${f}' END`;
 return `WITH room AS MATERIALIZED (SELECT rr.reservation_id,rr.property_id,rr.arrival,rr.departure,rr.status,(rr.departure-rr.arrival) AS n,(${q.embed(scope(a,"rr.property_id"))}) AS mine FROM reservation_rooms rr WHERE rr.status NOT IN ('no_show','cancelled')),
 whole AS (SELECT reservation_id,SUM(n)::float8 AS n FROM room GROUP BY 1),
 span AS (SELECT reservation_id,MIN(arrival) AS arrival,MAX(departure) AS departure,SUM(n) AS n,range_agg(daterange(arrival,departure)) AS days,bool_or(departure>=${D} AND status<>'checked_out') AS active,bool_or(arrival<${D} OR status IN ('checked_in','checked_out')) AS stayed FROM room WHERE mine GROUP BY 1),
 res AS MATERIALIZED (SELECT r.id,r.guest_id,r.channel,r.adults,r.children,r.created_at,s.arrival,s.departure,s.active,s.stayed,(SELECT SUM(upper(d)-lower(d)) FROM unnest(s.days) d)::int AS days,CASE WHEN r.total_cents IS NOT NULL THEN r.total_cents*s.n/w.n END AS cents FROM span s JOIN whole w USING(reservation_id) JOIN reservations r ON r.id=s.reservation_id),
 agg AS (SELECT guest_id,COUNT(*)::int AS n,(COUNT(*) FILTER(WHERE stayed))::int AS stays,COUNT(cents)::int AS priced,COALESCE(SUM(cents),0)::float8 AS ltv,SUM(days)::int AS nights,(COUNT(*) FILTER(WHERE channel IN (${quoted(DIRECT_CHANNELS)})))::int AS direct,(COUNT(*) FILTER(WHERE channel<>''))::int AS known,bool_and(channel IN (${quoted(OTA_CHANNELS)})) AS ota,MIN(arrival) AS first,MAX(LEAST(departure,${D})) FILTER(WHERE stayed AND NOT active) AS last,MIN(arrival) FILTER(WHERE NOT stayed) AS next,bool_or(active) AS active FROM res GROUP BY 1),
 raw AS (SELECT g.id,g.first_name,g.last_name,g.email,g.phone,g.nationality,g.country,g.created_at,COALESCE(NULLIF(g.country,''),g.nationality) AS origin,g.birth_date,
   CASE WHEN g.birth_date IS NOT NULL THEN (g.birth_date+make_interval(years=>extract(year FROM age(${D}-1,g.birth_date))::int+1))::date END AS birthday,
   ${RELAY} AS relay,EXISTS(SELECT 1 FROM msg_optouts o WHERE o.email=lower(g.email)) AS optout,right(regexp_replace(g.phone,'[^0-9]','','g'),9) AS digits,lower(g.document_number) AS doc,
   array_remove(ARRAY[${[flag(`g.email='' OR ${RELAY}`,"email"),flag("g.phone=''","phone"),flag("g.last_name=''","lastName"),flag("g.nationality=''","nationality"),flag("g.birth_date IS NULL","birthDate"),flag("g.document_type='' OR g.document_number=''","document"),flag("g.country=''","country")].join(",")}],NULL) AS missing,
   COALESCE(x.n,0) AS n,COALESCE(x.stays,0) AS stays,COALESCE(x.priced,0) AS priced,COALESCE(x.ltv,0) AS ltv,COALESCE(x.nights,0) AS nights,COALESCE(x.direct,0) AS direct,COALESCE(x.known,0) AS known,COALESCE(x.ota,FALSE) AS ota,x.first,x.last,x.next,COALESCE(x.active,FALSE) AS active
  FROM guests g LEFT JOIN agg x ON x.guest_id=g.id WHERE ${q.embed(guestScope(a))}),
 client AS MATERIALIZED (SELECT c.*,CASE WHEN c.priced>0 THEN c.ltv/c.priced END AS aov,CASE WHEN c.n>0 THEN c.n/GREATEST(1,(${D}-c.first)/365.25) ELSE 0 END::float8 AS frequency,
   CASE WHEN c.active THEN 'active' WHEN c.stays=0 OR c.last IS NULL THEN 'none' WHEN c.last<=${ago(r.inactiveMonths)} THEN 'inactive' WHEN c.stays>=${r.loyalStays} AND c.last>${ago(r.loyalMonths)} THEN 'loyal' WHEN c.stays<${r.loyalStays} AND c.last>${ago(r.newMonths)} THEN 'new' ELSE 'winback' END AS segment,
   RANK() OVER(ORDER BY c.ltv DESC) AS place,
   (c.ltv>0 AND COUNT(*) FILTER(WHERE c.ltv>0) OVER()>=${VIP_MIN} AND RANK() OVER(ORDER BY c.ltv DESC)<=ceil(COUNT(*) FILTER(WHERE c.ltv>0) OVER()*${r.vipPercent}/100.0)) AS vip,
   (c.priced>0 AND c.ltv/NULLIF(c.priced,0)>SUM(c.ltv) OVER()/NULLIF(SUM(c.priced) OVER(),0)) AS above,
   ((c.email<>'' AND NOT c.relay AND COUNT(*) OVER(PARTITION BY lower(c.email))>1) OR (length(c.digits)=9 AND COUNT(*) OVER(PARTITION BY c.digits)>1) OR (c.doc<>'' AND COUNT(*) OVER(PARTITION BY c.doc)>1)) AS duplicate,
   (c.birthday IS NOT NULL AND c.birthday<=${D}+30) AS birthday_soon,(c.next IS NOT NULL AND c.next<=${D}+7 AND c.missing && ARRAY['nationality','birthDate','document']) AS arriving_incomplete
  FROM raw c)`;
}
const SIGNAL_SQL:Record<Signal,string>={vip:"c.vip",above:"c.above",birthday:"c.birthday_soon",ota:"(c.n>0 AND c.ota AND NOT c.optout AND (NOT ('email'=ANY(c.missing)) OR c.phone<>''))",arriving:"c.arriving_incomplete",duplicate:"c.duplicate"};
const REACHABLE="(NOT ('email'=ANY(c.missing)) AND NOT c.optout)";
function where(q:Q,f:Filter,query=""){
 const w:string[]=["TRUE"],D="?1::date";
 if(f.segments.length)w.push(`c.segment IN (${quoted(f.segments)})`);
 if(f.propertyIds.length)w.push(`c.id IN (SELECT s.guest_id FROM res s JOIN room o ON o.reservation_id=s.id AND o.mine WHERE o.property_id IN ${q.list(f.propertyIds)})`);
 if(f.countries.length)w.push(`c.origin IN ${q.list(f.countries)}`);
 if(f.tags.length)w.push(`c.id IN (SELECT guest_id FROM crm_guest_tags WHERE tag IN ${q.list(f.tags)})`);
 if(f.channels.length)w.push(`c.id IN (SELECT guest_id FROM res WHERE channel IN ${q.list(f.channels)})`);
 if(f.signal)w.push(SIGNAL_SQL[f.signal]);
 if(f.missing)w.push(`'${f.missing}'=ANY(c.missing)`);
 if(f.minStays)w.push(`c.n>=${f.minStays}`);
 if(f.minLtvCents)w.push(`c.ltv>=${f.minLtvCents}`);
 if(f.awayMonths)w.push(`NOT c.active AND c.last<=${D}-interval '${f.awayMonths} months'`);
 if(f.withinMonths)w.push(`c.last>${D}-interval '${f.withinMonths} months'`);
 if(f.reachable)w.push(REACHABLE);
 for(const x of words(query))w.push(`strpos(${PLAIN("c.first_name||' '||c.last_name||' '||c.email||' '||c.phone||' '||regexp_replace(c.phone,'[^0-9+]','','g')")},${q.add(x)})>0`);
 return w.join(" AND ");
}
const COLUMNS=`c.id,c.first_name AS "firstName",c.last_name AS "lastName",c.email,c.phone,c.nationality,c.country,c.segment,c.vip,c.above,c.duplicate,c.optout,c.relay,CASE WHEN c.birthday_soon THEN c.birthday END::text AS birthday,to_jsonb(c.missing) AS missing,c.created_at AS "createdAt",
 c.n,c.stays,c.priced,c.ltv AS "ltvCents",c.aov AS "aovCents",c.frequency,c.nights,c.direct,c.known,c.first::text AS first,c.last::text AS last,c.next::text AS next,c.place`;
const ORDER:Record<Sort,string>={recent:"COALESCE(c.next,c.last,c.created_at::date)",name:"lower(c.first_name||' '||c.last_name)",n:"c.n",ltv:"c.ltv",aov:"c.aov",frequency:"c.frequency",last:"c.last",profile:"cardinality(c.missing)"};
type Listed=Omit<ClientRow,"tags"|"places">&{place:number,total:number,tags:string[]|null,places:ClientRow["places"]|null};
const toClient=({place,total,...r}:Listed):ClientRow=>({...r,tags:r.tags||[],places:r.places||[]});
async function select(a:Access,r:Rules,q:Omit<ClientQuery,"limit">&{limit:number},only=""){
 // Menos campos em falta é um perfil mais completo: a ordem é a inversa.
 const p=new Q(),head=base(p,a,r),desc=q.sort==="profile"?!q.desc:q.desc,cond=where(p,q.filter,q.query)+(only?` AND c.id=${p.add(only)}`:"");
 const {results}=await database().prepare(`${head},page AS MATERIALIZED (SELECT ${COLUMNS},(COUNT(*) OVER())::int AS total,ROW_NUMBER() OVER(ORDER BY ${ORDER[q.sort]} ${desc?"DESC":"ASC"} NULLS LAST,c.id) AS pos FROM client c WHERE ${cond} ORDER BY pos LIMIT ${q.limit} OFFSET ${q.offset}),
  place AS (SELECT s.guest_id,o.property_id,COUNT(DISTINCT s.id)::int AS n FROM res s JOIN room o ON o.reservation_id=s.id AND o.mine WHERE s.guest_id IN (SELECT id FROM page) GROUP BY 1,2),
  places AS (SELECT x.guest_id,jsonb_agg(jsonb_build_object('id',x.property_id,'name',p.name,'n',x.n) ORDER BY x.n DESC,p.name) AS list FROM place x JOIN properties p ON p.id=x.property_id GROUP BY 1),
  tag AS (SELECT guest_id,jsonb_agg(tag ORDER BY tag) AS list FROM crm_guest_tags WHERE guest_id IN (SELECT id FROM page) GROUP BY 1)
  SELECT page.*,places.list AS places,tag.list AS tags FROM page LEFT JOIN places ON places.guest_id=page.id LEFT JOIN tag ON tag.guest_id=page.id ORDER BY page.pos`).bind(...p.params).all<Listed&{pos:number}>();
 return results.map(({pos,...x})=>x);
}
export async function listClients(a:Access,q:ClientQuery):Promise<{clients:ClientRow[],total:number}>{
 const rows=await select(a,await loadRules(),q);return {clients:rows.map(toClient),total:rows[0]?.total||0};
}
export const EXPORT_PAGE=3000;
/** Exportação aos blocos: sem documentos nem datas de nascimento, que não são precisos fora do Hub. */
export async function exportClients(a:Access,q:ClientQuery){
 const rows=await select(a,await loadRules(),{...q,limit:EXPORT_PAGE});return {clients:rows.map(toClient),total:rows[0]?.total||0};
}
async function idsOf(a:Access,r:Rules,f:Filter){const q=new Q(),head=base(q,a,r);return (await database().prepare(`${head} SELECT c.id FROM client c WHERE ${where(q,f)}`).bind(...q.params).all<{id:string}>()).results.map(x=>x.id)}
/** Clientes de um segmento, para as listas do Email marketing. */
export const matchingIds=async(f:Filter)=>idsOf(EVERYTHING,await loadRules(),f);

export async function overview(a:Access):Promise<Overview>{
 const rules=await loadRules(),q=new Q(),head=base(q,a,rules),n=(sql:string)=>`(COUNT(*) FILTER(WHERE ${sql}))::int`,t=scopedTasks(a),l=scopedLeads(a);
 const sql=`${head} SELECT jsonb_build_object('t',(SELECT to_jsonb(z) FROM (SELECT COUNT(*)::int AS clients,${n("c.stays>0")} AS stays,${n("c.stays>1")} AS returning,${n("c.created_at>now()-interval '30 days'")} AS recent,${n("c.n>0")} AS buyers,${n("c.priced>0")} AS payers,COALESCE(SUM(c.ltv),0)::float8 AS ltv,COALESCE(SUM(c.priced),0)::int AS priced,COALESCE(SUM(c.n),0)::int AS bookings,COALESCE(SUM(c.direct),0)::int AS direct,COALESCE(SUM(c.known),0)::int AS known,AVG(cardinality(c.missing))::float8 AS gaps,
   ${FIELDS.map(f=>`${n(`'${f}'=ANY(c.missing)`)} AS "m_${f}"`).join(",")},${SIGNALS.map(s=>`${n(SIGNAL_SQL[s])} AS "s_${s}"`).join(",")} FROM client c) z),
  'segments',(SELECT COALESCE(jsonb_object_agg(z.segment,jsonb_build_object('n',z.n,'ltvCents',z.ltv)),'{}'::jsonb) FROM (SELECT segment,COUNT(*)::int AS n,SUM(ltv)::float8 AS ltv FROM client GROUP BY 1) z),
  'countries',(SELECT COALESCE(jsonb_agg(z.origin ORDER BY z.n DESC),'[]'::jsonb) FROM (SELECT origin,COUNT(*) AS n FROM client WHERE origin<>'' GROUP BY 1) z),
  'tags',(SELECT COALESCE(jsonb_agg(jsonb_build_object('tag',z.tag,'n',z.n) ORDER BY z.n DESC,z.tag),'[]'::jsonb) FROM (SELECT tag,COUNT(*)::int AS n FROM crm_guest_tags WHERE guest_id IN (SELECT id FROM client) GROUP BY 1) z),
  'properties',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) ORDER BY lower(p.name)),'[]'::jsonb) FROM properties p WHERE p.id IN (SELECT property_id FROM room WHERE mine))) AS d`;
 const db=database(),[main,tasks,leads]=await db.batch([db.prepare(sql).bind(...q.params),
  db.prepare(`SELECT COUNT(*)::int AS n,(COUNT(*) FILTER(WHERE t.due<?::date))::int AS late FROM crm_tasks t LEFT JOIN crm_leads l ON l.id=t.lead_id WHERE t.done_at IS NULL AND ${t.sql}`).bind(today(),...t.params),
  db.prepare(`SELECT COUNT(*)::int AS n FROM crm_leads l WHERE l.stage NOT IN ('won','lost') AND ${l.sql}`).bind(...l.params)]);
 const d=(main.results[0] as {d:{t:Record<string,number>,segments:Overview["segments"],countries:string[],tags:Overview["tags"],properties:Overview["properties"]}}).d,x=d.t,per=(p:number,of:number)=>of?p/of:null,task=tasks.results[0] as {n:number,late:number};
 return {clients:x.clients,withStays:x.stays,recent:x.recent,ltvCents:per(x.ltv,x.payers),aovCents:per(x.ltv,x.priced),frequency:per(x.bookings,x.buyers),repeat:per(x.returning,x.stays),returning:x.returning,direct:per(x.direct,x.known),known:x.known,bookings:x.bookings,unpriced:x.bookings-x.priced,
  segments:Object.fromEntries(SEGMENTS.map(s=>[s,d.segments[s]||{n:0,ltvCents:0}])) as Overview["segments"],missing:Object.fromEntries(FIELDS.map(f=>[f,x["m_"+f]])) as Overview["missing"],signals:Object.fromEntries(SIGNALS.map(s=>[s,x["s_"+s]])) as Overview["signals"],
  profile:x.gaps===null?null:Math.round((1-x.gaps/FIELDS.length)*100),countries:d.countries,tags:d.tags,properties:d.properties,rules,openTasks:task.n,lateTasks:task.late,openLeads:(leads.results[0] as {n:number}).n,canEdit:a.areas.crm==="edit",canManage:canManage(a),canCampaign:canCampaign(a)};
}

/* ---------- Ficha do cliente ---------- */
async function visible(a:Access,ids:string[]){
 const s=guestScope(a),{results}=await database().prepare(`SELECT g.id FROM guests g WHERE g.id IN (SELECT jsonb_array_elements_text(?::jsonb)) AND ${s.sql}`).bind(JSON.stringify(ids),...s.params).all<{id:string}>();
 return results.length===new Set(ids).size;
}
const NAME_OF=(col:string)=>`COALESCE((SELECT m.payload::jsonb->>'name' FROM team_members m WHERE m.email=${col} LIMIT 1),${col})`;
const NOTES=`SELECT n.id,n.kind,n.body,n.created_by,${NAME_OF("n.created_by")} AS by,n.created_at AS at FROM crm_notes n`;
export async function clientDetail(a:Access,id:string):Promise<ClientDetail|null>{
 const rules=await loadRules(),[row]=await select(a,rules,{query:"",filter:EMPTY_FILTER,sort:"recent",desc:true,offset:0,limit:1},id);if(!row)return null;
 const db=database(),s=scope(a,"rr.property_id"),t=scopedTasks(a),sc=guestScope(a),phone=row.phone.replace(/\D/g,"").slice(-9);
 const [guest,stays,notes,messages,tasks,twins]=await db.batch([
  db.prepare(`SELECT g.id,g.version,${guestSelect} FROM guests g WHERE g.id=?`).bind(id),
  db.prepare(`SELECT r.id AS "reservationId",r.number,r.channel,r.adults,r.children,r.total_cents AS "totalCents",r.created_at AS "createdAt",jsonb_agg(jsonb_build_object('property',p.name,'propertyId',p.id,'unit',rr.unit_number,'arrival',rr.arrival,'departure',rr.departure,'status',rr.status) ORDER BY rr.arrival,lower(p.name),rr.unit_number) AS rooms FROM reservations r JOIN reservation_rooms rr ON rr.reservation_id=r.id JOIN properties p ON p.id=rr.property_id WHERE r.guest_id=? AND ${s.sql} GROUP BY r.id ORDER BY MIN(rr.arrival) DESC,r.number DESC LIMIT 300`).bind(id,...s.params),
  db.prepare(`${NOTES} WHERE n.guest_id=? ORDER BY n.created_at DESC LIMIT 300`).bind(id),
  db.prepare(`SELECT s.id,s.channel,s.subject,s.template_name AS template,s.status,COALESCE(s.sent_at,s.created_at) AS at FROM msg_sends s LEFT JOIN reservations r ON r.id=s.reservation_id WHERE r.guest_id=?1 OR (?2<>'' AND s.reservation_id IS NULL AND s.recipient=?2) ORDER BY at DESC LIMIT 100`).bind(id,row.email.toLowerCase()),
  db.prepare(`${TASKS} WHERE t.guest_id=? AND ${t.sql} ORDER BY t.done_at DESC NULLS FIRST,t.due NULLS LAST LIMIT 100`).bind(id,...t.params),
  db.prepare(`SELECT g.id,g.first_name,g.last_name,g.email,g.phone,(SELECT COUNT(*) FROM reservations r WHERE r.guest_id=g.id)::int AS n FROM guests g,(SELECT lower(document_number) AS doc FROM guests WHERE id=?1) me WHERE g.id<>?1 AND ((?2<>'' AND lower(g.email)=?2) OR (length(?3)=9 AND right(regexp_replace(g.phone,'[^0-9]','','g'),9)=?3) OR (me.doc<>'' AND lower(g.document_number)=me.doc)) AND ${(()=>{let i=3;return sc.sql.replace(/\?/g,()=>`?${++i}`)})()} LIMIT 5`).bind(id,row.relay?"":row.email.toLowerCase(),phone,...sc.params)]);
 const edit=a.areas.crm==="edit",g=guest.results[0] as unknown as GuestRow&{id:string,version:number},full:Guest={id:g.id,version:g.version,...guestFields(g)},lines=stays.results as unknown as StayLine[];
 const places=new Map<string,ClientDetail["places"][number]>(),channels=new Map<string,number>();
 for(const l of lines){const live=l.rooms.filter(r=>r.status!=="cancelled"&&r.status!=="no_show");if(!live.length)continue;channels.set(l.channel,(channels.get(l.channel)||0)+1);
  const nights=(r:StayLine["rooms"][number])=>(Date.parse(r.departure)-Date.parse(r.arrival))/864e5,all=live.reduce((n,r)=>n+nights(r),0),seen=new Set<string>();
  for(const r of live){const p=places.get(r.propertyId)||{id:r.propertyId,name:r.property,n:0,nights:0,cents:0};if(!seen.has(p.id)){p.n++;seen.add(p.id)}p.nights+=nights(r);p.cents+=(l.totalCents||0)*nights(r)/all;places.set(p.id,p)}}
 return {client:toClient(row),guest:edit?full:{...full,birthDate:"",birthPlace:"",documentType:"",documentNumber:"",documentCountry:""},masked:!edit,vipRank:row.ltvCents>0?Number(row.place):null,stays:lines,places:[...places.values()].sort((x,y)=>y.cents-x.cents||y.n-x.n),channels:[...channels].map(([channel,n])=>({channel,n})).sort((x,y)=>y.n-x.n),
  notes:notes.results as unknown as Note[],messages:messages.results as unknown as MessageLine[],tasks:tasks.results as unknown as Task[],duplicates:(twins.results as {id:string,first_name:string,last_name:string,email:string,phone:string,n:number}[]).map(x=>({id:x.id,name:guestName({firstName:x.first_name,lastName:x.last_name}),email:x.email,phone:x.phone,n:x.n})),canEdit:edit,canMerge:canManage(a),canReservations:a.areas.reservations!=="none"};
}
export async function saveGuest(a:Access,g:Guest,allowDuplicate:boolean):Promise<{ok:true,id:string}|Fail>{
 const db=database();
 if(g.version===0){
  if(!allowDuplicate){const duplicate=await sameGuest(a,g);if(duplicate)return {...fail(409,"Já existe um cliente com estes dados."),duplicate}}
  const r=await db.prepare(`INSERT INTO guests(id,created_by,${GUEST_COLUMNS.join(",")}) VALUES(?,?,${GUEST_COLUMNS.map(()=>"?").join(",")}) ON CONFLICT (id) DO NOTHING`).bind(g.id,a.email,...guestValues(g)).run();
  return r.meta.changes?{ok:true,id:g.id}:fail(409,"Este cliente já foi criado.");
 }
 if(!await visible(a,[g.id]))return fail(404,GONE);
 const r=await db.prepare(`UPDATE guests SET ${GUEST_COLUMNS.map(c=>c+"=?").join(",")},version=version+1,updated_at=now() WHERE id=? AND version=?`).bind(...guestValues(g),g.id,g.version).run();
 return r.meta.changes?{ok:true,id:g.id}:fail(409,CHANGED);
}
export async function deleteGuest(a:Access,id:string):Promise<{ok:true}|Fail>{
 if(!await visible(a,[id]))return fail(404,GONE);
 const r=await database().prepare("DELETE FROM guests WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM reservations WHERE guest_id=?1)").bind(id).run();
 return r.meta.changes?{ok:true}:fail(409,"Este cliente tem reservas e não pode ser apagado. Se for uma ficha repetida, junta-a à outra.");
}
/** Junta duas fichas: passa tudo para `keep`, completa só os campos vazios e apaga a outra. Tudo ou nada. */
export async function mergeGuests(a:Access,keep:string,drop:string):Promise<{ok:true}|Fail>{
 if(!canManage(a))return fail(403,"Só junta fichas quem tem acesso a todos os alojamentos.");
 if(!await visible(a,[keep,drop]))return fail(404,"Uma das fichas já não existe.");
 const db=database(),plain=["last_name","phone","nationality","birth_place","country","city"],relay=RELAY.replace("g.email","k.email");
 await db.batch([
  db.prepare(`UPDATE guests k SET ${plain.map(c=>`${c}=CASE WHEN k.${c}='' THEN d.${c} ELSE k.${c} END`).join(",")},email=CASE WHEN d.email<>'' AND (k.email='' OR ${relay}) THEN d.email ELSE k.email END,birth_date=COALESCE(k.birth_date,d.birth_date),${["document_type","document_number","document_country"].map(c=>`${c}=CASE WHEN k.document_number='' AND d.document_number<>'' THEN d.${c} ELSE k.${c} END`).join(",")},created_at=LEAST(k.created_at,d.created_at),version=k.version+1,updated_at=now() FROM guests d WHERE k.id=? AND d.id=?`).bind(keep,drop),
  db.prepare("UPDATE reservations SET guest_id=?,version=version+1,updated_by=?,updated_at=now() WHERE guest_id=?").bind(keep,a.email,drop),
  db.prepare("INSERT INTO crm_guest_tags(guest_id,tag,created_by) SELECT ?,tag,created_by FROM crm_guest_tags WHERE guest_id=? ON CONFLICT DO NOTHING").bind(keep,drop),
  ...["crm_notes","crm_tasks","crm_leads"].map(t=>db.prepare(`UPDATE ${t} SET guest_id=? WHERE guest_id=?`).bind(keep,drop)),
  db.prepare("INSERT INTO crm_notes(id,guest_id,body,created_by) SELECT gen_random_uuid()::text,?,'Junta com a ficha repetida de '||trim(first_name||' '||last_name)||CASE WHEN email<>'' THEN ' ('||email||')' ELSE '' END||'.',? FROM guests WHERE id=?").bind(keep,a.email,drop),
  db.prepare("DELETE FROM guests WHERE id=?").bind(drop)]);
 return {ok:true};
}
export async function setTag(a:Access,guestId:string,tag:string,remove:boolean):Promise<{ok:true}|Fail>{
 if(!await visible(a,[guestId]))return fail(404,GONE);const db=database();
 if(remove)await db.prepare("DELETE FROM crm_guest_tags WHERE guest_id=? AND tag=?").bind(guestId,tag).run();
 // Reaproveita a etiqueta que já existe com outras maiúsculas, para não haver "Familia" e "familia".
 else await db.prepare("INSERT INTO crm_guest_tags(guest_id,tag,created_by) SELECT ?1,COALESCE((SELECT tag FROM crm_guest_tags WHERE lower(tag)=lower(?2) LIMIT 1),?2),?3 ON CONFLICT DO NOTHING").bind(guestId,tag,a.email).run();
 return {ok:true};
}
export async function addNote(a:Access,n:{id:string,guestId:string|null,leadId:string|null,kind:string,body:string}):Promise<{ok:true}|Fail>{
 if(n.guestId?!await visible(a,[n.guestId]):!await seesLead(a,n.leadId!))return fail(404,"Este registo já não existe ou não tens acesso a ele.");
 await database().prepare("INSERT INTO crm_notes(id,guest_id,lead_id,kind,body,created_by) VALUES(?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING").bind(n.id,n.guestId,n.leadId,n.kind,n.body,a.email).run();return {ok:true};
}
export async function deleteNote(a:Access,id:string):Promise<{ok:true}|Fail>{
 const r=await database().prepare("DELETE FROM crm_notes WHERE id=? AND (created_by=? OR ?::boolean)").bind(id,a.email,a.isAdmin).run();
 return r.meta.changes?{ok:true}:fail(403,"Só quem escreveu a nota ou um administrador a pode apagar.");
}

/* ---------- Segmentos ---------- */
export async function listSegments(a:Access):Promise<SavedSegment[]>{
 const rules=await loadRules(),{results}=await database().prepare("SELECT id,name,filter,version FROM crm_segments ORDER BY lower(name)").all<{id:string,name:string,filter:unknown,version:number}>();
 return Promise.all(results.map(async r=>{const filter=filterSchema.parse(r.filter);return {id:r.id,name:r.name,filter,version:r.version,count:(await idsOf(a,rules,filter)).length}}));
}
export async function saveSegment(a:Access,s:SegmentInput):Promise<{ok:true}|Fail>{
 if(!isFiltered(s.filter))return fail(400,"Escolhe pelo menos uma condição.");
 const db=database(),v=[s.name,JSON.stringify(s.filter),a.email];
 const r=s.version===0?await db.prepare("INSERT INTO crm_segments(name,filter,updated_by,id) VALUES(?,?::jsonb,?,?) ON CONFLICT (id) DO NOTHING").bind(...v,s.id).run()
  :await db.prepare("UPDATE crm_segments SET name=?,filter=?::jsonb,updated_by=?,updated_at=now(),version=version+1 WHERE id=? AND version=?").bind(...v,s.id,s.version).run();
 return r.meta.changes?{ok:true}:fail(409,CHANGED);
}
export async function deleteSegment(id:string):Promise<{ok:true}>{await database().prepare("DELETE FROM crm_segments WHERE id=?").bind(id).run();return {ok:true}}
/** Quantos cumprem um filtro e quantos deles podem receber emails de campanha. */
export async function countFilter(a:Access,f:Filter){
 const q=new Q(),head=base(q,a,await loadRules());
 return await database().prepare(`${head} SELECT COUNT(*)::int AS n,(COUNT(*) FILTER(WHERE ${REACHABLE}))::int AS reachable,COALESCE(SUM(c.ltv),0)::float8 AS "ltvCents" FROM client c WHERE ${where(q,f)}`).bind(...q.params).first<{n:number,reachable:number,ltvCents:number}>();
}

/* ---------- Tarefas ---------- */
/** Quem tem acesso limitado vê as suas tarefas e as dos clientes e leads dos seus alojamentos. */
function scopedTasks(a:Access){
 if(a.propertyIds===null)return {sql:"TRUE",params:[] as string[]};
 const g=guestScope(a),l=scopedLeads(a);
 return {sql:`(t.created_by=? OR t.assignee=? OR EXISTS(SELECT 1 FROM guests g WHERE g.id=t.guest_id AND ${g.sql}) OR (l.id IS NOT NULL AND ${l.sql}))`,params:[a.email,a.email,...g.params,...l.params]};
}
const TASKS=`SELECT t.id,t.title,t.notes,t.due::text AS due,t.assignee,CASE WHEN t.assignee='' THEN '' ELSE ${NAME_OF("t.assignee")} END AS "assigneeName",t.guest_id AS "guestId",t.lead_id AS "leadId",COALESCE((SELECT trim(g.first_name||' '||g.last_name) FROM guests g WHERE g.id=t.guest_id),l.name,'') AS about,t.done_at AS "doneAt",CASE WHEN t.done_by='' THEN '' ELSE ${NAME_OF("t.done_by")} END AS "doneBy",t.version FROM crm_tasks t LEFT JOIN crm_leads l ON l.id=t.lead_id`;
export async function listTasks(a:Access):Promise<{tasks:Task[],team:TeamName[],me:string,canEdit:boolean}>{
 const t=scopedTasks(a),{results}=await database().prepare(`${TASKS} WHERE (t.done_at IS NULL OR t.done_at>now()-interval '60 days') AND ${t.sql} ORDER BY t.done_at DESC NULLS FIRST,t.due NULLS LAST,t.created_at LIMIT 1000`).bind(...t.params).all<Task>();
 return {tasks:results,team:await teamNames(),me:a.email,canEdit:a.areas.crm==="edit"};
}
/** Pessoas ativas que podem abrir uma área (por omissão, o CRM). */
export async function teamNames(area:AreaKey="crm"):Promise<TeamName[]>{
 const {results}=await database().prepare("SELECT email,role,payload FROM team_members WHERE status='Ativo'").all<{email:string,role:Role,payload:string}>();
 return results.flatMap(r=>{const m=JSON.parse(r.payload) as Member;return areasFor(r.role,m)[area]==="none"?[]:[{email:r.email,name:m.name||r.email}]}).sort((x,y)=>x.name.localeCompare(y.name,"pt"));
}
export async function saveTask(a:Access,t:TaskInput):Promise<{ok:true}|Fail>{
 if(t.guestId&&!await visible(a,[t.guestId]))return fail(404,GONE);
 if(t.leadId&&!await seesLead(a,t.leadId))return fail(404,"Este lead já não existe ou não tens acesso a ele.");
 const db=database(),v=[t.title,t.notes,t.due||null,t.assignee,t.guestId,t.leadId];
 if(t.version===0){const r=await db.prepare("INSERT INTO crm_tasks(title,notes,due,assignee,guest_id,lead_id,created_by,id) VALUES(?,?,?::date,?,?,?,?,?) ON CONFLICT (id) DO NOTHING").bind(...v,a.email,t.id).run();return r.meta.changes?{ok:true}:fail(409,"Esta tarefa já foi criada.")}
 const s=ownTask(a),r=await db.prepare(`UPDATE crm_tasks t SET title=?,notes=?,due=?::date,assignee=?,guest_id=?,lead_id=?,version=version+1,updated_at=now() WHERE t.id=? AND t.version=? AND ${s.sql}`).bind(...v,t.id,t.version,...s.params).run();
 return r.meta.changes?{ok:true}:fail(409,CHANGED);
}
const ownTask=(a:Access)=>{const s=scopedTasks(a);return {sql:`t.id IN (SELECT t.id FROM crm_tasks t LEFT JOIN crm_leads l ON l.id=t.lead_id WHERE ${s.sql})`,params:s.params}};
export async function finishTask(a:Access,id:string,done:boolean):Promise<{ok:true}|Fail>{
 const s=ownTask(a),r=await database().prepare(`UPDATE crm_tasks t SET done_at=CASE WHEN ?::boolean THEN COALESCE(t.done_at,now()) END,done_by=?,version=version+1,updated_at=now() WHERE t.id=? AND ${s.sql}`).bind(done,done?a.email:"",id,...s.params).run();
 return r.meta.changes?{ok:true}:fail(404,"Esta tarefa já não existe.");
}
export async function deleteTask(a:Access,id:string):Promise<{ok:true}|Fail>{
 const s=ownTask(a),r=await database().prepare(`DELETE FROM crm_tasks t WHERE t.id=? AND ${s.sql}`).bind(id,...s.params).run();return r.meta.changes?{ok:true}:fail(404,"Esta tarefa já não existe.");
}

/* ---------- Leads ---------- */
function scopedLeads(a:Access){
 if(a.propertyIds===null)return {sql:"TRUE",params:[] as string[]};
 const s=scope(a,"l.property_id");return {sql:`(l.owner=? OR l.created_by=? OR COALESCE(${s.sql},FALSE))`,params:[a.email,a.email,...s.params]};
}
async function seesLead(a:Access,id:string){const s=scopedLeads(a);return !!await database().prepare(`SELECT 1 AS ok FROM crm_leads l WHERE l.id=? AND ${s.sql}`).bind(id,...s.params).first()}
const LEADS=`SELECT l.id,l.version,l.name,l.company,l.email,l.phone,l.stage,l.source,COALESCE(l.property_id,'') AS "propertyId",COALESCE(p.name,'') AS property,COALESCE(l.arrival::text,'') AS arrival,COALESCE(l.departure::text,'') AS departure,l.people,l.value_cents AS "valueCents",l.notes,l.owner,CASE WHEN l.owner='' THEN '' ELSE ${NAME_OF("l.owner")} END AS "ownerName",l.site_message_id AS "siteMessageId",l.guest_id AS "guestId",COALESCE(trim(g.first_name||' '||g.last_name),'') AS "guestName",l.stage_at AS "stageAt",l.created_at AS "createdAt",(SELECT COUNT(*) FROM crm_tasks t WHERE t.lead_id=l.id AND t.done_at IS NULL)::int AS "openTasks" FROM crm_leads l LEFT JOIN properties p ON p.id=l.property_id LEFT JOIN guests g ON g.id=l.guest_id`;
export async function listLeads(a:Access):Promise<{leads:Lead[],inbox:SiteLead[],team:TeamName[],properties:{id:string,name:string}[],me:string,canEdit:boolean}>{
 const db=database(),s=scopedLeads(a),ps=scope(a,"id"),edit=a.areas.crm==="edit";
 // Ganhos e perdidos há mais de 6 meses saem do quadro, mas não são apagados.
 const [leads,inbox,properties]=await db.batch([
  db.prepare(`${LEADS} WHERE (l.stage NOT IN ('won','lost') OR l.stage_at>now()-interval '6 months') AND ${s.sql} ORDER BY l.stage_at DESC LIMIT 1000`).bind(...s.params),
  db.prepare(`SELECT m.id,m.name,m.email,m.phone,m.subject,m.message,m.region,m.created_at AS at FROM site_messages m WHERE ${edit&&a.propertyIds===null?"TRUE":"FALSE"} AND m.created_at>? AND NOT EXISTS(SELECT 1 FROM crm_leads l WHERE l.site_message_id=m.id) AND NOT EXISTS(SELECT 1 FROM crm_site_ignored i WHERE i.message_id=m.id) ORDER BY m.created_at DESC LIMIT 100`).bind(new Date(Date.now()-90*864e5).toISOString()),
  db.prepare(`SELECT id,name FROM properties WHERE COALESCE(payload::jsonb->>'status','')<>'Inativo' AND ${ps.sql} ORDER BY lower(name)`).bind(...ps.params)]);
 return {leads:leads.results as unknown as Lead[],inbox:inbox.results as unknown as SiteLead[],team:await teamNames(),properties:properties.results as {id:string,name:string}[],me:a.email,canEdit:edit};
}
export async function leadDetail(a:Access,id:string){
 const db=database(),s=scopedLeads(a),[lead,notes,tasks]=await db.batch([db.prepare(`${LEADS} WHERE l.id=? AND ${s.sql}`).bind(id,...s.params),db.prepare(`${NOTES} WHERE n.lead_id=? ORDER BY n.created_at DESC LIMIT 200`).bind(id),db.prepare(`${TASKS} WHERE t.lead_id=? ORDER BY t.done_at DESC NULLS FIRST,t.due NULLS LAST LIMIT 100`).bind(id)]);
 return lead.results[0]?{lead:lead.results[0] as unknown as Lead,notes:notes.results as unknown as Note[],tasks:tasks.results as unknown as Task[]}:null;
}
export async function saveLead(a:Access,l:LeadInput):Promise<{ok:true}|Fail>{
 if(l.propertyId&&a.propertyIds&&!a.propertyIds.includes(l.propertyId))return fail(403,"O teu acesso está limitado a alguns alojamentos.");
 const db=database(),v=[l.name,l.company,l.email,l.phone,l.source,l.propertyId||null,l.arrival||null,l.departure||null,l.people,l.valueCents,l.notes,l.owner,a.email];
 if(l.version===0){
  const r=await db.prepare("INSERT INTO crm_leads(name,company,email,phone,source,property_id,arrival,departure,people,value_cents,notes,owner,updated_by,created_by,stage,site_message_id,id) VALUES(?,?,?,?,?,?,?::date,?::date,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING").bind(...v,a.email,l.stage,l.siteMessageId,l.id).run();
  return r.meta.changes?{ok:true}:fail(409,"Este pedido já está no quadro de leads.");
 }
 if(!await seesLead(a,l.id))return fail(404,"Este lead já não existe ou não tens acesso a ele.");
 const r=await db.prepare("UPDATE crm_leads SET name=?,company=?,email=?,phone=?,source=?,property_id=?,arrival=?::date,departure=?::date,people=?,value_cents=?,notes=?,owner=?,updated_by=?,updated_at=now(),stage_at=CASE WHEN stage<>? THEN now() ELSE stage_at END,stage=?,version=version+1 WHERE id=? AND version=?").bind(...v,l.stage,l.stage,l.id,l.version).run();
 return r.meta.changes?{ok:true}:fail(409,CHANGED);
}
export async function moveLead(a:Access,id:string,stage:string):Promise<{ok:true}|Fail>{
 if(!await seesLead(a,id))return fail(404,"Este lead já não existe ou não tens acesso a ele.");
 await database().prepare("UPDATE crm_leads SET stage=?1,stage_at=now(),updated_by=?2,updated_at=now(),version=version+1 WHERE id=?3 AND stage<>?1").bind(stage,a.email,id).run();return {ok:true};
}
export async function deleteLead(a:Access,id:string):Promise<{ok:true}|Fail>{
 if(!await seesLead(a,id))return fail(404,"Este lead já não existe.");
 const db=database();
 // A mensagem do site não volta a aparecer como pedido novo.
 await db.batch([db.prepare("INSERT INTO crm_site_ignored(message_id,created_by) SELECT site_message_id,? FROM crm_leads WHERE id=? AND site_message_id IS NOT NULL ON CONFLICT DO NOTHING").bind(a.email,id),db.prepare("DELETE FROM crm_leads WHERE id=?").bind(id)]);return {ok:true};
}
export async function ignoreMessage(a:Access,id:string):Promise<{ok:true}|Fail>{
 if(!canManage(a))return fail(403,"Só trata dos pedidos do site quem tem acesso a todos os alojamentos.");
 await database().prepare("INSERT INTO crm_site_ignored(message_id,created_by) VALUES(?,?) ON CONFLICT DO NOTHING").bind(id,a.email).run();return {ok:true};
}
/** Passa o lead a cliente: liga-o à ficha que já existe com o mesmo email ou telefone, ou cria uma nova. */
export async function convertLead(a:Access,id:string):Promise<{ok:true,guestId:string,existing:boolean}|Fail>{
 const d=await leadDetail(a,id);if(!d)return fail(404,"Este lead já não existe ou não tens acesso a ele.");
 if(d.lead.guestId)return {ok:true,guestId:d.lead.guestId,existing:true};
 const db=database(),[first,...rest]=d.lead.name.split(/\s+/),guest:Guest={id:crypto.randomUUID(),version:0,firstName:first.slice(0,120),lastName:rest.join(" ").slice(0,120),email:d.lead.email,phone:d.lead.phone,nationality:"",birthDate:"",birthPlace:"",documentType:"",documentNumber:"",documentCountry:"",country:"",city:""};
 const same=await sameGuest(a,guest),guestId=same?.id||guest.id;
 if(!same){const r=await saveGuest(a,guest,true);if(!r.ok)return r}
 await db.batch([db.prepare("UPDATE crm_leads SET guest_id=?,updated_by=?,updated_at=now(),version=version+1 WHERE id=?").bind(guestId,a.email,id),
  db.prepare("INSERT INTO crm_notes(id,guest_id,body,created_by) VALUES(gen_random_uuid()::text,?,?,?)").bind(guestId,`Veio de um lead${d.lead.source?` (${d.lead.source})`:""}${d.lead.company?`, ${d.lead.company}`:""}.${d.lead.notes?`\n${d.lead.notes}`:""}`.slice(0,5000),a.email)]);
 return {ok:true,guestId,existing:!!same};
}

/* ---------- Audiência ---------- */
const PERIOD={all:"TRUE",year:"s.arrival>=?1::date-interval '12 months' AND s.arrival<=?1::date",next:"s.arrival>?1::date"} as const;
export async function audience(a:Access,f:{segment:Segment|"",propertyId:string,period:keyof typeof PERIOD}):Promise<Audience>{
 const q=new Q(),head=base(q,a,await loadRules()),home=f.propertyId?`${q.add(f.propertyId)}`:"",inHome=home?` AND o.property_id=${home}`:"";
 const cond=[PERIOD[f.period],...(f.segment?[`c.segment='${f.segment}'`]:[]),...(home?[`s.id IN (SELECT o.reservation_id FROM room o WHERE o.mine${inHome})`]:[])].join(" AND ");
 const rows=(sql:string)=>`(SELECT COALESCE(jsonb_agg(to_jsonb(z)),'[]'::jsonb) FROM (${sql}) z)`,bucket=(key:string,from:string,extra="")=>rows(`SELECT ${key} AS key,COUNT(*)::int AS n${extra} FROM ${from} GROUP BY 1`);
 const steps=(col:string,cuts:number[])=>`CASE ${[...cuts].reverse().map(c=>`WHEN ${col}>=${c} THEN '${c}'`).join(" ")} END`;
 const sql=`${head},sel AS MATERIALIZED (SELECT s.*,c.origin,c.n AS total,c.first,c.birth_date,(s.arrival-(s.created_at AT TIME ZONE 'Europe/Lisbon')::date) AS lead FROM res s JOIN client c ON c.id=s.guest_id WHERE ${cond}),
  who AS MATERIALIZED (SELECT guest_id,MAX(total) AS total,MAX(origin) AS origin,COUNT(*)::int AS bookings,COALESCE(SUM(cents),0)::float8 AS cents,date_part('year',age(?1::date,MAX(birth_date)))::int AS age FROM sel GROUP BY 1),
  line AS (SELECT s.guest_id,s.channel,ROW_NUMBER() OVER(PARTITION BY s.guest_id ORDER BY s.arrival,s.created_at) AS pos FROM res s WHERE s.guest_id IN (SELECT guest_id FROM who)),
  moved AS (SELECT guest_id,bool_or(pos=1 AND channel IN (${quoted(OTA_CHANNELS)})) AS ota,COUNT(*) AS n,bool_or(pos>1 AND channel IN (${quoted(DIRECT_CHANNELS)})) AS direct FROM line GROUP BY 1)
  SELECT jsonb_build_object('clients',(SELECT COUNT(*) FROM who),'bookings',(SELECT COUNT(*) FROM sel),
   'countries',${rows("SELECT origin AS country,COUNT(*)::int AS people,SUM(bookings)::int AS bookings,SUM(cents)::float8 AS cents FROM who GROUP BY 1 ORDER BY people DESC,country")},
   'ages',${bucket(steps("age",[0,25,35,45,55,65]),"who WHERE age IS NOT NULL")},
   'party',${bucket("CASE WHEN adults+children>=7 THEN 'group' WHEN children>0 THEN 'family' WHEN adults=1 THEN 'solo' WHEN adults=2 THEN 'couple' ELSE 'friends' END","sel",",COALESCE(SUM(cents),0)::float8 AS cents")},
   'channels',${rows("SELECT channel AS key,COUNT(*)::int AS n,COALESCE(SUM(cents),0)::float8 AS cents FROM sel GROUP BY 1 ORDER BY n DESC,1")},
   'length',${bucket(steps("days",[1,2,4,7,14]),"sel")},'lead',${bucket(steps("lead",[0,3,8,31,91]),"sel WHERE lead>=0")},
   'months',${bucket("to_char(arrival,'MM')","sel")},
   'frequency',${bucket("LEAST(total,5)::text","who",",SUM(cents)::float8 AS cents")},
   'trend',${rows("SELECT to_char(m,'YYYY-MM') AS month,(COUNT(s.id) FILTER(WHERE s.arrival=s.first))::int AS first,(COUNT(s.id) FILTER(WHERE s.arrival>s.first))::int AS again FROM generate_series(date_trunc('month',?1::date::timestamp)-interval '11 months',date_trunc('month',?1::date::timestamp),interval '1 month') m LEFT JOIN sel s ON s.arrival>=m::date AND s.arrival<(m+interval '1 month')::date GROUP BY m ORDER BY m")},
   'properties',${rows(`SELECT p.id,p.name,COUNT(DISTINCT x.guest_id)::int AS clients,(COUNT(DISTINCT x.guest_id) FILTER(WHERE x.total>1))::int AS returning,COUNT(*)::int AS bookings,COALESCE(SUM(x.cents),0)::float8 AS cents,(COUNT(*) FILTER(WHERE x.priced))::int AS priced FROM (SELECT s.id,s.guest_id,s.total,o.property_id,s.cents IS NOT NULL AS priced,s.cents*SUM(o.n)/w.n AS cents FROM sel s JOIN room o ON o.reservation_id=s.id AND o.mine${inHome} JOIN (SELECT reservation_id,SUM(n)::float8 AS n FROM room WHERE mine GROUP BY 1) w ON w.reservation_id=s.id GROUP BY s.id,s.guest_id,s.total,o.property_id,s.cents,w.n) x JOIN properties p ON p.id=x.property_id GROUP BY 1,2 ORDER BY clients DESC,p.name`)},
   'otaReturned',(SELECT COUNT(*) FROM moved WHERE ota AND n>1),'otaToDirect',(SELECT COUNT(*) FROM moved WHERE ota AND direct),
   'avgAge',(SELECT AVG(age)::float8 FROM who),'avgLead',(SELECT AVG(lead)::float8 FROM sel WHERE lead>=0),'avgStay',(SELECT AVG(days)::float8 FROM sel)) AS d`;
 return (await database().prepare(sql).bind(...q.params).first<{d:Audience}>())!.d;
}
