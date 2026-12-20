import {database} from "@/db/raw";
import type {Access} from "./access-server";
import {addDays,nightsBetween,STATUSES,type Status} from "./reservation";
import {listRooms} from "./reservation-server";
import {bucketOf,yearBefore,type Point,type Report,type ReportRow,type Totals} from "./report";

const LIVE="rr.status NOT IN ('no_show','cancelled')";
/** ?1 primeiro dia, ?2 dia a seguir ao último, ?3 alojamentos (JSON; vazio para todos). */
const IN_SCOPE="(?3='' OR rr.property_id IN (SELECT jsonb_array_elements_text(NULLIF(?3,'')::jsonb)))";
/** `night`: noites de cada quarto dentro do período e o valor de cada uma. `res`: uma linha por reserva. */
const BASE=`WITH room AS MATERIALIZED (SELECT rr.reservation_id,rr.property_id,rr.status,rr.arrival,rr.departure,${LIVE} AS live FROM reservation_rooms rr WHERE rr.arrival<?2::date AND rr.departure>?1::date AND ${IN_SCOPE}),
 whole AS (SELECT rr.reservation_id,SUM(rr.departure-rr.arrival) AS nights,range_agg(daterange(rr.arrival,rr.departure)) AS days FROM reservation_rooms rr WHERE ${LIVE} AND rr.reservation_id IN (SELECT reservation_id FROM room WHERE live) GROUP BY 1),
 night AS MATERIALIZED (SELECT x.reservation_id,x.property_id,x.status,x.arrival,x.departure,LEAST(x.departure,?2::date)-GREATEST(x.arrival,?1::date) AS n,r.total_cents IS NOT NULL AS priced,COALESCE(r.total_cents,0)::float8/w.nights AS rate FROM room x JOIN whole w USING(reservation_id) JOIN reservations r ON r.id=x.reservation_id WHERE x.live),
 res AS MATERIALIZED (SELECT r.id,r.guest_id,r.channel,r.adults+r.children AS people,r.total_cents,COALESCE(NULLIF(g.country,''),g.nationality) AS country,(SELECT SUM(upper(d)-lower(d)) FROM unnest(w.days) d) AS stay,t.n,t.priced,t.cents FROM (SELECT reservation_id,SUM(n) AS n,COALESCE(SUM(n) FILTER(WHERE priced),0) AS priced,SUM(n*rate) AS cents FROM night GROUP BY 1) t JOIN whole w USING(reservation_id) JOIN reservations r ON r.id=t.reservation_id JOIN guests g ON g.id=r.guest_id)`;
const ROW="COUNT(*)::int AS reservations,SUM(people)::int AS people,SUM(n)::int AS nights,SUM(cents)::float8 AS \"revenueCents\",SUM(priced)::int AS \"pricedNights\"";
const rows=(sql:string)=>`(SELECT COALESCE(jsonb_agg(to_jsonb(q)),'[]'::jsonb) FROM (${sql}) q)`;
const TOTALS=`(SELECT to_jsonb(q) FROM (SELECT COALESCE(SUM(cents),0)::float8 AS "revenueCents",(SELECT COALESCE(SUM(n*rate),0)::float8 FROM night WHERE status='pending') AS "pendingCents",COALESCE(SUM(n),0)::int AS nights,COALESCE(SUM(priced),0)::int AS "pricedNights",COUNT(*)::int AS reservations,(COUNT(*) FILTER(WHERE total_cents IS NULL))::int AS unpriced,COALESCE(SUM(people),0)::int AS people,COALESCE(AVG(stay),0)::float8 AS stay,COALESCE(AVG(total_cents),0)::float8 AS "valueCents",
 (SELECT COUNT(*)::int FROM (SELECT o.guest_id FROM reservations o JOIN reservation_rooms rr ON rr.reservation_id=o.id WHERE o.guest_id IN (SELECT guest_id FROM res) AND ${LIVE} AND rr.arrival<?2::date GROUP BY 1 HAVING COUNT(DISTINCT o.id)>1) z) AS returning FROM res) q)`;
/** Por dia ou por mês, com o primeiro e o último mês cortados pelo período. O FILTER é preciso porque LEAST e GREATEST ignoram vazios: sem ele, um dia sem reservas contava noites. */
const series=(by:"day"|"month")=>rows(`SELECT b.s::text AS day,(b.e-b.s)::int AS days,COALESCE(SUM((LEAST(x.departure,b.e)-GREATEST(x.arrival,b.s))*x.rate),0)::float8 AS cents,COALESCE(SUM(LEAST(x.departure,b.e)-GREATEST(x.arrival,b.s)) FILTER(WHERE x.n IS NOT NULL),0)::int AS nights FROM (SELECT GREATEST(d::date,?1::date) AS s,LEAST((d+interval '1 ${by}')::date,?2::date) AS e FROM generate_series(date_trunc('${by}',?1::date::timestamp),?2::date::timestamp-interval '1 day',interval '1 ${by}') d) b LEFT JOIN night x ON x.arrival<b.e AND x.departure>b.s GROUP BY b.s,b.e ORDER BY b.s`);
/** Uma reserva com várias paragens conta uma vez, pelo estado que mais pede atenção. */
const STATUS_ORDER:Status[]=["checked_in","pending","confirmed","checked_out","no_show","cancelled"];
const DETAIL=`,'statuses',${rows(`SELECT status,COUNT(*)::int AS reservations FROM (SELECT DISTINCT ON(reservation_id) reservation_id,status FROM room ORDER BY reservation_id,array_position(ARRAY[${STATUS_ORDER.map(s=>`'${s}'`).join(",")}],status)) z GROUP BY 1`)},'channels',${rows(`SELECT channel,${ROW} FROM res GROUP BY 1 ORDER BY reservations DESC,channel`)},'countries',${rows(`SELECT country,${ROW} FROM res GROUP BY 1 ORDER BY people DESC,country`)},'properties',${rows(`SELECT t.property_id AS id,p.name,COUNT(*)::int AS reservations,SUM(r.people)::int AS people,SUM(t.n)::int AS nights,SUM(t.cents)::float8 AS "revenueCents",SUM(t.priced)::int AS "pricedNights" FROM (SELECT reservation_id,property_id,SUM(n) AS n,COALESCE(SUM(n) FILTER(WHERE priced),0) AS priced,SUM(n*rate) AS cents FROM night GROUP BY 1,2) t JOIN res r ON r.id=t.reservation_id JOIN properties p ON p.id=t.property_id GROUP BY 1,2 ORDER BY "revenueCents" DESC,nights DESC,p.name`)}`;
type Raw={totals:Omit<Totals,"available">,series:{day:string,days:number,cents:number,nights:number}[],statuses:Report["statuses"],channels:(ReportRow&{channel:string})[],countries:(ReportRow&{country:string})[],properties:(ReportRow&{id:string,name:string})[]};

/** Só entram os alojamentos a que a pessoa tem acesso. Sem datas, vai da primeira à última noite reservada. */
export async function reservationReport(access:Access,q:{from:string,to:string,propertyId:string}):Promise<Report|null>{
 const db=database(),all=await listRooms(access),homes=q.propertyId?all.filter(p=>p.id===q.propertyId):all,units=homes.reduce((n,p)=>n+p.units.length,0);
 // Com acesso total e sem filtro entram também os alojamentos inativos, para o histórico ficar completo.
 const ids=q.propertyId?access.propertyIds===null||access.propertyIds.includes(q.propertyId)?[q.propertyId]:[]:access.propertyIds,scope=ids?JSON.stringify(ids):"";
 let {from,to}=q;
 if(!from){const r=await db.prepare(`SELECT MIN(rr.arrival)::text AS a,(MAX(rr.departure)-1)::text AS b FROM reservation_rooms rr WHERE ${LIVE} AND (?1='' OR rr.property_id IN (SELECT jsonb_array_elements_text(NULLIF(?1,'')::jsonb)))`).bind(scope).first<{a:string|null,b:string|null}>();if(!r?.a||!r.b)return null;from=r.a;to=r.b}
 const by=bucketOf(from,to),previous=q.from&&nightsBetween(from,to)<366?{from:yearBefore(from),to:yearBefore(to)}:null;
 const read=(a:string,b:string,detail:boolean)=>db.prepare(`${BASE} SELECT jsonb_build_object('totals',${TOTALS},'series',${series(by)}${detail?DETAIL:""}) AS d`).bind(a,addDays(b,1),scope);
 const out=await db.batch([read(from,to,true),...(previous?[read(previous.from,previous.to,false)]:[])]),[now,old]=out.map(r=>(r.results[0] as {d:Raw}).d),beds=(a:string,b:string)=>units*(nightsBetween(a,b)+1);
 const before=old&&previous&&old.totals.reservations?{...old.totals,available:beds(previous.from,previous.to)}:null,past=before?new Map(old.series.map(p=>[p.day,p.cents])):null;
 return {from,to,previous,by,totals:{...now.totals,available:beds(from,to)},before,
  series:now.series.map((p):Point=>({day:p.day,revenueCents:p.cents,nights:p.nights,available:units*p.days,previousCents:past?past.get(yearBefore(p.day))??0:null})),
  statuses:STATUSES.flatMap(s=>now.statuses.filter(x=>x.status===s)),channels:now.channels,countries:now.countries,
  properties:now.properties.map(p=>({...p,available:(homes.find(h=>h.id===p.id)?.units.length||0)*(nightsBetween(from,to)+1)}))};
}
