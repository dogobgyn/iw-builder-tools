"use strict";
const fs=require("fs"),vm=require("vm"),assert=require("assert/strict");
const installer=fs.readFileSync("Install.html","utf8");
const script=decodeURIComponent(installer.match(/href='javascript:([^']+)'/)[1]);
const controls={},ui={querySelector:s=>controls[s]??={}};
const el=(innerText,click)=>({innerText,click,getClientRects:()=>[1],querySelector:()=>null,querySelectorAll:()=>[]});
let turn=8,modal,file;
const title=()=> "("+turn+"): Test";
const ok=el("OK",()=>modal=null);
const open=()=>{
 const labels=[title(),...(turn===7?["Character data"]:[]),"Appearance","SCENE:\n<id_1> at tea",...(turn===7?["Clothing","Blue","Situation data","Expression/position","Smiling"]:[]),"Setting",turn===7?"Hall":""].map(x=>el(x));
 modal=el("Illustration details");
 modal.querySelector=s=>s===".anvil-label"?labels[0]:null;
 modal.querySelectorAll=s=>s===".anvil-label"?labels:s==="button"?[ok,el("Edit details",()=>assert.fail())]:[];
};
const wrench=el("",open);
wrench.closest=()=>({querySelector:()=>el(title())});
const prev=el("Previous turn",()=>turn--);
const document={getElementById:()=>null,body:{append(){}},createElement:()=>({style:{},attachShadow:()=>ui,click(){},remove(){}}),
 querySelectorAll:s=>s.includes("View/modify")?[wrench]:s.includes(".modal")&&modal?[modal]:s==="button"?[prev,el("Regenerate turn",()=>assert.fail())]:[]};
vm.runInNewContext(script,{location:{hostname:"infiniteworlds.app"},document,getComputedStyle:()=>({visibility:"visible"}),setTimeout:f=>f(),Blob,URL:{createObjectURL:b=>file=b,revokeObjectURL(){}}});
(async()=>{
 ui.querySelector("input").valueAsNumber=2;
 await controls["#batch"].onclick();
 assert.equal(turn,7);assert.equal(modal,null);
 open();await controls["#go"].onclick();assert.ok(modal);
 controls["#json"].onclick();
 const data=JSON.parse(await file.text());
 assert.equal(data.length,2);assert.equal(data[0].turn,7);
 assert.equal(data[0].expressionPosition,"Smiling");assert.equal(data[0].clothing,"Blue");
 assert.equal(data[0].setting,"Hall");assert.equal(data[1].setting,"");
 assert.equal(data[1].appearance,"SCENE:\n<id_1> at tea");
 controls["#txt"].onclick();assert.match(await file.text(),/\(8\): Test/);
 console.log("PASS: installer, batch, manual capture, deduplication, character and scene fields, JSON and text");
})();
