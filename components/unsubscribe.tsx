"use client";
import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
const T={pt:{t:'Deixar de receber emails',p:'Deixas de receber novidades e campanhas da Umbral. As mensagens sobre as tuas reservas continuam a chegar.',b:'Confirmar',ok:'Pronto. Já não vais receber mais campanhas.',e:'Não foi possível concluir. Tenta novamente.'},
 en:{t:'Unsubscribe',p:'You will stop receiving news and campaigns from Umbral. Messages about your bookings will still reach you.',b:'Confirm',ok:'Done. You will not receive any more campaigns.',e:'Something went wrong. Please try again.'},
 es:{t:'Dejar de recibir correos',p:'Dejarás de recibir novedades y campañas de Umbral. Los mensajes sobre tus reservas seguirán llegando.',b:'Confirmar',ok:'Listo. Ya no recibirás más campañas.',e:'No se pudo completar. Inténtalo de nuevo.'},
 fr:{t:'Ne plus recevoir d’e-mails',p:'Vous ne recevrez plus les nouveautés et campagnes d’Umbral. Les messages concernant vos réservations continueront d’arriver.',b:'Confirmer',ok:'C’est fait. Vous ne recevrez plus de campagnes.',e:'Une erreur est survenue. Réessayez.'}};
export default function Unsubscribe({id}:{id:string}){
 const [lang,setLang]=useState<keyof typeof T>('pt'),[state,setState]=useState<''|'busy'|'ok'|'error'>('');
 useEffect(()=>{const l=navigator.language.slice(0,2);if(l in T)setLang(l as keyof typeof T)},[]);
 const t=T[lang];
 async function go(){setState('busy');try{const r=await fetch(`/api/messaging/unsubscribe?id=${encodeURIComponent(id)}`,{method:'POST'});setState(r.ok?'ok':'error')}catch{setState('error')}}
 return <main className="oc"><header className="oc-top"><img src="/umbral-logo-white.png" alt="UMBRAL" width={150} height={30}/></header><div className="oc-card oc-end"><h1>{t.t}</h1>
  {state==='ok'?<p role="status">{t.ok}</p>:<><p>{t.p}</p>{state==='error'&&<p className="oc-error" role="alert">{t.e}</p>}<Button onClick={go} disabled={state==='busy'}>{t.b}</Button></>}</div></main>;
}
