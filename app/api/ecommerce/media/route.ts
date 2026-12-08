import {database} from "@/db/raw";
import {guard} from "@/lib/access-server";
import {mediaDaySchema,DAY_RE,daysBetween} from "@/lib/ecommerce";
import {listDays,saveDay} from "@/lib/ecommerce-server";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
const CONFLICT="Este dia foi alterado noutra janela. Recarrega para veres os valores mais recentes.";
export async function GET(request:Request){
 const g=await guard(request,"ecommerce","view");if("response" in g)return g.response;
 try{
  const sp=new URL(request.url).searchParams,from=sp.get("from")||"",to=sp.get("to")||"";
  if(!DAY_RE.test(from)||!DAY_RE.test(to)||from>to)return reply({error:"Período inválido."},400);
  if(daysBetween(from,to)>1500)return reply({error:"Escolhe um período até 4 anos."},400);
  const [days,first]=await Promise.all([listDays(from,to),database().prepare("SELECT MIN(day) AS first,MAX(day) AS last,COUNT(*) AS n FROM media_buying_days").first<{first:string|null,last:string|null,n:number}>()]);
  return reply({days,range:{first:first?.first||null,last:first?.last||null,count:Number(first?.n||0)},canEdit:g.access.areas.ecommerce==="edit"});
 }catch(e){console.error("Load media buying",e);return reply({error:"Não foi possível carregar os resultados. Tenta novamente."},503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"ecommerce","edit");if("response" in g)return g.response;
 try{
  const raw=await request.text();if(raw.length>5000)return reply({error:"O pedido excede o tamanho permitido."},413);
  let input;try{input=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
  const p=mediaDaySchema.safeParse(input);if(!p.success)return reply({error:p.error.issues[0].message,issues:p.error.issues},400);
  const saved=await saveDay(p.data,g.access.name||g.access.email);
  if(!saved)return reply({error:p.data.version===0?"Já existem valores para este dia. Recarrega e edita o dia existente.":CONFLICT},409);
  return reply({day:saved},p.data.version===0?201:200);
 }catch(e){console.error("Save media buying day",e);return reply({error:"Não foi possível guardar. Tenta novamente."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"ecommerce","edit");if("response" in g)return g.response;
 try{
  const sp=new URL(request.url).searchParams,day=sp.get("day")||"",version=Number(sp.get("version"));
  if(!DAY_RE.test(day)||!Number.isInteger(version)||version<1)return reply({error:"Pedido inválido."},400);
  const r=await database().prepare("DELETE FROM media_buying_days WHERE day=? AND version=?").bind(day,version).run();
  if(!r.meta.changes)return reply({error:CONFLICT},409);
  return reply({ok:true});
 }catch(e){console.error("Delete media buying day",e);return reply({error:"Não foi possível eliminar. Tenta novamente."},503)}
}
