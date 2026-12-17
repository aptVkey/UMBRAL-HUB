import {getAccess} from "@/lib/access-server";
import {loadSiteContent,saveSiteContent} from "@/lib/site-server";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
const NOT_ADMIN="Só um administrador pode alterar o conteúdo do site.";
export async function GET(request:Request){
 const a=await getAccess(request);if(!a.authenticated)return reply({error:"Inicia sessão para continuar."},401);if(!a.isAdmin)return reply({error:NOT_ADMIN},403);
 try{return reply({content:await loadSiteContent()})}catch(e){console.error("Load site content",e);return reply({error:"Não foi possível carregar o conteúdo do site."},503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const a=await getAccess(request);if(!a.authenticated)return reply({error:"Inicia sessão para continuar."},401);if(!a.isAdmin)return reply({error:NOT_ADMIN},403);
 try{
  const raw=await request.text();if(raw.length>400000)return reply({error:"O conteúdo é demasiado grande."},413);
  let body:unknown;try{body=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
  const r=await saveSiteContent(body,a.name||a.email);
  return r.ok?reply({content:r.content}):reply({error:r.error},r.status);
 }catch(e){console.error("Save site content",e);return reply({error:"Não foi possível guardar. Tenta novamente."},503)}
}
