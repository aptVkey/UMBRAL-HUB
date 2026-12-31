import {settingsInput} from "@/lib/audit-input";
import {answer,auditConfig,auditGuard,saveConfig} from "@/lib/audit-server";
import {sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request:Request){
 const g=await auditGuard(request,"view");if("response" in g)return g.response;
 try{return answer({...await auditConfig(),canEdit:g.access.areas.audit==="edit"})}catch(e){console.error("Load audit settings",e);return answer({error:"Não foi possível carregar a configuração."},503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"edit");if("response" in g)return g.response;
 const p=settingsInput.safeParse(await request.json().catch(()=>null));if(!p.success)return answer({error:"Há valores por preencher ou inválidos na configuração."},400);
 try{const r=await saveConfig(g.access,p.data);return r.ok?answer(r):answer({error:r.error},r.status)}catch(e){console.error("Save audit settings",e);return answer({error:"Não foi possível guardar a configuração."},503)}
}
