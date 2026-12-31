import {MAX_PERIOD,nights} from "@/lib/audit";
import {DAY} from "@/lib/audit-input";
import {answer,auditGuard,auditPeriod} from "@/lib/audit-server";
export const dynamic="force-dynamic";
export const maxDuration=60;
/** GET ?from=&to= devolve o período já somado por dia. Sem datas, o mês do último dia importado. */
export async function GET(request:Request){
 const g=await auditGuard(request,"view");if("response" in g)return g.response;
 const q=new URL(request.url).searchParams,from=q.get("from"),to=q.get("to");
 if(from!==null||to!==null){
  if(!DAY.safeParse(from).success||!DAY.safeParse(to).success||from!>to!)return answer({error:"Escolhe um período válido."},400);
  if(nights(from,to)>=MAX_PERIOD)return answer({error:`Escolhe no máximo ${MAX_PERIOD} dias.`},400);
 }
 try{return answer({...await auditPeriod(from&&to?{from,to}:null),canEdit:g.access.areas.audit==="edit"})}catch(e){console.error("Load audit summary",e);return answer({error:"Não foi possível carregar o resumo. Tenta novamente."},503)}
}
