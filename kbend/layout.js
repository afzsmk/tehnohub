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
<div class="line">${btn('undo','undo','','Отменить · Ctrl+Z')}${btn('redo','redo','','Повторить · Ctrl+Y')}<i></i>${btn('save','save','Сохранить')}</div></header>
<div id="space"><aside id="panel">
<section id="constructor">
<div id="modes"></div>
<div class="boxOnly"><div class="template"><span>${I('layers')}</span><select id="samples" aria-label="Шаблон"><option value="cassette">Фасадная кассета</option><option value="box">Коробочка</option><option value="tray_inward">Лоток внутрь</option><option value="lid_tabs">Крышка с ушками</option><option value="" disabled>Своя деталь</option></select>${btn('resetShape','undo','','Восстановить шаблон')}</div>
<nav id="tabs">${btn('general','dials','Параметры')}${btn('faces','list','Грани')}<span id="count"></span>${btn('sheet','grid','','Таблица всех гибов')}</nav>
<div id="geometry"></div></div><div id="linear"></div></section>
<section id="process"><h2>Проверка гибки</h2><div id="issues"></div><div id="steps"></div><div id="statusWrap"></div></section>
<section id="output"><h2>Выпуск детали</h2><div id="passport"></div>${btn('export','download','Скачать DXF') }${btn('card','file','Техкарта и печать')}${btn('log','ruler','Журнал замеров')}<p>Прототип. Проверьте геометрию, инструмент и программу до передачи в производство.</p></section>
<section id="stock"><h3>Заготовка</h3><div id="matline"></div><div id="sliders"></div></section>
<section id="toolset"><h3>Оснастка</h3><div id="dies"></div><div id="punches"></div></section>
</aside>
<div id="scene"><div id="viewport"><div id="drawing"><svg id="dims"></svg></div><div id="sectionView"></div></div>
<div id="views" class="float"></div>
<div id="actions" class="float">${btn('measure','ruler','','Размеры')}${btn('fit','fit','','Вписать модель')}${btn('closer','more','','Приблизить')}${btn('farther','minus','','Отдалить')}</div>
<div id="context"></div>
<button id="toolShortcut"></button>
<div id="cam" class="float"></div><div id="fold" class="float"></div>
<div id="axis"></div><div id="player"></div>
<div id="popup" hidden></div></div></div>
<footer><button id="verdict"></button><div id="metrics"></div>${btn('calc','grid','Расчёт')}${btn('research','chart','Сравнение')}</footer>
<dialog id="modal"><div class="title"><h2 id="modalName"></h2>${btn('close','x','','Закрыть')}</div><div id="modalBody"></div></dialog>
<output hidden id="toast"></output>`;
const legacy=q('.app');legacy.style.display='none';
const move=(id,to)=>$(to).append($(id));
['modeBoxBtn','modeProfileBtn'].forEach((id,i)=>{$(id).textContent=i?'Профиль':'Объёмная деталь';move(id,'modes')});
['presets1DGroup','bendEditor'].forEach(id=>move(id,'linear'));
$('matline').innerHTML='<label>Материал</label><label>Толщина, мм</label>';
q('#matline label').append($('material'));$('material').style.display='';
q('#matline label:last-child').append($('thickness'));
['thicknessSlider','thicknessPresets','bendLengthGroup'].forEach(id=>move(id,'sliders'));
$('dies').innerHTML='<label>Матрица</label><button id="autoDie"></button>';
q('#dies label').append($('resDieSelect'));$('punches').innerHTML='<label>Пуансон</label>';
q('#punches label').append($('resPunchSelect'));
for(const [id,title] of [['resLength','Развёртка, мм'],['partMassChip','Масса / площадь'],['resForce','Усилие'],['resRadius','Ri, мм'],['resK','K-фактор'],['resBD','Σ BD, мм']]){
 const el=document.createElement('div');el.innerHTML='<small>'+title+'</small>';$('metrics').append(el);el.append($(id));
}
for(const [id,k,name] of [['bentViewBtn','cube','3D'],['flatViewBtn','flat','Развёртка'],['cut','section','Сечение'],['split','split','2D + 3D']]){
 if(!$(id))$('views').insertAdjacentHTML('beforeend',btn(id,k,name));else{$(id).innerHTML=I(k)+name;move(id,'views')}
}
$('cam').append(q('.view-controls'));move('foldSliderWrap','fold');move('drawingArea','drawing');move('simBar','player');move('simStatus','statusWrap');move('warningBox','statusWrap');
shell.append($('helpOverlay'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('helpOverlay').classList.contains('show'))click('closeHelpBtn')});
const saved=q('.save-load-section');
function modal(title,el){
 $('modalName').textContent=title;
 if(typeof el==='string')$('modalBody').innerHTML=el;else $('modalBody').replaceChildren(el);
 if(!$('modal').open)$('modal').showModal();
}
$('modal').onclose=()=>{legacy.append(saved);$('modalBody').replaceChildren();$('profileName').value=$('docName').value};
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
$('export').onclick=()=>click('btnExportDxf');$('card').onclick=()=>click('btnTechCard');
function loaded(p){
 links=p.links||{};inspect=false;$('docName').value=docNames[p.mode]=p.name;$('modal').close();phase='design';prevMode='';baseline=null;past.length=future.length=0;
 for(const id of ['design','check','release'])$(id).classList.toggle('on',id===phase);
 $('panel').scrollTop=0;
}
function savedDoc(){$('docName').value=$('profileName').value;toast('Деталь сохранена на этом устройстве')}
$('autoDie').onclick=()=>{S.manualDie=S.manualDie===null?last.g.V:null;KB.app.redraw()};
$('toolShortcut').onclick=()=>{$('toolset').scrollIntoView({block:'end'});$('resDieSelect').focus()};
$('closer').onclick=()=>KB.three.zoom(.85);$('farther').onclick=()=>KB.three.zoom(1.18);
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
for(const id of ['flatViewBtn','bentViewBtn'])$(id).onclick=()=>showView('3d',false);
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
