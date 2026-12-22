import {z} from "zod";
import {listSchemaMsg} from "@/lib/messaging";
import {canEditMessages,read,write} from "@/lib/messaging-api";
import {deleteList,listLists,listTemplates,saveList} from "@/lib/messaging-server";
import {listRooms} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
export const GET=read(async a=>{const [lists,templates,rooms]=await Promise.all([listLists(),listTemplates(),listRooms(a)]);return {lists,templates,properties:rooms.map(p=>({id:p.id,name:p.name})),canEdit:canEditMessages(a)}},{all:true});
export const POST=write(listSchemaMsg,saveList);
export const DELETE=write(z.object({id:z.string().uuid()}),async(_,v)=>{await deleteList(v.id);return {ok:true}});
