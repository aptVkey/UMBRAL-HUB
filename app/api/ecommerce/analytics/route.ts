import {guard} from "@/lib/access-server";
import {DAY_RE,daysBetween,addDays} from "@/lib/ecommerce";
import {listGaDays,gaState,syncAnalytics,fetchGaFunnel} from "@/lib/analytics-server";
import {connection,hasAnalyticsScope,GoogleError,googleConfigured} from "@/lib/google-server";
export const dynamic="force-dynamic";
export const maxDuration=300;
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
const validRange=(from:string,to:string)=>DAY_RE.test(from)&&DAY_RE.test(to)&&from<=to&&daysBetween(from,to)<=36600;

/** Dias do GA4 no período e estado da ligação (sem segredos). */
export async function GET(request:Request){
 const g=await guard(request,"ecommerce","view");if("response" in g)return g.response;
 try{
  const sp=new URL(request.url).searchParams,from=sp.get("from")||"",to=sp.get("to")||"";
  if(!validRange(from,to))return reply({error:"Período inválido."},400);
  const [days,state,conn]=await Promise.all([listGaDays(from,to),gaState(),googleConfigured()?connection():null]);
  let authorized=false,authError="";if(conn){try{authorized=await hasAnalyticsScope()}catch(e){authError=e instanceof GoogleError?e.message:"Não foi possível validar a ligação Google."}}
  // Pessoas únicas do período, pedidas ao GA4 na hora (se falhar, a página soma os dias guardados).
  let funnel=null,funnelError="";
  if(authorized&&days.length){try{funnel=await fetchGaFunnel(from,to)}catch(e){funnelError=e instanceof GoogleError?e.message:"Não foi possível obter as pessoas únicas do período."}}
  return reply({days,funnel,funnelError,state:{...state,connected:!!conn,authorized,authError},canSync:g.access.areas.ecommerce==="edit"});
 }catch(e){console.error("Load analytics",e);return reply({error:"Não foi possível carregar o tráfego do Google Analytics."},503)}
}

/** Vai buscar ao GA4 o período pedido (no máximo até hoje) e grava-o. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"ecommerce","edit");if("response" in g)return g.response;
 let body:{from?:string,to?:string};try{body=JSON.parse(await request.text())}catch{return reply({error:"Dados inválidos."},400)}
 const today=new Date().toISOString().slice(0,10),from=body.from||addDays(today,-7),to=body.to&&body.to<today?body.to:today;
 if(!validRange(from,to))return reply({error:"Período inválido."},400);
 try{return reply(await syncAnalytics(from,to))}
 catch(e){console.error("Analytics sync",e);return reply({error:e instanceof GoogleError?e.message:"Não foi possível sincronizar com o Google Analytics."},e instanceof GoogleError?e.status:503)}
}
