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
