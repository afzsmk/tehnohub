module.exports=async({p,click,wait,shot,put,lengths,assert,errors})=>{
 await p.setViewportSize({width:1366,height:768});
 const ev=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const ready=async()=>{await wait(300);await p.waitForFunction(()=>!KB.state.simSolverPending)};
 await ready();
 for(let i=0;i<2;i++){
 const res=await p.evaluate(async()=>{
 const dt=[],ids=new Set(),start=performance.now();let prev;
 document.getElementById('foldToggle').click();
 return await new Promise(resolve=>{function tick(t){
 const f=KB.state.foldFactor;
 if(f>0&&f<1){if(prev!=null)dt.push(t-prev);prev=t;ids.add(KB.three.liveScene().sheetGroup.children[0].id)}
 if((dt.length&&(f===1||f===0))||performance.now()-start>7500){
 dt.sort((a,b)=>a-b);resolve({end:f,count:dt.length,meshes:ids.size,p95:Math.round(dt[Math.floor(dt.length*.95)]),elapsed:Math.round(performance.now()-start)})
 }else requestAnimationFrame(tick)
 }requestAnimationFrame(tick)})
 });
 console.log('animation',res);assert.equal(res.end,i);assert.equal(res.meshes,1);await wait(600)
 }
 await ev('foldToggle');await wait(1100);await p.screenshot({path:'screenshots/motion.png'});await ev('foldToggle');await ready();
 for(const n of [0,1,50,99,100]){
 await p.evaluate(n=>{const el=document.querySelector('#foldProgressSlider');el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},n);
 assert.equal(await p.evaluate(()=>KB.state.foldFactor),n/100)
 }
 await ev('viewSide');await wait(1200);const dir=()=>p.evaluate(()=>{const {camera,controls}=KB.three.liveScene();return camera.position.clone().sub(controls.target).normalize().toArray()});
 const a=await dir();await ev('fit');await wait(600);const b=await dir();console.log(a,b);assert.ok(a.every((v,i)=>Math.abs(v-b[i])<.0001));
 await ev('viewReset');await wait(900);await ev('flatViewBtn');await click('#paper g[data-part="1"]');await ready();assert.equal(await p.evaluate(()=>KB.state.selectedBendIdx),1);
 await click('#bentViewBtn');await click('#unlink');await put('#height',80);await ready();await click('#check');
 await click('[data-step="3"]');await ev('simNextBtn');await ev('simNextBtn');await ready();
 assert.equal(await p.locator('#studio').getAttribute('data-stop'),'yes');
 await ev('release');await click('#card');await shot('badCard');assert.equal(await p.locator('#techCardDocument .tc-cell-angle').count(),0);
 await click('#techCardCloseBtn');await click('#design');await ev('resetShape');await ev('allow');await ready();
 await click('#general');await put('#angle0',120);await ready();
 const angles=await p.evaluate(()=>KB.app.calculateGeometry().bends[0]);console.log('120',angles);
 assert.equal(angles.finishedAngle,120);assert.equal(angles.bendAngleDeg,60);assert.ok(angles.loadBendDeg>60&&angles.loadedAngle<120&&angles.allowanceDeg<60);
 await click('#calc');await click('#nominal');await click('#close');assert.equal(await p.evaluate(()=>KB.app.calculateGeometry().bends[0].allowanceDeg),60);
 await click('#save');await wait(250);await click('#library');await click('.profile-item');await p.fill('#profileName','Новая кассета');await click('#renameDoc');await click('.profile-item');await click('#loadBtn');await ready();assert.equal(await p.evaluate(()=>KB.state.method),'nominal');
 await click('#release');await click('#card');await shot('card120');
 const card=await p.locator('#techCardDocument').innerText();assert.ok(card.includes('α BA 60')&&card.includes('BA 3')&&card.includes('BD '));await click('#techCardCloseBtn');
 await click('#design');await click('#general');await put('#angle0',60);await ready();assert.equal(await p.evaluate(()=>KB.state.simSolverResult.failure.kind),'angle');
 console.log('angles, stop, library, fit, linked SVG',errors)
}
