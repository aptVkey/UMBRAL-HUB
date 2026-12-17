import {getAccess} from "@/lib/access-server";
import {bucket,boundedForm,fileType} from "@/lib/corporate-server";
import {newId} from "@/lib/property";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
const EXT:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
/** Imagens do conteúdo geral do site (capa, regiões), guardadas em site/… — públicas por natureza. */
export async function GET(request:Request){
 try{
  const key=new URL(request.url).searchParams.get("k")||"";
  if(!/^site\/[\w-]+\.(jpg|png|webp)$/.test(key))return reply({error:"Imagem inválida."},400);
  const object=await bucket().get(key);if(!object)return reply({error:"A imagem não existe."},404);
  const ext=key.split(".").pop()!,type=ext==="jpg"?"image/jpeg":`image/${ext}`;
  return new Response(object.body,{headers:{"Content-Type":type,"Content-Length":String(object.size),"Cache-Control":"public, max-age=31536000, immutable","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
 }catch(e){console.error("Site media",e);return reply({error:"Não foi possível obter a imagem."},503)}
}
/** Carregar uma imagem (só administradores, como o resto do conteúdo geral do site). */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const a=await getAccess(request);if(!a.isAdmin)return reply({error:"Só um administrador pode alterar o conteúdo do site."},403);
 try{
  const form=await boundedForm(request),file=form.get("file");
  if(!(file instanceof File))return reply({error:"Escolhe uma imagem."},400);
  if(file.size>10*1024*1024)return reply({error:"A imagem pode ter no máximo 10 MB."},413);
  const type=await fileType(file);if(!type||!EXT[type])return reply({error:"Usa uma imagem JPG, PNG ou WebP."},400);
  const key=`site/${newId()}.${EXT[type]}`;
  await bucket().put(key,await file.arrayBuffer(),{httpMetadata:{contentType:type}});
  return reply({key});
 }catch(e){
  if(e instanceof Error&&e.message==="BODY_TOO_LARGE")return reply({error:"A imagem pode ter no máximo 10 MB."},413);
  console.error("Upload site media",e);return reply({error:"Não foi possível carregar a imagem. Tenta novamente."},503);
 }
}
