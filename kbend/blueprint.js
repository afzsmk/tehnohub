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
