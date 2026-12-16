/** PMS: tipos e regras partilhados entre o browser e o servidor. */
export const RES_STATUSES=["option","confirmed","checked_in","checked_out","cancelled","no_show"] as const;
export type ResStatus=typeof RES_STATUSES[number];
export const RES_STATUS_LABEL:Record<ResStatus,string>={option:"Opção",confirmed:"Confirmada",checked_in:"Check-in",checked_out:"Check-out",cancelled:"Cancelada",no_show:"No-show"};
export const ROOM_STATUSES=["dirty","clean","inspected","out_of_order"] as const;
export type RoomStatus=typeof ROOM_STATUSES[number];
export const ROOM_STATUS_LABEL:Record<RoomStatus,string>={dirty:"Sujo",clean:"Limpo",inspected:"Verificado",out_of_order:"Fora de serviço"};
/** Campo de data usado no filtro da lista de reservas. */
export const DATE_FIELDS=[{value:"arrival",label:"Check-in"},{value:"departure",label:"Check-out"},{value:"booked",label:"Data de criação"}] as const;
export type DateField=typeof DATE_FIELDS[number]["value"];
export const PMS_PAGE_SIZE=25;
export const PLANNING_DAYS=[14,30,60] as const;

export type PmsUnit={id:string,number:string,categoryCode:string,categoryName:string};
export type PmsProperty={id:string,name:string,units:PmsUnit[]};
export type ResRoom={id:string,unitId:string,unitNumber:string,categoryCode:string,arrival:string,departure:string,adults:number,children:number,priceCents:number};
export type Reservation={id:string,propertyId:string,propertyName:string,source:string,externalId:string|null,number:string,status:ResStatus,guestId:string|null,guestName:string,arrival:string,departure:string,adults:number,children:number,board:string,ratePlan:string,rateCode:string,totalCents:number,currency:string,agency:string,company:string,channel:string,cro:string,voucher:string,market:string,sourceCode:string,groupName:string,notes:string,createdBy:string,bookedAt:string|null,rooms:ResRoom[],createdAt:string,updatedAt:string};
export type PlanningBar={roomId:string,reservationId:string,number:string,status:ResStatus,guestName:string,unitId:string,unitNumber:string,categoryCode:string,arrival:string,departure:string,channel:string,pax:number};
export type HousekeepingRoom=PmsUnit&{status:RoomStatus|null,note:string,updatedBy:string,updatedAt:string|null,occupied:boolean,arriving:boolean,departing:boolean,guestName:string};
export type GuestRow={id:string,name:string,email:string,phone:string,nationality:string,country:string,stays:number,lastStay:string|null,source:string};
export type SyncRun={id:string,provider:string,kind:string,status:string,counts:Record<string,number>,error:string,startedAt:string,finishedAt:string|null};

export const isIsoDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+"T00:00:00Z"));
/** Dias de calendário em UTC, para não haver saltos com a mudança de hora. */
export const addDays=(iso:string,n:number)=>{const d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export const nightsBetween=(a:string,b:string)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000);
/** Hoje em Portugal continental (é a data que conta para chegadas e saídas). */
export const todayLisbon=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const fmtMoney=(cents:number,currency="EUR")=>new Intl.NumberFormat("pt-PT",{style:"currency",currency:currency||"EUR"}).format((cents||0)/100);
export const fmtDay=(iso:string|null|undefined)=>{if(!iso)return "—";const t=Date.parse(iso.length===10?iso+"T00:00:00Z":iso);return isNaN(t)?iso:new Date(t).toLocaleDateString("pt-PT",{weekday:"short",day:"2-digit",month:"short",year:"numeric",timeZone:iso.length===10?"UTC":undefined})};
export const paxOf=(r:{adults:number,children:number})=>r.children?`${r.adults} + ${r.children}`:String(r.adults);
