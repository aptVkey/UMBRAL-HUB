import {z} from "zod";
import {noteSchema} from "@/lib/crm";
import {write} from "@/lib/crm-api";
import {addNote,deleteNote} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const POST=write(noteSchema,(a,v)=>addNote(a,v));
export const DELETE=write(z.object({id:z.string().min(1).max(80)}),(a,v)=>deleteNote(a,v.id));
