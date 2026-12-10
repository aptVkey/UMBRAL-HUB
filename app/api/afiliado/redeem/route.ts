import {database} from "@/db/raw";
import {reply,sameOrigin} from "@/lib/collab-server";
import {requestRedemption} from "@/lib/wallet-server";
import {redeemSchema} from "@/lib/wallet";
export const dynamic="force-dynamic";
/**
 * Rota pública: o afiliado pede para trocar saldo por um prémio. O token do link identifica o afiliado;
 * o pedido fica pendente até a equipa o aprovar e o valor fica reservado no saldo.
 */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const raw=await request.text().catch(()=>"");if(raw.length>4000)return reply({error:"Pedido demasiado grande."},413);
 let input;try{input=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
 const p=redeemSchema.safeParse(input);if(!p.success)return reply({error:p.error.issues[0].message},400);
 try{
  const row=await database().prepare("SELECT id,payload FROM collaborators WHERE share_token=? AND kind='affiliate'").bind(p.data.token).first<{id:string,payload:string}>();
  if(!row)return reply({error:"Este link não existe ou foi substituído. Pede um novo link à Umbral."},404);
  if((JSON.parse(row.payload) as {status?:string}).status==="Rascunho")return reply({error:"A tua conta de afiliado ainda não está ativa."},403);
  const r=await requestRedemption(row.id,p.data.rewardId,p.data.note);
  return r.ok?reply({ok:true},201):reply({error:r.error},r.status);
 }catch(e){console.error("Redeem",e);return reply({error:"Não foi possível enviar o pedido. Tenta novamente."},503);}
}
