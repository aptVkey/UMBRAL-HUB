import {AuditFileError} from "@/lib/audit-parse";
import {answer,auditGuard,importFile} from "@/lib/audit-server";
import {boundedForm} from "@/lib/corporate-server";
import {sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
export const maxDuration=60;
/** Lê um ficheiro do PMS ou o relatório de pagamentos da Booking. O ficheiro em si não é guardado. */
export async function POST(request:Request){
 if(!sameOrigin(request))return answer({error:"Pedido não autorizado."},403);
 const g=await auditGuard(request,"edit");if("response" in g)return g.response;
 let form:FormData;try{form=await boundedForm(request)}catch(e){return answer({error:e instanceof Error&&e.message==="BODY_TOO_LARGE"?"O ficheiro é demasiado grande.":"Não foi possível ler o ficheiro."},400)}
 const file=form.get("file");if(!(file instanceof File)||!file.size)return answer({error:"Escolhe um ficheiro."},400);
 try{const r=await importFile(g.access,file);return r.ok?answer(r,201):answer({error:r.error},r.status)}
 catch(e){if(e instanceof AuditFileError)return answer({error:e.message},422);console.error("Import audit file",e);return answer({error:"Não foi possível importar o ficheiro. Tenta novamente."},503)}
}
