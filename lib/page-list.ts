/** Números a mostrar na paginação: a primeira, a última e as vizinhas da atual, com reticências nos saltos. */
export const pageList=(current:number,pages:number)=>{const set=new Set([1,pages,current-1,current,current+1].filter(p=>p>=1&&p<=pages));const out:(number|'…')[]=[];let last=0;for(const p of [...set].sort((a,b)=>a-b)){if(p-last>1)out.push('…');out.push(p);last=p}return out};
