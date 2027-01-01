(function(KB){
"use strict";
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

let phase='design',links={},inspect=false,axis='x',draft=null,prevMode='';
const docNames={profile:'Профиль',box:'ФК-01 · Фасадная кассета'};
const G=KB.model.geometry, shell=document.createElement('main');
shell.id='studio';shell.dataset.view='3d';shell.dataset.phase='design';document.body.prepend(shell);
Object.assign(paths,{
 link:'M8 11l-2 2a4 4 0 0 0 6 6l3-3a4 4 0 0 0-1-6m2 3 2-2a4 4 0 0 0-6-6L9 8a4 4 0 0 0 1 6',
 unlink:'M7 12l-2 2a4 4 0 0 0 6 6l2-2M17 12l2-2a4 4 0 0 0-6-6l-2 2M4 3l16 18',
 chart:'M3 3v18h18M6 15l4-5 4 2 6-7',edit:'M4 16 17 3l4 4-13 13-5 1Z M14 6l4 4',
 eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 send:'M4 12h16m-6-6 6 6-6 6',corner:'M3 20V4h10l7 7v9Zm10-16v7h7',
 chain:'M4 5h16M4 19h16M6 5v14m12-14v14M3 12h18'
});
shell.innerHTML=`
<header><div class="brand"><svg width="35" height="36" viewBox="0 0 36 36"><path fill="#244bea" d="M1 8 17 1v10L1 18Zm0 13 16-7 9 5-16 7Z"/><path fill="#1535ac" d="m10 26 16-7v9l-16 7Z"/><path fill="#548aff" d="M19 11V1l16 8v10Z"/></svg>K-BEND<span>STUDIO</span></div>
${btn('library','folder','','Библиотека деталей')}<input id="docName" aria-label="Название детали" value="ФК-01 · Фасадная кассета">
<nav id="phases">${btn('design','cube','Конструкция')}${btn('check','tool','Гибка')}${btn('release','file','Выпуск')}</nav>
<div class="line"><button class="view-btn-3d help-btn" id="viewHelp" aria-label="Справка"></button>${btn('undo','undo','','Отменить · Ctrl+Z')}${btn('redo','redo','','Повторить · Ctrl+Y')}<i></i>${btn('save','save','Сохранить')}</div></header>
<div id="space"><aside id="panel">
<section id="constructor">
<div id="modes">
<button type="button" class="mode-switch-btn" id="modeBoxBtn">Объёмная деталь</button>
<button type="button" class="mode-switch-btn active" id="modeProfileBtn">Профиль</button>
</div>
<div class="boxOnly"><div class="template"><span>${I('layers')}</span><select id="samples" aria-label="Шаблон"><option value="cassette">Фасадная кассета</option><option value="box">Коробочка</option><option value="tray_inward">Лоток внутрь</option><option value="lid_tabs">Крышка с ушками</option><option value="" disabled>Своя деталь</option></select>${btn('resetShape','undo','','Восстановить шаблон')}</div>
<nav id="tabs">${btn('general','dials','Параметры')}${btn('faces','list','Грани')}<span id="count"></span>${btn('sheet','grid','','Таблица всех гибов')}</nav>
<div id="geometry"></div></div><div id="linear">
<div class="input-group" id="presets1DGroup">
            <div class="label-row">
                <label>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                    Быстрые пресеты
                </label>
            </div>
            <div class="preset-group" id="profilePresets">
                <span class="preset-btn" data-preset="angle" title="Уголок">
                    <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M6 4v14h14"/></svg>
                </span>
                <span class="preset-btn" data-preset="U" title="П-образный">
                    <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M5 4v14h14V4"/></svg>
                </span>
                <span class="preset-btn" data-preset="Z" title="Z-зигзаг">
                    <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M4 6h8v12h8"/></svg>
                </span>
                <span class="preset-btn" data-preset="korob" title="Короб">
                    <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M14 4H5v14h14V9"/></svg>
                </span>
                <span class="preset-btn" data-preset="shlyapny" title="Шляпный">
                    <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M2 18h5v-10h10v10h5"/></svg>
                </span>
                <span class="preset-btn" data-preset="shveller" title="Швеллер">
                    <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M16 10V5H5v14h11v-5"/></svg>
                </span>
            </div>
        </div>

        <div id="bendEditor"></div>
</div></section>
<section id="process"><h2>Проверка гибки</h2><div id="issues"></div><div id="steps"></div><div id="statusWrap">
<div class="sim-status" id="simStatus" title="Статус выполнимости детали">
                    <span class="status-dot status-ok" id="simDot"></span>
                    <span id="simStatusText">Расчёт...</span>
                </div><div id="warningBox" class="warning"></div>
</div></section>
<section id="output"><h2>Выпуск детали</h2><div id="passport"></div>${btn('export','download','Скачать DXF') }${btn('card','file','Техкарта и печать')}${btn('log','ruler','Журнал замеров')}<p>Прототип. Проверьте геометрию, инструмент и программу до передачи в производство.</p></section>
<section id="stock"><h3>Заготовка</h3><div id="matline">
<label>Материал<select id="material">
                <option value="steel">Сталь</option><option value="stainless">Нерж.</option>
                <option value="aluminum">Алюм.</option><option value="copper">Медь</option>
            </select></label><label>Толщина, мм<input type="number" id="thickness" value="2.0" step="0.1" min="0.5" max="7"></label>
</div><div id="sliders">
<input type="range" id="thicknessSlider" min="0.5" max="7" step="0.1" value="2.0">
<div class="preset-group" id="thicknessPresets">
                    <span class="preset-btn" data-thickness="1">1</span>
                    <span class="preset-btn" data-thickness="1.5">1.5</span>
                    <span class="preset-btn" data-thickness="2">2</span>
                    <span class="preset-btn" data-thickness="3">3</span>
                    <span class="preset-btn" data-thickness="4">4</span>
                    <span class="preset-btn" data-thickness="5">5</span>
                </div>
<div class="input-group" id="bendLengthGroup">
            <div class="label-row">
                <label>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="10" width="18" height="4" rx="2"/><path d="M7 10v4M11 10v4M15 10v4"/></svg>
                    Длина гиба L, мм
                </label>
            </div>
            <div class="input-row">
                <input type="number" id="bendLength" value="100" step="1" min="10" max="4050">
                <input type="range" id="bendLengthSlider" min="10" max="4050" step="10" value="100">
            </div>
        </div>
</div></section>
</aside>
<div id="scene"><div id="viewport"><div id="drawing"><svg id="dims"></svg><div class="canvas-wrapper" id="drawingArea"><!-- Индикатор коллизии -->
            <div id="collisionBadge" class="collision-badge">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                <span id="collisionText">Коллизия пуансона!</span>
            </div>

            <!-- Подсказка для пуансона -->
            <div id="punchHint" class="punch-hint">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                <span>Выберите гиб для отображения пуансона</span>
            </div></div></div><div id="sectionView"></div></div>
<div id="views" class="float"></div>
<div id="actions" class="float">${btn('measure','ruler','','Размеры')}${btn('fit','fit','','Вписать модель')}${btn('closer','more','','Приблизить')}${btn('farther','minus','','Отдалить')}</div>
<div id="context"></div>
<div id="cam" class="float"><div class="view-controls">
                <button class="view-btn-3d active" id="viewReset" title="Изометрия (45°)">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
                        <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
                        <line x1="12" y1="22.08" x2="12" y2="12"></line>
                    </svg>
                    <span>Изо</span>
                </button>
                <button class="view-btn-3d" id="viewSide" title="Вид с торца (профиль сечения)">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="6 4 6 18 18 18"></polyline>
                        <circle cx="6" cy="18" r="2.5"></circle>
                    </svg>
                    <span>Торец</span>
                </button>
                <button class="view-btn-3d" id="viewTop" title="Вид сверху">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect>
                        <line x1="4" y1="12" x2="20" y2="12"></line>
                        <line x1="12" y1="4" x2="12" y2="20"></line>
                    </svg>
                    <span>Сверху</span>
                </button>

                <button class="view-btn-3d punch-btn" id="viewPunchBtn" title="Показать/скрыть пуансон (P)">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M7 3h10v4l-4 8v6h-2v-6l-4-8V3z"/>
                    </svg>
                    <span>Пуансон</span>
                </button>

                <button class="view-btn-3d punch-flip-btn" id="viewPunchFlipBtn" title="Повернуть деталь на 180° вокруг вертикальной оси (F)" style="display:none;">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
                    </svg>
                    <span>Поворот детали</span>
                </button>

                <button class="view-btn-3d" id="viewLabelsBtn" title="Показать подсказки на 3D">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path>
                        <line x1="7" y1="7" x2="7.01" y2="7"></line>
                    </svg>
                    <span>Метки</span>
                </button></div></div><div id="fold" class="float"><div class="fold-slider-wrap" id="foldSliderWrap" title="Плавное сгибание / разгибание детали в 3D (0% = плоская развёртка, 100% = готовая деталь)">
                ${btn('foldToggle','dn','Развернуть')}
                <input type="range" id="foldProgressSlider" min="0" max="100" step="1" value="100">
                <span class="fold-slider-val" id="foldProgressLabel">100%</span>
            </div></div>
<div id="axis"></div><div id="player">
<div id="simBar" class="sim-bar">
<div class="sim-divider"></div>
                <div class="sim-controls">
                    <button class="sim-btn" id="simPlayBtn" title="Запуск/Пауза симуляции процесса гибки">
                        <svg id="simPlayIcon" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                        <span id="simPlayLabel">Симуляция</span>
                    </button>
                    <button class="sim-btn sim-step-btn" id="simPrevBtn" title="Предыдущий шаг">◀</button>
                    <span class="sim-step-text" id="simStepText">Готовая</span>
                    <button class="sim-btn sim-step-btn" id="simNextBtn" title="Следующий шаг">▶</button>
                    <button class="sim-btn active" id="simDoneBtn" title="Показать готовую согнутую деталь">Готовая</button>
                    <button class="sim-btn" id="simResetBtn" title="Сбросить к плоской заготовке (развёртке)">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                    </button>
                </div>
                <div class="sim-divider"></div>
                <!-- Ползунок хода и индикатор фазы -->
                <div class="sim-scrubber-wrap">
                    <input type="range" id="simScrubber" min="0" max="100" value="100" title="Шкала хода гибки (скраббер)">
                    <span id="simPhaseText" class="sim-phase-text">Готовая деталь</span>
                </div>
                <div class="sim-divider"></div>
                <!-- Выбор скорости воспроизведения -->
                <div class="sim-speed-group" id="simSpeedGroup" title="Скорость симуляции">
                    <button class="sim-speed-btn" data-speed="0.25">0.25x</button>
                    <button class="sim-speed-btn" data-speed="0.5">0.5x</button>
                    <button class="sim-speed-btn active" data-speed="1">1x</button>
                    <button class="sim-speed-btn" data-speed="2">2x</button>
                </div>
            </div>
</div>
<div id="popup" hidden></div></div></div>
<footer><button id="verdict"></button><div id="metrics"></div>${btn('calc','grid','Расчёт')}${btn('research','chart','Сравнение')}</footer>
<dialog id="modal"><div class="title"><h2 id="modalName"></h2>${btn('close','x','','Закрыть')}</div><div id="modalBody"></div></dialog>
<output hidden id="toast"></output>`;
const move=(id,to)=>$(to).append($(id));
for(const [id,title] of [['resLength','Развёртка, мм'],['partMassChip','Масса / площадь'],['resForce','Усилие'],['resRadius','Ri, мм'],['resK','K-фактор'],['resBD','Σ BD, мм']]){
 const el=document.createElement('div');el.innerHTML='<small>'+title+'</small>';$('metrics').append(el);const value=document.createElement(id==='partMassChip'?'div':'span');value.id=id;value.className=id==='partMassChip'?'part-mass-chip':'param-value';el.append(value);
}
for(const [id,k,name] of [['bentViewBtn','cube','3D'],['flatViewBtn','flat','Развёртка'],['cut','section','Сечение'],['split','split','2D + 3D']]){
 $('views').insertAdjacentHTML('beforeend',btn(id,k,name))
}
const saved=q('.save-load-section');
function modal(title,el){
 $('modalName').textContent=title;
 if(typeof el==='string')$('modalBody').innerHTML=el;else $('modalBody').replaceChildren(el);
 if(!$('modal').open)$('modal').showModal();
}
$('modal').onclose=()=>{$('libraryStore').append(saved);$('modalBody').replaceChildren();$('profileName').value=$('docName').value};
$('close').onclick=()=>$('modal').close();
$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close()};
$('library').onclick=()=>{$('profileName').value=$('docName').value;modal('Библиотека деталей',saved)};
$('save').onclick=()=>{$('profileName').value=$('docName').value;click('saveBtn')};
$('docName').oninput=()=>{docNames[S.mode]=$('profileName').value=$('docName').value;if(phase==='release')refresh()};
for(const id of ['modeProfileBtn','modeBoxBtn'])$(id).addEventListener('click',()=>{
 docNames[S.mode]=$('docName').value;
 $('docName').value=docNames[id==='modeProfileBtn'?'profile':'box'];
 $('panel').scrollTop=0;
});
$('profilePresets').addEventListener('click',e=>{
 const item=e.target.closest('[data-preset]');
 if(item)$('docName').value=docNames.profile=item.title||'Профиль';
});
function loaded(p){
 links=p.links||{};inspect=false;$('docName').value=docNames[p.mode]=p.name;$('modal').close();phase='design';prevMode='';baseline=null;past.length=future.length=0;
 for(const id of ['design','check','release'])$(id).classList.toggle('on',id===phase);
 $('panel').scrollTop=0;
}
function savedDoc(){$('docName').value=$('profileName').value;toast('Деталь сохранена на этом устройстве')}
const fit=()=>view==='plan'?resetPaper():view!=='cut'&&fitCurrent();
$('fit').onclick=fit;$('measure').onclick=()=>{dimensionsOn=!dimensionsOn;dimKey='';$('measure').classList.toggle('on',dimensionsOn)};
$('measure').classList.add('on');
function showView(name,adjust=true){
 if(diagnostic)leaveFailure();if(name!=='3d')stopMotion();view=name;shell.dataset.view=name;dimKey='';closePop();
 for(const k of ['cut','split'])$(k).classList.toggle('on',name===k);
 if(name==='cut'||name==='split')section();
 syncViews();if(name==='plan'){drawPlan();return}
 if(adjust&&name!=='cut'&&name==='split')requestAnimationFrame(()=>requestAnimationFrame(fit));
}
$('cut').onclick=()=>showView('cut');$('split').onclick=()=>showView('split');
$('player').addEventListener('click',()=>{if(view==='cut')showView('3d')},true);
function mode(p){
 leaveFailure();stopMotion();cancelDraft();closePop();
 if(p==='check'&&S.foldFactor!==1)positionFold(1);
 if(C.currentStepIdx>=0||C.isPlaying)C.showFinishedPart(false);
 phase=p;$('panel').scrollTop=0;
 if(C.currentStepIdx>=0||C.isPlaying)C.showFinishedPart(true);
 if(p!=='check'&&S.punchEnabled)click('viewPunchBtn');
 shell.dataset.phase=p;
 for(const id of ['design','check','release'])$(id).classList.toggle('on',p===id);
 if(p==='release')click('flatViewBtn');
 else if(p==='check'||S.foldFactor===0){click('bentViewBtn');showView('3d')}
 else showView(box()?'3d':'cut');
 refresh();
}
for(const p of ['design','check','release'])$(p).onclick=()=>mode(p);
$('verdict').onclick=()=>mode('check');
$('general').onclick=()=>{inspect=false;choose(-1)};
$('faces').onclick=()=>{inspect=true;renderDesign()};
$('sheet').onclick=()=>{inspect='sheet';renderDesign()};
function template(){
 const key=$('samples').value;if(!key)return;
 inspect=false;links={};E.applyPreset3D(key);
 if(key==='cassette')linkDefaults();
 $('docName').value=docNames.box=key==='cassette'?'ФК-01 · Фасадная кассета':$('samples').selectedOptions[0].textContent;
 KB.app.redraw();fit();
}
$('samples').onchange=template;$('resetShape').onclick=async()=>{if(await ask('Вернуть размеры исходного шаблона?'))template()};

const reliefLabels={rect:'Прямой вырез',rect_relief:'Прямоугольная разгрузка',round:'Круглая разгрузка',miter45:'Скос 45°'};
const names=['Борта','Отбортовки'],sides={top:'Верх',bottom:'Низ',left:'Слева',right:'Справа'};
function family(d){return bends().filter(b=>b.depth===d&&(!d||b.side==='top'))}
function group(d){return family(d).filter(b=>links[d]?.includes(b.bendId))}
function linked(b){return b.depth<2&&links[b.depth]?.includes(b.bendId)}
function linkDefaults(){links={0:family(0).map(b=>b.bendId),1:family(1).map(b=>b.bendId)}}
const limits={width:[10,4050],length:[10,4050],flangeLength:[6,2000],angle:[60,170],insetLeft:[0,4000],insetRight:[0,4000],gap:[0,10],radius:[.5,25],seg:[6,2000]};
const field=(key,num,title='',unit='мм',id='')=>{
 const [min,max]=limits[key.split('.')[0]];
 return `<label>${title}<span class="num"><input ${id?'id="'+id+'"':''} type="number" step="any" min="${min}" max="${max}" data-key="${key}" value="${num}" aria-label="${title||key}"><small>${unit}</small></span></label>`;
};
function redraw(refit=false){
 if(C.currentStepIdx>=0)C.showFinishedPart(true);
 if(!box()) KB.ui.editor.render();
 KB.app.redraw();if(refit)fit();
}
function editBend(b,patch){
 if(!b)return;
 const targets=linked(b)&&!('insetLeft' in patch||'insetRight' in patch)?group(b.depth):[b];
 for(const m of targets)T.updateBend(S.sheetTree,m.bendId,patch);
}
function flip(i){
 const b=bends()[i];if(!b)return;
 if(box())editBend(b,{direction:-b.direction});else b.direction*=-1;
 redraw();
}
function fix(id,n){editBend(bends().find(b=>b.bendId===id),{flangeLength:n});redraw()}
function applyValue(key,n){
 const [prop,index]=key.split('.'),[min,max]=limits[prop];
 if(!Number.isFinite(n)||n<min||n>max){toast('Допустимо от '+min+' до '+max);return false}
 if(prop==='seg')S.segments[+index].length=n;
 else if(!box())S.bends[+index].angle=n;
 else if(prop==='width'||prop==='length')T.updateFace(S.sheetTree,'root',{[prop]:n});
 else if(prop==='gap'||prop==='radius')S.sheetTree.cornerRelief[prop]=n;
 else editBend(bends()[+index],{[prop]:n});
 redraw(['width','length'].includes(prop));return true;
}
async function toggleLink(depth,b){
 const set=family(depth),members=group(depth);
 if(!set.length)return;
 if(b&&linked(b))links[depth]=members.filter(x=>x.bendId!==b.bendId).map(x=>x.bendId);
 else if(!b&&members.length===set.length)links[depth]=[];
 else{
 const master=members[0]||set[0];
 const join=b?[b]:set;
 if(join.some(m=>m.flangeLength!==master.flangeLength||m.angle!==master.angle||m.direction!==master.direction)&&!await ask('Применить размеры и направление группы к присоединяемым граням?'))return;
 links[depth]=[...new Set([...members,...join].map(m=>m.bendId))];
 editBend(master,{flangeLength:master.flangeLength,angle:master.angle,direction:master.direction});
 }
 redraw();
}
function groupPanel(d){
 const set=family(d),members=group(d),b=members[0],n=members.length;
 if(!set.length)return '';
 return `<div class="group"><div class="row"><strong>${names[d]}</strong>
 <button class="bond ${n?'on':''}" data-linkall="${d}" title="${n===set.length?'Разъединить группу':'Связать все стороны'}">${I(n?'link':'unlink')} ${n===set.length?n+' связаны':n?n+' из '+set.length:'Связать'}</button></div>
 ${b?'<div class="pair">'+field('flangeLength.'+b.bendIndex,b.flangeLength,d?'Длина':'Высота','мм','size'+d)+field('angle.'+b.bendIndex,b.angle,'Угол','°','angle'+d)+'</div>':''}
 <div class="members">${set.map(m=>`<button data-index="${m.bendIndex}" title="${safe(m.label)} · ${m.flangeLength} мм" class="${linked(m)?'bound':''}">${sides[d?bends().find(x=>x.childFaceId===m.parentFaceId)?.side:m.side]||'Г'+(m.bendIndex+1)}${linked(m)?'':' · '+m.flangeLength}</button>`).join('')}</div></div>`;
}
function detail(b){
 const canLink=family(b.depth).some(m=>m.bendId===b.bendId)&&b.depth<2;
 const j=b.bendIndex;
 return `<div class="detail"><div class="row"><strong>Г${j+1} · ${safe(b.label)}</strong>${btn('erase','remove','','Удалить грань')}</div>
 ${canLink?`<button id="unlink" class="bond ${linked(b)?'on':''}">${I(linked(b)?'link':'unlink')} ${linked(b)?'В группе · Отвязать':'Присоединить к группе'}</button>`:''}
 <div class="pair">${field('flangeLength.'+j,b.flangeLength,'Длина','мм','height')}${field('angle.'+j,b.angle,'Угол','°','angle')}</div>
 <div class="pair"><button data-dir="1" class="${b.direction>0?'on':''}">↑ Вверх</button><button data-dir="-1" class="${b.direction<0?'on':''}">↓ Вниз</button></div>
 <div class="pair">${field('insetLeft.'+j,b.branch.insetLeft,'Слева','мм') }${field('insetRight.'+j,b.branch.insetRight,'Справа','мм')}</div>
 <small>Подрезки задаются отдельно для каждой грани</small>${edgeList(b.childFaceId)}</div>`;
}
function edgeList(id){
 const free=T.getAvailableSides(S.sheetTree,id);
 return free.length?`<h4>Добавить полку на ребре</h4><div class="members">${free.map(k=>`<button data-edge="${k}" data-face="${id}">+ ${sides[k]}</button>`).join('')}</div>`:'';
}
function renderDesign(){
 shell.dataset.kind=S.mode;
 shell.classList.toggle('tabular',box()&&inspect==='sheet');
 if(!box()){ $('count').textContent='';return }
 const a=bends(),r=S.sheetTree.root,rel=T.normalizeCornerRelief(S.sheetTree.cornerRelief),b=selected();
 $('samples').value=S.activePreset3D||'';$('count').textContent=a.length;
 $('general').classList.toggle('on',!inspect);$('faces').classList.toggle('on',inspect===true);$('sheet').classList.toggle('on',inspect==='sheet');
 const root=`<h3>Основание</h3><div class="pair">${field('width',r.width,'Ширина X','мм','widthX')}${field('length',r.length,'Глубина Y','мм','lengthY')}</div>`;
 const open=$('corners')?.open;
 const content=inspect==='sheet'?root+bendTable(a):!inspect?root+groupPanel(0)+groupPanel(1)+edgeList('root')+`<details id="corners" ${open?'open':''}><summary>${I('corner')} Угловой вырез <span>${safe(reliefLabels[rel.type]||'')}</span>${I('down')}</summary>
 <select id="relief">${Object.entries(reliefLabels).map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')}</select><div class="pair">${field('gap',rel.gap,'Зазор')}${rel.type==='rect'?'':field('radius',rel.radius,rel.type==='round'?'Радиус':'Размер')}</div></details>`:
 (b?detail(b):root+edgeList('root'))+`<div id="tree"><button data-index="-1" class="${b?'':'on'}">${I('base')}Основание <small>${r.width} × ${r.length}</small></button>${a.map((m,i)=>`<button data-index="${i}" class="${i===S.selectedBendIdx?'on':''}" style="padding-left:${8+Math.min(4,m.depth)*15}px"><em>Г${i+1}</em>${safe(m.label)} ${linked(m)?I('link'):''}<small>${m.flangeLength} ${m.direction>0?'↑':'↓'}</small></button>`).join('')}</div>`;
 const host=$('geometry');
 if(host.dataset.markup!==content){host.dataset.markup=content;host.innerHTML=content;if($('relief'))$('relief').value=rel.type;corners()}
}
function bendTable(a){
 const rows=a.map((b,j)=>`<tr><td><button data-index="${j}" title="${safe(b.label)}">Г${j+1}</button></td><td>${field('flangeLength.'+j,b.flangeLength,'','')}</td><td>${field('angle.'+j,b.angle,'','')}</td><td>${field('insetLeft.'+j,b.branch.insetLeft,'','')}</td><td>${field('insetRight.'+j,b.branch.insetRight,'','')}</td><td><button data-reverse="${j}" title="Развернуть">${I(b.direction>0?'up':'dn')}</button></td><td>${b.depth<2&&family(b.depth).some(m=>m.bendId===b.bendId)?`<button data-bind="${j}" title="Изменить связь" class="${linked(b)?'on':''}">${I(linked(b)?'link':'unlink')}</button>`:''}</td></tr>`).join('');
 return '<p>Длины и подрезки в мм. Номер открывает грань. Связанные строки меняются вместе.</p>'+table(['Гиб','Длина','Угол °','Лев.','Прав.','Напр.','Связь'],rows);
}
$('geometry').onchange=e=>{
 const el=e.target;if(el.id==='relief'){S.sheetTree.cornerRelief.type=el.value;redraw();return}
 if(el.dataset.key){
 const key=el.dataset.key;
 if(!applyValue(key,el.valueAsNumber)){delete $('geometry').dataset.markup;renderDesign()}
 }
};
$('geometry').onkeydown=e=>{
 if(e.target.dataset.key&&['Enter','Tab'].includes(e.key)){
 const idx=all('#geometry input').indexOf(e.target);
 if(e.key==='Tab'&&all('#geometry input')[idx+(e.shiftKey?-1:1)]){e.preventDefault();e.target.blur();all('#geometry input')[idx+(e.shiftKey?-1:1)]?.select()}
 else if(e.key==='Enter')e.target.blur();
 }
};
function focusFace(j){
 inspect=true;choose(j);$('panel').scrollTop=0;
}
$('geometry').onclick=async e=>{
 const el=e.target.closest('button');if(!el)return;
 const ds=el.dataset,b=selected();
 if(ds.reverse!==undefined)flip(+ds.reverse);
 if(ds.bind!==undefined){const m=bends()[+ds.bind];toggleLink(m.depth,m)}
 if(ds.index!==undefined)focusFace(+ds.index);
 if(ds.edge)beginEdge(ds.face,ds.edge);
 if(ds.linkall!==undefined)toggleLink(+ds.linkall);
 if(el.id==='unlink'&&b)toggleLink(b.depth,b);
 if(ds.dir&&+ds.dir!==b.direction)flip(b.bendIndex);
 if(el.id==='erase'&&b&&(b.isLeafBend||await ask('Удалить грань и все её дочерние полки?'))){
 T.removeFlange(S.sheetTree,b.bendId);choose(-1)
 }
};
function closePop(){$('popup').hidden=true;$('popup').replaceChildren()}
function pop(x,y,html){
 const el=$('popup');el.innerHTML=html;el.hidden=false;
 el.style.left=Math.max(8,Math.min(x-el.offsetWidth/2,$('scene').clientWidth-el.offsetWidth-8))+'px';
 el.style.top=Math.max(8,Math.min(y-el.offsetHeight/2,$('scene').clientHeight-el.offsetHeight-8))+'px';
}
function editAt(el){
 if(draft)return;
 const key=el.dataset.edit,v=+el.dataset.v,rect=el.getBoundingClientRect(),area=$('scene').getBoundingClientRect();
 const b=box()&&bends()[+key.split('.')[1]];
 pop(rect.x+rect.width/2-area.x,rect.y+rect.height/2-area.y,`<form id="direct">${field(key,v,'',key.startsWith('angle')?'°':'мм','value') }${btn('commit','check','','Применить')}${btn('reject','x','','Отмена')}</form>${b&&linked(b)?'<small>Изменятся связанные грани · '+group(b.depth).length+'</small>':''}`);
 $('commit').type='submit';$('reject').type='button';$('reject').onclick=closePop;
 $('direct').onsubmit=e=>{e.preventDefault();if(applyValue(key,$('value').valueAsNumber))closePop()};
 $('value').select();
}
function beginEdge(face,side){
 if(draft||phase!=='design'||!box())return;
 const prev=JSON.parse(JSON.stringify(S.sheetTree)),orig=S.selectedFaceId;
 const newBr=T.addFlange(S.sheetTree,face,side,{length:20,angle:90,direction:1});
 if(!newBr)return;
 draft={prev,orig,idx:newBr.bendIndex};applying=true;
 all('#panel,#studio header,#studio footer,#studio .float').forEach(el=>el.inert=true);
 shell.classList.add('draft');E.selectBend(draft.idx);fit();
 pop($('scene').clientWidth/2,$('scene').clientHeight-126,`<div class="row"><strong>Новая полка · ${sides[side]}</strong>${btn('dismiss','x','','Отменить')}</div><div class="pair">${field('flangeLength.'+draft.idx,20,'Длина','мм','draftLen')}${field('angle.'+draft.idx,90,'Угол','°','draftAngle')}</div><div class="row">${btn('reverse','dn','Развернуть') }${btn('accept','check','Добавить')}</div>`);
 $('popup').oninput=e=>{if(draft&&e.target.checkValidity()&&e.target.value)applyValue(e.target.dataset.key,e.target.valueAsNumber)};
 $('reverse').onclick=()=>flip(draft.idx);
 $('dismiss').onclick=cancelDraft;$('accept').onclick=()=>{
 if(!['draftLen','draftAngle'].every(id=>$(id).value&&$(id).reportValidity()))return;
 const j=draft.idx;endDraft();inspect=true;focusFace(j);
 };
 $('draftLen').select();
}
function endDraft(){draft=null;applying=false;closePop();shell.classList.remove('draft');all('#studio [inert]').forEach(el=>el.inert=false)}
function cancelDraft(){
 if(!draft)return;
 const {prev,orig}=draft;S.sheetTree=prev;endDraft();E.selectFace(orig);fit()
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(draft)cancelDraft();else closePop()}});
$('scene').addEventListener('click',e=>{
 const hit=e.target.closest('[data-edit],[data-add],[data-select]');
 if(hit&&!draft){
 if(hit.dataset.edit)editAt(hit);
 else if(hit.dataset.add)beginEdge(hit.dataset.face,hit.dataset.add);
 else {if(phase!=='design')mode('design');if(box())focusFace(+hit.dataset.select);else choose(+hit.dataset.select)}
 }else if(!draft&&!e.target.closest('#popup'))closePop();
});

// Projection uses the same scene matrices as picking and drawing.
function tag(x,y,key,v,label,extra=''){
 const w=Math.max(48,String(label).length*7.7+20);
 return `<g data-edit="${key}" data-v="${v}" class="dim ${extra}" transform="translate(${x} ${y})"><rect x="${-w/2}" y="-14" width="${w}" height="28" rx="6"/><text y="5">${label}</text><title>Изменить размер</title></g>`;
}
function dimensions(camera,sheet){
 if(!last||!sheet)return;
 const el=$('dims'),W=el.clientWidth,H=el.clientHeight;
 const key=[camera.matrixWorld.elements.map(x=>x.toFixed(5)),camera.aspect,W,H,S.foldFactor,S.punchEnabled,S.simCurrentStep,S.showLabels,phase,dimensionsOn].join('|');
 if(dimKey===key||!W)return;dimKey=key;
 const axes=[['X',1,0,0,'#e25747'],['Y',0,1,0,'#12a27f'],['Z',0,0,1,'#365dea']];
 $('axis').innerHTML='<svg viewBox="0 0 96 96">'+axes.map(([t,x,y,z,c])=>{
 const v=new THREE.Vector3(x,y,z).applyQuaternion(camera.quaternion.clone().invert());
 return `<path d="M48 48l${v.x*30} ${-v.y*30}" stroke="${c}" stroke-width="2.3"/><text x="${48+v.x*40}" y="${52-v.y*40}" fill="${c}" text-anchor="middle">${t}</text>`
 }).join('')+'<circle cx="48" cy="48" r="3" fill="#43516b"/></svg>';
 el.replaceChildren();
 if(!box()||S.punchEnabled||S.simCurrentStep>=0||!dimensionsOn||phase!=='design'||draft||view==='cut')return;
 const project=v=>{v.project(camera);return [(1+v.x)*W/2,(1-v.y)*H/2]};
 const meshes={},markers=[];
 sheet.traverse(o=>{if(o.userData.type==='face')meshes[o.userData.faceId]=o;if(o.userData.type==='freeEdge')markers.push(o)});
 const a=bends(),r=S.sheetTree.root,root=meshes.root;
 const plus=(x,y,k,id)=>`<g class="add" data-add="${k}" data-face="${id}" transform="translate(${x} ${y})"><circle r="12"/><path d="M-5 0H5M0 -5V5"/><title>Добавить полку</title></g>`;
 if(S.foldFactor<.001&&last.fp){
 const bb=last.fp.bbox;
 const pt=p=>project(new THREE.Vector3(p.x-(bb.minX+bb.maxX)/2,last.g.S/2,(bb.minY+bb.maxY)/2-p.y));
 let html='';
 for(const f of last.fp.faces){
 const poly=f.polygon.map(pt),idx=a.findIndex(b=>b.childFaceId===f.id);
 html+=`<polygon data-select="${idx}" class="flatpick ${idx===S.selectedBendIdx&&idx>=0?'picked':''}" points="${poly.map(p=>p.join(',')).join(' ')}"/>`;
 if(inspect&&S.selectedFaceId===f.id)for(const side of T.getAvailableSides(S.sheetTree,f.id)){
 const j=['bottom','right','top','left'].indexOf(side),p=poly[j],q=poly[(j+1)%4];
 html+=plus((p[0]+q[0])/2,(p[1]+q[1])/2,side,f.id)
 }
 }
 el.innerHTML=html;return;
 }
 if(!root||S.foldFactor<.999)return;
 const p=(x,z)=>project(root.parent.localToWorld(new THREE.Vector3(x*r.width/2,0,z*r.length/2)));
 const center=p(0,0),A=p(-1,1),B=p(1,1),D=p(1,-1);
 function rule([x,y],[u,z],n,id){
 const len=Math.hypot(u-x,z-y);if(len<52)return '';
 let dx=(z-y)/len,dy=(x-u)/len;
 if((x-center[0])*dx+(y-center[1])*dy<0){dx*=-1;dy*=-1}
 const offset=Math.min(53,H*.083);
 const tx=(x+u)/2+dx*offset,ty=(y+z)/2+dy*offset;
 return `<path class="rule" d="M${x+dx*8} ${y+dy*8}L${x+dx*(offset+7)} ${y+dy*(offset+7)}M${u+dx*8} ${z+dy*8}L${u+dx*(offset+7)} ${z+dy*(offset+7)}M${x+dx*offset} ${y+dy*offset}L${u+dx*offset} ${z+dy*offset}"/><circle class="tip" cx="${x+dx*offset}" cy="${y+dy*offset}" r="2"/><circle class="tip" cx="${u+dx*offset}" cy="${z+dy*offset}" r="2"/>`+tag(tx,ty,id,n,fmt(n));
 }
 let html=rule(A,B,r.width,'width')+rule(B,D,r.length,'length');
 const wall=a.find(b=>b.side==='left'&&!b.depth)||a[0],lip=a.find(b=>b.parentFaceId===a[0]?.childFaceId&&b.side==='top');
 const targets=selected()?[selected()]:[wall,lip].filter(Boolean);
 targets.forEach((b,i)=>{
 const mesh=meshes[b.childFaceId];if(!mesh)return;
 const [x,y]=project(mesh.getWorldPosition(new THREE.Vector3()));
 const sign=x<W/2?-1:1,tx=Math.max(38,Math.min(W-38,x+sign*Math.min(128,W*.15))),ty=Math.max(90,Math.min(H-92,y-58));
 html+=`<path class="rule" d="M${x} ${y}L${tx-sign*44} ${ty}H${tx}"/><circle class="tip" cx="${x}" cy="${y}" r="3"/>`+tag(tx,ty,'flangeLength.'+b.bendIndex,b.flangeLength,fmt(b.flangeLength)+(linked(b)?' ×'+group(b.depth).length:''),'linked');
 if(selected())html+=tag(tx,ty+34,'angle.'+b.bendIndex,b.angle,fmt(b.angle)+'°');
 });
 if(inspect)for(const o of markers){const [x,y]=project(o.getWorldPosition(new THREE.Vector3()));html+=plus(x,y,o.userData.side,o.userData.faceId)}
 el.innerHTML=html;
}
function chainSection(){
 const items=[],joints=[],list=bends(),r=S.sheetTree?.root;
 if(!box()){
 S.segments.forEach((s,i)=>items.push({v:s.length,key:'seg.'+i}));list.forEach((b,i)=>joints.push({...b,bendIndex:i}));return {items,joints};
 }
 const chain=br=>{const out=[];while(br){out.push(list[br.bendIndex]);br=br.face.children?.top}return out};
 const left=chain(r.children[axis==='x'?'left':'bottom']).reverse();
 const right=chain(r.children[axis==='x'?'right':'top']);
 const add=b=>{items.push({v:b.flangeLength,key:'flangeLength.'+b.bendIndex});joints.push(b)};
 left.forEach(add);items.push({v:axis==='x'?r.width:r.length,key:axis==='x'?'width':'length'});right.forEach(add);
 if(selected()&&!joints.some(m=>m.bendIndex===S.selectedBendIdx)&&localCut){
 const b=selected(),parent=T.listFaces(S.sheetTree).find(f=>f.id===b.parentFaceId);
 return {items:[{v:b.side==='top'?parent.length:parent.width,key:null},{v:b.flangeLength,key:'flangeLength.'+b.bendIndex}],joints:[b],local:true}
 }
 return {items,joints};
}
let localCut=true;
function alignSection(){
 if(!box()||!selected())return;
 let b=selected();localCut=true;
 while(b&&b.depth)b=bends().find(x=>x.childFaceId===b.parentFaceId);
 if(b)axis=['left','right'].includes(b.side)?'x':'y';
}
function section(){
 if(!last)return;
 const {items,joints,local}=chainSection(),g=last.g;
 let heading=0,pts=[[0,0]];
 for(let i=0;i<items.length;i++){
 const [x,y]=pts.at(-1),v=items[i].v;
 pts.push([x+v*Math.cos(heading),y-v*Math.sin(heading)]);
 if(joints[i])heading+=(180-joints[i].angle)*joints[i].direction*Math.PI/180;
 }
 const xx=pts.map(p=>p[0]),yy=pts.map(p=>p[1]),X=Math.min(...xx),Y=Math.min(...yy),w=Math.max(...xx)-X,h=Math.max(...yy)-Y;
 const k=Math.min(590/Math.max(1,w),280/Math.max(1,h));
 let labels='',lines='';
 const P=pts.map(([x,y])=>[400+(x-X-w/2)*k,245+(y-Y-h/2)*k]);
 let d='M'+P[0].join(' ');
 const busy=[];
 function place(x,y){
 x=Math.min(752,Math.max(48,x));y=Math.min(450,Math.max(36,y));
 for(let it=0;it<10&&busy.some(([u,z])=>Math.abs(u-x)<62&&Math.abs(z-y)<30);it++)y+=y<400?33:-100;
 busy.push([x,y]);return [x,y]
 }
 items.forEach(({v,key},i)=>{
 const [x,y]=P[i],[u,z]=P[i+1],ang=Math.atan2(z-y,u-x);
 const tx=(x+u)/2+(Math.abs(Math.sin(ang))>.55?(x<400?-48:48):0),ty=(y+z)/2+(Math.abs(Math.cos(ang))>.55?(y<245?-44:44):0);
 if(key)labels+=tag(...place(tx,ty),key,v,fmt(v));
 const b=joints[i];
 if(!b){d+=' L'+u+' '+z;return}
 const [nx,ny]=P[i+2],ang2=Math.atan2(ny-z,nx-u);
 const R=(g.R+g.S/2)*k,offset=Math.min(R/Math.tan(b.angle*Math.PI/360),v*k*.48,items[i+1].v*k*.48);
 d+=' L'+(u-offset*Math.cos(ang))+' '+(z-offset*Math.sin(ang))+' A'+R+' '+R+' 0 0 '+(b.direction>0?0:1)+' '+(u+offset*Math.cos(ang2))+' '+(z+offset*Math.sin(ang2));
 const id=b.bendIndex;
 labels+=`<circle class="joint ${id===S.selectedBendIdx?'sel':''}" data-select="${id}" cx="${u}" cy="${z}" r="7"><title>Гиб ${id+1}</title></circle>`+tag(...place(u+(u<400?60:-60),z+(z<245?-36:36)),'angle.'+id,b.angle,fmt(b.angle)+'°','angleTag');
 });
 lines=`<path stroke="#263f63" stroke-width="${Math.max(5,g.S*k+2)}" fill="none" d="${d}"/><path stroke="#8eb9ed" stroke-width="${Math.max(3,g.S*k)}" fill="none" d="${d}"/>`;
 const b=selected()||joints[0],st=S.simSolverResult?.sequence?.find(s=>byBend(s)===b?.bendIndex);
 const acute=(st?.punchType||pairFor(g,S.manualPunch))==='acute';
 const polygon=(ps,y)=>'<polygon points="'+ps.map(p=>p.x+','+(y-p.y)).join(' ')+'"/>';
 const tool=b?`<div class="sliceTool"><svg viewBox="-58 -155 116 280">${polygon(KB.solver.tools.getPunchPolygon(acute?'acute':'gooseneck'),-9)}${polygon(KB.solver.tools.getDiePolygon(g.V,acute),0)}</svg><div>V${g.V} · ${acute?'Прямой':'Гусёк'}<small>Профили инструмента</small></div></div>`:'';
 $('sectionView').innerHTML=`<div class="sectionBar">Сечение ${local?'грани Г'+(S.selectedBendIdx+1):''} ${box()?'<button id="axisX">X</button><button id="axisY">Y</button>':''}</div><svg id="sketch" viewBox="0 0 800 490">${lines+labels}</svg>
 <div class="caption">Ri ${fmt(g.R,2)} мм　·　S ${fmt(g.S)} мм<br>Схема по наружным размерам</div>${tool}`;
 if(box())for(const k of ['X','Y']){$('axis'+k).classList.toggle('on',!local&&axis===k.toLowerCase());$('axis'+k).onclick=()=>{localCut=false;axis=k.toLowerCase();section()}};
}

function markStep(i){
 all('[data-step]').forEach(el=>el.classList.toggle('current',+el.dataset.step===i));
}
function queueRefresh(){cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh)}
function refresh(){
 if(!last)return;
 const {g,d,fp,messages}=last,a=bends(),res=S.simSolverResult,seq=res?.sequence||[],pending=S.simSolverPending;
 const caution=seq.some(st=>st.withdrawalCollision),warnings=groupWarnings(messages,a);
 const good=!pending&&res?.isFeasible&&!messages.length&&!caution;
 for(const id of ['simPlayBtn','simPrevBtn','simNextBtn','simResetBtn','simScrubber'])$(id).disabled=!!pending||!seq.length;
 const v=$('verdict');
 v.className=good?'good':'attention';v.innerHTML=I(good?'check':'warn')+(pending?'Расчёт…':warnings.length?'Замечания · '+warnings.length:caution?'Проверить отвод':res?.incomplete?'Поиск прерван':good?(seq.length?'Порядок найден':'Нет гибов'):'Проверить гибку')+I('right');
 v.title=messages[0]?.text||res?.message||'Проверка гибки';
 $('issues').innerHTML=warnings.map(({m,i,ids})=>{
 const field=m.fixes?.[0]?.field;
 const j=field?.startsWith('bendLen_')?a.findIndex(b=>b.bendId===field.slice(8)):a.findIndex(b=>b.label&&m.text.includes(b.label));
 return `<article class="${m.text.includes('❌')?'error':''}">${safe((ids.length>1?ids.map(n=>'Г'+(n+1)).join(', ')+' · '+m.text.replace(a[j].label,''):m.text).replace(/⚠️|❌/g,'').replace(/(\d)\.(?=\d)/g,'$1,'))}
 <div>${j>=0?'<button data-problem="'+j+'">Показать Г'+(j+1)+'</button>':''}${field?'<button data-fix="'+i+'">Изменить до '+Math.ceil(m.fixes[0].target)+' мм</button>':''}${m.text.includes('V')||m.text.includes('Ri/S')?'<button data-auto>Автоподбор V</button>':''}</div></article>`
 }).join('')+(!pending&&!res?.isFeasible&&!res?.failure?`<article class="error">${safe(res?.message||'Порядок не найден')}${problemLink(res?.message||'')}</article>`:'')+
 '<p>Расчёт предварительный. Сверьте инструмент и коллизии на станке.</p>';
 $('steps').innerHTML=seq.length&&!pending?'<h3>'+(res.isFeasible?'Последовательность':'Пройденные шаги')+' · '+seq.length+'</h3>'+seq.map((st,i)=>{
 const j=byBend(st),b=a[j];if(!b)return '';
 return `<button data-step="${i}"><em>${String(i+1).padStart(2,'0')}</em><span>Г${j+1} · ${safe(b.label||'Профиль')} ${b.angle}°<small>${st.punchType==='acute'?'Прямой':'Гусёк'} ${safe(st.punchPlan?.label||'')} ${st.turnBeforeStep?'· разворот':''}${st.withdrawalCollision?' · контакт при отводе':''}</small></span>${I(b.direction>0?'up':'dn')}</button>`
 }).join(''):'';
 if(caution)$('issues').insertAdjacentHTML('afterbegin','<article>Контакт при отводе · '+seq.filter(st=>st.withdrawalCollision).map(st=>'Г'+(byBend(st)+1)).join(', ')+'. Проверьте движение пуансона.</article>');
 markStep(C.currentStepIdx);
 $('passport').innerHTML=`<h3>${safe($('docName').value)}</h3><div class="blank">${$('resLength').textContent} мм</div><p>${$('material').selectedOptions[0].textContent} · ${g.S} мм · ${a.length} гиб.<br>${$('partMassChip').textContent}</p><button id="review">${v.innerHTML}</button>`;
 updateDiagnostics();updateTools();drawPlan();hint();
 $('review').onclick=()=>mode('check');
}
function problemLink(s){const m=s.match(/(?:Гиб\s*|Г)(\d+)/i);return m?'<button data-problem="'+(+m[1]-1)+'">Показать гиб '+m[1]+'</button>':''}
$('issues').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-auto')){S.manualDie=null;redraw();return}
 if(b.dataset.problem!==undefined){
 const j=+b.dataset.problem;mode('design');if(box())focusFace(j);else choose(j);showView('split');return;
 }
 if(b.dataset.fix!==undefined){
 const f=last.messages[+b.dataset.fix].fixes[0];
 if(f.field.startsWith('seg_'))applyValue('seg.'+f.field.slice(4),Math.ceil(f.target));
 else fix(f.field.slice(8),Math.ceil(f.target))
 }
};
$('steps').onclick=e=>{
 const op=e.target.closest('[data-step]');if(!op)return;
 leaveFailure();if(view!=='3d')showView('3d');
 C.pause();C.currentStepIdx=+op.dataset.step;C.progress=.62;C.renderStep();C.updateUI();fitCurrent();
};
function table(head,rows){return '<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'}
$('calc').onclick=()=>{
 const {g}=last,a=bends(),seq=S.simSolverResult?.sequence||[];
 modal('Расчёт гибов','<div id="methodBar"><b>Угол для BA и BD</b><button id="legacy">Совместимость K-Bend</button><button id="nominal">Готовая деталь</button></div><p>Готовый угол и угол под нагрузкой измеряются между полками. Для BA указан поворот. Смена метода изменяет контур и DXF.</p>'+table(['Гиб','Готовый','Под нагрузкой','Поворот под нагрузкой','Поворот BA','BA, мм','BD, мм','OSSB, мм','Пружинение','Пуансон / секции, мм'],g.bends.map((x,i)=>{
 const st=seq.find(el=>byBend(el)===i);
 return `<tr data-row="${i}"><td>Г${i+1} · ${safe(a[i].label||'Профиль')}</td><td>${fmt(x.finishedAngle)}°</td><td>${fmt(x.loadedAngle,2)}°</td><td>${fmt(x.loadBendDeg,2)}°</td><td>${fmt(x.allowanceDeg,2)}°</td><td>${fmt(x.BA,3)}</td><td>${fmt(x.BD,3)}</td><td>${fmt(x.OSSB,3)}</td><td>${fmt(x.springbackDeg,2)}°</td><td>${safe(st?.punchPlan?.label || (st?(st.punchType==='acute'?'Прямой':'Гусёк'):'—'))}</td></tr>`
 }).join(''))+'<p>BA — припуск, BD — вычет, OSSB — наружное отступление. Щёлкните строку для перехода к гибу.</p>'+btn('detailsHelp','help','Формулы и справка'));
 for(const k of ['legacy','nominal']){$(k).classList.toggle('on',g.method===k);$(k).onclick=()=>{S.method=k;KB.app.redraw();click('calc')}}
 $('detailsHelp').onclick=openGuide;
 all('[data-row]').forEach(el=>el.onclick=()=>{$('modal').close();mode('design');box()?focusFace(+el.dataset.row):choose(+el.dataset.row)});
};
$('log').onclick=()=>{modal('Замеры после разгрузки','<div id="logControls"></div><div id="logEntries"></div>');logPanel()};
function compare(){
 const {g,d}=last,V=+$('compareV').value,a=bends(),mat=KB.core.constants.materialData[g.matKey],idx=+$('compareBend').value;
 const values=[...new Set([.5,1,1.5,2,2.5,3,4,5,6,7,g.S])].sort((a,b)=>a-b).map(S=>{
 const z=G.calculate({method:g.method,materialKey:g.matKey,thickness:S,manualDie:V,bends:a,bendAngles:G.getBendAngles(a)});
 const fp=box()?KB.model.flatPattern.computeFlatPattern(d.tree,z):null;
 const width=fp?fp.bbox.width:G.computeFlatLength(z,d);
 const F=Math.max(0,...a.map(b=>1.3*mat.Rm*(box()?Math.max(10,b.edgeLength):+$('bendLength').value)*S*S*G.getAngleForceFactor(b.angle)/V/9806.65));
 return {S,R:z.R,K:z.K,BA:z.bends[idx]?.BA||0,BD:z.bends[idx]?.BD||0,W:width,H:fp?.bbox.height,F};
 });
 const graph=(key,label)=>{
 const vals=values.map(v=>v[key]),min=Math.min(...vals),max=Math.max(...vals);
 const pts=values.map(v=>[36+(v.S-.5)*318/6.5,100-(v[key]-min)*76/(max-min||1)]);
 return `<div><strong>${label}</strong><svg viewBox="0 0 385 132"><path d="M36 15V104H358" stroke="#c5cfe3" fill="none"/><polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#2455ea" stroke-width="2.5"/>${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${values[i].S===g.S?5:3}" fill="${values[i].S===g.S?'#f68a37':'#2455ea'}"><title>S ${values[i].S} · ${fmt(vals[i],3)}</title></circle>`).join('')}<text x="0" y="12">${fmt(max,3)}</text><text x="0" y="100">${fmt(min,3)}</text><text x="34" y="123">0,5</text><text x="323" y="123">7 мм</text></svg></div>`
 };
 $('charts').innerHTML=graph('R','Внутренний радиус, мм')+graph('W',box()?'Ширина развёртки, мм':'Развёртка, мм');
 $('compareRows').innerHTML=table(['S, мм','Ri, мм','K','BA, мм','BD, мм','Развёртка, мм','Усилие, т'],values.map(v=>`<tr class="${v.S===g.S?'today':''}"><td>${fmt(v.S)}</td><td>${fmt(v.R,3)}</td><td>${fmt(v.K,3)}</td><td>${fmt(v.BA,3)}</td><td>${fmt(v.BD,3)}</td><td>${fmt(v.W,2)}${box()?' × '+fmt(v.H,2):''}</td><td>${fmt(v.F,2)}</td></tr>`).join(''));
}
$('research').onclick=()=>{
 modal('Сравнение толщин',`<div class="line"><strong>${$('material').selectedOptions[0].textContent}</strong><label>Матрица<select id="compareV">${KB.core.constants.availableDies.map(v=>'<option value="'+v+'">V'+v+'</option>').join('')}</select></label><label>Гиб для BA и BD<select id="compareBend">${bends().map((b,j)=>'<option value="'+j+'">Г'+(j+1)+' · '+safe(b.label||'Профиль')+'</option>').join('')}</select></label>${btn('toLog','ruler','Замеры')}</div><div id="charts"></div><div id="compareRows"></div>
 <p>Постоянная матрица и наружные размеры. Выделена текущая толщина. Результаты для исследования, без проверки применимости оснастки. Изменения здесь не влияют на деталь.</p>
 <details><summary>Как получены значения</summary>Модель рабочего K-Bend вычисляет Ri = 0,156 V · (8S / V)⁻⁰·² · (Rm / 400)⁰·¹⁵. При постоянном V показатель −0,2 приводит к снижению расчётного радиуса с ростом толщины. K интерполируется по Ri / S. BA = α · (Ri + K · S), BD = 2 · OSSB − BA. Поворот α дан в радианах. Модель не откалибрована по замерам Delem.</details>`);
 $('compareV').value=last.g.V;$('compareBend').value=Math.max(0,S.selectedBendIdx);$('compareV').onchange=$('compareBend').onchange=compare;
 $('toLog').onclick=()=>click('log');compare();
};

let run=0,goal=0,cache;
const live=()=>KB.three.liveScene();
function fitCurrent(){
 const {camera,controls,sheetGroup}=live();if(!camera||!sheetGroup)return;
 KB.three.cancelCamera();
 const b=new THREE.Box3().setFromObject(sheetGroup);if(b.isEmpty())return;
 const c=b.getCenter(new THREE.Vector3()),dir=camera.position.clone().sub(controls.target).normalize();
 const t=Math.tan(camera.fov*Math.PI/360),q=camera.quaternion.clone().invert();
 let distance=1;
 for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
 const p=new THREE.Vector3(x,y,z).sub(c).applyQuaternion(q);
 distance=Math.max(distance,p.z+Math.max(Math.abs(p.x)/camera.aspect,Math.abs(p.y))*1.36/t)
 }
 controls.target.copy(c);camera.position.copy(c).addScaledVector(dir,distance);controls.update();
}
// The topology stays unchanged while folding. Only arc vertices and rigid transforms move.
function arcBuffer(){
 const geo=new THREE.BufferGeometry(),indices=[];
 geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(21*12),3).setUsage(THREE.DynamicDrawUsage));
 function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
 for(let i=0;i<80;i+=4)for(let k=0;k<4;k++){
 const a=i+k,b=i+(k+1)%4;quad(a,b,b+4,a+4)
 }
 quad(0,3,2,1);quad(80,81,82,83);geo.setIndex(indices);return geo
}
function arcUpdate(mesh,g,ang,dir,length,matrix){
 mesh.visible=ang>=.005;if(!mesh.visible)return;
 mesh.matrix.copy(matrix);mesh.matrixWorldNeedsUpdate=true;
 const geo=mesh.geometry,p=geo.attributes.position;
 for(let j=0;j<=20;j++){
 const a=ang*j/20,x=Math.sin(a),y=Math.cos(a);
 for(let k=0;k<4;k++){
 const r=g.R+(k===1||k===2?g.S:0);
 p.setXYZ(j*4+k,r*x,dir*(g.R+g.S/2-r*y),k>=2?length/2:-length/2);
 }}
 p.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere()
}
function foldFrame(g,d,u){
 const {sheetGroup:group}=live();if(!group)return false;
 if(u===0)return false; // exact reliefs and original annotation layer at the flat endpoint
 if(!cache||cache.g!==g||cache.root.parent!==group){
 KB.three.clearSheet();group.rotation.set(0,0,0);group.position.set(0,0,0);
 const root=new THREE.Group(),faces=[],arcs=[];
 group.add(root);
 for(let i=0;i<=g.bends.length;i++){
 const face=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({color:0x9fbad7,metalness:.25,roughness:.58}));
 face.matrixAutoUpdate=false;root.add(face);faces.push(face);
 if(i===g.bends.length)break;
 const arc=new THREE.Mesh(arcBuffer(),new THREE.MeshStandardMaterial({color:0x7094c9,side:THREE.DoubleSide}));
 arc.matrixAutoUpdate=false;root.add(arc);arcs.push(arc);
 }
 cache={root,faces,arcs,g};
 }
 const m=new THREE.Matrix4(),v=new THREE.Vector3(),{root,faces,arcs}=cache;
 function slab(i,mat,w,h){
 const mesh=faces[i];mesh.matrix.copy(mat).scale(v.set(Math.max(.01,w),g.S,Math.max(.01,h)));mesh.matrixWorldNeedsUpdate=true
 }
 if(box()){
 const kin=KB.solver.kinematics3D.computeTreeKinematics(S.sheetTree,g,g.bends.map(b=>b.bendAngleDeg*u),-1,1,false);
 kin.faces.forEach((f,i)=>{
 const {x0,x1,z0,z1}=f.bounds;
 slab(i,m.fromArray(f.worldMatrix).multiply(new THREE.Matrix4().makeTranslation((x0+x1)/2,0,(z0+z1)/2)),x1-x0,z1-z0)
 });
 for(const b of kin.bends)arcUpdate(arcs[b.bendIndex],g,b.curRad,b.dir,b.edgeLength,m.fromArray(b.edgeMatrix));
 }else{
 const width=+$('bendLength').value,offset=b=>b?b.OSSB-b.BA*(1-u)/2:0;
 const advance=(x,y)=>m.multiply(new THREE.Matrix4().makeTranslation(x,y,0));
 d.segments.forEach((s,i)=>{
 const b=g.bends[i],w=s.length-offset(g.bends[i-1])-offset(b);
 advance(w/2,0);slab(i,m,w,width);advance(w/2,0);
 if(!b)return;
 const dir=d.bends[i].direction,ang=b.bendAngleDeg*u*Math.PI/180,r=g.R+g.S/2;
 arcUpdate(arcs[i],g,ang,dir,width,m);
 advance(r*Math.sin(ang),dir*r*(1-Math.cos(ang)));m.multiply(new THREE.Matrix4().makeRotationZ(dir*ang))
 });
 }
 group.position.set(0,0,0);group.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(root);bounds.getCenter(v);group.position.set(-v.x,-bounds.min.y,-v.z);
 group.updateMatrixWorld(true);$('dims').replaceChildren();return true
}
function stopMotion(){cancelAnimationFrame(run);run=0;fullQuality();foldLabel()}
function foldTarget(){return S.foldFactor>=.999?0:S.foldFactor<=.001?1:goal}
function foldLabel(){
 const el=$('foldToggle');if(!el)return;
 const target=foldTarget(),label=run?'Пауза':target?'Свернуть':'Развернуть';
 el.innerHTML=(run?'<b>Ⅱ</b>':I(target?'up':'dn'))+label;
 el.setAttribute('aria-label',label);
 el.title=run?'Приостановить движение':label+' деталь';
 el.classList.toggle('on',!!run);
}
function prepareFold(){
 KB.three.cancelCamera();
 leaveFailure();if(C.currentStepIdx>=0||C.isPlaying)C.showFinishedPart(false);
 if(S.punchEnabled)click('viewPunchBtn');
 if(view!=='3d')showView('3d',false);
}
function positionFold(u){
 S.foldFactor=u;KB.app.syncFoldUI();
 if(u===1||u===0){cache=null;KB.app.redraw()}else foldFrame(last.g,last.d,u);
 if(!run){syncViews();foldLabel()}
}
function animate(target){
 stopMotion();prepareFold();goal=target;
 const from=S.foldFactor??1,ms=Math.max(450,2400*Math.abs(goal-from));let startTime;
 let previous;deadlines=0;
 const tick=t=>{
 if(previous&&t-previous>40&&++deadlines>=2)slowGraphics=true;
 previous=t;
 startTime??=t;
 const f=Math.min(1,(t-startTime)/ms);
 if(f===1){stopMotion();positionFold(goal);return}
 run=requestAnimationFrame(tick);
 if(f>0)positionFold(from+(goal-from)*(.5-.5*Math.cos(Math.PI*f)))
 };
 run=requestAnimationFrame(tick);foldLabel()
}
function bindMotion(){
 $('foldProgressSlider').addEventListener('pointerdown',stopMotion);
 $('foldToggle').onclick=()=>run?stopMotion():animate(foldTarget());
 $('foldProgressSlider').oninput=e=>{stopMotion();prepareFold();const t=+e.target.value/100;goal=t<S.foldFactor?0:1;positionFold(t)};
 foldLabel()
}

// Slow graphics path. Project the same moving mesh through the active camera.
// WebGL resumes with its depth buffer on pause, on release and at both endpoints.
let slowGraphics=false,overlay,paint,deadlines=0;
function quickRender(){
 if(!run||!slowGraphics||!cache?.root.parent)return false;
 const {renderer,camera}=live(),canvas=renderer.domElement;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return false;
 if(!overlay){
 overlay=document.createElement('canvas');overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
 paint=overlay.getContext('2d');canvas.after(overlay)
 }
 if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
 canvas.style.opacity='0';overlay.hidden=false;paint.clearRect(0,0,w,h);
 camera.updateMatrixWorld();
 const vp=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 const m=new THREE.Matrix4(),polys=[];
 const point=(x,y,z)=>{const a=new THREE.Vector3(x,y,z).applyMatrix4(m);a.x=(1+a.x)*w/2;a.y=(1-a.y)*h/2;return a};
 function add(a,b,c,d,fill,stroke){
 if([a,b,c,d].some(p=>p.z>1||p.z< -1))return;
 polys.push({a,b,c,d,fill,stroke,z:(a.z+b.z+c.z+d.z)/4})
 }
 for(const o of cache.faces){
 m.multiplyMatrices(vp,o.matrixWorld);
 const ps=Array.from({length:8},(_,k)=>point((k&1)-.5,((k>>1)&1)-.5,(k>>2)-.5));
 const light=Math.abs(o.matrixWorld.elements[5]/cache.g.S);
 const tone=Math.round(119+36*light),color='rgb('+tone+','+(tone+15)+','+(tone+32)+')';
 for(const [a,b,c,d] of [[0,4,5,1],[2,3,7,6],[1,5,7,3],[0,2,6,4],[0,1,3,2],[4,6,7,5]]){
 const A=ps[a],B=ps[b],D=ps[d];if((B.x-A.x)*(D.y-A.y)-(B.y-A.y)*(D.x-A.x)<0)continue;
 add(A,B,ps[c],D,a===0&&b===4||a===2&&b===3?color:'#75899e','#65798d')
 }}
 for(const o of cache.arcs){
 if(!o.visible)continue;m.multiplyMatrices(vp,o.matrixWorld);
 const a=o.geometry.attributes.position.array;
 const p=i=>point(a[i],a[i+1],a[i+2]);
 for(let j=0;j<240;j+=36){
 const n=Math.min(240,j+36);for(const [x,y] of [[0,9],[3,6]])add(p(j+x),p(j+y),p(n+y),p(n+x),'#7a92b1','#7a92b1')
 }}
 paint.lineWidth=.85;paint.lineJoin='round';
 for(const {a,b,c,d,fill,stroke} of polys.sort((a,b)=>b.z-a.z)){
 paint.beginPath();paint.moveTo(a.x,a.y);paint.lineTo(b.x,b.y);paint.lineTo(c.x,c.y);paint.lineTo(d.x,d.y);paint.closePath();
 paint.fillStyle=fill;paint.strokeStyle=stroke;paint.fill();paint.stroke()
 }
 return true
}
function fullQuality(){
 if(!overlay||overlay.hidden)return;
 overlay.hidden=true;live().renderer.domElement.style.opacity='';
}

let planShapeKey;
let paper={zoom:1,x:0,y:0},layers={zones:true,axes:true,labels:true,dims:true};
function linearPlan(){
 const height=+$('bendLength').value,width=last.L,faces=[],bendZones=[];
 const rect=(a,b)=>[{x:a,y:0},{x:b,y:0},{x:b,y:height},{x:a,y:height}];
 let x=0;
 last.d.segments.forEach((s,i)=>{
 const b=last.g.bends[i],end=x+s.length-(last.g.bends[i-1]?.OSSB||0)-(b?.OSSB||0);
 faces.push({id:i,polygon:rect(x,end)});x=end;
 if(b){const mid=x+b.BA/2;bendZones.push({bendIndex:i,polygon:rect(x,x+b.BA),centerLine:{x1:mid,x2:mid,y1:0,y2:height}});x+=b.BA}
 });
 const p=rect(0,width);
 return {faces,bendZones,bbox:{width,height,minX:0,maxY:height},outlineSegments:p.map(({x,y},i)=>({x1:x,y1:y,x2:p[(i+1)%4].x,y2:p[(i+1)%4].y}))}
}
function drawPlan(){
 if(view!=='plan'||!last)return;
 const shapeKey=[S.mode,last.L,box()?last.fp?.bbox.height:$('bendLength').value].join('/');
 if(planShapeKey!==shapeKey){planShapeKey=shapeKey;paper={zoom:1,x:0,y:0}}
 const svg=$('paper'),w=svg.clientWidth,h=svg.clientHeight;
 const {faces,bendZones,bbox:b,outlineSegments:o}=last.fp||linearPlan();
 if(!w||!h||!o.length||!(b.width>0&&b.height>0)){svg.innerHTML='';return}
 const a=bends(),s=Math.max(.001,Math.min((w-170)/b.width,(h-126)/b.height))*paper.zoom;
 const l=(w-b.width*s)/2+paper.x,t=(h-b.height*s)/2+paper.y,r=l+b.width*s,bm=t+b.height*s;
 const X=x=>l+(x-b.minX)*s,Y=y=>t+(b.maxY-y)*s,points=poly=>poly.map(p=>X(p.x)+','+Y(p.y)).join(' ');
 const path='M'+X(o[0].x1)+' '+Y(o[0].y1)+o.map(c=>(c.type==='arc'?'A'+(s*c.r)+' '+(s*c.r)+' 0 '+c.largeArc+' 1 ':'L')+X(c.x2)+' '+Y(c.y2)).join('')+'Z';
 let drawing=`<defs><clipPath id="blankClip"><path d="${path}"/></clipPath></defs><path d="${path}" fill="white"/><g clip-path="url(#blankClip)">`;
 let labels='',edges='';
 for(const f of faces){
 const j=box()?a.findIndex(b=>b.childFaceId===f.id):Math.min(f.id,a.length-1);
 drawing+=`<polygon data-part="${j}" points="${points(f.polygon)}" fill="${j>=0&&j===S.selectedBendIdx?'#dce9ff':'#fff'}"/>`;
 if(box()&&phase==='design'&&inspect&&S.selectedFaceId===f.id)for(const side of T.getAvailableSides(S.sheetTree,f.id)){
 const k=['bottom','right','top','left'].indexOf(side),p=f.polygon[k],v=f.polygon[(k+1)%4];
 edges+=`<g data-edge="${side}" data-id="${safe(f.id)}" transform="translate(${X((p.x+v.x)/2)} ${Y((p.y+v.y)/2)})"><circle r="10" fill="#204bdf"/><path d="M-5 0h10M0 -5v10" stroke="white" stroke-width="2"/></g>`
 }}
 const used=[];
 for(const z of bendZones){
 const j=z.bendIndex,cl=z.centerLine,step=S.simSolverResult?.sequence.findIndex(st=>byBend(st)===j)??-1,up=a[j].direction>0;
 const color=up?'#2454d8':'#b25610',mx=X((cl.x1+cl.x2)/2),my=Y((cl.y1+cl.y2)/2);
 const line=`M${X(cl.x1)} ${Y(cl.y1)}L${X(cl.x2)} ${Y(cl.y2)}`;
 drawing+=`<polygon data-part="${j}" fill="${layers.zones?color:'transparent'}" opacity=".14" points="${points(z.polygon)}"/><path data-part="${j}" d="${line}" fill="none" stroke="transparent" stroke-width="10"/>`;
 if(layers.axes)drawing+=`<path style="pointer-events:none" d="${line}" stroke="${color}" stroke-width="1.45" stroke-dasharray="${up?'9 4':'4 3'}"/>`;
 if(!layers.labels)continue;
 let x=mx,y=my;
 for(let k=1;k<24&&used.some(p=>Math.abs(p.x-x)<89&&Math.abs(p.y-y)<25);k++){
 const sign=k%2?1:-1;
 if(Math.abs(cl.x2-cl.x1)>Math.abs(cl.y2-cl.y1))x=mx+Math.ceil(k/2)*93*sign;
 else y=my+Math.ceil(k/2)*28*sign;
 }
 used.push({x,y});
 const caption='Г'+(j+1)+(up?' ↑ ':' ↓ ')+fmt(a[j].angle)+'°'+(step<0?'':' · '+(step+1));
 labels+=`<g data-part="${j}" transform="translate(${x} ${y})"><title>${safe(a[j].label||'Профиль')} · ${step<0?'нет операции':'операция '+(step+1)}</title><rect x="-43" y="-10" width="86" height="20" rx="5" stroke="${color}" fill="${S.selectedBendIdx===j?color:'white'}"/><text y="4" fill="${S.selectedBendIdx===j?'white':color}">${caption}</text></g>`;
 }
 drawing+=`</g><path d="${path}" stroke="#314767" stroke-width="1.7" fill="none" pointer-events="none"/>`;
 if(layers.dims)drawing+=`<g class="rules"><path stroke="#6781a7" fill="none" d="M${l} ${t-6}v-32m0 7H${r}m0 -7v32M${r+6} ${t}h31m-7 0V${bm}m7 0h-31"/><text x="${(l+r)/2}" y="${t-39}">${fmt(b.width,2)} мм</text><text x="${r+31}" y="${(t+bm)/2}">${fmt(b.height,2)}</text></g>`;
 svg.innerHTML=drawing+labels+edges;
 $('paperInfo').textContent=fmt(b.width,2)+' × '+fmt(b.height,2)+' мм　·　'+Math.round(paper.zoom*100)+'%';
}
function zoomPaper(f,x=0,y=0){
 const z=Math.max(.3,Math.min(16,paper.zoom*f)),k=z/paper.zoom;
 paper={zoom:z,x:x+(paper.x-x)*k,y:y+(paper.y-y)*k};drawPlan()
}
function resetPaper(){paper={zoom:1,x:0,y:0};drawPlan()}
function bindPaper(){
 $('viewport').insertAdjacentHTML('beforeend','<div id="plan"><svg id="paper"></svg><div id="paperLayers" class="float">'+['Зоны','Оси','Гибы','Размеры'].map((l,i)=>'<button data-layer="'+Object.keys(layers)[i]+'" class="on">'+l+'</button>').join('')+'</div><div id="paperInfo"></div><div id="legend"><b>↑ Вверх</b><b>↓ Вниз</b>Гиб · угол · № операции</div></div>');
 const svg=$('paper');let drag;
 new ResizeObserver(drawPlan).observe(svg);
 $('paperLayers').onclick=e=>{const k=e.target.dataset.layer;if(k){layers[k]=!layers[k];e.target.classList.toggle('on',layers[k]);drawPlan()}};
 svg.onwheel=e=>{e.preventDefault();const b=svg.getBoundingClientRect();zoomPaper(Math.exp(-e.deltaY*.0015),e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2)};
 svg.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,a:paper.x,b:paper.y,el:e.target.closest('[data-part],[data-edge]')};svg.setPointerCapture(e.pointerId)};
 svg.onpointermove=e=>{if(!drag)return;paper.x=drag.a+e.clientX-drag.x;paper.y=drag.b+e.clientY-drag.y;drawPlan()};
 svg.onpointercancel=()=>drag=null;
 svg.onpointerup=e=>{
 const d=drag;drag=null;if(!d?.el||Math.hypot(e.clientX-d.x,e.clientY-d.y)>4)return;
 const {part,edge,id}=d.el.dataset;
 if(edge)return beginEdge(id,edge);
 const j=+part;
 if(phase!=='design'){mode('design');showView('plan',false)}
 if(box()&&j>=0)focusFace(j);else choose(j);
 inspect=box();renderDesign();drawPlan()
 };
 svg.ondblclick=()=>showView('3d')
}

let diagnostic=null,undoTint=[];
const toolNames={bed:'Стол пресса',ram:'Верхняя балка',die:'Матрица',punch:'Пуансон',die_support:'Нет опоры',self:'Пересечение металла',angle:'Недостаточный запас угла',sections:'Секции пуансона'};
const phaseNames={approach:'Подвод',bend:'Гибка',withdraw:'Отвод',plan:'Подбор секций'};
function updateDiagnostics(){
 const res=S.simSolverResult,f=res?.failure,el=$('failure');
 if(!el)return;
 if(S.simSolverPending||!f){el.replaceChildren();return}
 const i=f.bendIdx,n=res.sequence.length;
 const label=f.hit?.label||f.label||res.message;
 const fixIndex=bends().findIndex(b=>b.childFaceId&&b.childFaceId===(f.hit?.faceId||f.faceAId));
 const detail=f.kind==='die_support'&&f.hit.leftOk!==undefined?label+'. '+(!f.hit.leftOk&&!f.hit.rightOk?'Не хватает опоры с обеих сторон.':!f.hit.leftOk?'Нет опоры слева.':'Нет опоры справа.'):fixIndex>=0?'Г'+(fixIndex+1)+' · '+label:label;
 el.innerHTML=`<article class="error"><strong>${res.incomplete?'Поиск прерван':'Порядок не найден'} · ${n} из ${bends().length}</strong>
 <h4>${i!=null?'Попытка '+(n+1)+' · Г'+(i+1)+' · ':''}${toolNames[f.kind]||'Контакт'}</h4>
 ${safe(detail)}<p>${f.stage?(phaseNames[f.stage]+' · '+(f.punchType==='acute'?'Прямой':'Гусёк')+(f.partTurned?' · разворот':'')+'<br>'):''}${f.stage==='approach'&&!f.prior?'Препятствие уже при установке детали. Предыдущей свободной позиции нет.':f.stage?'Показан один отклонённый вариант. Он не входит в маршрут.':'Проверка до начала гибки.'}</p>
 <div>${f.stage&&f.stage!=='plan'||f.kind==='self'?btn('seeStop','eye','Показать причину'):''}
 ${i!=null||fixIndex>=0?btn('editStop','edit','Изменить Г'+(1+(fixIndex>=0?fixIndex:i))):''}
 ${['angle','sections','die_support'].includes(f.kind)?btn('changeTool','tool','Оснастка'):''}</div></article>`;
 if($('seeStop'))$('seeStop').onclick=atFailure;
 if(n&&$('seeStop')){
 $('seeStop').insertAdjacentHTML('afterend',btn('lastStep','undo','Шаг '+n));
 $('lastStep').onclick=()=>{const el=q('[data-step="'+(n-1)+'"]');if(el){el.click();C.progress=1;C.renderStep();C.updateUI()}}
 }
 if($('changeTool'))$('changeTool').onclick=()=>catalog('die');
 if($('editStop'))$('editStop').onclick=()=>{mode('design');const j=fixIndex>=0?fixIndex:i;box()?focusFace(j):choose(j)};
}
function resetTint(){for(const fn of undoTint)fn();undoTint=[]}
function leaveFailure(render=true){
 if(!diagnostic)return;
 resetTint();diagnostic=null;delete shell.dataset.stop;
 $('stopView').replaceChildren();C.showFinishedPart(!render)
}
function atFailure(){
 const res=S.simSolverResult,f=res?.failure;
 if(!f||phase!=='check'||S.simSolverPending)return false;
 C.showFinishedPart(true);
 if(f.stage==='plan'||f.kind==='angle'){C.renderStep();$('failure').scrollIntoView({block:'nearest'});return true}
 stopMotion();showView('3d',false);diagnostic=f;shell.dataset.stop='yes';
 $('stopView').innerHTML=`<div><strong>${f.bendIdx!=null?'Г'+(f.bendIdx+1)+' · ':''}${toolNames[f.kind]||'Контакт'}</strong>${btn('exitStop','x','','Закрыть диагностику')}</div><svg id="contact"></svg><div id="stopRead"></div>${f.prior?'<div><button id="beforeStop">До контакта</button><input id="stopSeek" type="range" min="0" max="100" value="100" aria-label="До отказа"><button id="onStop">Стоп</button></div>':''}<small>Проекция XY · красным отмечена причина отказа</small>`;
 $('exitStop').onclick=()=>{leaveFailure();requestAnimationFrame(fitCurrent)};
 if(f.prior){
 $('stopSeek').oninput=e=>drawStop(+e.target.value/100);
 $('beforeStop').onclick=()=>{$('stopSeek').value=0;drawStop(0)};
 $('onStop').onclick=()=>{$('stopSeek').value=100;drawStop(1)}
 }
 drawStop(1);$('failure').scrollIntoView({block:'nearest'});requestAnimationFrame(()=>requestAnimationFrame(fitCurrent));return true
}
// Project annular sections in the same local axes as the sheet mesh.
function drawBendSection(b,g,align,color,poly){
 if(b.curRad<.005)return;
 const m=new THREE.Matrix4().fromArray(align).multiply(new THREE.Matrix4().fromArray(b.edgeMatrix));
 const point=(r,t,z)=>new THREE.Vector3(r*Math.sin(t),b.dir*(g.R+g.S/2-r*Math.cos(t)),z).applyMatrix4(m);
 const half=b.edgeLength/2,n=Math.ceil(b.curRad*24);
 const rim=r=>Array.from({length:n+1},(_,k)=>point(r,b.curRad*k/n,-half));
 const end=rim(g.R).concat(rim(g.R+g.S).reverse());
 const dx=m.elements[8]*b.edgeLength,dy=m.elements[9]*b.edgeLength;
 if(Math.hypot(dx,dy)<1e-6){poly(end,color);return}
 // Sweep the end section along the projected bend axis.
 const far=end.map(p=>({x:p.x+dx,y:p.y+dy}));
 if(Math.abs(m.elements[10])>1e-6){poly(end,color,.2);poly(far,color,.2)}
 for(let j=0;j<end.length;j++){
 const k=(j+1)%end.length;
 poly([end[j],end[k],far[k],far[j]],color,.1,'none')
 }
}
function drawStop(frac){
 resetTint();
 const f=diagnostic,{g,d}=last,i=f.bendIdx,res=S.simSolverResult;
 const interp=(v,k)=>f.prior?f.prior[k]+frac*(v-f.prior[k]):v;
 const progress=interp(f.progress,0),offset=interp(f.offset,1),hit=f.hit||f;
 const formed=g.bends.map((b,k)=>i==null||res.sequence.some(st=>byBend(st)===k)?b.bendAngleDeg:0);
 if(i!=null){
 // Diagnostic geometry uses a temporary step for the renderer only.
 const idx=res.sequence.length;
 try{
 S.simSolverResult={...res,sequence:res.sequence.concat({...f,bendIndex:i})};
 C.currentStepIdx=idx;C.progress=f.stage==='approach'?.25*(1-offset/35):f.stage==='withdraw'?.75+offset/140:.25+progress/2;C.renderStep()
 }finally{S.simSolverResult=res;C.currentStepIdx=S.simCurrentStep=-1;C.progress=S.simProgress=1;S.simPunchPlan=null}
 }else C.renderStep();
 const {sheetGroup,lastTreeKin:kin,dieMesh,punchMesh,segmentedPunchGroup}=live(),red=frac===1?'#de3849':'#b77a24',blue='#2159d3';
 for(const model of [dieMesh,punchMesh,segmentedPunchGroup]){
 if(!model?.parent)continue;
 model.traverse(o=>{
 if(!o.isMesh||!o.material?.color)return;
 const orig=o.material,m=o.material=orig.clone();
 const touched=model===dieMesh?(f.kind==='bed'?o.name==='lowerBedMesh':f.kind==='die'&&o.name!=='lowerBedMesh'):f.kind==='ram'||f.kind==='punch';
 if(touched)m.color.set(red);
 m.transparent=true;m.opacity=touched?.55:.23;m.depthWrite=false;
 undoTint.push(()=>{o.material=orig;m.dispose()})
 })
 }
 const matches=id=>id!=null&&[hit.faceId,hit.faceAId,hit.faceBId].includes(id);
 const active=id=>id!=null&&[kin?.activeBend?.childFaceId,kin?.activeBend?.parentFaceId].includes(id);
 sheetGroup.traverse(o=>{
 if(!o.isMesh||!o.material?.color)return;
 const u=o.userData,bad=matches(u.faceId)||(u.type==='segment'&&([hit.segA,hit.segB].includes(u.segIdx)||u.label===hit.label||hit.label?.startsWith('Полка '+(u.segIdx+1)+' ')||hit.label==='Полка '+(u.segIdx+1)))||f.kind==='die_support'&&active(u.faceId);
 const focus=active(u.faceId)||u.bendIdx===i;
 const orig=o.material,m=o.material=orig.clone();m.color.set(bad?red:focus?blue:'#8da3c3');m.transparent=true;m.opacity=bad||focus?1:.31;
 undoTint.push(()=>{o.material=orig;m.dispose()})
 });
 let svg='',xs=[],ys=[];
 const poly=(ps,color,opacity=.55,stroke=color)=>{
 for(const p of ps){xs.push(p.x);ys.push(-p.y)}
 svg+=`<polygon points="${ps.map(p=>p.x+','+-p.y).join(' ')}" fill="${color}" fill-opacity="${opacity}" stroke="${stroke}" vector-effect="non-scaling-stroke" stroke-width="1.6"/>`
 };
 const tc=k=>f.kind===k?red:'#7c8eaa';
 if(i!=null){
 const acute=f.punchType==='acute',base=-(g.V<=10&&!acute?120:60)-g.S;
 const block=(y,z,k)=>poly([{x:-35,y},{x:35,y},{x:35,y:z},{x:-35,y:z}],tc(k));
 block(base,base-39,'bed');block(144+offset,170+offset,'ram');
 poly(KB.solver.tools.getDiePolygon(g.V,acute).map(p=>({x:p.x,y:p.y-g.S})),tc('die'));
 poly(KB.solver.tools.getPunchPolygon(f.punchType).map(p=>({x:p.x,y:p.y+offset})),tc('punch'));
 if(f.kind==='die_support')for(const x of [1,-1].map(s=>s*(g.V/2+3)))svg+=`<path d="M${x} -18v36" stroke="${red}" stroke-dasharray="2 2"/>`
 }
 if(box()&&kin){
 for(const b of kin.bends){
 const color=matches(b.childFaceId)||hit.label==='Гиб '+(b.bendIndex+1)?red:b.bendIndex===i||active(b.childFaceId)?blue:'#9cabc0';
 drawBendSection(b,g,kin.alignMatrix,color,poly)
 }
 for(const face of kin.faces.slice().sort((a,b)=>+matches(a.id)- +matches(b.id))){
 const color=matches(face.id)||f.kind==='die_support'&&active(face.id)?red:active(face.id)?blue:'#9cabc0';
 const {topQuad:a,botQuad:b}=face;
 for(let k=0;k<4;k++){const n=(k+1)%4;poly([a[k],a[n],b[n],b[k]],color,.17)}
 poly(a,color,.16);poly(b,color,.16)
 }
 }else{
 const k=KB.solver.kinematics,profile=k.getKinematicProfile2D(g,d,formed,i??0,i==null?1:progress,k.computeCollisionKeepRegion(g));
 // The profile solver orders both chains outwards from the active bend.
 const segments=profile.outlineSegments,center=i??0,r=g.R+g.S/2;
 const xy=p=>(f.partTurned?-p.x:p.x)+' '+(-p.y);
 const arc=(a,b,radius,sweep,color)=>{
 svg+='<path d="M'+xy(a)+' A'+radius+' '+radius+' 0 0 '+Number(!!sweep!==!!f.partTurned)+' '+xy(b)+'" fill="none" stroke="'+color+'" stroke-width="1.6" vector-effect="non-scaling-stroke"/>'
 };
 const left=segments[0].p1,right=segments[center+1].p1;
 if(progress*g.bends[center].bendAngleDeg>.3)arc(left,right,r,false,blue);
 else poly([left,right].map(p=>({x:f.partTurned?-p.x:p.x,y:p.y})),blue);
 for(let j=0;j<segments.length;j++){
 const s=segments[j],next=segments[j+1];
 if(next&&j!==center){
 const a=s.p2,b=next.p1;
 if(Math.hypot(a.x-b.x,a.y-b.y)>1e-6){
 svg+='<path d="M'+xy(a)+' L'+xy(b)+'" stroke="'+blue+'" vector-effect="non-scaling-stroke" stroke-width="1.6"/>'
 }else{
 const u=new THREE.Vector2(a.x-s.p1.x,a.y-s.p1.y),v=new THREE.Vector2(next.p2.x-b.x,next.p2.y-b.y);
 const limit=Math.min(u.length(),v.length())/2;
 u.normalize();v.normalize();
 const tan=Math.tan(Math.acos(Math.max(-1,Math.min(1,u.dot(v))))/2);
 const trim=Math.min(limit,r*tan);
 if(trim>1e-6){
 a.x-=u.x*trim;a.y-=u.y*trim;b.x+=v.x*trim;b.y+=v.y*trim;
 arc(a,b,trim/tan,u.cross(v)<0,blue)
 }
 }
 }
 poly([s.p1,s.p2].map(p=>({x:p.x*(f.partTurned?-1:1),y:p.y})),s.label===hit.label||hit.label?.startsWith(s.label+' ')||i==null&&[hit.segA,hit.segB].some(j=>s.label?.endsWith(' '+(j+1)))?red:blue)
 }
 }
 const minX=Math.min(...xs),minY=Math.min(...ys),w=Math.max(...xs)-minX,h=Math.max(...ys)-minY;
 if(hit.point&&frac===1)svg+=`<circle cx="${hit.point.x}" cy="${-hit.point.y}" r="${Math.max(w,h)*.03}" stroke="${red}" stroke-width="3" vector-effect="non-scaling-stroke" fill="white" fill-opacity=".4"/>`;
 const full=[minX-15,minY-15,w+30,h+30].join(' ');
 const target=hit.point||(f.kind==='die_support'?{x:0,y:-g.S}:null);
 $('contact').setAttribute('viewBox',full);$('contact').innerHTML=svg;
 if(target){
 const zoom=Math.max(29,g.V*1.35);
 const detail=[target.x-zoom,-target.y-zoom,zoom*2,zoom*2].join(' ');
 $('contact').style.cursor='zoom-in';
 $('contact').onclick=()=>{
 const close=$('contact').getAttribute('viewBox')===full;
 $('contact').setAttribute('viewBox',close?detail:full);$('contact').style.cursor=close?'zoom-out':'zoom-in'
 };
 q('#stopView small').textContent='Проекция XY · нажмите для увеличения '+(f.kind==='die_support'?'опоры':'контакта');
 }
 $('stopRead').title='Расчётное положение в дискретной проверке. Точное начало контакта не определялось.';
 $('stopRead').textContent=(phaseNames[f.stage]||'Готовая деталь')+(i!=null?' · '+fmt(progress*g.bends[i].bendAngleDeg)+'° · подъём '+fmt(offset,2)+' мм':'')+(frac===1?' · отказ':frac===0?' · проверено':' · интерполяция')
}

const punchName=k=>k==='acute'?'Прямой 26°':k==='gooseneck'?'Гусёк 85°':'Автоподбор';
function profileIcon(kind,v,acute=false){
 const ps=kind==='die'?KB.solver.tools.getDiePolygon(v,acute):KB.solver.tools.getPunchPolygon(v);
 const xs=ps.map(p=>p.x),ys=ps.map(p=>-p.y),x=Math.min(...xs),y=Math.min(...ys);
 return `<svg class="toolShape" viewBox="${x-4} ${y-4} ${Math.max(...xs)-x+8} ${Math.max(...ys)-y+8}"><polygon points="${ps.map(p=>p.x+','+-p.y).join(' ')}"/></svg>`
}
function pairFor(g,p){
 const a=bends(),ok=k=>!G.angleProblem(g,a,k==='acute'?60:85);
 if(p&&p!=='auto')return p;
 if(g.V===last.g.V&&!S.simSolverPending&&S.simSolverResult?.isFeasible&&S.simSolverResult.sequence.length&&S.manualPunch==='auto')return S.simSolverResult.sequence[0].punchType;
 return ok('gooseneck')?'gooseneck':'acute'
}
function updateTools(){
 if(!$('openDie'))return;
 const v=last.g.V,k=pairFor(last.g,S.manualPunch),auto=S.manualPunch==='auto';
 $('openDie').innerHTML=profileIcon('die',v,k==='acute')+'<span><small>Матрица · '+(S.manualDie==null?'авто':'фикс.')+'</small>V'+v+' / '+(k==='acute'?60:85)+'°</span>'+I('down');
 $('openPunch').innerHTML=profileIcon('punch',k)+'<span><small>Пуансон · '+(auto?'авто':'фикс.')+'</small>'+punchName(k)+'</span>'+I('down');
}
function trial(v,p){
 const a=bends(),{g,d}=last;
 const z=G.calculate({method:S.method,materialKey:g.matKey,thickness:g.S,manualDie:v,bends:a,bendAngles:G.getBendAngles(a)});
 const k=pairFor(z,p),acute=k==='acute',error=G.angleProblem(z,a,acute?60:85);
 const fp=box()?KB.model.flatPattern.computeFlatPattern(d.tree,z):null;
 const w=fp?fp.bbox.width:G.computeFlatLength(z,d);
 const F=Math.max(0,...a.map(b=>1.3*KB.core.constants.materialData[g.matKey].Rm*(box()?Math.max(10,b.edgeLength):+$('bendLength').value)*g.S**2*G.getAngleForceFactor(b.angle)/z.V/9806.65));
 const min=Math.max(0,...a.map(b=>G.getMinFlange(z.V,z.S,b.angle,z.R,z.K)));
 const short=a.findIndex((b,j)=>(box()?b.flangeLength:Math.min(d.segments[j].length,d.segments[j+1].length))<G.getMinFlange(z.V,z.S,b.angle,z.R,z.K));
 const material=KB.core.constants.materialData[g.matKey];
 const perMeter=Math.max(0,...a.map(b=>1.3*material.Rm*g.S**2*G.getAngleForceFactor(b.angle)/z.V));
 const rating=F>175?'Выше усилия пресса':perMeter>600?'Превышен лимит пуансона':z.R/z.S<material.minRiS?'Малый Ri / S':'';
 return {z,k,acute,error,w,h:fp?.bbox.height,F,min,reason:error||rating||(short>=0?'Г'+(short+1)+' · короткая полка':fp?.overlaps.length?'Наложение контура':'')}
}
function catalog(tab){
 const initial=trial(S.manualDie,S.manualPunch);
 let v=S.manualDie??null,p=S.manualPunch||'auto';
 modal('Оснастка','<nav id="catTabs"><button id="catDie">Матрица</button><button id="catPunch">Пуансон</button></nav><div id="options"></div><div id="forecast"></div><div class="line">'+btn('setTools','check','Применить')+btn('allAuto','dials','Автоподбор пары')+'</div>');
 function render(){
 const die=tab==='die';
 $('catDie').classList.toggle('on',die);$('catPunch').classList.toggle('on',!die);
 const values=die?[null,...KB.core.constants.availableDies]:['auto','gooseneck','acute'];
 $('options').innerHTML=values.map((value,i)=>{
 const r=trial(die?value:v,die?p:value),name=die?(value?'V'+value:'Авто · V'+r.z.V):punchName(value);
 return `<button data-choice="${i}" class="${(die?v:p)===value?'on':''}">${profileIcon(tab,die?r.z.V:r.k,r.acute)}<span>${name}<small>${die?'Ri '+fmt(r.z.R,2)+' мм':(r.acute?'Матрица 60°':'Матрица 85°')}</small></span>${r.reason?'<small class="bad">'+safe(r.reason)+'</small>':''}</button>`
 }).join('');
 const a=trial(v,p),delta=(n,m)=>fmt(n,2)+' <small>'+(Math.abs(n-m)<.005?'без изм.':(n>m?'+':'')+fmt(n-m,2))+'</small>';
 $('forecast').innerHTML=`<h3>V${a.z.V} / ${a.acute?60:85}° · ${punchName(a.k)}</h3><div class="foregrid">${[['Ri, мм',a.z.R,initial.z.R],['Мин. полка¹, мм',a.min,initial.min],['Усилие, т',a.F,initial.F],[box()?'Ширина, мм':'Длина, мм',a.w,initial.w],...(box()?[['Высота, мм',a.h,initial.h]]:[])].map(([l,x,y])=>'<div><small>'+l+'</small>'+delta(x,y)+'</div>').join('')}</div>
 <p class="${a.reason?'bad':''}">${safe(a.reason||'Предварительная проверка угла и полок пройдена.')} Пересчёт порядка и коллизий после применения.</p><small>¹ Наибольший минимум среди гибов. Профили из модели станка. Радиус носика по паспорту не задан. Авто выбирает ручей с допустимым Ri / S, близкий к 8S для стали и алюминия или 10S для нержавеющей стали. Если подходящего нет, предлагается самый широкий.</small>`;
 $('options').onclick=e=>{const el=e.target.closest('[data-choice]');if(!el)return;const value=values[+el.dataset.choice];if(die)v=value;else p=value;render()}
 }
 $('catDie').onclick=()=>{tab='die';render()};$('catPunch').onclick=()=>{tab='punch';render()};
 $('allAuto').onclick=()=>{v=null;p='auto';render()};
 $('setTools').onclick=()=>{leaveFailure();S.manualDie=v;S.manualPunch=p;$('modal').close();KB.app.redraw()};
 render()
}

function groupWarnings(messages,a){
 const result=[],keys=new Map();
 messages.forEach((m,i)=>{
 const field=m.fixes?.[0]?.field;
 const idx=field?.startsWith('bendLen_')?a.findIndex(b=>b.bendId===field.slice(8)):-1;
 const b=a[idx];
 if(!b||!box()||!linked(b)){result.push({m,i,ids:[]});return}
 const key=b.depth+'|'+m.text.replace(b.label,'')+'|'+m.fixes[0].target;
 if(!keys.has(key)){const group={m,i,ids:[]};keys.set(key,group);result.push(group)}
 keys.get(key).ids.push(idx)
 });
 return result
}
function bindFieldHints(){
 const el=document.createElement('div');el.id='fieldTip';el.hidden=true;el.role='status';shell.append(el);
 const hide=()=>el.hidden=true;
 $('panel').addEventListener('focusin',e=>{
 const field=e.target;if(field.type!=='number')return;
 const [key,id]=(field.dataset.key||'').split('.'),b=box()&&bends()[+id];
 const pos=field.getBoundingClientRect();
 const members=b&&linked(b)&&['flangeLength','angle'].includes(key)?group(b.depth):[];
 const text=members.length>1?'Связаны '+members.map(m=>'Г'+(m.bendIndex+1)).join(', ')+'. ':'';
 const detail=key==='angle'||field.id.startsWith('angle')?'Между полками после разгрузки. 60–170°.':field.id==='thickness'?(S.manualDie==null?'Автоматический выбор V.':'Останется V'+last.g.V+'.'):key==='flangeLength'&&b?'Минимум '+fmt(G.getMinFlange(last.g.V,last.g.S,b.angle,last.g.R,last.g.K),2)+' мм.':field.min&&field.max?'От '+field.min+' до '+field.max+' мм.':'';
 if(!detail)return;
 el.textContent=text+detail;el.style.top=Math.min(innerHeight-105,Math.max(58,pos.top))+'px';el.style.left=($('panel').getBoundingClientRect().right+10)+'px';el.hidden=false
 });
 $('panel').addEventListener('focusout',hide);$('panel').addEventListener('scroll',hide);
 document.addEventListener('pointerdown',hide,true);
}
function hint(){
 const tip=$('quickHint');if(!tip)return;
 const b=selected(),x=last.g.bends[S.selectedBendIdx],res=S.simSolverResult;
 const members=box()&&b&&linked(b)?group(b.depth):[];
 let text,action;
 if(S.simSolverPending)text='Подбираем порядок гибки…';
 else if(res?.failure||last.messages.length){
 text=res?.incomplete?'Поиск ограничен. Посмотрите проверенные шаги.':res?.failure?toolNames[res.failure.kind]+' · разобрать причину':last.messages[0].text.replace(/[⚠️❌]/gu,'');
 action=phase==='check'?()=>{$('seeStop')?atFailure():openGuide()}:()=>mode('check')
 }else if(members.length>1)text='Связаны '+members.map(m=>'Г'+(bends().findIndex(z=>z.bendId===m.bendId)+1)).join(', ')+'. Правка изменит всю группу.';
 else if(x)text='Между полками '+fmt(x.finishedAngle)+'° · поворот '+fmt(x.bendAngleDeg)+'°. Под нагрузкой '+fmt(x.loadedAngle,2)+'°.';
 else if(phase==='release')text='Для DXF используется тот же контур, что на чертеже. Проверьте вырезы и оси.';
 else if(view==='plan')text='Колесо меняет масштаб. Нажмите номер гиба для выбора грани.';
 else if(phase==='check')text='Выберите операцию в списке или запустите весь маршрут.';
 else text=S.manualDie!=null?'V'+last.g.V+' закреплена. При смене толщины ручей сохранится.':'Автоподбор V учитывает толщину и материал. Нажмите на матрицу для сравнения.';
 tip.innerHTML=I('help')+'<span>'+safe(text)+'</span>';tip.onclick=action||openGuide
}
function openGuide(){
 const focused=document.activeElement,field=focused.dataset.key||'';
 const context=$('fieldTip').hidden?'':$('fieldTip').textContent;
 const {g}=last,j=Math.max(0,field.includes('.')?+field.split('.')[1]:S.selectedBendIdx),b=g.bends[j],res=S.simSolverResult;
 const a=bends(),ex=b?`Г${j+1} · угол между полками ${fmt(b.finishedAngle)}°. Поворот ${fmt(b.bendAngleDeg)}°. Поправка ${fmt(b.springbackDeg,2)}°. Под нагрузкой угол между полками ${fmt(b.loadedAngle,2)}°, поворот ${fmt(b.loadBendDeg,2)}°. Для припуска выбран поворот ${fmt(b.allowanceDeg,2)}°. BA ${fmt(b.BA,3)} мм, BD ${fmt(b.BD,3)} мм.`:'Добавьте гиб для примера расчёта.';
 const tip=`<div class="tipBox"><strong>${safe($('docName').value)}</strong> · ${box()?'объёмная деталь':'профиль'} · S ${fmt(g.S)} мм · V${g.V}<p>${safe(context||$('quickHint').textContent)}</p>${res?.failure?'<p>'+safe(res.message)+'</p>':''}<div class="line">${btn('guideRoute','tool','Проверить гибку')}${btn('guideTools','dials','Оснастка')}${btn('guideCalc','grid','Расчёт')}</div></div>`;
 modal('Справка по детали',tip+`<div id="guide">
 <details open><summary>Как задать угол и длину</summary><p>Задайте наружные размеры до виртуального пересечения полок. Угол вводится между полками готовой детали, от 60° до 170°. Для 120° лист поворачивается на 60°. Пружинение увеличивает необходимый поворот. Угол под нагрузкой должен остаться больше угла матрицы.</p><p>${ex}</p></details>
 <details><summary>Конструкция, грани и связи</summary><p>В «Параметрах» меняйте всю группу. В «Гранях» выберите гиб и разорвите связь перед отдельной правкой. Знак «+» на свободной кромке добавляет полку. Для линейного профиля доступны шаблоны, добавление гибов, изменение направления и перенос в объёмную деталь. Ctrl+Z и Ctrl+Y отменяют и возвращают изменения.</p></details>
 <details><summary>Оснастка и опора</summary><p>Гусёк 85° работает в модели с матрицей 85°, прямой пуансон 26° с матрицей 60°. В острой матрице нет V50. Автоподбор ищет одну пару на весь маршрут. Явный выбор сохраняется при смене толщины. У короткой полки может не быть опоры на плечах матрицы.</p><p>${b?'Для Г'+(j+1)+' минимум по модели '+fmt(G.getMinFlange(g.V,g.S,a[j].angle,g.R,g.K),2)+' мм.':''}</p></details>
 <details><summary>Развёртка и чертёж</summary><p>«Развернуть» и «Свернуть» запускают движение. «Пауза» останавливает его. Наведите указатель на показатель внизу, чтобы увидеть расчёт. Щелчок закрепляет подсказку, Esc закрывает её. Процент можно задать вручную. «Развёртка» открывает векторный контур. Синий ↑ обозначает гиб вверх, оранжевый ↓ вниз. После угла указан номер операции. Настройки видимости рядом с камерой позволяют приглушить станок. Колесо меняет масштаб, перетаскивание смещает лист. Двойной щелчок возвращает к модели. Видимость слоёв не влияет на DXF.</p></details>
 <details><summary>Отказ и ограничения проверки</summary><p>В «Гибке» выберите «Показать причину». Красным выделяется участок, из-за которого попытка остановлена. Круг отмечает проверенную точку, если она известна. Пунктир у матрицы показывает требуемую опору. При отказе на подводе деталь может уже пересекать стол. Проверьте длину полки и разворот.</p><p>Проверяются дискретные положения модели. Если достигнут лимит поиска, возможны непроверенные маршруты. Отсутствие найденного порядка не доказывает невозможность изготовления. Контакт при отводе требует отдельной проверки. Симуляция использует углы готовой детали, без моделирования упругой деформации.</p></details>
 <details><summary>Формулы и метод расчёта</summary><p>Ri = 0,156 V · (8S / V)⁻⁰·² · (Rm / 400)⁰·¹⁵. При закреплённом V рост S снижает Ri из-за степени −0,2. K вычисляется далее по Ri / S. Проверьте тенденцию в «Сравнении».</p><p>Поворот β = 180° − угол между полками. Для совместимости с K-Bend α = β − поправка, для метода «Готовая деталь» α = β. В формулах α в радианах. BA = α · (Ri + K · S), OSSB = (Ri + S) · tan(α / 2), BD = 2 · OSSB − BA. Длина профиля равна сумме наружных длин за вычетом Σ BD.</p><p>Сейчас выбран метод «${g.method==='nominal'?'Готовая деталь':'Совместимость K-Bend'}». Изменить его можно в «Расчёте». Модель не откалибрована по замерам Delem. Журнал в «Выпуске» хранит результаты на устройстве.</p><p>${safe(KB.ui.results.explanation().replace(/(\d)\.(?=\d)/g,'$1,'))}</p></details>
 <details><summary>Клавиши и хранение</summary><p>F1 открывает справку. P показывает оснастку, F разворачивает деталь у пуансона, D или пробел меняет направление выбранного гиба. Ctrl+S сохраняет деталь в библиотеке этого браузера. Каждая версия Studio использует отдельное хранилище.</p></details></div>`);
 for(const [id,fn] of Object.entries({guideRoute:()=>mode('check'),guideTools:()=>catalog('die'),guideCalc:()=>click('calc')}))$(id).onclick=()=>{if(id==='guideRoute')$('modal').close();fn()}
}

let muted=false;
const materials=new WeakMap();
function toneTools(){
 if(diagnostic)return;
 const {dieMesh,punchMesh,segmentedPunchGroup}=live();
 for(const model of [dieMesh,punchMesh,segmentedPunchGroup]){
 if(!model?.parent)continue;
 model.traverse(o=>{
 const m=o.material;if(!m||m.isMaterial!==true)return;
 if(muted&&!materials.has(m)){
 materials.set(m,{opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite});
 m.transparent=true;m.opacity=.22;m.depthWrite=false;m.needsUpdate=true
 }else if(!muted&&materials.has(m)){
 Object.assign(m,materials.get(m));materials.delete(m);m.needsUpdate=true
 }
 })
 }
}
function checks(){
 for(const [id,v] of [['measure',dimensionsOn],['viewLabelsBtn',!!S.showLabels],['viewPunchBtn',!!S.punchEnabled],['mute',muted]]){
 $(id).setAttribute('aria-checked',String(v));$(id).classList.toggle('on',v)
 }
}
function bindVisibility(){
 $('actions').insertAdjacentHTML('beforeend',btn('mute','layers','Приглушить станок'));
 for(const [k,l,icon] of [['measure','Размеры','ruler'],['viewLabelsBtn','Метки','pin'],['viewPunchBtn','Инструмент · P','tool'],['mute','Приглушить станок','layers']]){
 $(k).innerHTML=I(icon)+l;$(k).setAttribute('role','menuitemcheckbox')
 }
 $('actions').hidden=true;$('actions').setAttribute('role','menu');
 $('cam').insertAdjacentHTML('beforeend',btn('visibility','eye','','Видимость'));
 $('visibility').setAttribute('aria-haspopup','menu');
 const toggle=v=>{$('actions').hidden=!v;$('visibility').classList.toggle('on',v);$('visibility').setAttribute('aria-expanded',String(v));checks()};
 $('visibility').onclick=()=>toggle($('actions').hidden);
 $('actions').addEventListener('click',()=>queueMicrotask(checks));
 document.addEventListener('pointerdown',e=>{if(!$('actions').hidden&&!e.target.closest('#actions,#visibility'))toggle(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
 $('mute').onclick=()=>{muted=!muted;toneTools();const {renderer,scene,camera}=live();renderer.render(scene,camera)};
 checks()
}

function ask(message){
 const confirmBox=$('question');
 $('questionText').textContent=message;
 confirmBox.returnValue='';confirmBox.showModal();
 return new Promise(resolve=>confirmBox.onclose=()=>resolve(confirmBox.returnValue==='yes'))
}
function beforeRedraw(){if(run)stopMotion();leaveFailure(false)}
function previewDoc(p){
 let points=[];
 if(p.mode==='box'&&p.sheetTree){
 const a=T.listBends(p.sheetTree),g=G.calculate({method:p.method,manualDie:p.manualDie,materialKey:p.material,thickness:p.thickness,bends:a,bendAngles:G.getBendAngles(a)});
 points=KB.model.flatPattern.computeFlatPattern(p.sheetTree,g).outlineSegments.map(l=>[l.x1,-l.y1]);points.push(points[0])
 }else{
 let x=0,y=0,t=0;points.push([0,0]);p.segments.forEach((s,i)=>{x+=s.length*Math.cos(t);y-=s.length*Math.sin(t);points.push([x,y]);if(p.bends[i])t+=(180-p.bends[i].angle)*p.bends[i].direction*Math.PI/180})
 }
 const xs=points.map(v=>v[0]),ys=points.map(v=>v[1]),x=Math.min(...xs),y=Math.min(...ys);
 return `<svg width="66" height="46" viewBox="${x-6} ${y-6} ${Math.max(...xs)-x+12} ${Math.max(...ys)-y+12}"><polyline points="${points.join(' ')}" fill="${p.mode==='box'?'#dbe6ff':'none'}" stroke="#2856d5" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`
}
function libraryUI(){
 const P=KB.ui.profiles;
 saved.prepend(Object.assign(document.createElement('input'),{id:'searchDoc',type:'search',placeholder:'Поиск по названию'}));
 $('profilesList').insertAdjacentHTML('afterend','<div class="line">'+btn('copyDoc','layers','Дублировать')+btn('renameDoc','edit','Переименовать')+'</div>');
 for(const [id,label] of [['loadBtn','Открыть'],['deleteBtn','Удалить'],['saveBtn','Сохранить']])$(id).append(label);
 $('searchDoc').oninput=()=>all('.profile-item').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes($('searchDoc').value.toLowerCase()));
 $('library').onclick=()=>{$('searchDoc').value='';P.refreshList();$('profileName').value=$('docName').value;modal('Библиотека деталей',saved)};
 for(const id of ['copyDoc','renameDoc'])$(id).onclick=()=>{
 const profiles=P.getProfiles(),idx=q('.profile-item.selected')?.dataset.profileIdx;
 if(idx==null)return toast('Выберите деталь в библиотеке');
 const src=profiles[idx],copy=id==='copyDoc';
 let name=$('profileName').value.trim();
 if(copy&&name===src.name){name+=' · копия';let n=1;while(profiles.some(x=>x.name===name))name=src.name+' · копия '+(++n)}
 if(!name||profiles.some(x=>x.name===name))return toast('Введите новое свободное имя в поле под списком');
 if(copy)profiles.push({...src,name,savedAt:new Date().toISOString()});else{if($('docName').value===src.name)$('docName').value=name;src.name=name}
 if(P.saveProfiles(profiles)){P.refreshList();$('profileName').value=name;$('searchDoc').value='';toast(copy?'Копия сохранена':'Имя изменено')}
 }
 $('renameDoc').title='Выберите деталь, введите новое имя под списком и нажмите сюда'
}
function corners(){
 const list=$('relief');if(!list||$('cornerGrid'))return;
 const shapes=['M4 23V10H17V1','M4 23V10H12V15H19V5H17V1','M4 23V10H12A5 5 0 1 0 17 5V1','M4 23V16L17 4V1'];
 list.insertAdjacentHTML('afterend','<div id="cornerGrid">'+[...list.options].map((o,i)=>`<button data-corner="${o.value}" class="${list.value===o.value?'on':''}"><svg width="24" height="24" viewBox="0 0 24 24"><path d="${shapes[i]}" fill="none" stroke="currentColor" stroke-width="2"/></svg>${o.text.replace('Прямоугольная разгрузка','Прямоугольная')}</button>`).join('')+'</div>');
 $('cornerGrid').onclick=e=>{const el=e.target.closest('button');if(el){list.value=el.dataset.corner;fire(list,'change')}}
}
function syncViews(){
 $('flatViewBtn').classList.toggle('on',view==='plan');
 $('bentViewBtn').classList.toggle('active',view==='3d');
 if(last)hint();if($('mute'))checks()
}
function setupNext(){
 shell.insertAdjacentHTML('beforeend','<dialog id="question"><form method="dialog"><h2 id="questionText"></h2><div class="line"><button value="cancel" autofocus>Отмена</button><button value="yes" id="allow">Продолжить</button></div></form></dialog>');
 $('panel').insertAdjacentHTML('afterbegin','<section id="pair"><button id="openDie"></button><button id="openPunch"></button></section>');
 $('panel').insertAdjacentHTML('beforeend','<button id="quickHint"></button>');
 $('issues').insertAdjacentHTML('beforebegin','<div id="failure"></div>');
 $('viewport').insertAdjacentHTML('beforeend','<section id="stopView"></section>');
 $('openDie').onclick=()=>catalog('die');$('openPunch').onclick=()=>catalog('punch');
 $('viewHelp').innerHTML=I('help');$('viewHelp').title='Справка по детали · F1';$('viewHelp').onclick=openGuide;
 window.addEventListener('keydown',e=>{if(e.key==='F1'){e.preventDefault();if(!$('question').open&&!draft&&!q('#techCardOverlay.show'))openGuide()}if(e.key==='Escape'&&diagnostic&&!$('modal').open)leaveFailure()});
 for(const k of ['viewLabelsBtn','viewPunchBtn'])move(k,'actions');
 for(const k of ['farther','closer','fit'])move(k,'cam');
 move('viewPunchFlipBtn','scene');bindVisibility();
 $('cam').setAttribute('aria-label','Ракурс и масштаб');$('actions').setAttribute('aria-label','Видимость и разворот детали');
 $('fit').append('Вписать');
 $('closer').onclick=()=>view==='plan'?zoomPaper(1.2):KB.three.zoom(.85);
 $('farther').onclick=()=>view==='plan'?zoomPaper(1/1.2):KB.three.zoom(1.18);
 $('flatViewBtn').onclick=()=>{if(C.currentStepIdx>=0||C.isPlaying)C.showFinishedPart(false);showView('plan',false);drawPlan()};
 $('bentViewBtn').onclick=()=>{if(C.currentStepIdx<0&&S.foldFactor===0)positionFold(1);showView('3d',false)};
 $('player').addEventListener('click',()=>{leaveFailure();if(view!=='3d')showView('3d',false)},true);
 $('simScrubber').addEventListener('pointerdown',()=>{leaveFailure();if(view!=='3d')showView('3d',false)},true);
 $('viewPunchBtn').addEventListener('click',()=>{if(view==='plan'||view==='cut')showView('3d');if(S.foldFactor<1)positionFold(1)},true);
 bindPaper();bindMotion();libraryUI();bindFieldHints();
}

let metricAnchor,metricPinned=false,metricTip;
function metricDetails(id){
 const {g,d,fp,L,peak,width}=last,{R,S:t,V,K}=g;
 const mat=KB.core.constants.materialData[g.matKey],rm=mat.Rm;
 const total=g.bends.reduce((n,b)=>n+b.BD,0);
 switch(id){
 case 'resLength':{
 const b=fp?.bbox;
 return b?['Габариты заготовки','Размер по крайним точкам контура с учётом гибов.',
 'X: '+fmt(b.maxX,3)+' − ('+fmt(b.minX,3)+') = '+fmt(b.width)+' мм',
 'Y: '+fmt(b.maxY,3)+' − ('+fmt(b.minY,3)+') = '+fmt(b.height)+' мм']:
 ['Длина заготовки','Из суммы наружных размеров вычитаем поправки на гибы.',
 fmt(d.segments.reduce((n,s)=>n+s.length,0),3)+' − '+fmt(total,3)+' = '+fmt(L,2)+' мм']
 }
 case 'partMassChip':{
 const area=fp?.areaMm2>0?fp.areaMm2:L*width,rho=mat.density||7.85;
 return ['Масса и площадь','Площадь металла × толщина × плотность ('+fmt(rho,3)+' г/см³).',
 (fp?.areaMm2>0?'По контуру':fmt(L,2)+' × '+fmt(width,2))+' = '+fmt(area,2)+' мм²',
 fmt(area,2)+' × '+fmt(t,2)+' × '+fmt(rho,3)+' / 1 000 000 = '+fmt(area*t*rho/1e6,4)+' кг']
 }
 case 'resForce':return peak?['Усилие пресса'+(peak.index>=0?' · Г'+(peak.index+1):''),'Максимум за одну операцию. Прочность '+rm+' МПа, длина гиба '+fmt(peak.length,2)+' мм. Последний множитель учитывает угол.',
 '1,3 × '+rm+' × '+fmt(peak.length,2)+' × '+fmt(t,2)+'² / '+V+' × '+fmt(peak.factor,4)+' Н',
 'Делим на 9 806,65 Н/тс → '+$('resForce').textContent+'с']:['Усилие','Для расчёта нужна заготовка.'];
 case 'resRadius':return ['Внутренний радиус','Оценка для воздушной гибки. V = '+V+' мм, толщина '+fmt(t,2)+' мм, прочность '+rm+' МПа.',
 '0,156 × '+V+' × (8 × '+fmt(t,2)+' / '+V+')^(−0,2) × ('+rm+' / 400)^(0,15) ≈ '+fmt(R,3)+' мм'];
 case 'resK':return ['K-фактор','Доля толщины от внутренней поверхности до нейтрального слоя. K определяется по таблице с линейной интерполяцией.',
 'Ri / S = '+fmt(R,4)+' / '+fmt(t,2)+' ≈ '+fmt(R/t,4)+' → K ≈ '+fmt(K,4),
 'Смещение: '+fmt(K,4)+' × '+fmt(t,2)+' ≈ '+fmt(K*t,3)+' мм'];
 case 'resBD':{
 const groups=new Map();
 for(const b of g.bends)groups.set(b.BD,(groups.get(b.BD)||0)+1);
 return ['Сумма вычетов','На каждом гибе из двух наружных отступов вычитаем длину дуги нейтрального слоя.','BD = 2 × OSSB − BA',
 ...Array.from(groups,([bd,n])=>n+' × '+fmt(bd,4)+' мм'),'Σ BD = '+fmt(total,3)+' мм']
 }
 }
}
function refreshMetric(){
 if(!metricAnchor||!last?.g)return;
 const rect=metricAnchor.getBoundingClientRect();
 if(!rect.width){hideMetric();return}
 const [title,desc,...lines]=metricDetails(metricAnchor.lastElementChild.id);
 metricTip.innerHTML='<strong>'+safe(title)+'</strong><p>'+safe(desc)+'</p>'+lines.map(l=>'<div>'+safe(l)+'</div>').join('');
 metricTip.hidden=false;
 metricTip.style.left=Math.max(8,Math.min(innerWidth-metricTip.offsetWidth-8,rect.left+(rect.width-metricTip.offsetWidth)/2))+'px';
 metricTip.style.bottom=innerHeight-rect.top+9+'px';
}
function hideMetric(){
 metricAnchor?.removeAttribute('aria-describedby');
 metricAnchor?.setAttribute('aria-pressed','false');
 metricAnchor=null;metricPinned=false;metricTip.hidden=true
}
function bindMetrics(){
 metricTip=document.createElement('div');metricTip.id='metricTip';metricTip.role='tooltip';metricTip.hidden=true;shell.append(metricTip);
 for(const el of $('metrics').children){
 el.tabIndex=0;el.role='button';el.setAttribute('aria-pressed','false');
 const show=(pin=false)=>{
 if(metricPinned&&!pin)return;
 hideMetric();metricPinned=pin;metricAnchor=el;
 el.setAttribute('aria-pressed',String(pin));el.setAttribute('aria-describedby','metricTip');refreshMetric()
 };
 el.onpointerenter=e=>{if(e.pointerType==='mouse')show()};
 el.onfocus=()=>show();
 el.onblur=el.onpointerleave=()=>{if(!metricPinned&&metricAnchor===el)hideMetric()};
 el.onclick=()=>metricPinned&&metricAnchor===el?hideMetric():show(true);
 el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();el.click()}}
 }
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#metrics,#metricTip'))hideMetric()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&metricAnchor){hideMetric();e.stopPropagation()}},true);
 window.addEventListener('resize',refreshMetric)
}

let previousIndex=-1;
function sync(g,d,fp,L,messages,peak,width){
 last={g,d,fp,L,messages,peak,width};remember();dimKey='';
 if(prevMode!==S.mode){
 prevMode=S.mode;inspect=false;
 shell.dataset.phase=phase;
 if(phase==='design')showView(box()?'3d':'cut',false);
 }
 if(previousIndex!==S.selectedBendIdx){
 previousIndex=S.selectedBendIdx;
 if(box()&&S.selectedBendIdx>=0&&phase==='design')inspect=true;
 alignSection()
 }
 $('partMassChip').textContent=$('partMassChip').textContent.replace(/^⚖\s*/,'');
 all('[data-thickness]').forEach(el=>el.classList.toggle('active-preset',+el.dataset.thickness===g.S));
 for(const id of ['resLength','resForce','resRadius','resBD','resK','partMassChip'])$(id).textContent=$(id).textContent.replace(/(\d)\.(?=\d)/g,'$1,').replace(/\s*×\s*/g,' × ');
 refreshMetric();renderDesign();if(view==='cut'||view==='split')section();syncViews();foldLabel();corners();refresh();
}
function start(){
 S.method="legacy";setupNext();bindMetrics();bindHistory();S.sheetTree=T.createPresetTree('cassette');S.activePreset3D='cassette';
 S.manualDie=null;S.mode='box';S.selectedFaceId='root';linkDefaults();KB.app.setMode('box');
 $('design').classList.add('on');KB.three.fitView();baseline=snapshot();past.length=future.length=0;remember();
}
KB.workbench={toneTools,quickRender,ask,toast,previewDoc,animate,foldFrame,atFailure,beforeRedraw,start,sync,dimensions,markStep,queueRefresh,checkExport,saved:savedDoc,loaded,getLinks:()=>links,flip,fix,beginEdge};

})(window.KB);