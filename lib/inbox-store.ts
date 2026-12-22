import {database} from "@/db/raw";
import {seal,open} from "./secret-box";
import type {Attachment,InChannel} from "./inbox";

/** Ligações dos canais e entrada de mensagens. Usado pelo email, pela Meta e pelo chat do site. */
export type ChannelId="email"|"whatsapp"|"meta"|"chat";
export type ChannelRow={id:ChannelId,enabled:boolean,config:Record<string,string>,secret:Record<string,string>,cursor:Record<string,number|string>,okAt:string|null,error:string};
export class InboxError extends Error{constructor(message:string,readonly status=502){super(message)}}
type Raw={id:ChannelId,enabled:boolean,config:Record<string,string>,secret_enc:string,cursor:Record<string,number|string>,ok_at:string|null,last_error:string};
export async function loadChannels():Promise<ChannelRow[]>{
 const {results}=await database().prepare("SELECT id,enabled,config,secret_enc,cursor,ok_at,last_error FROM inbox_channels").all<Raw>();
 return Promise.all(results.map(async r=>{let secret:Record<string,string>={};if(r.secret_enc)try{secret=JSON.parse(await open(r.secret_enc))}catch(e){console.error("Inbox secret",r.id,e instanceof Error?e.message:e)}
  return {id:r.id,enabled:r.enabled,config:r.config||{},secret,cursor:r.cursor||{},okAt:r.ok_at,error:r.last_error}}));
}
export const loadChannel=async(id:ChannelId)=>(await loadChannels()).find(c=>c.id===id)||null;
/** Canal ligado e com segredo, ou um erro pronto a mostrar. */
export async function needChannel(id:ChannelId,label:string){const c=await loadChannel(id);if(!c?.enabled||!Object.keys(c.secret).length)throw new InboxError(`O canal ${label} não está ligado. Um administrador pode ligá-lo em Comunicação → Canais.`,409);return c}
export async function storeChannel(id:ChannelId,config:Record<string,string>,secret:Record<string,string>|null,who:string,enabled=true,resetCursor=false){
 await database().prepare(`INSERT INTO inbox_channels(id,enabled,config,secret_enc,updated_by,ok_at) VALUES(?,?,?::jsonb,?,?,now()) ON CONFLICT (id) DO UPDATE SET enabled=EXCLUDED.enabled,config=EXCLUDED.config,secret_enc=EXCLUDED.secret_enc,updated_by=EXCLUDED.updated_by,updated_at=now(),ok_at=now(),last_error=''${resetCursor?",cursor='{}'::jsonb,sync_at=NULL":""}`)
  .bind(id,enabled,JSON.stringify(config),secret?await seal(JSON.stringify(secret)):"",who).run();
}
/** Desliga e apaga o segredo. As conversas ficam. */
export const dropChannel=(id:ChannelId,who:string)=>database().prepare("UPDATE inbox_channels SET enabled=false,secret_enc='',last_error='',updated_by=?,updated_at=now() WHERE id=?").bind(who,id).run();
export const noteChannel=(id:ChannelId,error:string)=>database().prepare(`UPDATE inbox_channels SET last_error=?${error?"":",ok_at=now()"} WHERE id=?`).bind(error.slice(0,400),id).run();

/** O Postgres não aceita o carácter nulo, e um texto enorme não serve a ninguém. */
export const clean=(s:unknown,max=20000)=>String(s??"").replace(/\u0000/g,"").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,"").slice(0,max).trim();
export const oneLine=(s:unknown,max=180)=>clean(s,max*4).replace(/\s+/g," ").slice(0,max).trim();
/** Cliente com o mesmo email ou os mesmos últimos 9 algarismos de telefone. */
export const GUEST_MATCH="(SELECT g.id FROM guests g WHERE (?::text<>'' AND lower(g.email)=lower(?::text)) OR (length(regexp_replace(?::text,'[^0-9]','','g'))>=9 AND right(regexp_replace(g.phone,'[^0-9]','','g'),9)=right(regexp_replace(?::text,'[^0-9]','','g'),9)) ORDER BY g.created_at LIMIT 1)";
export type Incoming={
 channel:InChannel,/** Conversa já conhecida (email: encontrada pelas referências). */threadId?:string,contact:string,name?:string,email?:string,phone?:string,handle?:string,subject?:string,auto?:boolean,lang?:string,ipHash?:string,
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
  ...(m.threadId?[]:[db.prepare(`INSERT INTO inbox_threads(id,channel,external_id,name,email,phone,handle,subject,auto,lang,ip_hash,last_at,guest_id) SELECT ?,?,?,?,?,?,?,?,?,?,?,?::timestamptz,${GUEST_MATCH} WHERE ?::text IS NULL OR NOT EXISTS(SELECT 1 FROM inbox_messages x WHERE x.external_id=?) ON CONFLICT (channel,external_id) DO NOTHING`)
   .bind(fresh,m.channel,m.contact,oneLine(m.name,160),email,phone,oneLine(m.handle,160),oneLine(m.subject,300),!!m.auto,m.lang||"",m.ipHash||"",at,email,email,phone,phone,m.id,m.id)]),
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
/** Conversa a que pertence uma resposta por email, pelas mensagens a que ela se refere. */
export async function threadByRefs(ids:string[]){
 if(!ids.length)return "";
 return (await database().prepare("SELECT thread_id FROM inbox_messages WHERE external_id IN (SELECT jsonb_array_elements_text(?::jsonb)) ORDER BY at DESC LIMIT 1").bind(JSON.stringify(ids.slice(-40))).first<{thread_id:string}>())?.thread_id||"";
}
