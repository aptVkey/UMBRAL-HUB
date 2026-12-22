import {database} from "@/db/raw";
import type {CheckinPerson,OnlineCheckin} from "./messaging";
/** Check-in online de uma reserva, para a ficha no Hub. */
export async function onlineCheckin(reservationId:string,masked:boolean):Promise<OnlineCheckin|null>{
 const r=await database().prepare("SELECT completed_at,arrival_time,notes,guests FROM online_checkins WHERE reservation_id=? AND completed_at IS NOT NULL").bind(reservationId).first<{completed_at:string,arrival_time:string,notes:string,guests:CheckinPerson[]}>();
 return r?{completedAt:r.completed_at,arrivalTime:r.arrival_time,notes:r.notes,guests:masked?r.guests.map(g=>({...g,birthDate:"",documentType:"" as const,documentNumber:"",documentCountry:""})):r.guests}:null;
}
