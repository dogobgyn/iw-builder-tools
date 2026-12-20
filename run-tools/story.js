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
