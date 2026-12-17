import {SITE_BASE,type SiteLang} from '@/lib/site';
/** Endereços do site, com o prefixo da língua (o português não tem prefixo, como no site atual). */
export const href=(lang:SiteLang,path='')=>`${SITE_BASE}${lang==='pt'?'':'/'+lang}/${path}`.replace(/\/+$/,'')||'/';
export const photoSrc=(id:string,w:number)=>`/api/site/photo?id=${encodeURIComponent(id)}&w=${w>=1600?1600:480}`;
