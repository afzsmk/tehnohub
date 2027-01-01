const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('path'),fs=require('fs');
(async()=>{
 fs.mkdirSync('screenshots',{recursive:true});
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const p=await browser.newPage({offline:true,viewport:{width:1440,height:900}});
 p.setDefaultTimeout(45000);
 p.setDefaultNavigationTimeout(90000);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});p.on('dialog',d=>d.accept());
 const click=s=>p.locator(s).first().click(), wait=ms=>p.waitForTimeout(ms),shot=async name=>{await wait(800);await p.screenshot({path:path.join('screenshots',name+'.png'),timeout:85000})};
 const put=async(s,v)=>{await p.fill(s,''+v);await p.press(s,'Enter');await wait(220)};
 const lengths=()=>p.evaluate(()=>KB.model.tree.listBends(KB.state.sheetTree).map(b=>b.flangeLength));
 try{
 await p.goto(require('url').pathToFileURL(path.resolve('K-Bend-Studio-Next.html')).href);
 await wait(800);
 console.log(await p.evaluate(()=>[document.title,document.querySelector('#simStatusText')?.textContent,...['#drawingArea','#panel','#metrics','#scene','#cam','#views','#geometry'].map(s=>{let e=document.querySelector(s);return e?[s,e.clientWidth,e.clientHeight,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]:s})]));
 await shot('preview');assert.deepEqual(errors,[]);
 if(process.argv[2]==='short')return;
 if(process.argv[2]==='verify'){await require('./tools/verify.cjs')({p,click,wait,shot,put,lengths,assert,errors});assert.deepEqual(errors,[]);return}
 if(process.argv[2]==='next'){await require('./tools/next.cjs')({p,click,wait,shot,put,lengths,assert,errors});assert.deepEqual(errors,[]);return}
 await require(process.argv[2]==='extra'?'./tools/extra.cjs':'./tools/scenarios.cjs')({p,click,wait,shot,put,lengths,assert,errors});
 assert.deepEqual(errors,[]);
 }catch(e){console.error(e.stack);process.exitCode=1;await shot('debug')}
 finally{await browser.close()}
})()
