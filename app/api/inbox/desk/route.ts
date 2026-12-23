import {z} from "zod";
import {deskSchema} from "@/lib/inbox";
import {route} from "@/lib/inbox-api";
import {deskState,dropPole,dropTeam,savePole,saveTeam,toggleMember} from "@/lib/inbox-desk";
import {channelStates} from "@/lib/inbox-server";
export const dynamic="force-dynamic";
/** Polos e equipas de atendimento. Só administradores. */
const id=z.string().min(1).max(80),state=async()=>{const [desk,channels]=await Promise.all([deskState(),channelStates(true)]);return {...desk,channels:channels.map(c=>({...c,config:Object.fromEntries(Object.entries(c.config).filter(([k])=>["address","number","name"].includes(k)))}))}};
export const GET=route({level:"view",admin:true},()=>state());
export const PUT=route({level:"edit",admin:true,schema:deskSchema},async(a,v)=>{await (v.type==="team"?saveTeam(a,v):savePole(a,v));return state()});
export const PATCH=route({level:"edit",admin:true,schema:z.object({teamId:id,memberId:id,on:z.boolean()})},async(_,v)=>{await toggleMember(v);return state()});
export const DELETE=route({level:"edit",admin:true,schema:z.object({type:z.enum(["team","pole"]),id})},async(_,v)=>{await (v.type==="team"?dropTeam(v.id):dropPole(v.id));return state()});
