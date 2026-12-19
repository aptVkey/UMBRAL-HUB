import {database} from "@/db/raw";
import {guard,propertyAllowed} from "@/lib/access-server";
import type {OccupancyProperty} from "@/lib/occupancy";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
/** Alojamentos e quartos do mapa, lidos das fichas a cada pedido: um alojamento ou quarto novo aparece sem mais nenhum passo. Só segue o necessário (sem códigos de keysafe, tarifas, etc.). */
export async function GET(request:Request){
 const g=await guard(request,"reservations","view");if("response" in g)return g.response;
 try{
  const {results}=await database().prepare("SELECT id,name,payload::jsonb->>'city' AS city,payload::jsonb->'units' AS units FROM properties WHERE COALESCE(payload::jsonb->>'status','')<>'Inativo' ORDER BY lower(name)").all<{id:string,name:string,city:string|null,units:{id:string,number:string,categoryName?:string}[]|null}>();
  const properties:OccupancyProperty[]=results.filter(p=>propertyAllowed(g.access,p.id)).map(p=>({id:p.id,name:p.name,city:p.city||"",units:(p.units||[]).map(u=>({id:u.id,number:u.number,category:u.categoryName||""}))}));
  return reply({properties});
 }catch(e){console.error("Load occupancy rooms",e);return reply({error:"Não foi possível carregar os quartos. Tenta novamente."},503)}
}
