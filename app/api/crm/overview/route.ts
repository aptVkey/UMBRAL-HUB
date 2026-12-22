import {read} from "@/lib/crm-api";
import {overview} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const GET=read(a=>overview(a));
