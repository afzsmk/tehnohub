let previousIndex=-1;
function sync(g,d,fp,L,messages,peak,width){
 last={g,d,fp,L,messages,peak,width};remember();dimKey='';
 if(prevMode!==S.mode){
 prevMode=S.mode;inspect=false;
 shell.dataset.phase=phase;
 if(phase==='design')showView(box()?'3d':'cut',false);
 }
 if(previousIndex!==S.selectedBendIdx){
 previousIndex=S.selectedBendIdx;
 if(box()&&S.selectedBendIdx>=0&&phase==='design')inspect=true;
 alignSection()
 }
 $('autoDie').innerHTML=S.manualDie===null?'Автоподбор':I('lock')+'Закреплена';
 $('autoDie').classList.toggle('on',S.manualDie!==null);
 $('autoDie').title=S.manualDie===null?'Закрепить V'+g.V:'V'+g.V+' · вернуть автоподбор';
 $('toolShortcut').innerHTML=I(S.manualDie===null?'dials':'lock')+' V'+g.V+' · '+(S.manualDie===null?'Автоподбор':'Закреплена')+' '+I('down');
 $('resPunchSelect').value=S.manualPunch||'auto';
 $('partMassChip').textContent=$('partMassChip').textContent.replace(/^⚖\s*/,'');
 all('[data-thickness]').forEach(el=>el.classList.toggle('active-preset',+el.dataset.thickness===g.S));
 for(const id of ['resLength','resForce','resRadius','resBD','resK','partMassChip'])$(id).textContent=$(id).textContent.replace(/(\d)\.(?=\d)/g,'$1,').replace(/\s*×\s*/g,' × ');
 refreshMetric();renderDesign();if(view==='cut'||view==='split')section();syncViews();foldLabel();corners();refresh();
}
function start(){
 S.method="legacy";setupNext();bindMetrics();bindHistory();S.sheetTree=T.createPresetTree('cassette');S.activePreset3D='cassette';
 S.manualDie=null;S.mode='box';S.selectedFaceId='root';linkDefaults();KB.app.setMode('box');
 $('design').classList.add('on');KB.three.fitView();baseline=snapshot();past.length=future.length=0;remember();
}
KB.workbench={toneTools,quickRender,ask,toast,previewDoc,animate,foldFrame,atFailure,beforeRedraw,start,sync,dimensions,markStep,queueRefresh,checkExport,saved:savedDoc,loaded,getLinks:()=>links,flip,fix,beginEdge};
