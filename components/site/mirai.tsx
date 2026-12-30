'use client';
import {useEffect} from 'react';
import {MIRAI_CHAIN_ID} from '@/lib/site';
type MiraiWindow=Window&{Mirai?:{Event?:{publish:(name:string,data:unknown)=>void}}};
/** Carrega o motor de reservas Mirai uma vez por página (o mesmo do site atual: cadeia 515908). */
export function MiraiRoot({lang,hotelId,promo}:{lang:string,hotelId?:string,promo?:string}){
 useEffect(()=>{
  document.documentElement.lang=lang;
  if(!document.getElementById('mirai-css')){const l=document.createElement('link');l.id='mirai-css';l.rel='stylesheet';l.href='https://static.mirai.com/core/index.css';document.head.appendChild(l)}
  if(!document.getElementById('mirai-core')){const s=document.createElement('script');s.id='mirai-core';s.type='module';s.async=true;s.src='https://static.mirai.com/core/index.js';document.body.appendChild(s)}
  /** Quem vem de uma landing page traz o código da campanha no endereço (?promo=…). */
  const fromUrl=new URLSearchParams(location.search).get('promo')||'',code=promo||(/^[\w-]{1,40}$/.test(fromUrl)?fromUrl:'');
  if(!hotelId&&!code)return;
  /** Pré-seleciona o alojamento na pesquisa (como o plugin do WordPress) só quando as caixas da Mirai estão prontas; repete uma vez porque a Mirai pode repor o estado ao arrancar. */
  /** Tudo num só envio: dois seguidos fazem a Mirai perder o primeiro. */
  const apply=()=>{const m=(window as MiraiWindow).Mirai;if(!m?.Event?.publish)return false;m.Event.publish('setStore',{...(hotelId?{chainSelectorValue:Number(hotelId)}:{}),...(code?{promocode:code}:{})});return true};
  const ready=()=>{const f=[...document.querySelectorAll('[data-mirai-component="finder"]')];return f.length>0&&f.every(x=>x.getAttribute('data-ready')==='true')};
  let tries=0,again=0;const t=window.setInterval(()=>{if(ready()&&apply()){window.clearInterval(t);again=window.setTimeout(apply,1500)}else if(++tries>80)window.clearInterval(t)},250);
  return ()=>{window.clearInterval(t);window.clearTimeout(again)};
 },[lang,hotelId,promo]);
 return <div data-mirai-id={MIRAI_CHAIN_ID} data-type="chain"/>;
}
/** Caixa de pesquisa (onde, datas, hóspedes, código). */
export function MiraiFinder({layout}:{layout?:'column'}){return <div className="ws-finder" data-mirai-component="finder" {...(layout?{'data-layout':layout}:{})} suppressHydrationWarning/>}
/** Páginas da reserva: escolha do quarto (rates), dados e pagamento (checkout) e confirmação (booking). A Mirai lê o pedido do endereço. */
export function MiraiBooking({component}:{component:'rates'|'checkout'|'booking'}){return <div className="ws-booking-app" data-mirai-component={component} suppressHydrationWarning/>}
/** Botão "Aceder" do Club de Membros (sessão Mirai). */
export function MiraiSession(){return <div className="ws-session" data-mirai-component="session" suppressHydrationWarning/>}
export function MiraiSignup(){return <div className="ws-signup" data-mirai-component="signup" suppressHydrationWarning/>}
