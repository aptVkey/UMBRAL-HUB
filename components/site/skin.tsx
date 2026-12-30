/**
 * "Skin" das campanhas: parede de azulejos desenhada com os motivos que vivem dentro das letras do logótipo
 * (folhas, losangos, ondas e círculos). As cores vêm do CSS (.ws-skin[data-skin]), por isso o desenho é um só.
 */
const T=120;
/** Folha: lente entre dois cantos opostos do azulejo. */
const leaf='M0 120A120 120 0 0 1 120 0A120 120 0 0 1 0 120Z';
const MOTIF:Record<string,(ink:string,ink2:string)=>React.ReactNode>={
 folha:(a,b)=><><path d={leaf} fill={a}/><path d="M22 98 98 22" stroke={b} strokeWidth="5" strokeLinecap="round"/></>,
 ondas:a=><g fill="none" stroke={a} strokeWidth="11">{[24,52,80,108].map(r=><path key={r} d={`M${r} 0A${r} ${r} 0 0 1 0 ${r}`}/>)}</g>,
 losango:(a,b)=><><path d="M60 8 112 60 60 112 8 60Z" fill={a}/><path d="M60 34 86 60 60 86 34 60Z" fill={b}/></>,
 flor:(a,b)=><>{[0,90,180,270].map(r=><path key={r} transform={`rotate(${r} 60 60)`} d="M60 60A46 46 0 0 1 106 14A46 46 0 0 1 60 60Z" fill={a}/>)}<circle cx="60" cy="60" r="8" fill={b}/></>,
 sol:(a,b)=><><path d="M0 120A60 60 0 0 1 120 120Z" fill={a}/><path d="M30 120A30 30 0 0 1 90 120Z" fill={b}/><g stroke={a} strokeWidth="7" strokeLinecap="round"><path d="M60 14V38M16 32 30 52M104 32 90 52"/></g></>,
 canto:(a,b)=><><path d="M0 0H120L0 120Z" fill={a}/><circle cx="84" cy="84" r="16" fill={b}/></>,
};
/** Cada linha: 3 azulejos, do mais perto do conteúdo para fora. [motivo, fundo, cor, cor do pormenor, rotação]; null deixa ver a cor da skin. */
type Tile=[string,number,number,number,number]|null;
const ROWS:Tile[][]=[
 [null,['folha',1,4,1,0],['ondas',2,3,0,0]],
 [['losango',2,4,0,0],['ondas',0,1,0,90],['folha',4,2,4,90]],
 [null,['flor',2,4,3,0],['sol',1,4,0,0]],
 [['folha',1,2,1,90],['canto',4,0,2,0],['ondas',1,4,0,180]],
 [['ondas',0,4,0,0],['sol',2,3,4,0],['losango',0,1,4,0]],
 [null,['folha',4,3,4,0],['flor',1,2,4,0]],
 [['flor',1,4,2,0],['ondas',2,0,0,270],['folha',0,4,0,0]],
 [['canto',2,0,4,180],['losango',4,2,0,0],['sol',2,4,3,180]],
];
const fill=(n:number)=>`var(--s${n})`;
function Wall({id,transform}:{id:string,transform?:string}){
 return <><defs><pattern id={id} width={T*3} height={T*ROWS.length} patternUnits="userSpaceOnUse" patternTransform={transform}>
  {ROWS.flatMap((row,y)=>row.map((t,x)=>t&&<g key={`${x}-${y}`} transform={`translate(${x*T} ${y*T})`}><rect width={T} height={T} fill={fill(t[1])}/><g transform={t[4]?`rotate(${t[4]} 60 60)`:undefined}>{MOTIF[t[0]](fill(t[2]),fill(t[3]))}</g></g>))}
 </pattern></defs><rect width="100%" height="100%" fill={`url(#${id})`}/></>;
}
/** Azulejos dos dois lados; em ecrãs pequenos, uma faixa no topo. Só decoração. */
export function SkinTiles(){
 return <div className="ws-skin-tiles" aria-hidden="true"><svg className="left"><Wall id="skin-l"/></svg><svg className="right"><Wall id="skin-r"/></svg><svg className="strip"><Wall id="skin-s" transform="translate(0 -180) scale(.5)"/></svg></div>;
}
