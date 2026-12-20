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
