// Single place that knows where data comes from. Components only call getStats/getAlerts/getReport.
import * as mock from './mock';
const BASE=(import.meta.env.VITE_N8N_API_URL||'').replace(/\/$/,'');
const USE_MOCK=import.meta.env.VITE_USE_MOCK==='true'||!BASE;
export const ENDPOINTS={stats:'/webhook/soc-stat',alerts:'/webhook/soc-alerts',report:'/webhook/soc-report'};
async function get(path,params={}){
  const u=new URL(BASE+path,window.location.origin);
  Object.entries(params).forEach(([k,v])=>v!=null&&u.searchParams.set(k,v));
  const r=await fetch(u,{headers:{Accept:'application/json'}});
  if(!r.ok)throw new Error(`${path} failed: HTTP ${r.status}`);
  return r.json();
}
export const dataSource=USE_MOCK?'mock':'n8n';
export const getStats=p=>USE_MOCK?mock.stats(p):get(ENDPOINTS.stats,p);   // params: {range: hours}
export const getAlerts=p=>USE_MOCK?mock.alerts(p):get(ENDPOINTS.alerts,p);
const parseReportSections=output=>{const sections={},keys={"executive summary":'summary',"important events and patterns":'events',"security findings":'findings',"threat assessment":'threats',"mitre attack mapping":'mitre',"mitre att&ck mapping":'mitre',"recommended actions":'actions'};let current=null;output.split(/\r?\n/).forEach(line=>{const match=line.match(/^##\s+(.+?)\s*$/);if(match){current=keys[match[1].toLowerCase()];if(current)sections[current]=[]}else if(current)sections[current].push(line.replace(/[*#`]/g,''))});return Object.fromEntries(Object.entries(sections).map(([key,lines])=>[key,lines.join('\n').trim()]));};
const normalizeReport=response=>{const item=Array.isArray(response)?response[0]:response;if(typeof item?.output!=='string')return response;const sections=parseReportSections(item.output);return {generated_at:new Date().toISOString(),model:'n8n LLM output',output:item.output,sections,incident_summary:sections.summary||item.output,important_events:sections.events||'',security_findings:sections.findings||'',threat_assessment:sections.threats||'',mitre_attack:sections.mitre||'',recommended_actions:sections.actions||'',observed_facts:[],key_findings:[],patterns:[],security_assessment:[],potential_threats:[],evidence:[],time_range:{}};};
export const getReport=p=>USE_MOCK?mock.report(p):get(ENDPOINTS.report,p).then(normalizeReport);
