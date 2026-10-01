import {useEffect,useState,useCallback} from 'react';
export function useApi(fn,deps,every=0){
  const[st,set]=useState({data:null,loading:true,error:null});
  const run=useCallback(()=>{fn().then(data=>set({data,loading:false,error:null})).catch(error=>set(x=>({...x,loading:false,error})))},deps);// eslint-disable-line
  useEffect(()=>{set(x=>({...x,loading:true}));run();if(!every)return;const t=setInterval(run,every);return()=>clearInterval(t)},[run,every]);
  return{...st,reload:run};
}
