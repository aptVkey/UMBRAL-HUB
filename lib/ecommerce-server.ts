import {database} from "@/db/raw";
import {mediaDaySchema,type MediaDay,type SavedMediaDay} from "./ecommerce";
type Row={day:string,payload:string,version:number,updated_at:string,updated_by:string};
const present=(r:Row):SavedMediaDay=>{const p=mediaDaySchema.safeParse({...JSON.parse(r.payload),day:r.day,version:r.version});const d=p.success?p.data:{...JSON.parse(r.payload),day:r.day,version:r.version};return {...d,updatedAt:r.updated_at,updatedBy:r.updated_by}};
export async function listDays(from:string,to:string){
 const {results}=await database().prepare("SELECT day,payload,version,updated_at,updated_by FROM media_buying_days WHERE day BETWEEN ? AND ? ORDER BY day").bind(from,to).all<Row>();
 return results.map(present);
}
const payloadOf=({day:_d,version:_v,...rest}:MediaDay)=>JSON.stringify(rest);
/** Grava um dia com controlo de versão (0 = novo). Devolve null se outra pessoa o alterou entretanto. */
export async function saveDay(d:MediaDay,by:string):Promise<SavedMediaDay|null>{
 const db=database(),now=new Date().toISOString(),next=d.version+1;
 const r=d.version===0
  ?await db.prepare("INSERT INTO media_buying_days (day,payload,version,updated_at,updated_by) VALUES (?,?,?,?,?) ON CONFLICT(day) DO NOTHING").bind(d.day,payloadOf(d),next,now,by).run()
  :await db.prepare("UPDATE media_buying_days SET payload=?,version=?,updated_at=?,updated_by=? WHERE day=? AND version=?").bind(payloadOf(d),next,now,by,d.day,d.version).run();
 return r.meta.changes?{...d,version:next,updatedAt:now,updatedBy:by}:null;
}
/** Importação: cria ou substitui os dias indicados (numa só transação). */
export async function importDays(days:MediaDay[],by:string){
 const db=database(),now=new Date().toISOString();
 const stmts=days.map(d=>db.prepare("INSERT INTO media_buying_days (day,payload,version,updated_at,updated_by) VALUES (?,?,1,?,?) ON CONFLICT(day) DO UPDATE SET payload=EXCLUDED.payload,version=media_buying_days.version+1,updated_at=EXCLUDED.updated_at,updated_by=EXCLUDED.updated_by").bind(d.day,payloadOf(d),now,by));
 await db.batch(stmts); // um só pedido = uma transação: ou entram todos, ou nenhum
}
