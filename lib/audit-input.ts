import {z} from "zod";
import {GROUPS} from "./audit";
/** O que a Auditoria aceita receber do ecrã. Tudo o resto é recusado. */
export const DAY=z.string().regex(/^20\d\d-\d\d-\d\d$/).refine(d=>!Number.isNaN(Date.parse(d+"T12:00:00Z"))&&new Date(d+"T12:00:00Z").toISOString().slice(0,10)===d);
const id=z.string().min(1).max(200),name=z.string().trim().max(120),cents=z.number().int().min(-1e10).max(1e10);
export const checksInput=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("moves"),ids:z.array(id).min(1).max(1000),on:z.boolean()}),
 z.object({kind:z.literal("payout"),id,on:z.boolean()}),
 z.object({kind:z.literal("note"),key:id,note:z.string().trim().max(500)}),
]);
export const dayInput=z.object({day:DAY,close:z.boolean(),reason:z.string().trim().max(300).default("")});
export const cashInput=z.object({day:DAY,cashbox:name.min(1),cents:cents.min(0),counts:z.record(z.string().regex(/^\d{1,6}$/),z.number().int().min(0).max(100000)).default({}),note:z.string().trim().max(500).default("")});
export const slipInput=z.object({id:z.string().max(80).default(""),fileId:id,kind:z.enum(["purchase","closing"]),day:DAY,terminal:z.string().trim().regex(/^\d{4,12}$/),time:z.string().regex(/^(\d\d:\d\d(:\d\d)?)?$/).default(""),cents:cents.min(0),resno:z.string().trim().max(80).regex(/^[\d,\s]*$/).default(""),moves:z.array(id).max(40).default([])});
const days=z.number().int().min(0).max(400);
export const settingsInput=z.object({
 settings:z.object({version:z.number().int(),methods:z.record(z.string().max(60),z.enum(GROUPS)),agencies:z.record(z.string().max(120),z.object({kind:z.enum(["guest","booking","agency"]),days})),guestDays:days,agencyDays:days,bookingPayDays:days,transferDays:days,taxCents:z.number().int().min(0).max(5000),photoDays:z.number().int().min(30).max(400)}),
 terminals:z.array(z.object({id:z.string().trim().regex(/^\d{4,12}$/),name,cashboxes:z.array(name.min(1)).max(40)})).max(200),
});
