import {guard} from "@/lib/access-server";
import {cvFile} from "@/lib/careers-server";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** GET ?id= devolve o CV de uma candidatura (para ver no hub); &download=1 descarrega-o. */
export async function GET(request:Request){
 const g=await guard(request,"hr","view");if("response" in g)return g.response;
 const q=new URL(request.url).searchParams;
 try{const r=await cvFile((q.get("id")||"").slice(0,80));if(!r.ok)return reply({error:r.error},r.status);
  const ext=r.name.split(".").pop()?.replace(/[^a-z0-9]/gi,"")||"pdf";
  return new Response(r.body,{headers:{...(r.size?{"Content-Length":String(r.size)}:{}),"Content-Type":r.type,
   "Content-Disposition":`${q.get("download")==="1"?"attachment":"inline"}; filename="cv.${ext}"; filename*=UTF-8''${encodeURIComponent(r.name)}`,
   "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}})}
 catch(e){console.error("Load CV",e);return reply({error:"Não foi possível obter o CV."},503)}
}
