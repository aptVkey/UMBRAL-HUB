import type {Metadata} from "next";
import "../../hub.css";
import OnlineCheckin from "@/components/online-checkin";
export const metadata:Metadata={title:"Check-in online · Umbral",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function Page({params}:{params:Promise<{token:string}>}){const {token}=await params;return <OnlineCheckin token={token}/>}
