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
