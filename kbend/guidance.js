function groupWarnings(messages,a){
 const result=[],keys=new Map();
 messages.forEach((m,i)=>{
 const field=m.fixes?.[0]?.field;
 const idx=field?.startsWith('bendLen_')?a.findIndex(b=>b.bendId===field.slice(8)):-1;
 const b=a[idx];
 if(!b||!box()||!linked(b)){result.push({m,i,ids:[]});return}
 const key=b.depth+'|'+m.text.replace(b.label,'')+'|'+m.fixes[0].target;
 if(!keys.has(key)){const group={m,i,ids:[]};keys.set(key,group);result.push(group)}
 keys.get(key).ids.push(idx)
 });
 return result
}
function bindFieldHints(){
 const el=document.createElement('div');el.id='fieldTip';el.hidden=true;el.role='status';shell.append(el);
 const hide=()=>el.hidden=true;
 $('panel').addEventListener('focusin',e=>{
 const field=e.target;if(field.type!=='number')return;
 const [key,id]=(field.dataset.key||'').split('.'),b=box()&&bends()[+id];
 const pos=field.getBoundingClientRect();
 const members=b&&linked(b)&&['flangeLength','angle'].includes(key)?group(b.depth):[];
 const text=members.length>1?'Связаны '+members.map(m=>'Г'+(m.bendIndex+1)).join(', ')+'. ':'';
 const detail=key==='angle'||field.id.startsWith('angle')?'Между полками после разгрузки. 60–170°.':field.id==='thickness'?(S.manualDie==null?'Автоматический выбор V.':'Останется V'+last.g.V+'.'):key==='flangeLength'&&b?'Минимум '+fmt(G.getMinFlange(last.g.V,last.g.S,b.angle,last.g.R,last.g.K),2)+' мм.':field.min&&field.max?'От '+field.min+' до '+field.max+' мм.':'';
 if(!detail)return;
 el.textContent=text+detail;el.style.top=Math.min(innerHeight-105,Math.max(58,pos.top))+'px';el.style.left=($('panel').getBoundingClientRect().right+10)+'px';el.hidden=false
 });
 $('panel').addEventListener('focusout',hide);$('panel').addEventListener('scroll',hide);
 document.addEventListener('pointerdown',hide,true);
}
function hint(){
 const tip=$('quickHint');if(!tip)return;
 const b=selected(),x=last.g.bends[S.selectedBendIdx],res=S.simSolverResult;
 const members=box()&&b&&linked(b)?group(b.depth):[];
 let text,action;
 if(S.simSolverPending)text='Подбираем порядок гибки…';
 else if(res?.failure||last.messages.length){
 text=res?.incomplete?'Поиск ограничен. Посмотрите проверенные шаги.':res?.failure?toolNames[res.failure.kind]+' · разобрать причину':last.messages[0].text.replace(/[⚠️❌]/gu,'');
 action=phase==='check'?()=>{$('seeStop')?atFailure():openGuide()}:()=>mode('check')
 }else if(members.length>1)text='Связаны '+members.map(m=>'Г'+(bends().findIndex(z=>z.bendId===m.bendId)+1)).join(', ')+'. Правка изменит всю группу.';
 else if(x)text='Между полками '+fmt(x.finishedAngle)+'° · поворот '+fmt(x.bendAngleDeg)+'°. Под нагрузкой '+fmt(x.loadedAngle,2)+'°.';
 else if(phase==='release')text='Для DXF используется тот же контур, что на чертеже. Проверьте вырезы и оси.';
 else if(view==='plan')text='Колесо меняет масштаб. Нажмите номер гиба для выбора грани.';
 else if(phase==='check')text='Выберите операцию в списке или запустите весь маршрут.';
 else text=S.manualDie!=null?'V'+last.g.V+' закреплена. При смене толщины ручей сохранится.':'Автоподбор V учитывает толщину и материал. Нажмите на матрицу для сравнения.';
 tip.innerHTML=I('help')+'<span>'+safe(text)+'</span>';tip.onclick=action||openGuide
}
function openGuide(){
 const focused=document.activeElement,field=focused.dataset.key||'';
 const context=$('fieldTip').hidden?'':$('fieldTip').textContent;
 const {g}=last,j=Math.max(0,field.includes('.')?+field.split('.')[1]:S.selectedBendIdx),b=g.bends[j],res=S.simSolverResult;
 const a=bends(),ex=b?`Г${j+1} · угол между полками ${fmt(b.finishedAngle)}°. Поворот ${fmt(b.bendAngleDeg)}°. Поправка ${fmt(b.springbackDeg,2)}°. Под нагрузкой угол между полками ${fmt(b.loadedAngle,2)}°, поворот ${fmt(b.loadBendDeg,2)}°. Для припуска выбран поворот ${fmt(b.allowanceDeg,2)}°. BA ${fmt(b.BA,3)} мм, BD ${fmt(b.BD,3)} мм.`:'Добавьте гиб для примера расчёта.';
 const tip=`<div class="tipBox"><strong>${safe($('docName').value)}</strong> · ${box()?'объёмная деталь':'профиль'} · S ${fmt(g.S)} мм · V${g.V}<p>${safe(context||$('quickHint').textContent)}</p>${res?.failure?'<p>'+safe(res.message)+'</p>':''}<div class="line">${btn('guideRoute','tool','Проверить гибку')}${btn('guideTools','dials','Оснастка')}${btn('guideCalc','grid','Расчёт')}</div></div>`;
 modal('Справка по детали',tip+`<div id="guide">
 <details open><summary>Как задать угол и длину</summary><p>Задайте наружные размеры до виртуального пересечения полок. Угол вводится между полками готовой детали, от 60° до 170°. Для 120° лист поворачивается на 60°. Пружинение увеличивает необходимый поворот. Угол под нагрузкой должен остаться больше угла матрицы.</p><p>${ex}</p></details>
 <details><summary>Конструкция, грани и связи</summary><p>В «Параметрах» меняйте всю группу. В «Гранях» выберите гиб и разорвите связь перед отдельной правкой. Знак «+» на свободной кромке добавляет полку. Для линейного профиля доступны шаблоны, добавление гибов, изменение направления и перенос в объёмную деталь. Ctrl+Z и Ctrl+Y отменяют и возвращают изменения.</p></details>
 <details><summary>Оснастка и опора</summary><p>Гусёк 85° работает в модели с матрицей 85°, прямой пуансон 26° с матрицей 60°. В острой матрице нет V50. Автоподбор ищет одну пару на весь маршрут. Явный выбор сохраняется при смене толщины. У короткой полки может не быть опоры на плечах матрицы.</p><p>${b?'Для Г'+(j+1)+' минимум по модели '+fmt(G.getMinFlange(g.V,g.S,a[j].angle,g.R,g.K),2)+' мм.':''}</p></details>
 <details><summary>Развёртка и чертёж</summary><p>«Развернуть» и «Свернуть» запускают движение. «Пауза» останавливает его. Наведите указатель на показатель внизу, чтобы увидеть расчёт. Щелчок закрепляет подсказку, Esc закрывает её. Процент можно задать вручную. «Развёртка» открывает векторный контур. Синий ↑ обозначает гиб вверх, оранжевый ↓ вниз. После угла указан номер операции. Настройки видимости рядом с камерой позволяют приглушить станок. Колесо меняет масштаб, перетаскивание смещает лист. Двойной щелчок возвращает к модели. Видимость слоёв не влияет на DXF.</p></details>
 <details><summary>Отказ и ограничения проверки</summary><p>В «Гибке» выберите «Показать причину». Красным выделяется участок, из-за которого попытка остановлена. Круг отмечает проверенную точку, если она известна. Пунктир у матрицы показывает требуемую опору. При отказе на подводе деталь может уже пересекать стол. Проверьте длину полки и разворот.</p><p>Проверяются дискретные положения модели. Если достигнут лимит поиска, возможны непроверенные маршруты. Отсутствие найденного порядка не доказывает невозможность изготовления. Контакт при отводе требует отдельной проверки. Симуляция использует углы готовой детали, без моделирования упругой деформации.</p></details>
 <details><summary>Формулы и метод расчёта</summary><p>Ri = 0,156 V · (8S / V)⁻⁰·² · (Rm / 400)⁰·¹⁵. При закреплённом V рост S снижает Ri из-за степени −0,2. K вычисляется далее по Ri / S. Проверьте тенденцию в «Сравнении».</p><p>Поворот β = 180° − угол между полками. Для совместимости с K-Bend α = β − поправка, для метода «Готовая деталь» α = β. В формулах α в радианах. BA = α · (Ri + K · S), OSSB = (Ri + S) · tan(α / 2), BD = 2 · OSSB − BA. Длина профиля равна сумме наружных длин за вычетом Σ BD.</p><p>Сейчас выбран метод «${g.method==='nominal'?'Готовая деталь':'Совместимость K-Bend'}». Изменить его можно в «Расчёте». Модель не откалибрована по замерам Delem. Журнал в «Выпуске» хранит результаты на устройстве.</p><p>${safe([...$('explanation').childNodes].map(n=>n.nodeName==='BR'?' · ':n.textContent).join('').replace(/(\d)\.(?=\d)/g,'$1,'))}</p></details>
 <details><summary>Клавиши и хранение</summary><p>F1 открывает справку. P показывает оснастку, F разворачивает деталь у пуансона, D или пробел меняет направление выбранного гиба. Ctrl+S сохраняет деталь в библиотеке этого браузера. Каждая версия Studio использует отдельное хранилище.</p></details></div>`);
 for(const [id,fn] of Object.entries({guideRoute:()=>mode('check'),guideTools:()=>catalog('die'),guideCalc:()=>click('calc')}))$(id).onclick=()=>{if(id==='guideRoute')$('modal').close();fn()}
}
