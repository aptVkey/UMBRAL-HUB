import {guard} from "@/lib/access-server";
import {mediaDaySchema} from "@/lib/ecommerce";
import {importDays} from "@/lib/ecommerce-server";
import {z} from "zod";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const sameOrigin=(r:Request)=>!r.headers.get("origin")||r.headers.get("origin")===new URL(r.url).origin;
const bodySchema=z.object({rows:z.array(mediaDaySchema).min(1,"O ficheiro não tem linhas válidas.").max(1500,"Importa no máximo 1500 dias de cada vez.")});
/** Importa dias de um CSV: cria os novos e substitui os que já existiam. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"ecommerce","edit");if("response" in g)return g.response;
 try{
  const raw=await request.text();if(raw.length>1_500_000)return reply({error:"O ficheiro é demasiado grande."},413);
  let input;try{input=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
  const p=bodySchema.safeParse(input);if(!p.success)return reply({error:p.error.issues[0].message},400);
  const days=new Set(p.data.rows.map(r=>r.day));if(days.size!==p.data.rows.length)return reply({error:"Há datas repetidas no ficheiro."},400);
  await importDays(p.data.rows,g.access.name||g.access.email);
  return reply({imported:p.data.rows.length});
 }catch(e){console.error("Import media buying",e);return reply({error:"Não foi possível importar. Nenhum dia foi alterado."},503)}
}
