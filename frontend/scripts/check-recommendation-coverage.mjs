// Read-only acceptance against a running feature API. Reports stay outside Git.
import process from 'node:process';
import { writeFile } from 'node:fs/promises';
import { parseRecommendations } from '../src/recommendation-api.js';
const origin=new URL(process.argv[2]||'http://127.0.0.1:8000');
if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password)throw new Error('Use an HTTP API origin without credentials.');
async function get(path){const r=await fetch(new URL(path,origin),{signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();}
const catalog=await get('/api/stocks?limit=1000');
if(!Array.isArray(catalog)||!catalog.length||catalog.length>=1000)throw new Error('Catalog empty or truncated');
const report={stocks:catalog.length,methods:[],comparisons:0,unavailable_comparisons:[],errors:[]};
for(const method of ['momentum','variability']){
  const first=parseRecommendations(await get(`/api/recommendations?method=${method}&page=1`),{method,mine:false});
  const seen=new Set(first.items.map(i=>i.symbol));
  const pages=Math.ceil(first.eligible_count/6);
  let next=2;
  async function worker(){while(next<=pages){const page=next++;
    const body=parseRecommendations(await get(`/api/recommendations?method=${method}&page=${page}`),{method,mine:false,page});
    if(body.latest_session!==first.latest_session||body.eligible_count!==first.eligible_count)throw new Error('Catalog changed during acceptance');
    for(const item of body.items){if(seen.has(item.symbol))throw new Error('Duplicate candidate');seen.add(item.symbol);}
  }}
  await Promise.all([worker(),worker()]);
  if(seen.size!==first.eligible_count)throw new Error('Missing ranked candidates');
  report.methods.push({method,eligible:seen.size,excluded:catalog.length-seen.size,as_of:first.latest_session,pages});
  process.stdout.write(`${method}: ${seen.size} ranked stocks across ${pages} pages passed\n`);
}
const groups=[];for(let i=0;i<catalog.length;i+=4)groups.push(catalog.slice(i,i+4).map(s=>s.symbol));
if(groups.at(-1).length===1)groups.at(-1).push(groups[0][0]);
let next=0;
async function compareWorker(){while(next<groups.length){const symbols=groups[next++];
  const chart=await get(`/api/compare?symbols=${symbols.join(',')}&range=1mo`);
  for(const method of ['momentum','variability']){
    const body=parseRecommendations(await get(`/api/recommendations?method=${method}&symbols=${symbols.join(',')}`),{method,mine:false,symbols});
    if(chart.stocks.some(s=>s.series_revision!==body.series_revisions[s.symbol]))throw new Error('Comparison revision mismatch');
    report.comparisons++;
    if(body.status==='unavailable')report.unavailable_comparisons.push({symbols,method,reason:body.reason});
  }
}}
await Promise.all([compareWorker(),compareWorker()]);
report.passed=true;
if(process.argv[3])await writeFile(process.argv[3],JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify(report,null,2)+'\n');
