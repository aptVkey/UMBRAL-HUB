import {getAccess} from "@/lib/access-server";
import {database} from "@/db/raw";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
const NOT_ADMIN="Só um administrador pode ver as mensagens do site.";
export type SiteMessage={id:string,created_at:string,lang:string,name:string,email:string,phone:string,subject:string,region:string,message:string,email_status:string,read_at:string};
/** Mensagens do formulário de Contactos do website (as 100 mais recentes). */
export async function GET(request:Request){
 const a=await getAccess(request);if(!a.authenticated)return reply({error:"Inicia sessão para continuar."},401);if(!a.isAdmin)return reply({error:NOT_ADMIN},403);
 try{const {results}=await database().prepare("SELECT id,created_at,lang,name,email,phone,subject,region,message,email_status,read_at FROM site_messages ORDER BY created_at DESC LIMIT 100").all<SiteMessage>();return reply({messages:results})}
 catch(e){console.error("Site messages",e);return reply({error:"Não foi possível carregar as mensagens."},503)}
}
/** Marca uma mensagem como lida (ou por ler). */
export async function PATCH(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const a=await getAccess(request);if(!a.authenticated)return reply({error:"Inicia sessão para continuar."},401);if(!a.isAdmin)return reply({error:NOT_ADMIN},403);
 let b:{id?:unknown,read?:unknown};try{b=JSON.parse(await request.text())}catch{return reply({error:"Dados inválidos."},400)}
 if(typeof b.id!=="string"||b.id.length>64)return reply({error:"Dados inválidos."},400);
 try{await database().prepare("UPDATE site_messages SET read_at=? WHERE id=?").bind(b.read===false?"":new Date().toISOString(),b.id).run();return reply({ok:true})}
 catch(e){console.error("Site messages",e);return reply({error:"Não foi possível atualizar."},503)}
}
