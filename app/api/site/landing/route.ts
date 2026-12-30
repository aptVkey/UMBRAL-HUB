import {getAccess} from "@/lib/access-server";
import {listLandings,saveLanding,deleteLanding} from "@/lib/landing-server";
import {loadSiteProperties} from "@/lib/site-server";
import type {LandingProperty} from "@/lib/landing";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
/** Só administradores, como o resto do conteúdo do site. */
async function admin(request:Request){
 const a=await getAccess(request);
 return !a.authenticated?{res:reply({error:"Inicia sessão para continuar."},401)}:!a.isAdmin?{res:reply({error:"Só um administrador pode alterar o conteúdo do site."},403)}:{who:a.name||a.email};
}
export async function GET(request:Request){
 const a=await admin(request);if(a.res)return a.res;
 try{const [landings,props]=await Promise.all([listLandings(),loadSiteProperties()]);
  const properties:LandingProperty[]=props.map(x=>({id:x.p.id,name:x.p.name,city:x.p.city,region:x.region||"",cover:x.cover}));
  return reply({landings,properties})}
 catch(e){console.error("Load landings",e);return reply({error:"Não foi possível carregar as landing pages."},503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const a=await admin(request);if(a.res)return a.res;
 try{
  const raw=await request.text();if(raw.length>150000)return reply({error:"O conteúdo é demasiado grande."},413);
  let body:unknown;try{body=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
  const r=await saveLanding(body,a.who);return r.ok?reply({landing:r.landing}):reply({error:r.error,path:r.path},r.status);
 }catch(e){console.error("Save landing",e);return reply({error:"Não foi possível guardar. Tenta novamente."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const a=await admin(request);if(a.res)return a.res;
 try{const q=new URL(request.url).searchParams,id=q.get("id")||"",version=Number(q.get("version"));
  if(!/^[0-9a-f-]{36}$/.test(id)||!Number.isInteger(version))return reply({error:"Pedido inválido."},400);
  return await deleteLanding(id,version)?reply({ok:true}):reply({error:"Esta página foi alterada ou eliminada noutra janela. Recarrega a lista."},409)}
 catch(e){console.error("Delete landing",e);return reply({error:"Não foi possível eliminar. Tenta novamente."},503)}
}
