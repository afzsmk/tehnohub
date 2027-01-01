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
