const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');

async function collect(browser,file,documents){
 const page=await browser.newPage({offline:true,viewport:{width:1366,height:768}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 if(documents)await page.addInitScript(docs=>{
  localStorage.setItem('kbend_profiles',JSON.stringify([docs[0]]));
  localStorage.setItem('bender_profiles',JSON.stringify([docs[1]]));
 },documents);
 await page.goto(pathToFileURL(path.resolve(file)).href);
 await page.waitForFunction(()=>window.KB?.app&&!KB.state.simSolverPending);
 const layout=[];
 for(const width of [1440,1366,1024,760,390]){
  await page.setViewportSize({width,height:800});
  await page.waitForTimeout(350);
  layout.push(await page.evaluate(()=>[...document.querySelectorAll('#studio header,#panel,#views,#cam,#fold,#metrics>div,#scene,#pair,#studio footer')].map(e=>{
   const {x,y,width,height}=e.getBoundingClientRect();
   return [e.id,x,y,width,height,getComputedStyle(e).backgroundColor]
  })))
 }
 const result=await page.evaluate(async docs=>{
  const {app,state:s,model,ui}=KB,records=[],saved=[];
  const id=k=>document.getElementById(k);
  const capture=()=>{
   const g=app.calculateGeometry(),d=app.getProfileDims();
   const fp=s.mode==='box'?model.flatPattern.computeFlatPattern(s.sheetTree,g):null;
   const dxf=fp?KB.export.dxf.buildTree(fp):KB.export.dxf.build(g,d,model.geometry.computeFlatLength(g,d),+id('bendLength').value);
   records.push([g,dxf])
  };
  if(docs){
   const list=ui.profiles.getProfiles();
   if(list.length!==2)throw Error('Import failed');
   for(const doc of list){
    id('profileName').value=doc.name;ui.profiles.loadSelected();
    if(s.mode!==doc.mode)throw Error('Load failed');
    capture()
   }
   return {records}
  }
  async function save(name){
   id('profileName').value=name;await ui.profiles.saveCurrent();
   saved.push(ui.profiles.getProfiles().find(p=>p.name===name))
  }
  await save('Box');
  function sweep(){
   for(const method of ['legacy','nominal'])for(const option of id('material').options)
    for(const thickness of [0.5,2,4,7])for(const die of [null,16]){
     s.method=method;id('material').value=option.value;id('thickness').value=thickness;s.manualDie=die;
     capture()
    }
   s.method='legacy';id('material').value='steel';id('thickness').value=2;s.manualDie=null
  }
  for(const name of ['cassette','box','tray_inward','lid_tabs']){
   id('samples').value=name;id('samples').dispatchEvent(new Event('change'));sweep()
  }
  id('modeProfileBtn').click();
  for(const button of document.querySelectorAll('#profilePresets [data-preset]')){button.click();sweep()}
  await save('Profile');
  return {records,saved}
 },documents);
 assert.deepEqual(errors,[]);
 await page.close();
 return {layout,docs:result.saved,records:result.records.map(row=>hash(JSON.stringify(row)))}
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const files=[process.argv[2],'K-Bend-Studio-Next.html'];
 const before=await collect(browser,files[0]),after=await collect(browser,files[1]);
 assert.deepEqual(after.records,before.records);
 console.log('Geometry and DXF matches',after.records.length);
 const old=await collect(browser,files[0],before.docs),current=await collect(browser,files[1],before.docs);
 assert.deepEqual(current.records,old.records);
 console.log('Imported documents',current.records.length);
 assert.deepEqual(after.layout,before.layout);
 console.log('Layout matches',after.layout.length);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
