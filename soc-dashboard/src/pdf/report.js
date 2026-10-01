import {jsPDF} from 'jspdf';import {SEV,SC,fmt} from '../lib';
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const countRows=values=>Object.entries(values||{}).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);
export function downloadPdf(s,r){
  const observed=r.important_events||r.observed_facts||[],findings=r.security_findings||r.key_findings||[],assessment=r.threat_assessment||r.security_assessment||[],mitre=r.mitre_attack||[],actions=r.recommended_actions||[];
  const d=new jsPDF({unit:'pt',format:'a4'}),W=595,M=44;let y=0;
  const need=h=>{if(y+h>790){d.addPage();y=M}};
  const H=t=>{need(44);y+=12;d.setFont('helvetica','bold').setFontSize(12).setTextColor(10,60,70).text(t,M,y);d.setDrawColor(54,209,196).line(M,y+4,W-M,y+4);y+=20};
  const P=(t,b)=>{d.setFont('helvetica','normal').setFontSize(10).setTextColor(40);d.splitTextToSize((b?'• ':'')+t,W-2*M-(b?8:0)).forEach(l=>{need(14);d.text(l,M+(b?8:0),y);y+=13})};
  const L=a=>{const values=Array.isArray(a)?a:a?[a]:['N/A'];values.forEach(x=>P(typeof x==='string'?x:`${x.id} - ${x.tactic} / ${x.technique}: ${x.evidence}`,1))};
  const bars=(rows,c)=>{const mx=Math.max(1,...rows.map(x=>x.count));rows.forEach(x=>{need(16);d.setFontSize(8).setTextColor(60).text(String(x.name).slice(0,38),M,y+8);d.setFillColor(...hex(c)).rect(M+210,y,Math.max(1,(W-2*M-260)*x.count/mx),9,'F');d.text(String(x.count),W-M-30,y+8);y+=15})};
  d.setFillColor(10,15,22).rect(0,0,W,96,'F');d.setTextColor(255).setFont('helvetica','bold').setFontSize(20).text('Security Incident Report',M,44);
  d.setFontSize(10).setFont('helvetica','normal').setTextColor(54,209,196).text('Sentinel SOC · Wazuh > n8n > LLM analysis',M,62);
  d.setTextColor(200).text(`Generated: ${new Date().toLocaleString()}   Analysis period: ${fmt(r.time_range?.from||s.timeframe?.first_event)} - ${fmt(r.time_range?.to||s.timeframe?.last_event)}`,M,80);y=122;
  d.setFontSize(10).setTextColor(40).text(`Priority: ${r.priority||'N/A'}     Confidence: ${r.confidence||'N/A'}`,M,y);y+=6;
  H('Security statistics');P(`Total alerts: ${s.alert_count}   |   ${SEV.map(x=>x+': '+(s.severity_distribution?.[x.toLowerCase()]??0)).join('   |   ')}`);P(`Agents: ${s.agents?.length||0}   |   Unique source IPs: ${Object.keys(s.source_ips||{}).length}   |   Auth failures: ${s.event_types?.authentication_failure??0}`);y+=4;
  const tot=Math.max(1,s.alert_count);let x0=M;SEV.forEach(k=>{const w=(W-2*M)*(s.severity_distribution?.[k.toLowerCase()]||0)/tot;d.setFillColor(...hex(SC[k])).rect(x0,y,w,12,'F');x0+=w});y+=26;
  const ev=(s.events||[]).map(()=>1),mx=Math.max(1,...ev),bw=W-2*M,bh=80;need(bh+30);
  d.setDrawColor(200).rect(M,y,bw,bh);d.setDrawColor(10,125,116).setLineWidth(1.2);ev.forEach((v,i)=>{if(i)d.line(M+bw*(i-1)/(ev.length-1),y+bh-bh*ev[i-1]/mx,M+bw*i/(ev.length-1),y+bh-bh*v/mx)});d.setLineWidth(1).setFontSize(8).setTextColor(100).text('Alerts over time',M+4,y+10);y+=bh+14;
  H('Top rules');bars((s.rules?.top||[]).slice(0,6).map(r=>({name:`${r.rule_id} ${r.description||''}`.trim(),count:r.count})), '#0a7d74');H('Top source IPs');bars(countRows(s.source_ips).slice(0,6),'#ff9340');H('Top agents');bars((s.agents||[]).slice(0,6),'#4fa3ff');
  H('Executive summary (AI)');P(r.incident_summary||r.executive_summary||'N/A');H('Important events and patterns (from Wazuh data)');L(observed);L(r.patterns);H('Security findings with evidence');L(findings);P(`Evidence: ${Array.isArray(r.evidence)?r.evidence.join(', '):r.evidence||'N/A'}`);
  H('Threat assessment (AI assessment)');L(assessment);L(r.potential_threats);H('MITRE ATT&CK techniques supported by evidence');L(mitre);H('Recommended actions');L(actions);
  H('Priority and confidence');P(`Priority: ${r.priority||'N/A'}. Confidence: ${r.confidence||'N/A'}. AI assessment statements require analyst validation.`);
  const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);d.setFontSize(8).setTextColor(120).text(`Confidential - SOC use only · Page ${i}/${n}`,M,820)}
  d.save(`security-report-${new Date().toISOString().slice(0,10)}.pdf`);
}
