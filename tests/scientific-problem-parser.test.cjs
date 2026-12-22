const {test}=require('node:test');
const assert=require('node:assert/strict');
const parser=require('../src/scientific-problem-parser.js');

test('extracts explicit English facts and keeps unresolved physical choices open',()=>{
  const d=parser.parse('Study CH3 adsorption on hydrogen-terminated diamond (100)-(2x1) and calculate adsorption energy using VASP.');
  assert.equal(d.analysis.objective.type,'adsorption');
  assert.equal(d.analysis.material,'Diamond');
  assert.equal(d.analysis.surface.millerIndex,'100');
  assert.equal(d.analysis.surface.reconstruction,'2×1');
  assert.equal(d.analysis.adsorbate,'CH3');
  assert.equal(d.analysis.method.engine,'VASP');
  assert(d.parameters.missingOrAmbiguous.some(x=>x.key==='adsorption-site'));
  assert(d.parameters.missingOrAmbiguous.some(x=>x.key==='potentials'));
  assert.equal(d.workflow.calculationHasRun,false);
  assert(d.workflow.jobs.every(x=>x.status==='blocked'));
});

test('recognizes Vietnamese reaction descriptions without inventing endpoints',()=>{
  const d=parser.parse('Tôi muốn nghiên cứu lấy H khỏi bề mặt kim cương (111) và tính năng lượng hoạt hóa.');
  assert.equal(d.input.language,'vi');
  assert.equal(d.analysis.objective.type,'hydrogen-abstraction');
  assert.equal(d.analysis.surface.millerIndex,'111');
  assert(d.parameters.missingOrAmbiguous.some(x=>x.key==='reaction-endpoints'));
  assert(d.workflow.jobs.some(x=>x.task==='neb'));
});

test('validates only ordered blocked draft graphs and never accepts run claims',()=>{
  const d=parser.parse('Relax a diamond (110) surface.');
  assert.equal(parser.validate(d),d);
  const bad=structuredClone(d);bad.workflow.calculationHasRun=true;
  assert.throws(()=>parser.validate(bad),/claim/);
  const cycle=structuredClone(d);cycle.workflow.jobs[0].dependsOn=['c2'];
  assert.throws(()=>parser.validate(cycle),/ordered DAG/);
  assert.throws(()=>parser.parse('x'.repeat(parser.MAX_TEXT+1)),/12,000/);
});

test('reviewed parser handoff selects only the minimum compatible input task and retains blockers',()=>{
  const neb=parser.parse('Compare the activation energy for hydrogen abstraction on diamond (100).');
  const handoff=parser.inputHandoff(neb,'Quantum ESPRESSO');
  assert.equal(handoff.task,'relax');assert.equal(handoff.selectedStep.id,'c3');assert.equal(handoff.workflow.jobs.some(x=>x.task==='neb'),true);assert.equal(handoff.objective.type,'hydrogen-abstraction');assert.equal(handoff.engine,'Quantum ESPRESSO');
  assert.equal(handoff.structureReady,false);assert.equal(handoff.calculationReady,false);
  assert(handoff.blockers.includes('The selected input task is only the first compatible solver step; the full research workflow remains blocked.'));
  assert(handoff.blockers.includes('coordinates'));
  const relax=parser.inputHandoff(parser.parse('Calculate adsorption energy of CH3 on diamond (100).'));
 assert.equal(relax.task,'relax');assert.equal(relax.workflow.jobs.length,7);assert.equal(relax.observables[0].id,'adsorption-energy');assert.equal(relax.engine,'VASP');assert.equal(relax.structureReady,false);
 const staticJobs=relax.workflow.jobs.filter(x=>x.task==='scf');assert.deepEqual(staticJobs.map(x=>x.dependsOn),[['c1'],['c2'],['c3']]);assert(staticJobs.every(x=>x.requiredInputs.some(v=>v.includes('Shared static XC, cutoff, spin'))));assert.deepEqual(relax.workflow.jobs.at(-1).dependsOn,['c4','c5','c6']);assert(relax.workflow.jobs.at(-1).requiredInputs.includes('Balanced composition and same energy convention'));
});

test('review UI exports structured drafts and gates application on a review check',()=>{
  const host={innerHTML:'',events:{},addEventListener(type,fn){this.events[type]=fn;},querySelector(){return {textContent:''};}};
  let applied,exported,changed;
  const ui=parser.create({onChange:x=>changed=x,onApply:x=>applied=x,onExport:x=>exported=x});ui.mount(host);
  const target=(dataset,extra={})=>({dataset,...extra,hasAttribute(name){return Object.hasOwn(dataset,name);}});
  host.events.input({stopPropagation(){},target:target({'data-spp-text':true},{value:'Study diamond surface energy.'})});
  host.events.click({stopPropagation(){},target:{closest:()=>({dataset:{sppAction:'analyze'}})}});
  assert.equal(changed.result.analysis.objective.type,'surface-energy');
  for(const label of ['User-defined parameters','Physically derived relationships','Recommended calculation choices','Missing or ambiguous inputs'])assert(host.innerHTML.includes(label));
  host.events.click({stopPropagation(){},target:{closest:()=>({dataset:{sppAction:'apply'}})}});
  assert.equal(applied,undefined);
  host.events.change({stopPropagation(){},target:target({'data-spp-reviewed':true},{checked:true})});
  host.events.click({stopPropagation(){},target:{closest:()=>({dataset:{sppAction:'apply'}})}});
  assert.equal(applied.analysis.objective.type,'surface-energy');
  host.events.click({stopPropagation(){},target:{closest:()=>({dataset:{sppAction:'export'}})}});
  assert.equal(exported.workflow.calculationHasRun,false);
});
