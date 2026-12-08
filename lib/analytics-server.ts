/**
 * Sincronização do Google Analytics 4 → tabela `analytics_days` (funil e canais) e campo "tráfego"
 * dos dias do Media Buying (sessões), para a CVR usar sempre o tráfego real do website.
 */
import {database} from "@/db/raw";
import {gaReport,GoogleError} from "./google-server";
import {GA_EVENTS,GA_FIRST_DAY,emptyGaDay,type GaDay} from "./analytics";
import {emptyDay} from "./ecommerce";

export const gaProperty=()=>(process.env.GA4_PROPERTY_ID||"358698386").trim();
const SOURCE="Google Analytics";
const isoDay=(v:string)=>`${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6,8)}`;
const n=(v:string|undefined)=>{const x=Number(v);return Number.isFinite(x)?x:0};

/** Lê do GA4 os dias entre `from` e `to` (inclusive). Dias sem sessões não vêm na resposta. */
export async function fetchGaDays(from:string,to:string):Promise<GaDay[]>{
 const property=gaProperty(),dateRanges=[{startDate:from<GA_FIRST_DAY?GA_FIRST_DAY:from,endDate:to}];
 const [base,events,channels]=await Promise.all([
  gaReport(property,{dateRanges,dimensions:[{name:"date"}],metrics:[{name:"sessions"},{name:"totalUsers"},{name:"purchaseRevenue"}]}),
  gaReport(property,{dateRanges,dimensions:[{name:"date"},{name:"eventName"}],metrics:[{name:"eventCount"}],
   dimensionFilter:{filter:{fieldName:"eventName",inListFilter:{values:GA_EVENTS.map(e=>e.event)}}}}),
  gaReport(property,{dateRanges,dimensions:[{name:"date"},{name:"sessionDefaultChannelGroup"}],metrics:[{name:"sessions"}]}),
 ]);
 const days=new Map<string,GaDay>(),get=(raw:string)=>{const d=isoDay(raw);let x=days.get(d);if(!x){x=emptyGaDay(d);days.set(d,x)}return x};
 for(const r of base.rows||[]){const d=get(r.dimensionValues[0].value);d.sessions=n(r.metricValues[0].value);d.users=n(r.metricValues[1].value);d.revenue=Math.round(n(r.metricValues[2].value)*100)/100}
 for(const r of events.rows||[]){const e=GA_EVENTS.find(x=>x.event===r.dimensionValues[1].value);if(e)get(r.dimensionValues[0].value)[e.key]=n(r.metricValues[0].value)}
 for(const r of channels.rows||[]){const v=n(r.metricValues[0].value);if(v>0)get(r.dimensionValues[0].value).channels[r.dimensionValues[1].value||"(other)"]=v}
 return [...days.values()].filter(d=>d.day>=from&&d.day<=to).sort((a,b)=>a.day.localeCompare(b.day));
}

const CHUNK=400;
/** Grava os dias do GA4 e copia as sessões para o tráfego do Media Buying (só muda os dias em que o valor é diferente). */
export async function storeGaDays(days:GaDay[]){
 const db=database(),now=new Date().toISOString();
 for(let i=0;i<days.length;i+=CHUNK){
  const part=days.slice(i,i+CHUNK);
  await db.batch(part.flatMap(d=>{const {day,...payload}=d;return [
   db.prepare("INSERT INTO analytics_days (day,payload,synced_at) VALUES (?,?,?) ON CONFLICT (day) DO UPDATE SET payload=EXCLUDED.payload,synced_at=EXCLUDED.synced_at").bind(day,JSON.stringify(payload),now),
   ...(d.sessions>0?[db.prepare(`INSERT INTO media_buying_days (day,payload,version,updated_at,updated_by) VALUES (?1,?2,1,?3,?4)
     ON CONFLICT (day) DO UPDATE SET payload=jsonb_set(media_buying_days.payload::jsonb,'{traffic}',to_jsonb(?5::int))::text,version=media_buying_days.version+1,updated_at=EXCLUDED.updated_at
     WHERE coalesce((media_buying_days.payload::jsonb->>'traffic')::numeric,0)<>?5::numeric`)
    .bind(day,JSON.stringify((({day:_d,version:_v,...rest})=>rest)({...emptyDay(day),traffic:d.sessions})),now,SOURCE,d.sessions)]:[]),
  ]}));
 }
}
async function setState(patch:{last_run_at:string,last_ok_at?:string,last_error:string,last_range?:string}){
 await database().prepare(`INSERT INTO analytics_sync_state (id,last_run_at,last_ok_at,last_error,last_range) VALUES ('ga4',?1,?2,?3,?4)
  ON CONFLICT (id) DO UPDATE SET last_run_at=EXCLUDED.last_run_at,last_error=EXCLUDED.last_error,
   last_ok_at=coalesce(EXCLUDED.last_ok_at,analytics_sync_state.last_ok_at),last_range=coalesce(EXCLUDED.last_range,analytics_sync_state.last_range)`)
  .bind(patch.last_run_at,patch.last_ok_at??null,patch.last_error,patch.last_range??null).run();
}

/** Sincroniza um período. Regista o resultado (ou o erro) para a página mostrar o estado. */
export async function syncAnalytics(from:string,to:string){
 const now=new Date().toISOString();
 try{
  const days=await fetchGaDays(from,to);await storeGaDays(days);
  await setState({last_run_at:now,last_ok_at:now,last_error:"",last_range:`${from}..${to}`});
  return {from,to,days:days.length,sessions:days.reduce((s,d)=>s+d.sessions,0)};
 }catch(e){
  await setState({last_run_at:now,last_error:e instanceof GoogleError?e.message:"A sincronização falhou."}).catch(()=>{});
  throw e;
 }
}

export async function listGaDays(from:string,to:string):Promise<GaDay[]>{
 const {results}=await database().prepare("SELECT day,payload FROM analytics_days WHERE day BETWEEN ? AND ? ORDER BY day").bind(from,to).all<{day:string,payload:string}>();
 return results.map(r=>({...emptyGaDay(r.day),...JSON.parse(r.payload),day:r.day}));
}
export async function gaState(){
 const db=database();
 const [s,r]=await Promise.all([
  db.prepare("SELECT last_run_at,last_ok_at,last_error FROM analytics_sync_state WHERE id='ga4'").first<{last_run_at:string|null,last_ok_at:string|null,last_error:string}>(),
  db.prepare("SELECT MIN(day) AS first,MAX(day) AS last,COUNT(*) AS n FROM analytics_days").first<{first:string|null,last:string|null,n:number}>()]);
 return {property:gaProperty(),lastRunAt:s?.last_run_at||null,lastOkAt:s?.last_ok_at||null,lastError:s?.last_error||"",first:r?.first||null,last:r?.last||null,count:Number(r?.n||0)};
}
