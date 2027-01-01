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
