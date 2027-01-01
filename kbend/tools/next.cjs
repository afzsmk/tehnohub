module.exports=async({p,click,wait,shot,put,lengths,assert,errors})=>{
 const ready=async()=>{await wait(300);await p.waitForFunction(()=>!KB.state.simSolverPending)};
 const ev=async id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const status=async()=>p.evaluate(()=>{let r=KB.state.simSolverResult;return [r.isFeasible,r.sequence.length,r.failure,r.message]});
 const dl=async(s,yes=false)=>{const waitFor=p.waitForEvent('download');await click(s);if(yes)await click('#allow');return require('fs').readFileSync(await (await waitFor).path())};
 await p.setViewportSize({width:1366,height:768});await shot('laptop');
 assert.equal(await p.evaluate(()=>KB.state.manualDie),null);
 const label=()=>p.locator('#foldToggle').innerText().then(s=>s.trim());
 assert.equal(await label(),'Развернуть');
 for(const chip of await p.locator('#metrics>div').all()){
 await chip.hover();
 const tip=p.locator('#metricTip');
 await tip.waitFor({state:'visible',timeout:3000});
 const text=await tip.innerText();console.log(text);assert.doesNotMatch(text,/undefined|NaN|Infinity/);
 await chip.click();await p.mouse.move(10,10);assert.ok(await tip.isVisible());
 await p.keyboard.press('Escape');assert.ok(await tip.isHidden())
 }
 await click('#release');await shot('flat');
 const data=await dl('#export',true),digest=require('crypto').createHash('sha256').update(data).digest('hex');
 console.log('DXF',digest);assert.equal(digest,'17bf6abb657d6efdfba2bbf8b6089e880311e933caf1975b42c755ded055584d');
 await click('#card');await shot('card');await click('#techCardCloseBtn');
 await click('#design');await click('[data-index="1"]');await click('#unlink');await put('#height',80);await ready();
 let st=await status();console.log(st);assert.equal(st[1],4);assert.equal(st[2].kind,'bed');
 await click('#check');await click('#seeStop');await shot('bed');
 await ev('editStop');await put('#height',8);await ready();st=await status();console.log(st);assert.equal(st[2].kind,'die_support');
 await click('#check');await click('#seeStop');await shot('short');
 await ev('design');await ev('resetShape');await click('#allow');await ready();
 await click('#openDie');await shot('die');await click('#catPunch');await shot('punch');await click('#close');
 await p.keyboard.press('F1');await shot('help');await click('#close');await click('#calc');await shot('calc');await click('#nominal');await click('#close');
 await ready();await click('#undo');await ready();
 console.log('Fold',await p.evaluate(async()=>{
 let frames=0,ids=new Set(),start=performance.now();
 document.getElementById('foldToggle').click();
 return await new Promise(resolve=>{function tick(){
 if(KB.state.foldFactor>0&&KB.state.foldFactor<1){frames++;ids.add(KB.three.liveScene().sheetGroup.children[0].id)}
 if(KB.state.foldFactor===0||performance.now()-start>6000)resolve([KB.state.foldFactor,frames,ids.size,Math.round(performance.now()-start)]);else requestAnimationFrame(tick)
 }tick()})
 }));
 assert.equal(await label(),'Свернуть');
 await click('#foldToggle');await wait(860);assert.match(await label(),/Пауза/);await ev('foldToggle');await shot('partial');await ev('foldToggle');await wait(2800);
 await click('#save');await wait(250);await click('#library');await click('.profile-item');await click('#copyDoc');await shot('docs');await click('#close');
 await click('#modeProfileBtn');await ready();await shot('linear');await click('#flatViewBtn');await shot('linearFlat');
 console.log('done',errors);
}
