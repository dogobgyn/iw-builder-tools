(() => {
'use strict';
if(!/(^|\.)infiniteworlds\.app$|\.infinite-worlds\.enterprise\.anvil\.app$/.test(location.hostname))return alert('Open an Infinite Worlds game first.');
const id='iw-illustration-kit';
if(document.getElementById(id))return;
const root=document.createElement('div');
root.id=id;
root.style.cssText='position:fixed;top:12px;right:12px;z-index:2147483647';
document.body.append(root);
const ui=root.attachShadow({mode:'open'});
ui.innerHTML=`<style>
:host{color-scheme:dark}section{width:290px;background:#182733;color:#eef5fb;padding:15px;border:1px solid #65828e;border-radius:13px;box-shadow:0 8px 32px #0006;font:14px/1.45 system-ui;text-align:left}
button,input{font:inherit;padding:5px 8px;border:0;border-radius:6px;background:#365066;color:white;margin:3px 1px;cursor:pointer}
button:disabled{opacity:.5;cursor:default}#go{background:#78e0c0;color:#102730;font-weight:700}input{width:54px}p{margin:8px 0;color:#d1e3eb}#close{float:right;margin:0}small{display:block;color:#a8c2cb;margin-top:6px}
</style><section><button id="close">Close</button><b>IW · Illustration prompts</b>
<p id="status" role="status">Start on an illustrated turn or open its wrench first.</p>
<button id="go">Capture current</button><button id="stop" disabled>Stop</button><br>
<button id="batch">Capture backwards</button> <input aria-label="Total turns including current" type="number" min="1" max="100" value="5"> turns
<p id="count">0 prompts</p><button id="json" disabled>Save JSON</button><button id="txt" disabled>Save text</button>
<small>Batch includes this turn and leaves you on the oldest visited. Keep this tab open. Download before closing.</small></section>`;
const $=s=>ui.querySelector(s),all=(el,s)=>Array.from(el.querySelectorAll(s)),visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
const text=e=>(e?.innerText||e?.textContent||'').trim();
const status=s=>$('#status').textContent=s;
const one=xs=>xs.length===1?xs[0]:null;
const wrench=()=>one(all(document,'[title="View/modify image instructions"] button,button[title="View/modify image instructions"]').filter(visible));
const caption=()=>text(wrench()?.closest('.flow-panel-gutter')?.querySelector('.anvil-label .label-text'));
const number=s=>Number(s.match(/^\s*\(?(\d+)\)?\s*:/)?.[1]||0);
const dialog=()=>one(all(document,'.modal-content,[role="dialog"],.modal').filter(visible).filter(e=>/illustration details/i.test(text(e))&&e.querySelector('.anvil-label')).filter(e=>!all(e,'.modal-content,[role="dialog"],.modal').some(x=>visible(x)&&x.querySelector('.anvil-label'))));
const buttons=(el,name)=>one(all(el,'button').filter(b=>visible(b)&&!b.disabled&&text(b)===name));
const blocked=()=>all(document,'.modal,[role="dialog"]').some(visible);
const records=[];
let busy=false,stop=false;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,error){
 for(let i=0;i<60;i++){if(stop)throw Error('Stopped.');const v=fn();if(v)return v;await pause(150)}
 throw Error(error);
}
function read(d,label){
 const data={turn:number(label)||null,subject:label,appearance:'',clothing:'',expressionPosition:'',setting:''};
 const fields={'appearance':'appearance','clothing':'clothing','expression/position':'expressionPosition','setting':'setting'};
 let key='',found=false;
 for(const el of all(d,'.anvil-label').filter(visible)){
  const value=text(el.querySelector('.label-text')||el);
  const h=value.toLowerCase().replace(/\s*\/\s*/g,'/').replace(/:$/,'');
  if(Object.hasOwn(fields,h)){key=fields[h];found=true;continue}
  if(['character data','situation data','illustration details'].includes(h))continue;
  if(!found&&value){data.subject=value;data.turn=data.turn||number(value)||null}
  if(key&&value)data[key]+=(data[key]?'\n':'')+value;
 }
 if(!(data.appearance||data.setting))throw Error('No prompt fields found. Leave the wrench open and check the labels.');
 return data;
}
function add(row){
 if(!records.some(x=>JSON.stringify(x)===JSON.stringify(row)))records.push(row);
 $('#count').textContent=records.length+' saved in tab · latest '+(row.turn||row.subject||'image');
 $('#json').disabled=$('#txt').disabled=false;
}
async function run(limit){
 if(busy)return;
 if(!Number.isInteger(limit)||limit<1||limit>100)return status('Choose 1 to 100 turns.');
 busy=true;stop=false;$('#go').disabled=$('#batch').disabled=$('#close').disabled=true;$('#stop').disabled=false;
 try{
  let expected=0;
  for(let i=0;i<limit;i++){
   if(stop)throw Error('Stopped.');
   let d=dialog(), manual=!!d;
   if(manual&&limit>1)throw Error('Close the dialog before a batch.');
   const label=caption(),n=number(label);
   if(expected&&n!==expected)throw Error('Unexpected turn. Check the game before continuing.');
   if(!d){
    if(blocked()||!wrench())throw Error('Open an illustrated turn or its wrench, then try again.');
    status('Reading '+(n?'turn '+n:'image')+'…');
    await wait(()=>wrench()&&!wrench().disabled&&!blocked(),'Image controls are still loading.');
    if(caption()!==label)throw Error('Image changed while loading.');
    wrench().click();
    d=await wait(dialog,'Open the wrench manually, then click Capture current.');
   }
   await pause(250);
   if(stop)throw Error('Stopped.');
   const row=read(d,label);
   if(n&&number(row.subject)&&number(row.subject)!==n)throw Error('Image still changing. Retry when settled.');
   add(row);
   if(!manual){
    const ok=buttons(d,'OK');
    if(!ok)throw Error('Captured. Close the dialog manually.');
    ok.click();
    await wait(()=>!blocked(),'Captured. Close the dialog manually.');
   }
   if(i+1===limit||n===1)break;
   if(!n)throw Error('Captured. Batch needs numbered image titles like (8): Scene.');
   await pause(450);
   if(stop)throw Error('Stopped.');
   const prev=buttons(document,'Previous turn');
   if(!prev||blocked()||caption()!==label)throw Error('Paused. Previous turn unavailable or image changed.');
   expected=n-1;status('Going to turn '+expected+'…');prev.click();
   await wait(()=>number(caption())===expected,'Paused. Check for a missing image or a changed turn label.');
   await pause(2200);
  }
  status('Capture complete. Save a file or capture more.');
 }catch(err){status(err.message)}
 finally{busy=false;$('#go').disabled=$('#batch').disabled=$('#close').disabled=false;$('#stop').disabled=true}
}
function save(ext){
 const sorted=records.slice().sort((a,b)=>(a.turn||0)-(b.turn||0));
 const body=ext==='json'?JSON.stringify(sorted,null,2):sorted.map(x=>[x.subject,...['appearance','clothing','expressionPosition','setting'].filter(k=>x[k]).map(k=>k+'\n'+x[k])].join('\n\n')).join('\n\n--------------------\n\n');
 const a=document.createElement('a');a.download='IW-prompts-'+Date.now()+'.'+ext;
 a.href=URL.createObjectURL(new Blob([body],{type:ext==='json'?'application/json':'text/plain;charset=utf-8'}));
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('#go').onclick=()=>run(1);$('#batch').onclick=()=>run($('input').valueAsNumber);
$('#stop').onclick=()=>{stop=true};$('#close').onclick=()=>{if(!records.length||confirm('Close and discard the in-tab copies? Downloaded files stay saved.'))root.remove()};
for(const ext of ['json','txt'])$('#'+ext).onclick=()=>save(ext);
})();
