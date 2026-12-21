import {guard} from "@/lib/access-server";
import {boundedForm} from "@/lib/corporate-server";
import {addPhoto,deletePhoto,photoFile} from "@/lib/ops-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** GET ?id=&small=1 devolve a fotografia; POST (multipart: taskId, stage, file, thumb) junta uma; DELETE ?id= apaga-a. */
export async function GET(request:Request){
 const g=await guard(request,"operations","view");if("response" in g)return g.response;
 const q=new URL(request.url).searchParams;
 try{const r=await photoFile(g.access,(q.get("id")||"").slice(0,80),q.get("small")==="1");if(!r.ok)return reply({error:r.error},r.status);
  return new Response(r.body,{headers:{...(r.size?{"Content-Length":String(r.size)}:{}),"Content-Type":r.type,"Cache-Control":"private, max-age=31536000, immutable","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}})}
 catch(e){console.error("Load task photo",e);return reply({error:"Não foi possível obter a fotografia."},503)}
}
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"operations","edit");if("response" in g)return g.response;
 let form:FormData;try{form=await boundedForm(request)}catch(e){return reply({error:e instanceof Error&&e.message==="BODY_TOO_LARGE"?"A fotografia é demasiado grande.":"Não foi possível ler a fotografia."},400)}
 const file=form.get("file"),thumb=form.get("thumb"),stage=String(form.get("stage")||"other"),taskId=String(form.get("taskId")||"").slice(0,80);
 if(!(file instanceof File))return reply({error:"Escolhe uma fotografia."},400);
 if(!["before","after","other"].includes(stage)||!taskId)return reply({error:"Pedido inválido."},400);
 try{const r=await addPhoto(g.access,taskId,stage as "before"|"after"|"other",file,thumb instanceof File?thumb:null);return r.ok?reply({photo:r.photo},201):reply({error:r.error},r.status)}
 catch(e){console.error("Upload task photo",e);return reply({error:"Não foi possível guardar a fotografia. Tenta novamente."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"operations","edit");if("response" in g)return g.response;
 try{const r=await deletePhoto(g.access,(new URL(request.url).searchParams.get("id")||"").slice(0,80));return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Delete task photo",e);return reply({error:"Não foi possível apagar a fotografia."},503)}
}
