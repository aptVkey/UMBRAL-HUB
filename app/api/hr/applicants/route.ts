import {guard} from "@/lib/access-server";
import {applicantUpdateSchema,applySchema} from "@/lib/careers";
import {createApplicant,deleteApplicant,listApplicants,updateApplicant} from "@/lib/careers-server";
import {boundedForm} from "@/lib/corporate-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/**
 * Candidatos (RH). GET ?opening=all|spontaneous|<id>; POST (multipart) acrescenta um à mão;
 * PATCH muda etapa, classificação ou vaga; DELETE ?id= apaga a candidatura e o CV.
 */
export async function GET(request:Request){
 const g=await guard(request,"hr","view");if("response" in g)return g.response;
 try{return reply({applicants:await listApplicants(new URL(request.url).searchParams.get("opening")||"all"),canEdit:g.access.areas.hr==="edit"})}
 catch(e){console.error("List applicants",e);return reply({error:"Não foi possível carregar os candidatos."},503)}
}
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"hr","edit");if("response" in g)return g.response;
 let form:FormData;try{form=await boundedForm(request)}catch(e){return reply({error:e instanceof Error&&e.message==="BODY_TOO_LARGE"?"O CV é demasiado grande.":"Não foi possível ler o formulário."},400)}
 const p=applySchema.safeParse({name:form.get("name"),email:form.get("email"),phone:form.get("phone"),message:form.get("message")||"",openingId:form.get("openingId")||"",lang:"pt"});
 if(!p.success)return reply({error:"Preenche o nome, um email válido e o telemóvel.",fields:[...new Set(p.error.issues.map(i=>String(i.path[0])))]},400);
 const file=form.get("cv");
 try{const r=await createApplicant(p.data,file instanceof File&&file.size?file:null,{source:"hub",by:{email:g.access.email,name:g.access.name}});return r.ok?reply({id:r.id},201):reply({error:r.error},r.status)}
 catch(e){console.error("Create applicant",e);return reply({error:"Não foi possível guardar o candidato. Tenta novamente."},503)}
}
export async function PATCH(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"hr","edit");if("response" in g)return g.response;
 let raw:unknown;try{raw=await request.json()}catch{return reply({error:"Dados inválidos."},400)}
 const p=applicantUpdateSchema.safeParse(raw);if(!p.success)return reply({error:"Dados inválidos."},400);
 try{const r=await updateApplicant(g.access,p.data);return r.ok?reply({version:r.version}):reply({error:r.error},r.status)}
 catch(e){console.error("Update applicant",e);return reply({error:"Não foi possível guardar. Tenta novamente."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"hr","edit");if("response" in g)return g.response;
 try{await deleteApplicant((new URL(request.url).searchParams.get("id")||"").slice(0,80));return reply({ok:true})}
 catch(e){console.error("Delete applicant",e);return reply({error:"Não foi possível apagar a candidatura."},503)}
}
