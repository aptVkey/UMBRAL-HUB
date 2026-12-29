import {refreshSite} from "./site-refresh";
import {database} from "@/db/raw";
import type {Access} from "./access-server";
import {bucket,fileType} from "./corporate-server";
import {appUrl,renderEmail,sendEmail} from "./email";
import {CV_MAX,STAGE_ONE,type Applicant,type ApplicantDetail,type ApplicantLog,type Opening,type OpeningInput,type Stage} from "./careers";
import {emptyText,type SiteText} from "./site";
import {loadSiteContent} from "./site-server";

type Fail={ok:false,status:number,error:string};
const fail=(status:number,error:string):Fail=>({ok:false,status,error});
const text=(v:unknown):SiteText=>({...emptyText(),...(typeof v==="string"?JSON.parse(v):v||{})});
const CHANGED="Esta ficha foi alterada por outra pessoa. Já tens a versão atual.";

/* ---------- Vagas ---------- */
type OpeningRow={id:string,slug:string,status:Opening["status"],title:unknown,summary:unknown,description:unknown,department:string,employment:string,region:string,city:string,property_id:string|null,position:number,version:number,published_at:string|null,updated_at:string,updated_by:string,total?:number,active?:number,unseen?:number};
const opening=(r:OpeningRow):Opening=>({id:r.id,slug:r.slug,status:r.status,title:text(r.title),summary:text(r.summary),description:text(r.description),department:r.department,employment:r.employment,region:r.region,city:r.city,propertyId:r.property_id||"",
 position:r.position,version:r.version,publishedAt:r.published_at,updatedAt:r.updated_at,updatedBy:r.updated_by,total:r.total||0,active:r.active||0,unseen:r.unseen||0});
const COUNTS=`(SELECT COUNT(*) FROM job_applications a WHERE a.opening_id=o.id)::int AS total,
 (SELECT COUNT(*) FROM job_applications a WHERE a.opening_id=o.id AND a.stage NOT IN ('hired','declined','rejected'))::int AS active,
 (SELECT COUNT(*) FROM job_applications a WHERE a.opening_id=o.id AND a.seen_at IS NULL)::int AS unseen`;

/** Todas as vagas (hub), com o número de candidaturas. As publicadas primeiro. */
export async function listOpenings():Promise<{openings:Opening[],spontaneous:{total:number,active:number,unseen:number}}>{
 const db=database(),[o,s]=await db.batch([
  db.prepare(`SELECT o.*,${COUNTS} FROM job_openings o ORDER BY CASE o.status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END,o.position,o.created_at DESC`),
  db.prepare("SELECT COUNT(*)::int AS total,COUNT(*) FILTER (WHERE stage NOT IN ('hired','declined','rejected'))::int AS active,COUNT(*) FILTER (WHERE seen_at IS NULL)::int AS unseen FROM job_applications WHERE opening_id IS NULL")]);
 const sp=s.results[0] as {total:number,active:number,unseen:number}|undefined;
 return {openings:(o.results as OpeningRow[]).map(opening),spontaneous:sp||{total:0,active:0,unseen:0}};
}
/** Site: vagas publicadas (lista) ou uma vaga publicada ou fechada (página da vaga). */
export async function publicOpenings():Promise<Opening[]>{
 const {results}=await database().prepare("SELECT * FROM job_openings WHERE status='published' ORDER BY position,published_at DESC").all<OpeningRow>();
 return results.map(opening);
}
export async function publicOpening(slug:string):Promise<Opening|null>{
 const r=await database().prepare("SELECT * FROM job_openings WHERE slug=? AND status IN ('published','closed')").bind(slug.slice(0,80)).first<OpeningRow>();
 return r?opening(r):null;
}
/** Cria (version 0) ou altera uma vaga. */
export async function saveOpening(access:Access,o:OpeningInput):Promise<{ok:true,opening:Opening}|Fail>{
 const db=database(),old=await db.prepare("SELECT version,status FROM job_openings WHERE id=?").bind(o.id).first<{version:number,status:string}>();
 if(o.version===0?old:!old||old.version!==o.version)return fail(409,old||o.version===0?"Esta vaga foi alterada por outra pessoa. Fecha e volta a abrir para veres a versão atual.":"Esta vaga já não existe.");
 const taken=await db.prepare("SELECT id FROM job_openings WHERE slug=? AND id<>?").bind(o.slug,o.id).first<{id:string}>();
 if(taken)return fail(409,"Já existe uma vaga com este endereço. Muda o endereço.");
 const v=[o.slug,o.status,JSON.stringify(o.title),JSON.stringify(o.summary),JSON.stringify(o.description),o.department,o.employment,o.region,o.city,o.propertyId||null,access.name||access.email];
 const published=o.status==="published"?"COALESCE(published_at,now())":"published_at";
 const r=o.version===0
  ?await db.prepare(`INSERT INTO job_openings(id,slug,status,title,summary,description,department,employment,region,city,property_id,updated_by,published_at,position) VALUES(?,?,?,?::jsonb,?::jsonb,?::jsonb,?,?,?,?,?,?,${o.status==="published"?"now()":"NULL"},(SELECT COALESCE(MIN(position),0)-1 FROM job_openings)) ON CONFLICT (id) DO NOTHING`).bind(o.id,...v).run()
  :await db.prepare(`UPDATE job_openings SET slug=?,status=?,title=?::jsonb,summary=?::jsonb,description=?::jsonb,department=?,employment=?,region=?,city=?,property_id=?,updated_by=?,published_at=${published},version=version+1,updated_at=now() WHERE id=? AND version=?`).bind(...v,o.id,o.version).run();
 if(!r.meta.changes)return fail(409,"Esta vaga foi alterada por outra pessoa. Fecha e volta a abrir para veres a versão atual.");
 refreshSite();
 const saved=await db.prepare(`SELECT o.*,${COUNTS} FROM job_openings o WHERE o.id=?`).bind(o.id).first<OpeningRow>();
 return {ok:true,opening:opening(saved!)};
}
/** Só se apaga uma vaga sem candidaturas; com candidaturas, fecha-se (o histórico fica). */
export async function deleteOpening(id:string):Promise<{ok:true}|Fail>{
 const db=database(),n=await db.prepare("SELECT COUNT(*)::int AS n FROM job_applications WHERE opening_id=?").bind(id).first<{n:number}>();
 if(n?.n)return fail(409,"Esta vaga já tem candidaturas. Fecha-a em vez de a apagar, para não perderes o histórico.");
 await db.prepare("DELETE FROM job_openings WHERE id=?").bind(id).run();refreshSite();
 return {ok:true};
}
/** Muda a ordem das vagas no site. */
export async function reorderOpenings(ids:string[]){
 const db=database();
 await db.batch(ids.map((id,i)=>db.prepare("UPDATE job_openings SET position=? WHERE id=?").bind(i,id)));refreshSite();
}

/* ---------- Candidaturas ---------- */
type AppRow={id:string,version:number,opening_id:string|null,opening_title:unknown,stage:Stage,name:string,email:string,phone:string,rating:number,source:string,lang:string,cv_key:string,notes:number,seen_at:string|null,created_at:string,stage_at:string,
 message?:string,cv_name?:string,cv_size?:number,cv_type?:string,email_status?:string,consent_at?:string|null};
const APP=`a.id,a.version,a.opening_id,o.title AS opening_title,a.stage,a.name,a.email,a.phone,a.rating,a.source,a.lang,a.cv_key,a.seen_at,a.created_at,a.stage_at,
 (SELECT COUNT(*) FROM job_application_log l WHERE l.application_id=a.id AND l.kind='note')::int AS notes`;
const applicant=(r:AppRow):Applicant=>({id:r.id,version:r.version,openingId:r.opening_id,openingTitle:r.opening_id?text(r.opening_title).pt:"",stage:r.stage,name:r.name,email:r.email,phone:r.phone,rating:r.rating,source:r.source,lang:r.lang,
 hasCv:!!r.cv_key,notes:r.notes,seen:!!r.seen_at,createdAt:r.created_at,stageAt:r.stage_at});

/** Candidatos de uma vaga, das espontâneas ("spontaneous") ou de todas ("all"). */
export async function listApplicants(filter:string):Promise<Applicant[]>{
 const where=filter==="all"?"TRUE":filter==="spontaneous"?"a.opening_id IS NULL":"a.opening_id=?";
 const q=database().prepare(`SELECT ${APP} FROM job_applications a LEFT JOIN job_openings o ON o.id=a.opening_id WHERE ${where} ORDER BY a.stage_at DESC LIMIT 2000`);
 const {results}=await (filter==="all"||filter==="spontaneous"?q:q.bind(filter.slice(0,80))).all<AppRow>();
 return results.map(applicant);
}
/** Ficha completa. Abrir a ficha marca a candidatura como vista. */
export async function applicantDetail(id:string):Promise<ApplicantDetail|null>{
 const db=database(),[a,l]=await db.batch([
  db.prepare(`SELECT ${APP},a.message,a.cv_name,a.cv_size,a.cv_type,a.email_status,a.consent_at FROM job_applications a LEFT JOIN job_openings o ON o.id=a.opening_id WHERE a.id=?`).bind(id),
  db.prepare("SELECT id,kind,body,by_name,by_email,at FROM job_application_log WHERE application_id=? ORDER BY at,id").bind(id)]);
 const r=a.results[0] as AppRow|undefined;if(!r)return null;
 if(!r.seen_at)await db.prepare("UPDATE job_applications SET seen_at=now() WHERE id=? AND seen_at IS NULL").bind(id).run();
 return {applicant:{...applicant({...r,seen_at:r.seen_at||"now"}),message:r.message||"",cvName:r.cv_name||"",cvSize:r.cv_size||0,cvType:r.cv_type||"",emailStatus:r.email_status||"",consentAt:r.consent_at||null},
  log:(l.results as {id:string,kind:ApplicantLog["kind"],body:string,by_name:string,by_email:string,at:string}[]).map(x=>({id:x.id,kind:x.kind,body:x.body,byName:x.by_name,byEmail:x.by_email,at:x.at}))};
}
const logRow=(db:D1Database,who:{email:string,name:string},id:string,kind:ApplicantLog["kind"],body:string)=>db.prepare("INSERT INTO job_application_log(id,application_id,kind,body,by_email,by_name) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),id,kind,body,who.email,who.name||who.email);

/** Muda a etapa, a classificação ou a vaga de uma candidatura e regista-o no histórico. */
export async function updateApplicant(access:Access,u:{id:string,version:number,stage?:Stage,rating?:number,openingId?:string}):Promise<{ok:true,version:number}|Fail>{
 const db=database(),old=await db.prepare("SELECT version,stage,rating,opening_id FROM job_applications WHERE id=?").bind(u.id).first<{version:number,stage:Stage,rating:number,opening_id:string|null}>();
 if(!old)return fail(404,"Esta candidatura já não existe.");
 if(old.version!==u.version)return fail(409,CHANGED);
 const stage=u.stage??old.stage,rating=u.rating??old.rating,openingId=u.openingId===undefined?old.opening_id:(u.openingId||null);
 let openingTitle="";
 if(openingId!==old.opening_id){
  if(openingId){const o=await db.prepare("SELECT title FROM job_openings WHERE id=?").bind(openingId).first<{title:unknown}>();if(!o)return fail(409,"Essa vaga já não existe.");openingTitle=text(o.title).pt}
 }
 const who={email:access.email,name:access.name};
 const log=[...(stage!==old.stage?[logRow(db,who,u.id,"stage",`${STAGE_ONE[old.stage]} → ${STAGE_ONE[stage]}`)]:[]),
  ...(rating!==old.rating?[logRow(db,who,u.id,"rating",rating?`Classificação: ${rating} de 5`:"Sem classificação")]:[]),
  ...(openingId!==old.opening_id?[logRow(db,who,u.id,"opening",openingId?`Passou para a vaga ${openingTitle}`:"Passou para candidatura espontânea")]:[])];
 const [r]=await db.batch([db.prepare(`UPDATE job_applications SET stage=?,rating=?,opening_id=?,stage_at=${stage!==old.stage?"now()":"stage_at"},version=version+1,updated_at=now() WHERE id=? AND version=?`).bind(stage,rating,openingId,u.id,u.version),...log]);
 if(!r.meta.changes)return fail(409,CHANGED);
 return {ok:true,version:u.version+1};
}
export async function addNote(access:Access,id:string,body:string):Promise<{ok:true}|Fail>{
 const db=database(),found=await db.prepare("SELECT id FROM job_applications WHERE id=?").bind(id).first();
 if(!found)return fail(404,"Esta candidatura já não existe.");
 await db.batch([logRow(db,{email:access.email,name:access.name},id,"note",body),db.prepare("UPDATE job_applications SET updated_at=now() WHERE id=?").bind(id)]);
 return {ok:true};
}
/** Apaga a candidatura, as notas e o CV (por exemplo, a pedido do candidato). */
export async function deleteApplicant(id:string):Promise<{ok:true}>{
 const db=database(),row=await db.prepare("SELECT cv_key FROM job_applications WHERE id=?").bind(id).first<{cv_key:string}>();
 if(!row)return {ok:true};
 await db.prepare("DELETE FROM job_applications WHERE id=?").bind(id).run();
 if(row.cv_key)await bucket().delete(row.cv_key).catch(e=>console.error("Delete CV",e));
 return {ok:true};
}
export async function cvFile(id:string){
 const row=await database().prepare("SELECT cv_key,cv_name,cv_type FROM job_applications WHERE id=?").bind(id).first<{cv_key:string,cv_name:string,cv_type:string}>();
 if(!row?.cv_key)return fail(404,"Esta candidatura não tem CV.");
 const object=await bucket().get(row.cv_key);
 if(!object)return fail(503,"O CV está indisponível. Tenta novamente.");
 return {ok:true as const,body:object.body,size:object.size,type:row.cv_type,name:row.cv_name};
}

/** Tipos de CV aceites (confirmados pelo conteúdo do ficheiro, não só pela extensão). */
const CV_TYPES=["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","image/jpeg","image/png"];
export async function checkCv(file:File):Promise<{ok:true,mime:string}|Fail>{
 if(!file.size)return fail(400,"O ficheiro do CV está vazio.");
 if(file.size>CV_MAX)return fail(400,"O CV tem mais de 4 MB.");
 const mime=await fileType(file);
 if(!mime||!CV_TYPES.includes(mime))return fail(400,"Envia o CV em PDF, Word (DOC ou DOCX), JPG ou PNG.");
 return {ok:true,mime};
}

/**
 * Nova candidatura: do formulário do site (source "site") ou acrescentada à mão no hub ("hub").
 * O CV vai para o Storage; a candidatura entra na etapa "Candidaturas". Do site, avisa por email a equipa.
 */
export async function createApplicant(input:{name:string,email:string,phone:string,message:string,openingId:string,lang:string},file:File|null,
 o:{source:"site"|"hub",ipHash?:string,by?:{email:string,name:string}}):Promise<{ok:true,id:string}|Fail>{
 const db=database();
 let openingTitle="";
 if(input.openingId){
  const op=await db.prepare("SELECT title,status FROM job_openings WHERE id=?").bind(input.openingId.slice(0,80)).first<{title:unknown,status:string}>();
  if(!op||(o.source==="site"&&op.status!=="published"))return fail(409,o.source==="site"?"closed":"Essa vaga já não existe.");
  openingTitle=text(op.title).pt;
 }
 let mime="";
 if(file){const c=await checkCv(file);if(!c.ok)return c;mime=c.mime}
 const id=crypto.randomUUID(),key=file?`careers/${input.openingId||"spontaneous"}/${id}/${crypto.randomUUID()}`:"";
 const name=file?file.name.replace(/[\/\\\x00-\x1F\x7F]/g,"_").slice(0,160)||"cv":"";
 const by=o.by||{email:"",name:input.name};
 if(file)await bucket().put(key,file.stream(),{httpMetadata:{contentType:mime}});
 try{
  await db.batch([
   db.prepare(`INSERT INTO job_applications(id,opening_id,name,email,phone,message,lang,source,cv_key,cv_name,cv_size,cv_type,ip_hash,consent_at,seen_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,${o.source==="site"?"now()":"NULL"},${o.source==="hub"?"now()":"NULL"})`)
    .bind(id,input.openingId||null,input.name,input.email,input.phone,input.message,input.lang,o.source,key,name,file?.size||0,mime,o.ipHash||""),
   logRow(db,by,id,"created",o.source==="site"?(openingTitle?`Candidatura pelo site para ${openingTitle}`:"Candidatura espontânea pelo site"):(openingTitle?`Acrescentado à mão à vaga ${openingTitle}`:"Acrescentado à mão como candidatura espontânea"))]);
 }catch(e){if(key)await bucket().delete(key).catch(()=>{});throw e}
 if(o.source==="site")await notifyTeam(id,input,openingTitle,!!file).catch(e=>console.error("Notify application",e));
 return {ok:true,id};
}
/** Aviso à equipa (email de Carreiras do Website). O CV não segue no email: fica só no hub. */
async function notifyTeam(id:string,a:{name:string,email:string,phone:string,message:string,lang:string},openingTitle:string,hasCv:boolean){
 const to=(await loadSiteContent()).careersEmail;
 if(!to)return;
 const base=appUrl();
 const {html,text}=renderEmail({eyebrow:"Recrutamento",title:openingTitle?`Nova candidatura: ${openingTitle}`:"Nova candidatura espontânea",
  intro:`${a.name} candidatou-se pelo site${openingTitle?` à vaga ${openingTitle}`:""}.`,
  rows:[["Nome",a.name],["Email",a.email],["Telemóvel",a.phone],["Língua",a.lang.toUpperCase()],["CV",hasCv?"Anexado (vê no hub)":"Sem CV"],["Mensagem",a.message.slice(0,600)]],
  note:"Por proteção de dados, o CV não segue neste email. Abre a ficha no hub para o veres e registar notas.",
  cta:base?{label:"Abrir no hub",url:base}:undefined,
  footer:"Recebeste este email porque o teu endereço está indicado em Website → Carreiras para receber as candidaturas."});
 const r=await sendEmail({to,subject:`Candidatura · ${openingTitle||"Espontânea"} · ${a.name}`.slice(0,180),html,text,replyTo:a.email});
 await database().prepare("UPDATE job_applications SET email_status=? WHERE id=?").bind(r.ok?"sent":`error: ${r.error}`.slice(0,300),id).run();
}
/** Limite de candidaturas por endereço IP (5 por hora) e no total (100 por hora). */
export async function tooManyApplications(ipHash:string){
 const db=database(),hourAgo=new Date(Date.now()-3600000).toISOString();
 const [mine,all]=await db.batch([db.prepare("SELECT COUNT(*)::int AS n FROM job_applications WHERE ip_hash=? AND created_at>?").bind(ipHash,hourAgo),db.prepare("SELECT COUNT(*)::int AS n FROM job_applications WHERE source='site' AND created_at>?").bind(hourAgo)]);
 return ((mine.results[0] as {n:number}).n>=5)||((all.results[0] as {n:number}).n>=100);
}
