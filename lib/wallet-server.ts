/**
 * Wallet dos afiliados no servidor. O saldo nunca é guardado como um número editável: é sempre calculado a partir
 * dos movimentos (créditos dos resultados, ajustes da equipa e pedidos de troca), para ficar auditável.
 */
import {database} from "@/db/raw";
import {newId} from "@/lib/property";
import {HOLDS_BALANCE,MAX_PENDING,TRANSITIONS,lisbonToday,type Adjustment,type CreditLine,type Redemption,type RedemptionStatus,type Reward,type Wallet} from "./wallet";

/** Crédito de um resultado em cêntimos (o mesmo cálculo de `creditCents`). */
const CREDIT_SQL="CASE WHEN r.discount_pct>0 AND r.discount_pct<100 THEN round(r.revenue_cents*r.discount_pct/(100-r.discount_pct)) ELSE 0 END";
const HOLDS=HOLDS_BALANCE.map(s=>`'${s}'`).join(",");
/** Saldo disponível de um afiliado (?1 = id, ?2 = hoje). */
const AVAILABLE_SQL=`(
 (SELECT coalesce(sum(${CREDIT_SQL}),0) FROM collaborator_results r WHERE r.owner_id=?1 AND coalesce(r.checkin,r.date)<=?2)
 +(SELECT coalesce(sum(a.amount_cents),0) FROM wallet_adjustments a WHERE a.owner_id=?1)
 -(SELECT coalesce(sum(w.cost_cents),0) FROM wallet_redemptions w WHERE w.owner_id=?1 AND w.status IN (${HOLDS})))`;

type RewardRow={id:string;name:string;category:string;cost_cents:number|string;description:string;active:boolean};
const toReward=(r:RewardRow):Reward=>({id:r.id,name:r.name,category:r.category as Reward["category"],costCents:Number(r.cost_cents),description:r.description,active:!!r.active});
type RedemptionRow={id:string;owner_id:string;owner_name?:string;reward_id:string|null;reward_name:string;category:string;cost_cents:number|string;status:string;affiliate_note:string;team_note:string;created_at:string;decided_at:string|null;decided_by:string|null};
const toRedemption=(r:RedemptionRow):Redemption=>({id:r.id,ownerId:r.owner_id,...(r.owner_name!==undefined?{ownerName:r.owner_name}:{}),rewardId:r.reward_id,rewardName:r.reward_name,category:r.category,costCents:Number(r.cost_cents),status:r.status as RedemptionStatus,affiliateNote:r.affiliate_note,teamNote:r.team_note,createdAt:r.created_at,decidedAt:r.decided_at,decidedBy:r.decided_by});
const REDEMPTION_COLS="w.id,w.owner_id,w.reward_id,w.reward_name,w.category,w.cost_cents,w.status,w.affiliate_note,w.team_note,w.created_at,w.decided_at,w.decided_by";

export async function walletFor(ownerId:string,today=lisbonToday()):Promise<Wallet>{
 const db=database();
 const [c,w,a]=await db.batch([
  db.prepare(`SELECT r.id,r.date,coalesce(r.checkin,r.date) AS checkin,r.bookings,r.revenue_cents,r.discount_pct,${CREDIT_SQL} AS credit FROM collaborator_results r WHERE r.owner_id=? ORDER BY coalesce(r.checkin,r.date) DESC,r.created_at DESC`).bind(ownerId),
  db.prepare(`SELECT ${REDEMPTION_COLS} FROM wallet_redemptions w WHERE w.owner_id=? ORDER BY w.created_at DESC`).bind(ownerId),
  db.prepare("SELECT id,amount_cents,reason,created_at,created_by FROM wallet_adjustments WHERE owner_id=? ORDER BY created_at DESC").bind(ownerId),
 ]);
 const credits:CreditLine[]=(c.results as any[]).map(r=>({resultId:r.id,date:r.date,checkin:r.checkin,bookings:Number(r.bookings),revenueCents:Number(r.revenue_cents),discountPct:r.discount_pct===null?null:Number(r.discount_pct),creditCents:Number(r.credit),available:r.checkin<=today}));
 const redemptions=(w.results as RedemptionRow[]).map(toRedemption);
 const adjustments:Adjustment[]=(a.results as any[]).map(r=>({id:r.id,amountCents:Number(r.amount_cents),reason:r.reason,createdAt:r.created_at,createdBy:r.created_by}));
 const sum=(xs:number[])=>xs.reduce((s,x)=>s+x,0);
 const ready=sum(credits.filter(x=>x.available).map(x=>x.creditCents)),waiting=credits.filter(x=>!x.available&&x.creditCents>0);
 const adj=sum(adjustments.map(x=>x.amountCents));
 const reserved=sum(redemptions.filter(r=>r.status==="pendente").map(r=>r.costCents)),spent=sum(redemptions.filter(r=>r.status==="aprovado"||r.status==="entregue").map(r=>r.costCents));
 return {balance:{availableCents:ready+adj-reserved-spent,pendingCents:sum(waiting.map(x=>x.creditCents)),nextCheckin:waiting.length?waiting.map(x=>x.checkin).sort()[0]:null,reservedCents:reserved,spentCents:spent,earnedCents:ready+sum(waiting.map(x=>x.creditCents))+adj,adjustmentsCents:adj},credits,redemptions,adjustments};
}

export async function listRewards(activeOnly:boolean){
 const {results}=await database().prepare(`SELECT id,name,category,cost_cents,description,active FROM wallet_rewards${activeOnly?" WHERE active":""} ORDER BY active DESC,cost_cents,lower(name)`).all<RewardRow>();
 return results.map(toReward);
}
export async function saveReward(r:Reward){
 const now=new Date().toISOString();
 await database().prepare(`INSERT INTO wallet_rewards (id,name,category,cost_cents,description,active,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?7)
  ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name,category=EXCLUDED.category,cost_cents=EXCLUDED.cost_cents,description=EXCLUDED.description,active=EXCLUDED.active,updated_at=EXCLUDED.updated_at`)
  .bind(r.id,r.name,r.category,r.costCents,r.description,r.active,now).run();
}
/** Os pedidos guardam o nome e o custo do prémio, por isso eliminar um prémio não altera o histórico. */
export const deleteReward=(id:string)=>database().prepare("DELETE FROM wallet_rewards WHERE id=?").bind(id).run();

/** Pedidos de todos os afiliados que precisam de ação da equipa (pendentes e aprovados por entregar). */
export async function openRedemptions(){
 const {results}=await database().prepare(`SELECT ${REDEMPTION_COLS},c.name AS owner_name FROM wallet_redemptions w JOIN collaborators c ON c.id=w.owner_id WHERE w.status IN ('pendente','aprovado') ORDER BY w.status DESC,w.created_at`).all<RedemptionRow>();
 return results.map(toRedemption);
}

export type RedeemResult={ok:true,redemption:Redemption}|{ok:false,status:number,error:string};
/**
 * Pedido de troca feito pelo afiliado. Numa só transação: bloqueia a wallet deste afiliado (evita dois pedidos
 * em simultâneo a gastar o mesmo saldo) e só insere o pedido se o prémio estiver ativo, houver saldo e não houver
 * demasiados pedidos pendentes.
 */
export async function requestRedemption(ownerId:string,rewardId:string,note:string,today=lisbonToday()):Promise<RedeemResult>{
 const db=database(),id=newId(),now=new Date().toISOString();
 const [,ins]=await db.batch([
  db.prepare("SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext('wallet:'||?))) l").bind(ownerId),
  db.prepare(`INSERT INTO wallet_redemptions (id,owner_id,reward_id,reward_name,category,cost_cents,status,affiliate_note,created_at)
   SELECT ?3,?1,x.id,x.name,x.category,x.cost_cents,'pendente',?4,?5 FROM wallet_rewards x
   WHERE x.id=?6 AND x.active AND x.cost_cents<=${AVAILABLE_SQL}
    AND (SELECT count(*) FROM wallet_redemptions p WHERE p.owner_id=?1 AND p.status='pendente')<${MAX_PENDING}`).bind(ownerId,today,id,note,now,rewardId),
 ]);
 if(ins.meta.changes)return {ok:true,redemption:{id,ownerId,rewardId,rewardName:"",category:"",costCents:0,status:"pendente",affiliateNote:note,teamNote:"",createdAt:now,decidedAt:null,decidedBy:null}};
 // Não foi inserido: descobre porquê para dar uma mensagem útil.
 const [reward,pending,avail]=await db.batch([
  db.prepare("SELECT active,cost_cents FROM wallet_rewards WHERE id=?").bind(rewardId),
  db.prepare("SELECT count(*) AS n FROM wallet_redemptions WHERE owner_id=? AND status='pendente'").bind(ownerId),
  db.prepare(`SELECT ${AVAILABLE_SQL} AS v`).bind(ownerId,today),
 ]);
 const rw=reward.results[0] as {active:boolean,cost_cents:number|string}|undefined;
 if(!rw||!rw.active)return {ok:false,status:404,error:"Este prémio já não está disponível."};
 if(Number((pending.results[0] as any)?.n)>=MAX_PENDING)return {ok:false,status:409,error:`Tens ${MAX_PENDING} pedidos à espera de aprovação. Aguarda a resposta da equipa antes de fazer outro.`};
 return {ok:false,status:409,error:`O teu saldo disponível (${(Number((avail.results[0] as any)?.v)/100).toLocaleString("pt-PT",{style:"currency",currency:"EUR"})}) não chega para este prémio.`};
}

/** A equipa aprova, recusa, marca como entregue ou cancela um pedido (só nas transições permitidas). */
export async function decideRedemption(id:string,to:RedemptionStatus,teamNote:string,by:string):Promise<{ok:true}|{ok:false,status:number,error:string}>{
 const from=(Object.keys(TRANSITIONS) as RedemptionStatus[]).filter(s=>TRANSITIONS[s].includes(to));
 const r=await database().prepare(`UPDATE wallet_redemptions SET status=?1,team_note=CASE WHEN ?2='' THEN team_note ELSE ?2 END,decided_at=?3,decided_by=?4 WHERE id=?5 AND status IN (${from.map(s=>`'${s}'`).join(",")})`)
  .bind(to,teamNote,new Date().toISOString(),by,id).run();
 if(!r.meta.changes)return {ok:false,status:409,error:"Este pedido já foi tratado noutra janela. Recarrega a wallet."};
 return {ok:true};
}

export async function addAdjustment(ownerId:string,amountCents:number,reason:string,by:string){
 const db=database();
 if(!await db.prepare("SELECT 1 FROM collaborators WHERE id=? AND kind='affiliate'").bind(ownerId).first())return false;
 await db.prepare("INSERT INTO wallet_adjustments (id,owner_id,amount_cents,reason,created_at,created_by) VALUES (?,?,?,?,?,?)").bind(newId(),ownerId,amountCents,reason,new Date().toISOString(),by).run();
 return true;
}
