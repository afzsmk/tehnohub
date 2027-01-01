function markStep(i){
 all('[data-step]').forEach(el=>el.classList.toggle('current',+el.dataset.step===i));
}
function queueRefresh(){cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh)}
function refresh(){
 if(!last)return;
 const {g,d,fp,messages}=last,a=bends(),res=S.simSolverResult,seq=res?.sequence||[],pending=S.simSolverPending;
 const caution=seq.some(st=>st.withdrawalCollision),warnings=groupWarnings(messages,a);
 const good=!pending&&res?.isFeasible&&!messages.length&&!caution;
 for(const id of ['simPlayBtn','simPrevBtn','simNextBtn','simResetBtn','simScrubber'])$(id).disabled=!!pending||!seq.length;
 const v=$('verdict');
 v.className=good?'good':'attention';v.innerHTML=I(good?'check':'warn')+(pending?'Расчёт…':warnings.length?'Замечания · '+warnings.length:caution?'Проверить отвод':res?.incomplete?'Поиск прерван':good?(seq.length?'Порядок найден':'Нет гибов'):'Проверить гибку')+I('right');
 v.title=messages[0]?.text||res?.message||'Проверка гибки';
 $('issues').innerHTML=warnings.map(({m,i,ids})=>{
 const field=m.fixes?.[0]?.field;
 const j=field?.startsWith('bendLen_')?a.findIndex(b=>b.bendId===field.slice(8)):a.findIndex(b=>b.label&&m.text.includes(b.label));
 return `<article class="${m.text.includes('❌')?'error':''}">${safe((ids.length>1?ids.map(n=>'Г'+(n+1)).join(', ')+' · '+m.text.replace(a[j].label,''):m.text).replace(/⚠️|❌/g,'').replace(/(\d)\.(?=\d)/g,'$1,'))}
 <div>${j>=0?'<button data-problem="'+j+'">Показать Г'+(j+1)+'</button>':''}${field?'<button data-fix="'+i+'">Изменить до '+Math.ceil(m.fixes[0].target)+' мм</button>':''}${m.text.includes('V')||m.text.includes('Ri/S')?'<button data-auto>Автоподбор V</button>':''}</div></article>`
 }).join('')+(!pending&&!res?.isFeasible&&!res?.failure?`<article class="error">${safe(res?.message||'Порядок не найден')}${problemLink(res?.message||'')}</article>`:'')+
 '<p>Расчёт предварительный. Сверьте инструмент и коллизии на станке.</p>';
 $('steps').innerHTML=seq.length&&!pending?'<h3>'+(res.isFeasible?'Последовательность':'Пройденные шаги')+' · '+seq.length+'</h3>'+seq.map((st,i)=>{
 const j=byBend(st),b=a[j];if(!b)return '';
 return `<button data-step="${i}"><em>${String(i+1).padStart(2,'0')}</em><span>Г${j+1} · ${safe(b.label||'Профиль')} ${b.angle}°<small>${st.punchType==='acute'?'Прямой':'Гусёк'} ${safe(st.punchPlan?.label||'')} ${st.turnBeforeStep?'· разворот':''}${st.withdrawalCollision?' · контакт при отводе':''}</small></span>${I(b.direction>0?'up':'dn')}</button>`
 }).join(''):'';
 if(caution)$('issues').insertAdjacentHTML('afterbegin','<article>Контакт при отводе · '+seq.filter(st=>st.withdrawalCollision).map(st=>'Г'+(byBend(st)+1)).join(', ')+'. Проверьте движение пуансона.</article>');
 markStep(C.currentStepIdx);
 $('passport').innerHTML=`<h3>${safe($('docName').value)}</h3><div class="blank">${$('resLength').textContent} мм</div><p>${$('material').selectedOptions[0].textContent} · ${g.S} мм · ${a.length} гиб.<br>${$('partMassChip').textContent}</p><button id="review">${v.innerHTML}</button>`;
 updateDiagnostics();updateTools();drawPlan();hint();
 $('review').onclick=()=>mode('check');
}
function problemLink(s){const m=s.match(/(?:Гиб\s*|Г)(\d+)/i);return m?'<button data-problem="'+(+m[1]-1)+'">Показать гиб '+m[1]+'</button>':''}
$('issues').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-auto')){S.manualDie=null;redraw();return}
 if(b.dataset.problem!==undefined){
 const j=+b.dataset.problem;mode('design');if(box())focusFace(j);else choose(j);showView('split');return;
 }
 if(b.dataset.fix!==undefined){
 const f=last.messages[+b.dataset.fix].fixes[0];
 if(f.field.startsWith('seg_'))applyValue('seg.'+f.field.slice(4),Math.ceil(f.target));
 else fix(f.field.slice(8),Math.ceil(f.target))
 }
};
$('steps').onclick=e=>{
 const op=e.target.closest('[data-step]');if(!op)return;
 leaveFailure();if(view!=='3d')showView('3d');
 C.pause();C.currentStepIdx=+op.dataset.step;C.progress=.62;C.renderStep();C.updateUI();fitCurrent();
};
function table(head,rows){return '<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'}
$('calc').onclick=()=>{
 const {g}=last,a=bends(),seq=S.simSolverResult?.sequence||[];
 modal('Расчёт гибов','<div id="methodBar"><b>Угол для BA и BD</b><button id="legacy">Совместимость K-Bend</button><button id="nominal">Готовая деталь</button></div><p>Готовый угол и угол под нагрузкой измеряются между полками. Для BA указан поворот. Смена метода изменяет контур и DXF.</p>'+table(['Гиб','Готовый','Под нагрузкой','Поворот под нагрузкой','Поворот BA','BA, мм','BD, мм','OSSB, мм','Пружинение','Пуансон / секции, мм'],g.bends.map((x,i)=>{
 const st=seq.find(el=>byBend(el)===i);
 return `<tr data-row="${i}"><td>Г${i+1} · ${safe(a[i].label||'Профиль')}</td><td>${fmt(x.finishedAngle)}°</td><td>${fmt(x.loadedAngle,2)}°</td><td>${fmt(x.loadBendDeg,2)}°</td><td>${fmt(x.allowanceDeg,2)}°</td><td>${fmt(x.BA,3)}</td><td>${fmt(x.BD,3)}</td><td>${fmt(x.OSSB,3)}</td><td>${fmt(x.springbackDeg,2)}°</td><td>${safe(st?.punchPlan?.label || (st?(st.punchType==='acute'?'Прямой':'Гусёк'):'—'))}</td></tr>`
 }).join(''))+'<p>BA — припуск, BD — вычет, OSSB — наружное отступление. Щёлкните строку для перехода к гибу.</p>'+btn('detailsHelp','help','Формулы и справка'));
 for(const k of ['legacy','nominal']){$(k).classList.toggle('on',g.method===k);$(k).onclick=()=>{S.method=k;KB.app.redraw();click('calc')}}
 $('detailsHelp').onclick=openGuide;
 all('[data-row]').forEach(el=>el.onclick=()=>{$('modal').close();mode('design');box()?focusFace(+el.dataset.row):choose(+el.dataset.row)});
};
$('log').onclick=()=>{modal('Замеры после разгрузки','<div id="logControls"></div><div id="logEntries"></div>');logPanel()};
function compare(){
 const {g,d}=last,V=+$('compareV').value,a=bends(),mat=KB.core.constants.materialData[g.matKey],idx=+$('compareBend').value;
 const values=[...new Set([.5,1,1.5,2,2.5,3,4,5,6,7,g.S])].sort((a,b)=>a-b).map(S=>{
 const z=G.calculate({method:g.method,materialKey:g.matKey,thickness:S,manualDie:V,bends:a,bendAngles:G.getBendAngles(a)});
 const fp=box()?KB.model.flatPattern.computeFlatPattern(d.tree,z):null;
 const width=fp?fp.bbox.width:G.computeFlatLength(z,d);
 const F=Math.max(0,...a.map(b=>1.3*mat.Rm*(box()?Math.max(10,b.edgeLength):+$('bendLength').value)*S*S*G.getAngleForceFactor(b.angle)/V/9806.65));
 return {S,R:z.R,K:z.K,BA:z.bends[idx]?.BA||0,BD:z.bends[idx]?.BD||0,W:width,H:fp?.bbox.height,F};
 });
 const graph=(key,label)=>{
 const vals=values.map(v=>v[key]),min=Math.min(...vals),max=Math.max(...vals);
 const pts=values.map(v=>[36+(v.S-.5)*318/6.5,100-(v[key]-min)*76/(max-min||1)]);
 return `<div><strong>${label}</strong><svg viewBox="0 0 385 132"><path d="M36 15V104H358" stroke="#c5cfe3" fill="none"/><polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#2455ea" stroke-width="2.5"/>${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${values[i].S===g.S?5:3}" fill="${values[i].S===g.S?'#f68a37':'#2455ea'}"><title>S ${values[i].S} · ${fmt(vals[i],3)}</title></circle>`).join('')}<text x="0" y="12">${fmt(max,3)}</text><text x="0" y="100">${fmt(min,3)}</text><text x="34" y="123">0,5</text><text x="323" y="123">7 мм</text></svg></div>`
 };
 $('charts').innerHTML=graph('R','Внутренний радиус, мм')+graph('W',box()?'Ширина развёртки, мм':'Развёртка, мм');
 $('compareRows').innerHTML=table(['S, мм','Ri, мм','K','BA, мм','BD, мм','Развёртка, мм','Усилие, т'],values.map(v=>`<tr class="${v.S===g.S?'today':''}"><td>${fmt(v.S)}</td><td>${fmt(v.R,3)}</td><td>${fmt(v.K,3)}</td><td>${fmt(v.BA,3)}</td><td>${fmt(v.BD,3)}</td><td>${fmt(v.W,2)}${box()?' × '+fmt(v.H,2):''}</td><td>${fmt(v.F,2)}</td></tr>`).join(''));
}
$('research').onclick=()=>{
 modal('Сравнение толщин',`<div class="line"><strong>${$('material').selectedOptions[0].textContent}</strong><label>Матрица<select id="compareV">${KB.core.constants.availableDies.map(v=>'<option value="'+v+'">V'+v+'</option>').join('')}</select></label><label>Гиб для BA и BD<select id="compareBend">${bends().map((b,j)=>'<option value="'+j+'">Г'+(j+1)+' · '+safe(b.label||'Профиль')+'</option>').join('')}</select></label>${btn('toLog','ruler','Замеры')}</div><div id="charts"></div><div id="compareRows"></div>
 <p>Постоянная матрица и наружные размеры. Выделена текущая толщина. Результаты для исследования, без проверки применимости оснастки. Изменения здесь не влияют на деталь.</p>
 <details><summary>Как получены значения</summary>Модель рабочего K-Bend вычисляет Ri = 0,156 V · (8S / V)⁻⁰·² · (Rm / 400)⁰·¹⁵. При постоянном V показатель −0,2 приводит к снижению расчётного радиуса с ростом толщины. K интерполируется по Ri / S. BA = α · (Ri + K · S), BD = 2 · OSSB − BA. Поворот α дан в радианах. Модель не откалибрована по замерам Delem.</details>`);
 $('compareV').value=last.g.V;$('compareBend').value=Math.max(0,S.selectedBendIdx);$('compareV').onchange=$('compareBend').onchange=compare;
 $('toLog').onclick=()=>click('log');compare();
};
