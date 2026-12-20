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
