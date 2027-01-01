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
