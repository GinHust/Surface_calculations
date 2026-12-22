/* Transparent sample lifecycle for the static demo; it never performs I/O or starts a solver. */
(function(scope){
  'use strict';
  const stages=Object.freeze(['Draft package','Review checks','Mock upload','Mock queue','Sample result']);
  function advance(state){
    if(!state?.generated)throw Error('Generate input drafts before starting the demo.');
    const current=Number.isInteger(state.stage)?state.stage:0,replay=current>=stages.length,next=replay?1:Math.min(stages.length,current+1);
    return {...state,stage:next,result:replay?false:next===stages.length?true:state.result,execution:'demo-only',calculationHasRun:false,serverConnected:false};
  }
  function reset(state){return {...state,stage:0,result:false,execution:'demo-only',calculationHasRun:false,serverConnected:false};}
  function log(state,{engine='VASP',scheduler='Slurm',files=[]}={}){
    const stage=Number.isInteger(state?.stage)?state.stage:0;
    if(stage===0)return ['DEMO MODE READY','No compute host selected or contacted.','Generate input drafts to walk through the example.'];
    return [
      `[DEMO ONLY] ${engine} · ${scheduler}`,
      stage>=1?`Draft preview: ${files.length?files.join(', '):'no draft files available'}`:'',
      stage>=1?'Validation blockers remain visible; the demo does not clear or bypass them.':'',
      stage>=2?'SIMULATED upload event · no network request sent.':'',
      stage>=3?'SIMULATED scheduler receipt · example ID DEMO-001; no job was queued.':'',
      stage>=4?'SIMULATED progress only · no solver process started.':'',
      stage>=5?'SAMPLE result fixture opened · values are not VASP output.':''
    ].filter(Boolean);
  }
  const api={stages,advance,reset,log};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceDemoJobLifecycle=api;
})(globalThis);
