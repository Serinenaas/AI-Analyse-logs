import React from 'react';
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip,PieChart,Pie,Cell,AreaChart,Area,CartesianGrid,Legend} from 'recharts';
import {SC,SEV,na,sevOf} from '../lib';
const AX={stroke:'#7f93a8',fontSize:11},GR='#1a2532',TT={contentStyle:{background:'#16202b',border:'1px solid #223040',fontSize:12},cursor:{fill:'#ffffff0a'}};
export const Card=({title,tag,children,cls=''})=><section className={'card '+cls}>{title&&<h3>{title}{tag&&<span className={'tag '+(tag==='OBSERVED'?'obs':'ai')}>{tag}</span>}</h3>}{children}</section>;
export const Kpi=({label,value,color})=><div className="card kpi" style={{borderLeftColor:color||'var(--ln)'}}><span className="mu">{label}</span><b style={{color}}>{value}</b></div>;
export const Badge=({level})=>{const s=sevOf(level);return <span className="b" style={{color:SC[s]}}>{s}</span>};
export const Empty=({t='No data in selected range'})=><div className="st">{t}</div>;
export function Gate({q,children}){
  if(q.loading&&!q.data)return <div className="st">Loading data…</div>;
  if(q.error&&!q.data)return <div className="st err">Could not load data: {q.error.message}<br/><button onClick={q.reload}>Retry</button></div>;
  return q.data?children(q.data):<Empty/>;
}
export const BarList=({rows,color='#36d1c4',n=8,h=240})=>{const d=(rows||[]).slice(0,n);if(!d.length)return <Empty/>;
  return <div style={{height:h}}><ResponsiveContainer><BarChart data={d} layout="vertical" margin={{left:8}}><CartesianGrid stroke={GR} horizontal={false}/><XAxis type="number" {...AX}/><YAxis type="category" dataKey="name" width={150} {...AX} tickFormatter={s=>s.length>24?s.slice(0,23)+'…':s}/><Tooltip {...TT}/><Bar dataKey="count" fill={color} radius={2}/></BarChart></ResponsiveContainer></div>};
export const Donut=({rows,colors,h=240})=>{const d=(rows||[]).filter(r=>r.count>0);if(!d.length)return <Empty/>;
  return <div style={{height:h}}><ResponsiveContainer><PieChart><Pie data={d} dataKey="count" nameKey="name" innerRadius="58%" stroke="#111922">{d.map(r=><Cell key={r.name} fill={colors[r.name]}/>)}</Pie><Tooltip {...TT}/><Legend wrapperStyle={{fontSize:12}}/></PieChart></ResponsiveContainer></div>};
export const Trend=({events,h=260})=>{if(!events?.length)return <Empty/>;
  const d=events.map(e=>({...e,label:new Date(e.t).toLocaleString([],{month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit'})}));
  return <div style={{height:h}}><ResponsiveContainer><AreaChart data={d}><CartesianGrid stroke={GR}/><XAxis dataKey="label" {...AX} minTickGap={40}/><YAxis {...AX}/><Tooltip {...TT}/><Legend wrapperStyle={{fontSize:12}}/>{SEV.slice().reverse().map(s=><Area key={s} type="monotone" dataKey={s} stackId="1" stroke={SC[s]} fill={SC[s]} fillOpacity={.55}/>)}</AreaChart></ResponsiveContainer></div>};
export const Table=({cols,rows,onRow})=><div className="tw"><table><thead><tr>{cols.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{rows.length?rows.map((r,i)=><tr key={i} className={onRow?'r':''} onClick={onRow&&(()=>onRow(i))}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>):<tr><td colSpan={cols.length} className="mu">No data in selected range</td></tr>}</tbody></table></div>;
export const List=({items})=><ul>{(items?.length?items:['N/A']).map((x,i)=><li key={i}>{typeof x==='string'?x:`${x.id} · ${x.tactic} · ${x.technique} — ${x.evidence}`}</li>)}</ul>;
export const Dl=({data})=><dl>{Object.entries(data).map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{na(v)}</dd></React.Fragment>)}</dl>;
