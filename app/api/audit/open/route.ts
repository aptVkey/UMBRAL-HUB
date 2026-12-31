import {answer,auditGuard,auditOpen} from "@/lib/audit-server";
export const dynamic="force-dynamic";
/** O que continua em aberto em todos os dias, e a lista de dias. */
export async function GET(request:Request){
 const g=await auditGuard(request,"view");if("response" in g)return g.response;
 try{return answer({...await auditOpen(),canEdit:g.access.areas.audit==="edit"})}catch(e){console.error("Load audit open",e);return answer({error:"Não foi possível carregar a Auditoria. Tenta novamente."},503)}
}
