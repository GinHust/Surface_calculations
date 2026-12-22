const {test}=require('node:test');
const assert=require('node:assert/strict');
const demo=require('../src/demo-job-lifecycle.js');

test('guided demo requires generated drafts and exposes five clear sample stages',()=>{
  assert.throws(()=>demo.advance({generated:false,stage:0}),/Generate input drafts/);
  let state={generated:true,stage:0,result:false,serverConnected:false,calculationHasRun:false};
  for(let step=1;step<=5;step++){state=demo.advance(state);assert.equal(state.stage,step);assert.equal(state.calculationHasRun,false);assert.equal(state.serverConnected,false);}
  assert.equal(state.result,true);assert.deepEqual(demo.stages,['Draft package','Review checks','Mock upload','Mock queue','Sample result']);
});

test('demo log never claims a host connection, real upload, queued job or VASP run',()=>{
  const state={generated:true,stage:5},log=demo.log(state,{engine:'VASP',scheduler:'Slurm',files:['POSCAR','INCAR.draft']}).join('\n');
  assert.match(log,/Validation blockers remain visible/);assert.match(log,/no network request sent/);assert.match(log,/no job was queued/);assert.match(log,/no solver process started/);assert.match(log,/not VASP output/);assert.match(log,/POSCAR/);
});

test('replaying and resetting a demo clear only demo results and preserve setup',()=>{
  const replay=demo.advance({generated:true,stage:5,result:true,problem:'Example',inputStructure:{name:'POSCAR'}});
  assert.equal(replay.stage,1);assert.equal(replay.result,false);assert.equal(replay.problem,'Example');assert.equal(replay.calculationHasRun,false);
  const reset=demo.reset(replay);assert.equal(reset.stage,0);assert.equal(reset.result,false);assert.equal(reset.generated,true);assert.equal(reset.inputStructure.name,'POSCAR');
});
