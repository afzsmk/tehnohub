let metricAnchor,metricPinned=false,metricTip;
function metricDetails(id){
 const {g,d,fp,L,peak,width}=last,{R,S:t,V,K}=g;
 const mat=KB.core.constants.materialData[g.matKey],rm=mat.Rm;
 const total=g.bends.reduce((n,b)=>n+b.BD,0);
 switch(id){
 case 'resLength':{
 const b=fp?.bbox;
 return b?['Габариты заготовки','Размер по крайним точкам контура с учётом гибов.',
 'X: '+fmt(b.maxX,3)+' − ('+fmt(b.minX,3)+') = '+fmt(b.width)+' мм',
 'Y: '+fmt(b.maxY,3)+' − ('+fmt(b.minY,3)+') = '+fmt(b.height)+' мм']:
 ['Длина заготовки','Из суммы наружных размеров вычитаем поправки на гибы.',
 fmt(d.segments.reduce((n,s)=>n+s.length,0),3)+' − '+fmt(total,3)+' = '+fmt(L,2)+' мм']
 }
 case 'partMassChip':{
 const area=fp?.areaMm2>0?fp.areaMm2:L*width,rho=mat.density||7.85;
 return ['Масса и площадь','Площадь металла × толщина × плотность ('+fmt(rho,3)+' г/см³).',
 (fp?.areaMm2>0?'По контуру':fmt(L,2)+' × '+fmt(width,2))+' = '+fmt(area,2)+' мм²',
 fmt(area,2)+' × '+fmt(t,2)+' × '+fmt(rho,3)+' / 1 000 000 = '+fmt(area*t*rho/1e6,4)+' кг']
 }
 case 'resForce':return peak?['Усилие пресса'+(peak.index>=0?' · Г'+(peak.index+1):''),'Максимум за одну операцию. Прочность '+rm+' МПа, длина гиба '+fmt(peak.length,2)+' мм. Последний множитель учитывает угол.',
 '1,3 × '+rm+' × '+fmt(peak.length,2)+' × '+fmt(t,2)+'² / '+V+' × '+fmt(peak.factor,4)+' Н',
 'Делим на 9 806,65 Н/тс → '+$('resForce').textContent+'с']:['Усилие','Для расчёта нужна заготовка.'];
 case 'resRadius':return ['Внутренний радиус','Оценка для воздушной гибки. V = '+V+' мм, толщина '+fmt(t,2)+' мм, прочность '+rm+' МПа.',
 '0,156 × '+V+' × (8 × '+fmt(t,2)+' / '+V+')^(−0,2) × ('+rm+' / 400)^(0,15) ≈ '+fmt(R,3)+' мм'];
 case 'resK':return ['K-фактор','Доля толщины от внутренней поверхности до нейтрального слоя. K определяется по таблице с линейной интерполяцией.',
 'Ri / S = '+fmt(R,4)+' / '+fmt(t,2)+' ≈ '+fmt(R/t,4)+' → K ≈ '+fmt(K,4),
 'Смещение: '+fmt(K,4)+' × '+fmt(t,2)+' ≈ '+fmt(K*t,3)+' мм'];
 case 'resBD':{
 const groups=new Map();
 for(const b of g.bends)groups.set(b.BD,(groups.get(b.BD)||0)+1);
 return ['Сумма вычетов','На каждом гибе из двух наружных отступов вычитаем длину дуги нейтрального слоя.','BD = 2 × OSSB − BA',
 ...Array.from(groups,([bd,n])=>n+' × '+fmt(bd,4)+' мм'),'Σ BD = '+fmt(total,3)+' мм']
 }
 }
}
function refreshMetric(){
 if(!metricAnchor||!last?.g)return;
 const rect=metricAnchor.getBoundingClientRect();
 if(!rect.width){hideMetric();return}
 const [title,desc,...lines]=metricDetails(metricAnchor.lastElementChild.id);
 metricTip.innerHTML='<strong>'+safe(title)+'</strong><p>'+safe(desc)+'</p>'+lines.map(l=>'<div>'+safe(l)+'</div>').join('');
 metricTip.hidden=false;
 metricTip.style.left=Math.max(8,Math.min(innerWidth-metricTip.offsetWidth-8,rect.left+(rect.width-metricTip.offsetWidth)/2))+'px';
 metricTip.style.bottom=innerHeight-rect.top+9+'px';
}
function hideMetric(){
 metricAnchor?.removeAttribute('aria-describedby');
 metricAnchor?.setAttribute('aria-pressed','false');
 metricAnchor=null;metricPinned=false;metricTip.hidden=true
}
function bindMetrics(){
 metricTip=document.createElement('div');metricTip.id='metricTip';metricTip.role='tooltip';metricTip.hidden=true;shell.append(metricTip);
 for(const el of $('metrics').children){
 el.tabIndex=0;el.role='button';el.setAttribute('aria-pressed','false');
 const show=(pin=false)=>{
 if(metricPinned&&!pin)return;
 hideMetric();metricPinned=pin;metricAnchor=el;
 el.setAttribute('aria-pressed',String(pin));el.setAttribute('aria-describedby','metricTip');refreshMetric()
 };
 el.onpointerenter=e=>{if(e.pointerType==='mouse')show()};
 el.onfocus=()=>show();
 el.onblur=el.onpointerleave=()=>{if(!metricPinned&&metricAnchor===el)hideMetric()};
 el.onclick=()=>metricPinned&&metricAnchor===el?hideMetric():show(true);
 el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();el.click()}}
 }
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#metrics,#metricTip'))hideMetric()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&metricAnchor){hideMetric();e.stopPropagation()}},true);
 window.addEventListener('resize',refreshMetric)
}
