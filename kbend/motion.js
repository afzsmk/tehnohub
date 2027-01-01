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
 q('.fold-slider-lbl').outerHTML=btn('foldToggle','dn','Развернуть');
 $('foldProgressSlider').addEventListener('pointerdown',stopMotion);
 $('foldToggle').onclick=()=>run?stopMotion():animate(foldTarget());
 $('foldProgressSlider').oninput=e=>{stopMotion();prepareFold();const t=+e.target.value/100;goal=t<S.foldFactor?0:1;positionFold(t)};
 foldLabel()
}
