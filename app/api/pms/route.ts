import {guard} from "@/lib/access-server";
import {isIsoDate,PLANNING_DAYS,todayLisbon,type DateField} from "@/lib/pms";
import {canSee,frontDesk,housekeeping,invalidReservationQuery,listGuests,listReservations,missingTables,planning,pmsProperties,syncOverview} from "@/lib/pms-server";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const VIEWS=["reservations","planning","frontdesk","housekeeping","guests","sync"] as const;

/**
 * PMS (só leitura nesta fase). ?view= escolhe a subtab:
 * reservations · planning · frontdesk · housekeeping · guests · sync
 */
export async function GET(request:Request){
 const g=await guard(request,"pms","view");if("response" in g)return g.response;
 const a=g.access,sp=new URL(request.url).searchParams,view=sp.get("view")||"reservations",today=todayLisbon();
 if(!(VIEWS as readonly string[]).includes(view))return reply({error:"Vista inválida."},400);
 const property=sp.get("property")||"";
 if(property&&!canSee(a,property))return reply({error:"Não tens acesso a este alojamento."},403);
 const date=sp.get("date")||today;if(!isIsoDate(date))return reply({error:"Data inválida."},400);
 const can={edit:a.areas.pms==="edit",admin:a.isAdmin};
 try{
  const properties=await pmsProperties(a);
  const base={properties:properties.map(p=>({id:p.id,name:p.name,units:p.units.length})),today,can};
  if(view==="reservations"){
   const f={q:sp.get("q")||"",property,status:sp.get("status")??"",channel:sp.get("channel")||"",dateField:(sp.get("dateField")||"arrival") as DateField,from:sp.get("from")||"",to:sp.get("to")||"",page:Number(sp.get("page"))||1};
   const bad=invalidReservationQuery(f);if(bad)return reply({error:bad},400);
   return reply({...base,...await listReservations(a,f,today)});
  }
  if(view==="planning"||view==="housekeeping"){
   const p=properties.find(x=>x.id===property)||properties[0];
   if(!p)return reply({...base,property:null,units:[],bars:[],roomStatus:{},rooms:[]});
   if(view==="housekeeping")return reply({...base,property:p.id,rooms:await housekeeping(p,date)});
   const days=Number(sp.get("days"))||30;if(!(PLANNING_DAYS as readonly number[]).includes(days))return reply({error:"Número de dias inválido."},400);
   return reply({...base,property:p.id,from:date,days,units:p.units,...await planning(p.id,date,days)});
  }
  if(view==="frontdesk")return reply({...base,date,...await frontDesk(a,property,date)});
  if(view==="guests")return reply({...base,...await listGuests(a,sp.get("q")||"",Number(sp.get("page"))||1)});
  return reply({...base,...await syncOverview()});
 }catch(e){
  if(missingTables(e))return reply({error:"A estrutura do PMS ainda não foi criada na base de dados. Um administrador tem de aplicar a migração 20261216000000_pms.sql no Supabase."},503);
  console.error("PMS",view,e);return reply({error:"Não foi possível carregar o PMS. Tenta novamente."},503);
 }
}
