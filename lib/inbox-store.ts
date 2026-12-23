import {database} from "@/db/raw";
import {seal,open} from "./secret-box";
import {channelLabel,type Attachment,type InChannel,type Kind} from "./inbox";

/** Ligações dos canais e entrada de mensagens. Usado pelo email, pela Meta e pelo chat do site. */
export type ChannelRow={id:string,kind:Kind,name:string,propertyId:string,enabled:boolean,config:Record<string,string>,secret:Record<string,string>,cursor:Record<string,number|string>,okAt:string|null,error:string};
export class InboxError extends Error{constructor(message:string,readonly status=502){super(message)}}
type Raw={id:string,kind:Kind,name:string,property_id:string|null,enabled:boolean,config:Record<string,string>,secret_enc:string,cursor:Record<string,number|string>,ok_at:string|null,last_error:string};
export async function loadChannels():Promise<ChannelRow[]>{
 const {results}=await database().prepare("SELECT id,COALESCE(NULLIF(kind,''),id) AS kind,name,property_id,enabled,config,secret_enc,cursor,ok_at,last_error FROM inbox_channels ORDER BY created_at,id").all<Raw>();
 return Promise.all(results.map(async r=>{let secret:Record<string,string>={};if(r.secret_enc)try{secret=JSON.parse(await open(r.secret_enc))}catch(e){console.error("Inbox secret",r.id,e instanceof Error?e.message:e)}
  return {id:r.id,kind:r.kind,name:r.name,propertyId:r.property_id||"",enabled:r.enabled,config:r.config||{},secret,cursor:r.cursor||{},okAt:r.ok_at,error:r.last_error}}));
}
export const isUp=(c:ChannelRow|null|undefined):c is ChannelRow=>!!c?.enabled&&Object.keys(c.secret).length>0;
export const loadChannel=async(id:string)=>(await loadChannels()).find(c=>c.id===id)||null;
/** Canal ligado e com segredo, ou um erro pronto a mostrar. */
export async function needChannel(id:string,label:string){const c=id?await loadChannel(id):null;if(!isUp(c))throw new InboxError(`${c?`O canal ${label} “${channelLabel(c)}”`:`O canal ${label} por onde entrou esta conversa`} não está ligado. Um administrador pode ligá-lo em Comunicação → Canais.`,409);return c}
export type Place={name:string,propertyId:string,teamIds:string[]};
const placeSql=(id:string,p:Place)=>{const db=database();return [db.prepare("DELETE FROM inbox_channel_teams WHERE channel_id=?").bind(id),...(p.teamIds.length?[db.prepare("INSERT INTO inbox_channel_teams(channel_id,team_id) SELECT ?,id FROM desk_teams WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb))").bind(id,JSON.stringify(p.teamIds))]:[])]};
export async function storeChannel(id:string,kind:Kind,place:Place,config:Record<string,string>,secret:Record<string,string>|null,who:string,enabled=true,resetCursor=false){
 await database().batch([database().prepare(`INSERT INTO inbox_channels(id,kind,name,property_id,enabled,config,secret_enc,updated_by,ok_at) VALUES(?,?,?,?,?,?::jsonb,?,?,now()) ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name,property_id=EXCLUDED.property_id,enabled=EXCLUDED.enabled,config=EXCLUDED.config,secret_enc=EXCLUDED.secret_enc,updated_by=EXCLUDED.updated_by,updated_at=now(),ok_at=now(),last_error=''${resetCursor?",cursor='{}'::jsonb,sync_at=NULL":""}`)
  .bind(id,kind,place.name,place.propertyId||null,enabled,JSON.stringify(config),secret?await seal(JSON.stringify(secret)):"",who),...placeSql(id,place)]);
}
export async function placeChannel(id:string,place:Place,who:string){await database().batch([database().prepare("UPDATE inbox_channels SET name=?,property_id=?,updated_by=?,updated_at=now() WHERE id=?").bind(place.name,place.propertyId||null,who,id),...placeSql(id,place)])}
/** Desliga e apaga o segredo. Sem conversas, sai da lista; com conversas, fica para se saber por onde entraram. */
export const dropChannel=(id:string,who:string)=>{const db=database();return db.batch([db.prepare("DELETE FROM inbox_channels WHERE id=? AND NOT EXISTS(SELECT 1 FROM inbox_threads t WHERE t.channel_id=?)").bind(id,id),db.prepare("UPDATE inbox_channels SET enabled=false,secret_enc='',last_error='',updated_by=?,updated_at=now() WHERE id=?").bind(who,id)])};
export const noteChannel=(id:string,error:string)=>database().prepare(`UPDATE inbox_channels SET last_error=?${error?"":",ok_at=now()"} WHERE id=?`).bind(error.slice(0,400),id).run();
/**
 * O mesmo cliente pode escrever para dois números, ou pôr duas caixas em cópia: cada canal guarda a sua conversa e a sua cópia.
 * Os canais com o nome antigo ("email", "whatsapp"…) e o formulário ficam sem prefixo.
 */
export const mark=(account:string,id:string)=>!account||["email","whatsapp","meta","chat","form"].includes(account)?id:`${account}|${id}`;
export const unmark=(account:string,id:string)=>account&&id.startsWith(account+"|")?id.slice(account.length+1):id;

/** O Postgres não aceita o carácter nulo, e um texto enorme não serve a ninguém. */
export const clean=(s:unknown,max=20000)=>String(s??"").replace(/\u0000/g,"").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,"").slice(0,max).trim();
export const oneLine=(s:unknown,max=180)=>clean(s,max*4).replace(/\s+/g," ").slice(0,max).trim();
/** Cliente com o mesmo email ou os mesmos últimos 9 algarismos de telefone. */
export const GUEST_MATCH="(SELECT g.id FROM guests g WHERE (?::text<>'' AND lower(g.email)=lower(?::text)) OR (length(regexp_replace(?::text,'[^0-9]','','g'))>=9 AND right(regexp_replace(g.phone,'[^0-9]','','g'),9)=right(regexp_replace(?::text,'[^0-9]','','g'),9)) ORDER BY g.created_at LIMIT 1)";
export type Incoming={
 channel:InChannel,/** Número, caixa ou página por onde entrou. */account?:string,propertyId?:string,poleId?:string,/** Conversa já conhecida (email: encontrada pelas referências). */threadId?:string,contact:string,name?:string,email?:string,phone?:string,handle?:string,subject?:string,auto?:boolean,lang?:string,ipHash?:string,
 id:string|null,dir:"in"|"out",body:string,attachments?:Attachment[],source?:unknown,at:Date,/** Já lida ou já respondida noutro sítio. */seen?:boolean,answered?:boolean,author?:string,
};
/**
 * Guarda uma mensagem uma só vez (pelo identificador do canal) e põe a conversa em dia.
 * Uma mensagem nova do cliente reabre a conversa, mesmo que chegue ao Hub depois de uma resposta nossa mais recente; uma resposta dada fora do Hub passa-a a "a aguardar cliente".
 */
export async function ingest(m:Incoming):Promise<{threadId:string,fresh:boolean}>{
 const db=database(),now=Date.now(),at=new Date(Math.min(Number.isFinite(m.at.getTime())?m.at.getTime():now,now)).toISOString(),email=oneLine(m.email).toLowerCase(),phone=oneLine(m.phone,40);
 const mid=crypto.randomUUID(),files=(m.attachments||[]).slice(0,30),body=clean(m.body),preview=oneLine(body||files.map(f=>f.name).join(", ")||"Mensagem sem texto",160),fresh=crypto.randomUUID();
 const where=m.threadId?{sql:"id=?",params:[m.threadId]}:{sql:"channel=? AND external_id=?",params:[m.channel,m.contact]},mine="EXISTS(SELECT 1 FROM inbox_messages n WHERE n.id=?)";
 const known=`(SELECT id FROM inbox_threads WHERE ${where.sql})`;
 const out=await db.batch([
  ...(m.threadId?[]:[db.prepare(`INSERT INTO inbox_threads(id,channel,external_id,name,email,phone,handle,subject,auto,lang,ip_hash,last_at,channel_id,property_id,pole_id,guest_id) SELECT ?,?,?,?,?,?,?,?,?,?,?,?::timestamptz,(SELECT id FROM inbox_channels WHERE id=?),(SELECT id FROM properties WHERE id=?),(SELECT id FROM poles WHERE id=?),${GUEST_MATCH} WHERE ?::text IS NULL OR NOT EXISTS(SELECT 1 FROM inbox_messages x WHERE x.external_id=?) ON CONFLICT (channel,external_id) DO NOTHING`)
   .bind(fresh,m.channel,m.contact,oneLine(m.name,160),email,phone,oneLine(m.handle,160),oneLine(m.subject,300),!!m.auto,m.lang||"",m.ipHash||"",at,m.account||"",m.propertyId||"",m.poleId||"",email,email,phone,phone,m.id,m.id)]),
  db.prepare(`INSERT INTO inbox_messages(id,thread_id,external_id,dir,body,attachments,author,status,source,at) SELECT ?,t.id,?,?,?,?::jsonb,?,?,?::jsonb,?::timestamptz FROM inbox_threads t WHERE t.id=${known} ON CONFLICT (external_id) DO NOTHING`)
   .bind(mid,m.id,m.dir,body,JSON.stringify(files),oneLine(m.author,160),m.dir==="out"?"sent":"",m.source?JSON.stringify(m.source):null,at,...where.params),
  db.prepare(`UPDATE inbox_threads SET name=CASE WHEN name='' THEN ? ELSE name END,email=CASE WHEN email='' THEN ? ELSE email END,${m.dir==="in"
    ?`unread=unread+${m.seen?0:1},last_in_at=GREATEST(last_in_at,?::timestamptz),auto=auto AND ?,status=CASE WHEN last_at<=?::timestamptz${m.seen||m.answered?"":" OR true"} THEN '${m.answered?"waiting":"open"}' ELSE status END`
    :"unread=CASE WHEN last_at<=?::timestamptz THEN 0 ELSE unread END,auto=auto AND ?,status=CASE WHEN last_at<=?::timestamptz AND status='open' THEN 'waiting' ELSE status END"},
   preview=CASE WHEN last_at<=?::timestamptz THEN ? ELSE preview END,last_dir=CASE WHEN last_at<=?::timestamptz THEN '${m.dir}' ELSE last_dir END,last_at=GREATEST(last_at,?::timestamptz) WHERE ${where.sql} AND ${mine}`)
   .bind(oneLine(m.name,160),email,at,!!m.auto,at,at,preview,at,at,...where.params,mid),
  db.prepare(`SELECT t.id,${mine} AS fresh FROM inbox_threads t WHERE t.id=${known}`).bind(mid,...where.params),
 ]);
 const row=out[out.length-1].results[0] as {id:string,fresh:boolean}|undefined;
 return {threadId:row?.id||"",fresh:!!row?.fresh};
}
/** Mensagem que já existia no telemóvel antes de o número ser ligado. */
export type Old={contact:string,phone:string,id:string,dir:"in"|"out",body:string,attachments:Attachment[],at:Date,status:string};
/**
 * Histórico do telemóvel: chega em blocos grandes, por isso entra de uma vez. As conversas ficam como resolvidas e lidas, para não encherem o que está por responder.
 * Não conta para o prazo de resposta: a Meta só o abre com uma mensagem recebida depois da ligação.
 */
export async function importHistory(c:ChannelRow,all:Old[]){
 const msgs=new Map<string,Old>(),people=new Map<string,Old>();
 for(const m of all){if(!Number.isFinite(m.at.getTime()))continue;const had=msgs.get(m.id);if(!had||m.attachments.length)msgs.set(m.id,m);const last=people.get(m.contact);if(!last||last.at<m.at)people.set(m.contact,m)}
 if(!msgs.size)return;const db=database(),now=Date.now(),iso=(d:Date)=>new Date(Math.min(d.getTime(),now)).toISOString();
 const threads=[...people.values()].map(m=>({id:crypto.randomUUID(),contact:m.contact,phone:m.phone,tail:m.phone.replace(/\D/g,"").slice(-9),at:iso(m.at),dir:m.dir,preview:oneLine(clean(m.body)||m.attachments[0]?.name||"Mensagem sem texto",160)}));
 const rows=[...msgs.values()].map(m=>({id:crypto.randomUUID(),contact:m.contact,ext:m.id,dir:m.dir,body:clean(m.body),files:m.attachments,author:m.dir==="out"?"No telemóvel":"",status:m.status,at:iso(m.at)}));
 await db.batch([
  db.prepare(`INSERT INTO inbox_threads(id,channel,external_id,phone,status,last_at,last_dir,preview,channel_id,property_id,guest_id)
   SELECT x.id,'whatsapp',x.contact,x.phone,'done',x.at,x.dir,x.preview,?,(SELECT id FROM properties WHERE id=?),(SELECT g.id FROM guests g WHERE length(x.tail)=9 AND right(regexp_replace(g.phone,'[^0-9]','','g'),9)=x.tail ORDER BY g.created_at LIMIT 1)
   FROM jsonb_to_recordset(?::jsonb) AS x(id text,contact text,phone text,tail text,at timestamptz,dir text,preview text)
   ON CONFLICT (channel,external_id) DO UPDATE SET last_at=EXCLUDED.last_at,last_dir=EXCLUDED.last_dir,preview=EXCLUDED.preview WHERE inbox_threads.last_at<EXCLUDED.last_at`).bind(c.id,c.propertyId,JSON.stringify(threads)),
  db.prepare(`INSERT INTO inbox_messages(id,thread_id,external_id,dir,body,attachments,author,status,at)
   SELECT x.id,h.id,x.ext,x.dir,x.body,x.files,x.author,x.status,x.at FROM jsonb_to_recordset(?::jsonb) AS x(id text,contact text,ext text,dir text,body text,files jsonb,author text,status text,at timestamptz)
   JOIN inbox_threads h ON h.channel='whatsapp' AND h.external_id=x.contact
   ON CONFLICT (external_id) DO UPDATE SET attachments=EXCLUDED.attachments,body=EXCLUDED.body WHERE inbox_messages.attachments='[]'::jsonb AND EXCLUDED.attachments<>'[]'::jsonb`).bind(JSON.stringify(rows)),
 ]);
}
/** Nomes da agenda do telemóvel: só servem para dar nome a conversas que já existem. O resto da agenda não é guardado. */
export async function noteNames(list:{contact:string,name:string}[]){
 const named=[...new Map(list.filter(x=>x.name).map(x=>[x.contact,x])).values()];if(!named.length)return;
 await database().prepare("UPDATE inbox_threads SET name=x.name FROM jsonb_to_recordset(?::jsonb) AS x(contact text,name text) WHERE channel='whatsapp' AND external_id=x.contact AND inbox_threads.name=''").bind(JSON.stringify(named)).run();
}
/** Conversa a que pertence uma resposta por email, pelas mensagens a que ela se refere: desta caixa, ou do formulário e do chat do site. */
export async function threadByRefs(account:string,ids:string[]){
 if(!ids.length)return "";const last=ids.slice(-40);
 return (await database().prepare("SELECT m.thread_id FROM inbox_messages m JOIN inbox_threads t ON t.id=m.thread_id WHERE m.external_id IN (SELECT jsonb_array_elements_text(?::jsonb)) OR (t.channel IN ('form','chat') AND m.external_id IN (SELECT jsonb_array_elements_text(?::jsonb))) ORDER BY m.at DESC LIMIT 1").bind(JSON.stringify(last.map(x=>mark(account,x))),JSON.stringify(last)).first<{thread_id:string}>())?.thread_id||"";
}
