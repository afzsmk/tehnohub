const S=KB.state, T=KB.model.tree, E=KB.ui.treeEditor, C=KB.simulation.controller;
const $=id=>document.getElementById(id), q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const safe=KB.ui.techCard.escape, fmt=(n,d=1)=>Number(n.toFixed(d)).toString().replace('.',',');
const paths={
 folder:'M2 19V5h8l2 3h10v11Z', save:'M4 3h13l4 4v14H3V3h1M7 3v6h9V3M7 21v-8h10v8',
 undo:'M3 10h11a6 6 0 0 1 0 12h-2M9 4l-6 6 6 6',redo:'M21 10H10a6 6 0 0 0 0 12h2M15 4l6 6-6 6',
 download:'M4 16v5h16v-5M12 3v13m-5-5 5 5 5-5',file:'M5 2h10l4 4v16H5ZM14 2v6h5M9 12h6m-6 4h6',
 cube:'M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5M12 12v10',
 flat:'M2 5h20v14H2ZM8 5v3m0 3v3m0 3v2M16 5v3m0 3v3m0 3v2',
 section:'M2 5h4v14h12V5h4',split:'M2 4h20v16H2ZM12 4v16',
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',more:'M12 4v16M4 12h16',minus:'M4 12h16',
 fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',layers:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
 base:'M2 12 12 6l10 6-10 6Z',flange:'M2 6v9l9 5 11-6-10-5v-2L2 2ZM2 15l10-6',
 tool:'M4 3h16v5l-8 9-8-9zM3 16v5h18v-5', list:'M4 5h2m4 0h10M4 12h2m4 0h10M4 19h2m4 0h10',
 ruler:'M2 16 16 2l6 6L8 22Zm4-4 3 3m0-6 2 2m1-5 3 3',check:'m4 12 5 5L20 6',
 warn:'m12 3 10 18H2ZM12 10v4m0 3v.2', dials:'M3 7h3m4 0h11M3 17h11m4 0h3M6 5h4v4H6Zm8 10h4v4h-4Z',
 lock:'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3M12 14v3',x:'M5 5l14 14M19 5 5 19',
 remove:'M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-7 5v5m4-5v5',grid:'M4 4h16v16H4Zm0 6h16M4 15h16M11 4v16',
 up:'M12 21V3m-7 7 7-7 7 7',dn:'M12 3v18m-7-7 7 7 7-7',pin:'M4 12h16M12 4v16M16 8a6 6 0 1 1-8 0 6 6 0 0 1 8 0',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1'
};
const I=k=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const btn=(id,ico,txt='',tip='')=>'<button id="'+id+'" title="'+(tip||txt)+'" aria-label="'+(tip||txt)+'">'+I(ico)+txt+'</button>';
const click=id=>$(id).click(), fire=(el,ev='input')=>el.dispatchEvent(new Event(ev,{bubbles:true}));
let last,tab='seq',view='3d',dimensionsOn=true,timer,frame,selectedKey='',dimKey='',applying=false;
const past=[],future=[];
const box=()=>S.mode==='box', bends=()=>box()?T.listBends(S.sheetTree):S.bends;
const selected=()=>bends()[S.selectedBendIdx];
const byBend=b=>b.bendIdx??b.bendIndex;
function toast(message){if($("modal").open)$("modal").append($("toast"));else shell.append($("toast"));$('toast').hidden=false;$('toast').textContent=message;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3200)}
// Undo stores the design and tooling, never renderer state or simulation frames.
let baseline,previousTime=0,previousTarget;
function snapshot(){
 const design={links};
 for(const k of ['mode','sheetTree','segments','bends','method','manualDie','manualPunch','activePreset3D'])design[k]=S[k];
 return JSON.stringify({...design,material:$('material').value,thickness:$('thickness').value,bendLength:$('bendLength').value});
}
function remember(){
 if(draft)return;
 const now=snapshot(),t=Date.now(),a=document.activeElement;
 if(baseline && baseline!==now && !applying){
   if(!(a?.tagName==='INPUT'&&a===previousTarget&&t-previousTime<650)){
    past.push(baseline);if(past.length>80)past.shift();
   }
   previousTarget=a;previousTime=t;future.length=0;
 }
 baseline=now;$('undo').disabled=!past.length;$('redo').disabled=!future.length;
}
function restore(from,to){
 if(!from.length)return;
 applying=true;previousTime=0;to.push(snapshot());
 const {material,thickness,bendLength,...state}=JSON.parse(from.pop());
 links=state.links||{};delete state.links;Object.assign(S,state,{selectedFaceId:'root',selectedBendIdx:-1,selectedBendId:null,simSolverSignature:'',simSolverResult:null});
 $('material').value=material;$('thickness').value=$('thicknessSlider').value=thickness;
 $('bendLength').value=$('bendLengthSlider').value=bendLength;
 KB.app.setMode(S.mode);applying=false;
}
function bindHistory(){
$('undo').onclick=()=>restore(past,future);$('redo').onclick=()=>restore(future,past);
}
window.addEventListener('keydown',e=>{
 if(draft||q('dialog[open],#techCardOverlay.show')||!e.ctrlKey||(e.target.matches('input,textarea')&&e.code!=='KeyS'))return;
 const k={KeyZ:'undo',KeyY:'redo',KeyS:'save'}[e.code];if(k){e.preventDefault();click(k)}
});
function choose(i){
 if(C.currentStepIdx>=0)C.showFinishedPart(true);
 if(box()){if(i<0)E.selectFace('root');else E.selectBend(i)}
 else KB.ui.editor.selectBend(i,true);
}
const logKey='kbend-next-measures';
function logPanel(){
 const a=bends(),i=Math.max(0,S.selectedBendIdx);
 if(!a.length){$('logControls').textContent='Нет гибов для контроля';$('logEntries').replaceChildren();return}
 if(!$('target')||!q('#logControls :focus')){
 $('logControls').innerHTML=`<label>Гиб<select id="target">${a.map((b,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>Г'+(j+1)+' · '+b.angle+'°</option>').join('')}</select></label><label>Измерено, °<input id="actual" type="number" min="0" max="180" step=".1" placeholder="После разгрузки"></label>${btn('record','save','Записать')}${btn('getLog','download','CSV')}`;
 }
 let rows=[];try{rows=JSON.parse(localStorage.getItem(logKey)||'[]')}catch{}
 $('record').onclick=()=>{
 const j=+$('target').value,v=$('actual').valueAsNumber;
 if(!Number.isFinite(v)||v<=0||v>180||!a[j])return toast('Укажите измеренный угол от 0 до 180°');
 const row=[new Date().toLocaleString('ru-RU'),$('docName').value,'Г'+(j+1),$('material').selectedOptions[0].textContent,last.g.S,'V'+last.g.V,a[j].angle,v,+(v-a[j].angle).toFixed(3)];
 rows.unshift(row);
 try{localStorage.setItem(logKey,JSON.stringify(rows))}catch{return toast('Браузер не разрешил запись')}
 $('actual').value='';logPanel();toast('Замер записан локально');
 };
 $('logEntries').innerHTML=rows.length?rows.map(r=>'<p>'+safe(r.slice(0,6).join(' · '))+'　'+r[6]+'° → '+r[7]+'°　 Δ '+r[8]+'°</p>').join(''):'Ручной контроль первой детали. Замеры хранятся в этом браузере и не меняют расчёт.';
 $('getLog').onclick=()=>{
 const data=[['Дата','Деталь','Гиб','Материал','S','Матрица','План','Факт','Разница'],...rows].map(r=>r.map(x=>'"'+String(x).replace(/^[=+@-]/,c=>typeof x==='string'?"'"+c:c).replaceAll('"','""')+'"').join(';')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF',data],{type:'text/csv'}));link.download='K-Bend-measurements.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 };
}


function checkExport(){
 KB.app.redraw();
 if(!last||last.L<=0||last.fp?.overlaps.length||(!box()&&last.d.segments.some((s,i)=>s.length<(last.g.bends[i-1]?.OSSB||0)+(last.g.bends[i]?.OSSB||0)))){
  toast('Исправьте геометрию развёртки');mode('check');return false;
 }
 return ask('DXF из прототипа. Перед производством необходимо проверить контур и размеры. Скачать для просмотра?');
}
