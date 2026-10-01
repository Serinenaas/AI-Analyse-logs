import React,{useState} from 'react';
import {getStats,getAlerts,getReport,dataSource} from './api/client';
import {useApi} from './hooks';
import {Gate} from './components/ui';
import {Overview,Alerts,Agents,Auth,Network,Mitre,AI,Reports} from './views/views';
import {downloadPdf} from './pdf/report';
import {fmt} from './lib';
const TABS=[['Overview'],['Alerts'],['Agents'],['Authentication'],['Network Activity'],['MITRE ATT&CK'],['AI Analysis'],['Reports']];
export default function App(){
  const[tab,setTab]=useState(0),[range,setRange]=useState(168),[auto,setAuto]=useState(true),every=auto?30000:0;
  const st=useApi(()=>getStats({range}),[range],every),al=useApi(()=>getAlerts({range}),[range],every),rp=useApi(()=>getReport({range}),[range],every);
  const pdf=()=>st.data&&rp.data&&downloadPdf(st.data,rp.data);
  const view=[
    <Gate q={st}>{s=><Overview stats={s}/>}</Gate>,<Gate q={al}>{a=><Alerts alerts={a}/>}</Gate>,<Gate q={st}>{s=><Agents stats={s}/>}</Gate>,<Gate q={st}>{s=><Auth stats={s}/>}</Gate>,
    <Gate q={st}>{s=><Network stats={s}/>}</Gate>,<Gate q={st}>{s=><Mitre stats={s}/>}</Gate>,<Gate q={rp}>{r=><AI report={r}/>}</Gate>,<Gate q={rp}>{r=>st.data?<Reports stats={st.data} report={r}/>:null}</Gate>][tab];
  return <div className="app"><aside className="side"><div className="logo"><i>◆</i> Sentinel SOC</div><nav>{TABS.map((t,i)=><button key={t} className={i===tab?'on':''} onClick={()=>setTab(i)}>{t}</button>)}</nav><div className="mu small foot">Source: {dataSource}<br/>{st.data&&'Updated '+fmt(st.data.generated_at)}</div></aside>
  <div className="main"><header><select value={range} onChange={e=>setRange(+e.target.value)}><option value={1}>Last 1h</option><option value={6}>Last 6h</option><option value={24}>Last 24h</option><option value={168}>Last 7d</option></select>
  <label className="mu"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> Auto-refresh 30s</label><button onClick={()=>{st.reload();al.reload();rp.reload()}}>Refresh</button><span className="sp"/><button className="pdf" onClick={pdf} disabled={!st.data||!rp.data}>Download PDF Report</button></header>
  <main>{view}</main></div></div>;
}
