import {database} from "@/db/raw";
import {normalizeGuestbook,publicTexts} from "@/lib/guestbook";
import {findPropertyBySlug,staffPreview,loadRecs} from "@/lib/guestbook-server";
import {resolvePoints,coordsFromMapsUrl,distanceM,addressTask,placeTask,mapsLinkTask,type GeoTask} from "@/lib/geo-server";
import type {Recommendation} from "@/lib/guestbook";
import type {Property} from "@/lib/property";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
const NOT_FOUND="Este livro de informações não está disponível.";
/**
 * Livro de informações público (QR Code no alojamento). Só sai o que é para hóspedes: textos do livro,
 * horários de entrada/saída, contactos e recomendações da localidade (sem fotos nem comodidades: é para quem já reservou).
 * Antes de publicado, só a equipa com acesso ao alojamento o vê (pré-visualização).
 */
export async function GET(request:Request){
 try{
  const slug=(new URL(request.url).searchParams.get("slug")||"").slice(0,200);
  const id=slug?await findPropertyBySlug(slug):null;if(!id)return reply({error:NOT_FOUND},404);
  const row=await database().prepare("SELECT payload,updated_at FROM properties WHERE id=?").bind(id).first<{payload:string,updated_at:string}>();
  if(!row)return reply({error:NOT_FOUND},404);
  const p=JSON.parse(row.payload) as Property,g=normalizeGuestbook(p.guestbook);
  const preview=!g.published;
  if(preview&&!await staffPreview(request,id))return reply({error:NOT_FOUND},404);
  const pol=(k:string)=>(p.policies?.[`${k}_alta`]||p.policies?.[`${k}_baixa`]||"").trim();
  const recs=await loadRecs(p.city||"");
  const recommendations=await withDistances(recs.items,p);
  return reply({preview,property:{
   name:p.name,type:p.type,city:p.city,region:p.region,address:p.address,postal:p.postal,license:p.license,email:p.email,
   phone:g.contactPhone||p.phone,whatsapp:g.whatsapp,checkin:pol("checkin"),checkinEnd:pol("checkinEnd"),checkout:pol("checkout"),
   quietFrom:g.quietFrom,quietTo:g.quietTo,wifiNetwork:g.wifiNetwork,wifiPassword:g.wifiPassword,damageUrl:g.damageUrl,earlyFee:g.earlyFee,lateFee:g.lateFee,texts:publicTexts(g.texts),
   updatedAt:row.updated_at,
  },recommendations});
 }catch(e){console.error("Load guestbook",e);return reply({error:"Não foi possível carregar. Tenta novamente."},503)}
}

/**
 * Distância (em linha reta) do alojamento a cada recomendação. Coordenadas: do link do Google Maps da recomendação
 * (incluindo links curtos maps.app.goo.gl), senão do OpenStreetMap pelo nome, só num raio de ~30 km do alojamento.
 * Ficam em cache; numa visita faz-se no máximo 1 pesquisa nova. Sem coordenadas fiáveis, não se mostra distância.
 */
async function withDistances(items:Recommendation[],p:Property):Promise<(Recommendation&{distanceM:number|null})[]>{
 const none=()=>items.map(r=>({...r,distanceM:null}));
 if(!items.length||!(p.address||p.postal))return none();
 try{
  const place=[p.postal,p.city].filter(Boolean).join(" ");
  const homeTasks=[addressTask([p.address,place,"Portugal"].filter(Boolean).join(", ")),addressTask([place,"Portugal"].filter(Boolean).join(", "))];
  let budget=1;
  const first=await resolvePoints([homeTasks[0]],budget);budget-=first.spent;
  let home=first.points.get(homeTasks[0].key);
  if(home===null){const second=await resolvePoints([homeTasks[1]],budget);budget-=second.spent;home=second.points.get(homeTasks[1].key)}
  if(!home)return none();
  const center=home;
  const tasks=items.map(r=>coordsFromMapsUrl(r.mapsUrl)?null:(r.mapsUrl&&mapsLinkTask(r.mapsUrl))||placeTask(r.name,r.address,center));
  const {points}=await resolvePoints(tasks.filter((t):t is GeoTask=>!!t),Math.max(0,budget));
  return items.map((r,i)=>{const t=tasks[i],pt=coordsFromMapsUrl(r.mapsUrl)||(t?points.get(t.key):null)||null;const d=pt?distanceM(center,pt):null;return {...r,distanceM:d!=null&&d<=30000?Math.round(d):null}});
 }catch(e){console.error("Guestbook distances",e);return none()}
}
