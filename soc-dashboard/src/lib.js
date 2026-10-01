export const SEV=['Critical','High','Medium','Low'];
export const SC={Critical:'#ff4d5e',High:'#ff9340',Medium:'#f2c94c',Low:'#4fa3ff'};
export const sevOf=l=>l>=12?'Critical':l>=8?'High':l>=4?'Medium':'Low';
export const fmt=t=>t?new Date(t).toLocaleString([],{month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'N/A';
export const na=x=>x==null||x===''||(Array.isArray(x)&&!x.length)?'N/A':Array.isArray(x)?x.join(', '):String(x);
