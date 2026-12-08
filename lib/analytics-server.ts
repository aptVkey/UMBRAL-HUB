/**
 * Google Analytics 4 → pessoas em cada passo da reserva (ver GA_STEPS).
 * Por dia, guardado em `analytics_days`; as pessoas que entraram no website passam a ser o "tráfego"
 * dos dias do Media Buying (para a CVR). Para um período, as pessoas únicas pedem-se ao GA4 na hora.
 */
import {database} from "@/db/raw";
import {gaReport,GoogleError} from "./google-server";
import {GA_STEPS,GA_FIRST_DAY,emptyGaDay,emptyFunnel,type GaDay,type GaFunnel} from "./analytics";
import {emptyDay} from "./ecommerce";

export const gaProperty=()=>(process.env.GA4_PROPERTY_ID||"358698386").trim();
const SOURCE="Google Analytics";
const isoDay=(v:string)=>`${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6,8)}`;
const n=(v:string|undefined)=>{const x=Number(v);return Number.isFinite(x)?x:0};

/** Filtro do GA4 para cada passo: página começada por … ou evento. O primeiro passo (website) não tem filtro. */
function stepFilter(s:typeof GA_STEPS[number]){
 if("path" in s)return {filter:{fieldName:"pagePath",stringFilter:{matchType:"BEGINS_WITH",value:s.path}}};
 if("event" in s)return {filter:{fieldName:"eventName",stringFilter:{matchType:"EXACT",value:s.event}}};
 return undefined;
}
/** Um pedido por passo, para cada um contar pessoas únicas (somar páginas ou eventos contaria a mesma pessoa duas vezes). */
async function stepReports(from:string,to:string,byDay:boolean){
 const dateRanges=[{startDate:from<GA_FIRST_DAY?GA_FIRST_DAY:from,endDate:to}];
 return Promise.all(GA_STEPS.map(async s=>({key:s.key,report:await gaReport(gaProperty(),{dateRanges,...(byDay?{dimensions:[{name:"date"}]}:{}),metrics:[{name:"totalUsers"}],...(stepFilter(s)?{dimensionFilter:stepFilter(s)}:{})})})));
}

/** Pessoas por dia entre `from` e `to` (inclusive). Dias sem visitas não vêm na resposta. */
export async function fetchGaDays(from:string,to:string):Promise<GaDay[]>{
 const days=new Map<string,GaDay>();
 for(const {key,report} of await stepReports(from,to,true))for(const r of report.rows||[]){
  const d=isoDay(r.dimensionValues[0].value);let x=days.get(d);if(!x){x=emptyGaDay(d);days.set(d,x)}x[key]=n(r.metricValues[0].value);
 }
 return [...days.values()].filter(d=>d.day>=from&&d.day<=to).sort((a,b)=>a.day.localeCompare(b.day));
}

/** Pessoas únicas de um período inteiro (quem volta noutro dia conta uma vez). Guardado 10 minutos em memória. */
const funnelCache=new Map<string,{at:number,value:GaFunnel}>();
export async function fetchGaFunnel(from:string,to:string):Promise<GaFunnel>{
 const key=`${from}..${to}`,hit=funnelCache.get(key);if(hit&&Date.now()-hit.at<600_000)return hit.value;
 const f=emptyFunnel();for(const {key:k,report} of await stepReports(from,to,false))f[k]=n(report.rows?.[0]?.metricValues[0].value);
 if(funnelCache.size>200)funnelCache.clear();funnelCache.set(key,{at:Date.now(),value:f});return f;
}

const CHUNK=400;
/** Grava os dias do GA4 e copia as pessoas que entraram no website para o tráfego do Media Buying (só muda os dias em que o valor é diferente). */
export async function storeGaDays(days:GaDay[]){
 const db=database(),now=new Date().toISOString();
 for(let i=0;i<days.length;i+=CHUNK){
  const part=days.slice(i,i+CHUNK);
  await db.batch(part.flatMap(d=>{const {day,...payload}=d;return [
   db.prepare("INSERT INTO analytics_days (day,payload,synced_at) VALUES (?,?,?) ON CONFLICT (day) DO UPDATE SET payload=EXCLUDED.payload,synced_at=EXCLUDED.synced_at").bind(day,JSON.stringify(payload),now),
   ...(d.users>0?[db.prepare(`INSERT INTO media_buying_days (day,payload,version,updated_at,updated_by) VALUES (?1,?2,1,?3,?4)
     ON CONFLICT (day) DO UPDATE SET payload=jsonb_set(media_buying_days.payload::jsonb,'{traffic}',to_jsonb(?5::int))::text,version=media_buying_days.version+1,updated_at=EXCLUDED.updated_at
     WHERE coalesce((media_buying_days.payload::jsonb->>'traffic')::numeric,0)<>?5::numeric`)
    .bind(day,JSON.stringify((({day:_d,version:_v,...rest})=>rest)({...emptyDay(day),traffic:d.users})),now,SOURCE,d.users)]:[]),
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
  funnelCache.clear();
  return {from,to,days:days.length,users:days.reduce((s,d)=>s+d.users,0)};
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
