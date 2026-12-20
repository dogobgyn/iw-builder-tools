const cp=require('node:child_process'),rl=require('node:readline'),fs=require('fs');
const path=require('node:path'),os=require('node:os');
const title=process.argv[2];
if(!title||title==='--help'){
 console.log('node collect.cjs "Exact world title" [output-directory]');
 process.exit(title?0:1);
}
const dir=path.resolve(process.argv[3]||path.join(os.homedir(),'IW-runs'));
const pkg=path.join(__dirname,'node_modules','chrome-devtools-mcp');
const cli=path.resolve(pkg,require(path.join(pkg,'package.json')).bin['chrome-devtools-mcp']);
const server=cp.spawn(process.execPath,[cli,'--autoConnect','--no-usage-statistics','--no-performance-crux'],{stdio:['pipe','pipe','pipe'],windowsHide:true});
server.once('exit',()=>{for(const resolve of pending.values())resolve('');pending.clear()});let seq=0;const pending=new Map();
const request=(method,params)=>new Promise(resolve=>{const id=++seq;pending.set(id,resolve);server.stdin.write(JSON.stringify({jsonrpc:'2.0',method,params,id})+'\n')});
const timer=setTimeout(()=>server.kill(),3600000);
rl.createInterface({input:server.stdout}).on('line',line=>{const r=JSON.parse(line);pending.get(r.id)?.(r.result?.content?.map(x=>x.text).join('\n')||'')});
const call=(name,args={})=>request('tools/call',{name,arguments:args});
(async()=>{
 await request('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'iw-check',version:'1'}});
 server.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
 const pages=await call('list_pages');
 const ids=pages.split('\n').filter(t=>/https:\/\/([\w-]+\.)*infiniteworlds\.app\//i.test(t)).map(t=>+t.split(':')[0]);
 if(!ids.length)throw Error('No IW tabs accessible. Check Chrome remote debugging.');
 const selected=ids.filter(id=>pages.split('\n').some(line=>line.startsWith(id+':')&&line.includes('[selected]')));
if(selected.length!==1)throw Error('Select a single IW game tab in Chrome.');
for(const id of selected){
const read=async fn=>{
 const res=await call("evaluate_script",{pageId:id,function:fn});
 const m=res.match(/\x60{3}json\s*([\s\S]*?)\x60{3}/);if(!m)return null;return JSON.parse(m[1])
};
if(!await read("()=>document.visibilityState==='visible' && document.body.innerText.startsWith("+JSON.stringify(title+' - ')+") && !document.getElementById('iw-run-archive')"))throw Error('Check the selected game title and close any existing archive panel.');
const code=fs.readFileSync(path.join(__dirname,'run-exporter.js'),'utf8').replace('const kit={','const kit=root.archiveData={');
if(!code.includes('root.archiveData='))throw Error('Exporter changed');
const started=await read("()=>{"+code+";const s=document.getElementById('iw-run-archive').shadowRoot;s.querySelector('#go').click();return s.querySelector('#go').disabled}");
if(!started)throw Error('Check the archive panel and active game');
let ready=0;
while(!ready){
 await new Promise(resolve=>setTimeout(resolve,3000));
 const status=await read("()=>{const r=document.getElementById('iw-run-archive'),s=r?.shadowRoot;return s&&[s.querySelector('#go').disabled,s.querySelector('#status').innerText,s.querySelector('#json').disabled?0:JSON.stringify(r.archiveData).length]}");
 if(!status||(!status[0]&&!status[2]))throw Error(status?.[1]||'Archive closed');
 console.log(status[1]);ready=status[2];
}
let s='';
while(s.length<ready){
 const part=await read("()=>JSON.stringify(document.getElementById('iw-run-archive').archiveData).slice("+s.length+","+(s.length+15000)+")");
 if(!part)throw Error('Empty part');s+=part
}
const k=JSON.parse(s);

fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,'IW-run-'+Date.now()+'.json');fs.writeFileSync(file,s,{flag:'wx'});console.log(file);
console.log(k.turns.length,k.costs.length,k.warnings);break;
}
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>{clearTimeout(timer);server.kill()});
