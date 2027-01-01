module.exports=async({p,click,wait,shot,put,lengths,assert,errors})=>{
 const status=()=>p.locator('#simStatusText').textContent();
 const dl=async s=>{const [f]=await Promise.all([p.waitForEvent('download'),click(s)]);return require('fs').readFileSync(await f.path())};
 assert.match(await status(),/Г4\[195\]/);
 await p.setViewportSize({width:1366,height:768});await shot('laptop');
 await click('#sheet');await put('#geometry tr:nth-child(1) [data-key="flangeLength.0"]',39);
 assert.deepEqual(await lengths(),[39,20,39,20,39,20,39,20]);
 await click('#undo');await click('#general');await wait(400);
 if(process.argv[2]!=='tail'){
 await click('#research');await shot('comparison');await p.selectOption('#compareV','22');await click('#close');
 assert.equal(await p.evaluate(()=>KB.app.calculateGeometry().V),16);
 await click('#calc');await click('#close');
 await click('#release');await wait(1500);await shot('flat');
 const pending=p.waitForEvent('download');await click('#export');await click('#allow');const data=require('fs').readFileSync(await (await pending).path());
 const digest=require('crypto').createHash('sha256').update(data).digest('hex');
 console.log('DXF',digest);assert.equal(digest,'17bf6abb657d6efdfba2bbf8b6089e880311e933caf1975b42c755ded055584d');
 await click('#log');await p.fill('#actual','90.1');await click('#record');assert.match((await dl('#getLog')).toString(),/90.1/);await click('#close');
 await click('#design');await wait(1500);
 await put('#size0',40);await put('#size1',25);
 assert.deepEqual(await lengths(),[40,25,40,25,40,25,40,25]);
 await click('[data-index="1"]');await click('#unlink');await put('#height',30);
 assert.deepEqual(await lengths(),[40,30,40,25,40,25,40,25]);
 await click('#undo');assert.equal((await lengths())[1],25);await click('#redo');assert.equal((await lengths())[1],30);
 console.log('Связи, исключение и история работают');
 await p.fill('#docName','Альфа');await click('#save');await wait(250);await p.fill('#docName','Бета');await click('#library');await click('.profile-item');await click('#close');await wait(220);
 await click('#release');await click('#card');await p.waitForSelector('#techCardOverlay.show');
 assert.match(await p.locator('#techCardOverlay').innerText(),/Бета/);
 await click('#techCardCloseBtn');await click('#design');await wait(1600);
 await click('#library');await click('.profile-item');await click('#loadBtn');await wait(400);
 assert.equal(await p.locator('#docName').inputValue(),'Альфа');
 await put('#size1',24);
 assert.deepEqual(await lengths(),[40,30,40,24,40,24,40,24]);
 await click('#dims [data-edit="width"]');await put('#value',330);
 assert.equal(await p.locator('#widthX').inputValue(),'330');
 await click('[data-index="1"]');await wait(400);await shot('face');
 await click('#dims [data-add="top"]');await p.fill('#draftLen','16');await shot('edge');await click('#dismiss');assert.equal((await lengths()).length,8);
 await click('[data-edge="top"]');await click('#accept');assert.equal((await lengths()).length,9);await click('#erase');assert.equal((await lengths()).length,8);
 }
 await click('#split');await wait(700);await click('#axisX');await shot('split');await click('#sketch [data-edit="width"]');await put('#value',300);
 await click('#bentViewBtn');await click('#general');await put('#size0',35);await put('#size1',20);
 await click('#resetShape');await click('#allow');await wait(800);
 await click('#check');await wait(650);await click('[data-step="0"]');await shot('process');await click('#simDoneBtn');await click('#design');await wait(600);
 await click('#visibility');await click('#viewPunchBtn');await click('#mute');await p.keyboard.press('f');assert.equal(await p.evaluate(()=>KB.state.partTurned),true);await click('#mute');await click('#viewPunchBtn');
 await click('#modeProfileBtn');await click('[data-preset="U"]');await shot('profile');
 assert.match(await p.locator('#docName').inputValue(),/П-образный/);
 await click('#addBendBtn');await click('#convertTo3DBtn');await wait(350);assert.equal((await lengths()).length,3);
 console.log('Проверены рёбра, сечение, инструмент и перенос в 3D');
 for(const k of ['box','tray_inward','lid_tabs','cassette']){
 await p.selectOption('#samples',k);await wait(350);console.log(k,await status());
 }
 await click('#modeProfileBtn');
 for(const k of ['angle','U','Z','korob','shlyapny','shveller']){
 await click('[data-preset="'+k+'"]');await wait(350);console.log(k,await status());
 }
 await click('#modeBoxBtn');await click('#general');await put('#size1',8);
 await click('#check');await wait(450);assert.ok(await p.locator('#issues [data-problem]').count());
 await click('#issues [data-problem]');await wait(350);assert.equal(await p.locator('#studio').getAttribute('data-view'),'split');
 await click('#check');await click('#issues [data-fix]');await wait(350);assert.ok((await lengths())[1]>8);
 await click('#design');await click('#general');await put('#angle0',45);
 assert.equal(await p.locator('#angle0').inputValue(),'90');
 await click('#viewHelp');await p.waitForSelector('#guide');await click('#close');
 console.log('OK',errors);
}
