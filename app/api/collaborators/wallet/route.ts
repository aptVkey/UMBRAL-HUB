import {guard} from "@/lib/access-server";
import {reply,sameOrigin} from "@/lib/collab-server";
import {walletFor,decideRedemption,addAdjustment,openRedemptions} from "@/lib/wallet-server";
import {decideSchema,adjustSchema} from "@/lib/wallet";
export const dynamic="force-dynamic";
/** GET ?ownerId= → wallet do afiliado; GET sem ownerId → pedidos de todos os afiliados à espera da equipa. */
export async function GET(request:Request){
 const g=await guard(request,"partnerships","view");if("response" in g)return g.response;
 const ownerId=new URL(request.url).searchParams.get("ownerId");
 try{return reply(ownerId?{wallet:await walletFor(ownerId)}:{open:await openRedemptions()});}
 catch(e){console.error("Load wallet",e);return reply({error:"Não foi possível carregar a wallet. Tenta novamente."},503);}
}
/** Ações da equipa: decidir um pedido de troca ou lançar um ajuste manual. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"partnerships","edit");if("response" in g)return g.response;
 const input=await request.json().catch(()=>null) as {action?:string}|null;const by=g.access.name||g.access.email||"Equipa";
 try{
  if(input?.action==="decide"){const p=decideSchema.safeParse(input);if(!p.success)return reply({error:p.error.issues[0].message},400);
   const r=await decideRedemption(p.data.id,p.data.to,p.data.teamNote,by);return r.ok?reply({ok:true}):reply({error:r.error},r.status);}
  if(input?.action==="adjust"){const p=adjustSchema.safeParse(input);if(!p.success)return reply({error:p.error.issues[0].message},400);
   return await addAdjustment(p.data.ownerId,p.data.amountCents,p.data.reason,by)?reply({ok:true},201):reply({error:"O afiliado já não existe."},404);}
  return reply({error:"Pedido inválido."},400);
 }catch(e){console.error("Wallet action",e);return reply({error:"Não foi possível guardar. Tenta novamente."},503);}
}
