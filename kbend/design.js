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
