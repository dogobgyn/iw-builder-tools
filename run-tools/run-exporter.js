(() => {
'use strict';
if(!/(^|\.)infiniteworlds\.app$|\.infinite-worlds\.enterprise\.anvil\.app$/.test(location.hostname))return alert('Open an Infinite Worlds game first.');
const id='iw-run-archive';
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
</style><section><button id="close">Close</button><b>IW · Run archive</b>
<p id="status">Start on the latest turn. Stay on this tab.</p>
<input type="number" value="100" min="1"> recent turns<br>
<label><input id="cost" type="checkbox" checked>Include credit details</label><br>
<label><input id="embed" type="checkbox" checked>Embed images if allowed</label><br>
<button id="go">Collect</button><button id="stop" disabled>Stop</button>
<p id="count">0 turns</p><button id="json" disabled>Save JSON</button><button id="txt" disabled>Save text</button>
<small>Includes spoilers and hidden trackers if enabled. Save before closing.</small></section>`;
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
async function costs(world,count,progress,stopped){
 const all=(s,d=document)=>[...d.querySelectorAll(s)].filter(e=>e.getClientRects().length);
 const btn=(t,d)=>all('button',d).find(e=>e.innerText.trim()===t);
 const modal=()=>all('.modal-content').at(-1);
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function wait(fn){for(let i=0;i<80;i++){const x=fn();if(x)return x;await sleep(150)}throw Error('Credit activity did not finish loading.')}
 let dlg=modal();
 if(!dlg){
  if(!btn('Credit activity'))all('button[title*="credits,"]')[0]?.click();
  (await wait(()=>btn('Credit activity'))).click();
  dlg=await wait(modal);
 }
 if(!dlg.innerText.includes('Credit activity'))throw Error('Close other dialogs first.');
 const rows=()=>all('.anvil-role-credit-activity-row',dlg);
 const list=()=>rows().map(x=>x.innerText.trim());
 await wait(()=>rows().length);
 let target=count,opened;
 try{
 for(let j=0;j<500&&target>0&&!stopped();j++){
  if(j>=rows().length){
   const more=btn('Show more',dlg);if(!more)break;
   more.click();await wait(()=>rows().length>j||stopped());if(stopped())break;await sleep(300);
  }
  const row=rows()[j];if(!row)break;
  const n=Number(row.innerText.match(/^Turn (\d+):/)?.[1]);
  if(!n||n>target)continue;
  function details(){
   for(let x=row.parentElement;x&&x!==dlg;x=x.parentElement){
    if(x.querySelectorAll('.anvil-role-credit-activity-row').length>1)break;
    if(btn('Cost breakdown',x))return x;
   }
  }
  if(!details())row.click();
  const item=await wait(details);
  const lines=item.innerText.split('\n').map(x=>x.trim()).filter(Boolean);
  if(!lines.includes(world))continue;
  if(n!==target)throw Error('History gap at turn '+target+'. Check for separate runs.');
  btn('Cost breakdown',item).click();
  const d=opened=await wait(()=>modal()!==dlg&&modal()?.innerText.includes('Total turn cost')&&modal());
  for(const b of all('button',d))if(/^(Inputs|Outputs|Images|Thinking):/.test(b.innerText)){b.click();await sleep(130)}
  await sleep(300);
  const raw=d.innerText.split('Total turn cost:').pop().split('\nOK')[0].trim();
  const cost={turn:n,model:lines.find(x=>x.startsWith('AI model:'))?.slice(9).trim(),date:lines.find(x=>/\d{4},/.test(x)),total:parseFloat(raw),free:/free turn/i.test(row.innerText),raw:'Total turn cost: '+raw};
  let group;
  for(const line of raw.split('\n')){
   const m=line.match(/^(.+?):\s*([\d.]+)/);if(!m)continue;
   if(['Inputs','Outputs','Images'].includes(m[1]))group=cost[m[1]]={total:+m[2]};
   else if(group)group[m[1]]=+m[2];
  }
  progress(cost);target--;
  btn('OK',d).click();await wait(()=>modal()===dlg);opened=null;await sleep(220);
 }
 }finally{
 if(opened&&modal()===opened){btn('OK',opened)?.click();await sleep(450)}
 if(modal()===dlg)btn('OK',dlg)?.click()
 }
}
const kit={formatVersion:2,character:null,turns:[],costs:[],warnings:[]};
const labels=()=>all(document,'.label-text,.anvil-rich-text').filter(visible);
const header=()=>labels().find(x=>/, turn \d+$/i.test(text(x)));
const current=()=>Number(text(header()).match(/, turn (\d+)$/i)?.[1]);
const control=t=>all(document,'[title^="'+t+'"] button,button[title^="'+t+'"]').find(visible);
const sections=['Tracked Items','Hidden Tracked Items','Secret Info'];
const switches=['Show information on tracked items','Show hidden tracked items','Reveal secret information'];
const shown=i=>labels().some(e=>text(e)===sections[i]);
const panelState=()=>sections.map((_,i)=>shown(i));
async function show(i,on){
 if(shown(i)===on)return true;
 const b=control(i===2&&!on?'Hide secret information':switches[i]);
 if(!b||b.disabled)return false;
 b.click();
 for(let j=0;j<20;j++){await pause(100);if(shown(i)===on)return true}
 return false;
}
async function restore(state){
 for(const on of [false,true])for(let i=0;i<3;i++)if(state[i]===on)await show(i,on);
}
function tracker(e){
 const c=e.cloneNode(true);
 c.querySelectorAll('br').forEach(b=>b.replaceWith('\n'));
 const prior=c.cloneNode(true);
 c.querySelectorAll('s,del').forEach(x=>x.remove());
 prior.querySelectorAll('em,ins').forEach(x=>x.remove());
 const current=c.textContent.trim(),previous=all(e,'s,del').map(text);
 return {name:text(e.querySelector('span'))||current.split(':')[0],current,previous,
  previousDisplay:previous.length||e.querySelector('em,ins')?prior.textContent.trim():null,display:text(e)};
}
const picture=()=>all(document,'.iw-turn-picture img,img.iw-turn-picture').find(visible);
async function readTurn(n){
 const elements=labels(),ix=elements.indexOf(header());
 const story=elements.slice(ix+1).find(e=>e.matches('.anvil-rich-text')&&!e.matches('.anvil-role-iw-tracked-item-value'));
 if(!story||current()!==n)throw Error('Turn changed or story unavailable');
 const row={turn:n,action:elements.slice(ix+1,elements.indexOf(story)).map(text).join('\n'),story:text(story),options:all(document,'.anvil-role-option-button button').filter(visible).map(text),warnings:[]};
 const img=picture();
 row.imageUrl=row.image=img?.currentSrc||img?.src||null;
 row.imageSelection=elements.map(text).find(t=>/^Image \d+\/\d+$/.test(t));
 if(!row.image)row.warnings.push('No selected turn image');
 const prev=panelState();
 try{
 for(const [i,key] of ['trackers','hiddenTrackers','secretInfo'].entries()){
  if(stop)throw Error('Stopped.');
  if(!await show(i,true)){row.warnings.push(sections[i]+' unavailable');continue}
  await pause(160);
  const els=labels(),h=els.findIndex(e=>text(e)===sections[i]);
  if(h<0){row.warnings.push(sections[i]+' closed');continue}
  if(i===2){row[key]=text(els[h+1]);continue}
  row[key]=[];
  for(const e of els.slice(h+1)){
   if(!e.matches('.anvil-rich-text'))break;
   row[key].push(tracker(e));
  }
  if(!row[key].length)row.warnings.push('No rows for '+sections[i]);
 }
 return row;
 }finally{await restore(prev)}
}
async function debugFor(row){
 const b=control('World debug tools');
 if(!b||b.disabled)throw Error('World debug tools unavailable');
 b.click();
 const d=await wait(()=>all(document,'.modal-content').find(x=>visible(x)&&text(x).includes('World debug tools')),'Debug dialog unavailable');
 try{
 const debug=row.debug={};
 for(const [key,title] of Object.entries({evaluation:'Evaluation',pawScript:'PawScript',triggers:'Triggers',activeInstructions:'Active instructions'})){
  const button=all(d,'button').find(x=>visible(x)&&text(x).split(' (')[0]===title);
  if(!button||button.disabled)continue;
  const before=text(d).split('\n');
  button.click();
  for(let i=0;i<12;i++){await pause(110);if(text(d)!==before.join('\n'))break}
  await pause(180);
  const after=text(d).split('\n');
  let l=0,r=0;
  while(l<before.length&&before[l]===after[l])l++;
  while(r<before.length-l&&before.at(-1-r)===after.at(-1-r))r++;
  debug[key]=after.slice(l,after.length-r).join('\n').trim();
 }
 row.evaluation=debug.evaluation||null;
 if(!row.evaluation)row.warnings.push('No evaluation displayed');
 }finally{buttons(d,'OK')?.click();await pause(480)}
}
async function keepImage(url){
 if(!url||!url.startsWith('https://'))return url;
 try{
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4500)});
 if(!r.ok||!/^image\/(png|jpeg|webp|avif)/i.test(r.headers.get('content-type')))return url;
 const blob=await r.blob();
 return await new Promise(resolve=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=()=>resolve(url);f.readAsDataURL(blob)});
 }catch{return url}
}
async function promptFor(row){
 const label=caption();
 if(!wrench()){row.warning='No visible image wrench';return}
 if(number(label)&&number(label)!==row.turn)throw Error('Image and turn disagree');
 await wait(()=>wrench()&&!wrench().disabled&&!blocked(),'Still loading');
 wrench().click();
 const d=await wait(dialog,'Wrench unavailable');
 try{
 await pause(300);
 const prompt=read(d,label);
 if(prompt.turn&&prompt.turn!==row.turn)throw Error('Mismatched prompt');
 row.prompt=prompt;
 row.imageDetails=text(d);
 }finally{buttons(d,'OK')?.click();await pause(420)}
}
async function collect(count,withCosts){
 const start=current();
 if(!start||blocked()||busy||!Number.isInteger(count)||count<1)return status('Open the current game, close dialogs and choose a turn count.');
 if(buttons(document,'Next turn')||buttons(document,'Return to present turn'))return status('Start on the most recent turn.');
 if(kit.turns.length)return status('Save and reopen the panel for a new run.');
 busy=true;stop=false;
 $('#go').disabled=$('#close').disabled=true;$('#stop').disabled=false;
 kit.title=text(header()).replace(/, turn \d+$/i,'');
 kit.latestTurn=start;const original=panelState();const last=Math.max(1,start-count+1),done=()=>$('#count').textContent=kit.turns.length+' turns · '+kit.costs.length+' costs';
 try{
 const b=control('Show details of your character');
 if(b){
 b.click();const d=await wait(()=>all(document,'.modal-content').find(visible),'Character information unavailable');
 await pause(300);
 kit.character={portraitUrl:d.querySelector('img')?.src||null,details:text(d).replace(/\nOK$/,''),portrait:d.querySelector('img')?.src||null};
 buttons(d,'OK')?.click();await pause(520);
 if($('#embed').checked)kit.character.portrait=await keepImage(kit.character.portrait);
 }
 for(let n=start;n>=last;n--){
 if(stop)break;
 status('Reading turn '+n);
 if(current()!==n||blocked())throw Error('Unexpected turn or dialog');
 const row=await readTurn(n);
 try{await debugFor(row)}catch(e){row.warnings.push(e.message);if(blocked())throw e}
 try{await promptFor(row)}catch(e){row.warning=e.message;if(blocked())throw e}
 if($('#embed').checked)row.image=await keepImage(row.image);
 if(current()!==n)throw Error('Turn changed while reading');
 if(row.warning)row.warnings.push(row.warning);
 if(row.warnings.length)kit.warnings.push('Turn '+n+' '+row.warnings.join(', '));
 kit.turns.unshift(row);done();
 if(n===last||stop)break;
 const prev=buttons(document,'Previous turn');
 if(!prev)throw Error('Previous turn unavailable');
 prev.click();
 await wait(()=>current()===n-1,'Waiting for previous turn timed out');
 await pause(2200);
 }
 }catch(e){kit.warnings.push(e.message)}
 finally{
 const back=buttons(document,'Return to present turn');
 if(back&&!blocked()){back.click();for(let i=0;i<65&&current()!==start;i++)await pause(200);await pause(700)}
 if(current()===start&&!blocked())await restore(original);
 if(current()!==start)kit.warnings.push('Check current turn manually');
 }
 if(withCosts&&!stop&&!blocked()&&kit.turns.length){
 status('Reading credit activity…');
 try{
 const name=kit.character?.details.split('\n')[0];
 const world=name&&kit.title.endsWith(' - '+name)?kit.title.slice(0,-name.length-3):kit.title.split(' - ')[0];
 await costs(world,start,c=>{kit.costs.unshift(c);done();status('Reading costs through turn '+c.turn)},()=>stop||kit.costs.length>=kit.turns.length);
 }catch(e){kit.warnings.push(e.message)}
 if(kit.costs.length!==kit.turns.length)kit.warnings.push('Incomplete costs');
 }
 if($('#embed').checked&&kit.turns.some(x=>x.image?.startsWith('https:')))kit.warnings.push('Some hosts allowed links only.');
 if(kit.turns.some(x=>!x.prompt))kit.warnings.push('Some prompts unavailable');
 status((stop?'Stopped. ':'Finished. ')+kit.warnings.join(' '));
 $('#json').disabled=$('#txt').disabled=!kit.turns.length;
 $('#close').disabled=false;$('#stop').disabled=true;busy=false;
}
function save(ext){
 const body=ext==='json'?JSON.stringify(kit,null,2):[kit.title,kit.character?.details,...kit.turns.map(t=>[
 'TURN '+t.turn,t.action,t.story,...Object.entries(t.debug||{}).map(([k,v])=>k+'\n'+v),...t.options.map(x=>'Option: '+x),'Secret Info',t.secretInfo,...['trackers','hiddenTrackers'].flatMap(k=>[k,...(t[k]||[]).map(x=>x.current+(x.previousDisplay?' [previous: '+x.previousDisplay+']':''))]),t.image?.startsWith("data:")?"[Embedded in JSON]":t.image,...Object.values(t.prompt||{}),kit.costs.find(c=>c.turn===t.turn)?.raw].filter(Boolean).join('\n\n')),...kit.warnings].join('\n\n-----------------\n\n');
 const a=document.createElement('a');a.download='IW-run-'+Date.now()+'.'+ext;
 a.href=URL.createObjectURL(new Blob([body],{type:ext==='json'?'application/json':'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('input').value=current()||100;
$('#go').onclick=()=>collect($('input').valueAsNumber,$('#cost').checked);
$('#stop').onclick=()=>{stop=true};
$('#close').onclick=()=>{if(!kit.turns.length||confirm('Discard in-tab data? Save first.'))root.remove()};
for(const ext of ['json','txt'])$('#'+ext).onclick=()=>save(ext);
})();
