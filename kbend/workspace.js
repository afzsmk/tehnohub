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
 q('#studio header .line').prepend($('viewHelp'));$('viewHelp').innerHTML=I('help');$('viewHelp').title='Справка по детали · F1';$('viewHelp').onclick=openGuide;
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
