const punchName=k=>k==='acute'?'Прямой 26°':k==='gooseneck'?'Гусёк 85°':'Автоподбор';
function profileIcon(kind,v,acute=false){
 const ps=kind==='die'?KB.solver.tools.getDiePolygon(v,acute):KB.solver.tools.getPunchPolygon(v);
 const xs=ps.map(p=>p.x),ys=ps.map(p=>-p.y),x=Math.min(...xs),y=Math.min(...ys);
 return `<svg class="toolShape" viewBox="${x-4} ${y-4} ${Math.max(...xs)-x+8} ${Math.max(...ys)-y+8}"><polygon points="${ps.map(p=>p.x+','+-p.y).join(' ')}"/></svg>`
}
function pairFor(g,p){
 const a=bends(),ok=k=>!G.angleProblem(g,a,k==='acute'?60:85);
 if(p&&p!=='auto')return p;
 if(g.V===last.g.V&&!S.simSolverPending&&S.simSolverResult?.isFeasible&&S.simSolverResult.sequence.length&&S.manualPunch==='auto')return S.simSolverResult.sequence[0].punchType;
 return ok('gooseneck')?'gooseneck':'acute'
}
function updateTools(){
 if(!$('openDie'))return;
 const v=last.g.V,k=pairFor(last.g,S.manualPunch),auto=S.manualPunch==='auto';
 $('openDie').innerHTML=profileIcon('die',v,k==='acute')+'<span><small>Матрица · '+(S.manualDie==null?'авто':'фикс.')+'</small>V'+v+' / '+(k==='acute'?60:85)+'°</span>'+I('down');
 $('openPunch').innerHTML=profileIcon('punch',k)+'<span><small>Пуансон · '+(auto?'авто':'фикс.')+'</small>'+punchName(k)+'</span>'+I('down');
}
function trial(v,p){
 const a=bends(),{g,d}=last;
 const z=G.calculate({method:S.method,materialKey:g.matKey,thickness:g.S,manualDie:v,bends:a,bendAngles:G.getBendAngles(a)});
 const k=pairFor(z,p),acute=k==='acute',error=G.angleProblem(z,a,acute?60:85);
 const fp=box()?KB.model.flatPattern.computeFlatPattern(d.tree,z):null;
 const w=fp?fp.bbox.width:G.computeFlatLength(z,d);
 const F=Math.max(0,...a.map(b=>1.3*KB.core.constants.materialData[g.matKey].Rm*(box()?Math.max(10,b.edgeLength):+$('bendLength').value)*g.S**2*G.getAngleForceFactor(b.angle)/z.V/9806.65));
 const min=Math.max(0,...a.map(b=>G.getMinFlange(z.V,z.S,b.angle,z.R,z.K)));
 const short=a.findIndex((b,j)=>(box()?b.flangeLength:Math.min(d.segments[j].length,d.segments[j+1].length))<G.getMinFlange(z.V,z.S,b.angle,z.R,z.K));
 const material=KB.core.constants.materialData[g.matKey];
 const perMeter=Math.max(0,...a.map(b=>1.3*material.Rm*g.S**2*G.getAngleForceFactor(b.angle)/z.V));
 const rating=F>175?'Выше усилия пресса':perMeter>600?'Превышен лимит пуансона':z.R/z.S<material.minRiS?'Малый Ri / S':'';
 return {z,k,acute,error,w,h:fp?.bbox.height,F,min,reason:error||rating||(short>=0?'Г'+(short+1)+' · короткая полка':fp?.overlaps.length?'Наложение контура':'')}
}
function catalog(tab){
 const initial=trial(S.manualDie,S.manualPunch);
 let v=S.manualDie??null,p=S.manualPunch||'auto';
 modal('Оснастка','<nav id="catTabs"><button id="catDie">Матрица</button><button id="catPunch">Пуансон</button></nav><div id="options"></div><div id="forecast"></div><div class="line">'+btn('setTools','check','Применить')+btn('allAuto','dials','Автоподбор пары')+'</div>');
 function render(){
 const die=tab==='die';
 $('catDie').classList.toggle('on',die);$('catPunch').classList.toggle('on',!die);
 const values=die?[null,...new Set([...$('resDieSelect').options].map(o=>+o.value).filter(x=>x>0))]:['auto','gooseneck','acute'];
 $('options').innerHTML=values.map((value,i)=>{
 const r=trial(die?value:v,die?p:value),name=die?(value?'V'+value:'Авто · V'+r.z.V):punchName(value);
 return `<button data-choice="${i}" class="${(die?v:p)===value?'on':''}">${profileIcon(tab,die?r.z.V:r.k,r.acute)}<span>${name}<small>${die?'Ri '+fmt(r.z.R,2)+' мм':(r.acute?'Матрица 60°':'Матрица 85°')}</small></span>${r.reason?'<small class="bad">'+safe(r.reason)+'</small>':''}</button>`
 }).join('');
 const a=trial(v,p),delta=(n,m)=>fmt(n,2)+' <small>'+(Math.abs(n-m)<.005?'без изм.':(n>m?'+':'')+fmt(n-m,2))+'</small>';
 $('forecast').innerHTML=`<h3>V${a.z.V} / ${a.acute?60:85}° · ${punchName(a.k)}</h3><div class="foregrid">${[['Ri, мм',a.z.R,initial.z.R],['Мин. полка¹, мм',a.min,initial.min],['Усилие, т',a.F,initial.F],[box()?'Ширина, мм':'Длина, мм',a.w,initial.w],...(box()?[['Высота, мм',a.h,initial.h]]:[])].map(([l,x,y])=>'<div><small>'+l+'</small>'+delta(x,y)+'</div>').join('')}</div>
 <p class="${a.reason?'bad':''}">${safe(a.reason||'Предварительная проверка угла и полок пройдена.')} Пересчёт порядка и коллизий после применения.</p><small>¹ Наибольший минимум среди гибов. Профили из модели станка. Радиус носика по паспорту не задан. Авто выбирает ручей с допустимым Ri / S, близкий к 8S для стали и алюминия или 10S для нержавеющей стали. Если подходящего нет, предлагается самый широкий.</small>`;
 $('options').onclick=e=>{const el=e.target.closest('[data-choice]');if(!el)return;const value=values[+el.dataset.choice];if(die)v=value;else p=value;render()}
 }
 $('catDie').onclick=()=>{tab='die';render()};$('catPunch').onclick=()=>{tab='punch';render()};
 $('allAuto').onclick=()=>{v=null;p='auto';render()};
 $('setTools').onclick=()=>{leaveFailure();S.manualDie=v;S.manualPunch=p;$('modal').close();KB.app.redraw()};
 render()
}
