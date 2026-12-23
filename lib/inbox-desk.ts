import {database} from "@/db/raw";
import {areasFor,type Access} from "./access-server";
import type {Member,Role} from "./access";
import type {DeskState,DeskTeam,Pole} from "./inbox";
import {InboxError} from "./inbox-store";
import {regionOf,SITE_REGIONS} from "./site";

/**
 * Quem atende o quê: polos → equipas → pessoas, alojamentos e canais.
 * A equipa de uma conversa é calculada na altura, por isso mudar uma equipa muda logo também as conversas que já existem.
 */
type Prop={id:string,name:string,region:string,city:string,active:boolean};
/** Nomes e regiões mudam raramente e as fichas são grandes: guardam-se um minuto. As equipas são sempre lidas na hora. */
let cached:{at:number,list:Prop[]}|null=null;
async function props(fresh=false):Promise<Prop[]>{
 if(!fresh&&cached&&Date.now()-cached.at<60_000)return cached.list;
 const {results}=await database().prepare("SELECT id,name,COALESCE(p->>'region','') AS region,COALESCE(p->>'city','') AS city,COALESCE(p->>'status','')<>'Inativo' AS active FROM (SELECT id,name,payload::jsonb AS p FROM properties) x ORDER BY lower(name)").all<Prop>();
 cached={at:Date.now(),list:results};return results;
}
export type Desk={poles:Pole[],teams:(DeskTeam&{/** Alojamentos que a equipa cobre mesmo, já com os do polo. */covers:string[]})[],props:(Prop&{poleId:string})[],/** Equipas de cada canal. */channels:Map<string,string[]>};
const same=(a:string,b:string)=>a.trim().toLowerCase()===b.trim().toLowerCase();
export async function loadDesk(fresh=false):Promise<Desk>{
 const db=database(),[list,[po,pp,te,tp,tm,ct]]=await Promise.all([props(fresh),db.batch([
  db.prepare("SELECT id,name FROM poles ORDER BY position,lower(name)"),db.prepare("SELECT property_id,pole_id FROM pole_properties"),
  db.prepare("SELECT id,COALESCE(pole_id,'') AS \"poleId\",name,all_properties AS \"all\" FROM desk_teams ORDER BY lower(name)"),db.prepare("SELECT team_id,property_id FROM desk_team_properties"),
  db.prepare("SELECT x.team_id,x.member_id,m.email FROM desk_team_members x JOIN team_members m ON m.id=x.member_id WHERE m.status='Ativo'"),db.prepare("SELECT channel_id,team_id FROM inbox_channel_teams")])]);
 const poles=po.results as unknown as Pole[],moved=new Map((pp.results as {property_id:string,pole_id:string}[]).map(r=>[r.property_id,r.pole_id]));
 // Sem escolha à mão, o alojamento fica no polo da sua região: um alojamento novo entra sozinho no sítio certo.
 const withPole=list.map(p=>({...p,poleId:moved.get(p.id)||poles.find(x=>x.id===regionOf(p.region)||p.region&&same(x.name,p.region))?.id||""}));
 const pick=<K extends string>(rows:unknown[],team:string,key:K)=>(rows as Record<K|"team_id",string>[]).filter(r=>r.team_id===team).map(r=>r[key]);
 const teams=(te.results as unknown as {id:string,poleId:string,name:string,all:boolean}[]).map(t=>{const propertyIds=pick(tp.results,t.id,"property_id");
  return {...t,propertyIds,memberIds:pick(tm.results,t.id,"member_id"),emails:pick(tm.results,t.id,"email"),covers:t.all?withPole.filter(p=>!t.poleId||p.poleId===t.poleId).map(p=>p.id):propertyIds}});
 const channels=new Map<string,string[]>();for(const r of ct.results as {channel_id:string,team_id:string}[])channels.set(r.channel_id,[...(channels.get(r.channel_id)||[]),r.team_id]);
 return {poles,teams,props:withPole,channels};
}
export const teamsOf=(d:Desk,email:string)=>d.teams.filter(t=>t.emails.includes(email));
type Place={teamId?:string,propertyId:string,channelId:string,poleId:string};
/**
 * Equipas responsáveis por uma conversa, pela primeira regra que der resposta:
 * a equipa para onde foi passada → as que cobrem o alojamento → as do número ou caixa por onde entrou → as do polo pedido no site.
 * Sem nenhuma, a conversa fica à vista de todos, para nunca se perder. `caseSql` diz exatamente o mesmo em SQL.
 */
export function responsible(d:Desk,t:Place):string[]{
 if(t.teamId&&d.teams.some(x=>x.id===t.teamId))return [t.teamId];
 const byProp=t.propertyId?d.teams.filter(x=>x.covers.includes(t.propertyId)):[];if(byProp.length)return byProp.map(x=>x.id);
 const byChannel=d.channels.get(t.channelId)||[];if(byChannel.length)return byChannel;
 return t.poleId?d.teams.filter(x=>x.poleId===t.poleId).map(x=>x.id):[];
}
type Sql={sql:string,params:string[]};
const isIn=(column:string,ids:string[]):Sql=>ids.length?{sql:`${column} IN (${ids.map(()=>"?").join(",")})`,params:ids}:{sql:"FALSE",params:[]};
function caseSql(d:Desk,ids:string[],otherwise:"TRUE"|"FALSE"):Sql{
 const mine=d.teams.filter(t=>ids.includes(t.id)),uniq=(x:string[])=>[...new Set(x)],linked=[...d.channels].filter(([,t])=>t.length);
 const p=[isIn("t.team_id",mine.map(t=>t.id)),isIn("t.property_id",uniq(d.teams.flatMap(t=>t.covers))),isIn("t.property_id",uniq(mine.flatMap(t=>t.covers))),isIn("t.channel_id",linked.map(([c])=>c)),isIn("t.channel_id",linked.filter(([,t])=>t.some(x=>ids.includes(x))).map(([c])=>c)),isIn("t.pole_id",uniq(d.teams.map(t=>t.poleId).filter(Boolean))),isIn("t.pole_id",uniq(mine.map(t=>t.poleId).filter(Boolean)))];
 return {sql:`CASE WHEN t.team_id IS NOT NULL THEN ${p[0].sql} WHEN ${p[1].sql} THEN ${p[2].sql} WHEN ${p[3].sql} THEN ${p[4].sql} WHEN ${p[5].sql} THEN ${p[6].sql} ELSE ${otherwise} END`,params:p.flatMap(x=>x.params)};
}
/**
 * O que cada pessoa vê. Administradores, tudo. Quem está em equipas, as conversas delas, as que lhe foram atribuídas e as que ainda não têm equipa.
 * Um Editor fora de equipas (direção, por exemplo) vê todas; qualquer outra pessoa fora de equipas só vê as que não têm equipa,
 * para que sair de uma equipa nunca abra as conversas das outras. O limite de alojamentos da conta vale sempre por cima.
 */
export const seesAll=(a:Access,d:Desk)=>a.isAdmin||!d.teams.length||a.role==="Editor"&&!teamsOf(d,a.email).length;
export function visible(a:Access,d:Desk):Sql{
 const own=a.propertyIds===null?{sql:"TRUE",params:[]}:isIn("t.property_id",a.propertyIds),limit=a.propertyIds===null?"TRUE":`(t.property_id IS NULL OR ${own.sql})`,mine=teamsOf(d,a.email).map(t=>t.id);
 if(seesAll(a,d))return {sql:limit,params:own.params};
 const c=caseSql(d,mine,"TRUE");return {sql:`(${limit} AND (t.assignee=? OR ${c.sql}))`,params:[...own.params,a.email,...c.params]};
}
/** Filtro da lista: uma equipa, um polo inteiro ("polo:algarve") ou as que ninguém tem a cargo ("none"). */
export function teamFilter(d:Desk,value:string):Sql{
 if(!value)return {sql:"TRUE",params:[]};
 if(value==="none"){const c=caseSql(d,d.teams.map(t=>t.id),"FALSE");return {sql:`NOT (${c.sql})`,params:c.params}}
 return caseSql(d,value.startsWith("polo:")?d.teams.filter(t=>t.poleId===value.slice(5)).map(t=>t.id):[value],"FALSE");
}

/* ---------- Gestão (só administradores) ---------- */
export async function deskState():Promise<DeskState>{
 const d=await loadDesk(true),{results}=await database().prepare("SELECT id,email,role,payload FROM team_members WHERE status='Ativo'").all<{id:string,email:string,role:Role,payload:string}>();
 const limits=(await database().prepare("SELECT member_id,property_id FROM team_member_properties").all<{member_id:string,property_id:string}>()).results;
 return {poles:d.poles,teams:d.teams.map(({emails:_,...t})=>t),properties:d.props.filter(p=>p.active).map(({id,name,city,poleId})=>({id,name,city,poleId})),
  people:results.map(r=>{const m=JSON.parse(r.payload) as Member;return {id:r.id,name:m.name||r.email,role:r.role,access:areasFor(r.role,m).inbox!=="none",only:r.role!=="Administrador"&&m.propertyScope==="selected"?limits.filter(l=>l.member_id===r.id).map(l=>l.property_id):null}}).sort((x,y)=>x.name.localeCompare(y.name,"pt"))};
}
const lines=(sql:string,team:string,ids:string[])=>ids.length?[database().prepare(sql).bind(team,JSON.stringify([...new Set(ids)]))]:[];
export async function saveTeam(a:Access,t:{id:string,poleId:string,name:string,all:boolean,propertyIds:string[],memberIds:string[],channelIds:string[],grant:boolean}){
 const db=database(),d=await loadDesk(true);
 if(t.poleId&&!d.poles.some(p=>p.id===t.poleId))throw new InboxError("Este polo já não existe. Fecha e volta a abrir.",409);
 if(d.teams.some(x=>x.id!==t.id&&x.poleId===t.poleId&&same(x.name,t.name)))throw new InboxError("Já existe uma equipa com este nome neste polo.",409);
 await db.batch([
  db.prepare("INSERT INTO desk_teams(id,pole_id,name,all_properties,updated_by) VALUES(?,?,?,?,?) ON CONFLICT (id) DO UPDATE SET pole_id=EXCLUDED.pole_id,name=EXCLUDED.name,all_properties=EXCLUDED.all_properties,updated_by=EXCLUDED.updated_by,updated_at=now()").bind(t.id,t.poleId||null,t.name,t.all,a.email),
  db.prepare("DELETE FROM desk_team_properties WHERE team_id=?").bind(t.id),db.prepare("DELETE FROM desk_team_members WHERE team_id=?").bind(t.id),db.prepare("DELETE FROM inbox_channel_teams WHERE team_id=?").bind(t.id),
  ...lines("INSERT INTO desk_team_properties(team_id,property_id) SELECT ?,id FROM properties WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb))",t.id,t.all?[]:t.propertyIds),
  ...lines("INSERT INTO desk_team_members(team_id,member_id) SELECT ?,id FROM team_members WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb))",t.id,t.memberIds),
  ...lines("INSERT INTO inbox_channel_teams(team_id,channel_id) SELECT ?,id FROM inbox_channels WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb))",t.id,t.channelIds)]);
 if(t.grant)await grantInbox(t.memberIds);
}
/** Dá acesso à Comunicação a quem ainda não o tem, sem mexer em mais nenhuma área da conta. */
async function grantInbox(ids:string[]){
 const db=database(),{results}=await db.prepare("SELECT id,role,payload,version FROM team_members WHERE status='Ativo' AND id IN (SELECT jsonb_array_elements_text(?::jsonb))").bind(JSON.stringify(ids)).all<{id:string,role:Role,payload:string,version:number}>();
 for(const r of results){
  const m=JSON.parse(r.payload) as Member,areas=areasFor(r.role,m);if(areas.inbox!=="none")continue;
  const version=Number(r.version)+1,done=await db.prepare("UPDATE team_members SET role='Personalizado',payload=?,version=?,updated_at=? WHERE id=? AND version=?").bind(JSON.stringify({...m,role:"Personalizado",areas:{...areas,inbox:"edit"},version}),version,new Date().toISOString(),r.id,r.version).run();
  if(!done.meta.changes)throw new InboxError(`A equipa ficou guardada, mas a conta de ${m.name} estava a ser alterada noutra janela e não recebeu acesso. Guarda outra vez.`,409);
 }
}
export async function dropTeam(id:string){await database().prepare("DELETE FROM desk_teams WHERE id=?").bind(id).run()}
export async function toggleMember(p:{teamId:string,memberId:string,on:boolean}){
 await database().prepare(p.on?"INSERT INTO desk_team_members(team_id,member_id) SELECT t.id,m.id FROM desk_teams t,team_members m WHERE t.id=? AND m.id=? ON CONFLICT DO NOTHING":"DELETE FROM desk_team_members WHERE team_id=? AND member_id=?").bind(p.teamId,p.memberId).run();
}
export async function savePole(a:Access,p:{id:string,name:string,propertyIds:string[]}){
 const db=database(),d=await loadDesk(true);if(d.poles.some(x=>x.id!==p.id&&same(x.name,p.name)))throw new InboxError("Já existe um polo com este nome.",409);
 // Só se guarda o que muda: um alojamento que já está neste polo pela região continua a seguir a região.
 const byRegion=SITE_REGIONS.some(r=>r.key===p.id),moved=p.propertyIds.filter(id=>!byRegion||d.props.find(x=>x.id===id)?.poleId!==p.id);
 await db.batch([
  db.prepare("INSERT INTO poles(id,name,position,updated_by) VALUES(?,?,(SELECT COALESCE(MAX(position),0)+1 FROM poles),?) ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name,updated_by=EXCLUDED.updated_by,updated_at=now()").bind(p.id,p.name,a.email),
  ...(moved.length?[db.prepare("INSERT INTO pole_properties(pole_id,property_id) SELECT ?,id FROM properties WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb)) ON CONFLICT (property_id) DO UPDATE SET pole_id=EXCLUDED.pole_id").bind(p.id,JSON.stringify(moved))]:[])]);
}
export async function dropPole(id:string){
 const d=await loadDesk(true);if(d.teams.some(t=>t.poleId===id))throw new InboxError("Este polo ainda tem equipas. Muda-as de polo ou apaga-as primeiro.",409);
 await database().prepare("DELETE FROM poles WHERE id=?").bind(id).run();
}
