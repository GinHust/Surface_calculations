const {test}=require('node:test');const assert=require('node:assert/strict');const scaffold=require('../src/workflow-draft-package.js');const packer=require('../src/input-draft-package.js');const tar=require('../src/paper-workflow.js').tar;
const base=()=>({'INCAR':'NSW = 0\n','run-manifest.json':JSON.stringify({mode:'draft-not-runnable',calculationHasRun:false})});
const plan=()=>({status:'draft-not-run',calculationHasRun:false,jobs:[
  {id:'c1',task:'relax',purpose:'Relax the clean surface.',dependsOn:[],requiredInputs:['Reviewed POSCAR'],expectedOutputs:['CONTCAR','OUTCAR'],blockers:['Coordinates are missing.']},
  {id:'c2',task:'scf',purpose:'Compute static energy.',dependsOn:['c1'],requiredInputs:['c1/CONTCAR'],expectedOutputs:['OUTCAR'],blockers:['POTCAR is missing.']}
],edges:[{from:'c1',to:'c2'}]});
test('adds a per-job directory scaffold with dependencies, deliverables and unresolved convergence review',()=>{
  const original=base(),out=scaffold.augment(original,{problem:'Adsorption of CH3 on diamond.',objective:{label:'Adsorption'},observables:[{label:'Adsorption energy'}],selectedStep:{id:'c1',task:'relax'},workflow:plan()});
  assert(Object.hasOwn(out,'workflow/workflow.json'));assert(Object.hasOwn(out,'workflow/jobs/c1-relax/calculation.json'));assert(Object.hasOwn(out,'workflow/jobs/c2-scf/calculation.json'));assert(Object.hasOwn(out,'workflow/README.txt'));assert.equal(JSON.parse(out['run-manifest.json']).workflowJobs,2);assert.equal(JSON.parse(out['run-manifest.json']).calculationHasRun,false);assert.equal(Object.hasOwn(original,'workflow/workflow.json'),false);
  const c2=JSON.parse(out['workflow/jobs/c2-scf/calculation.json']);assert.deepEqual(c2.dependencies,['c1']);assert.equal(c2.status,'blocked');assert.equal(c2.convergenceReview.status,'review-required-no-values-inferred');assert(c2.convergenceReview.criteria.some(x=>x.includes('EDIFF')));
  const archive=packer.create(out,tar).archive,entries=[];for(let offset=0;offset<archive.length&&archive[offset];offset+=512){const name=new TextDecoder().decode(archive.slice(offset,offset+100)).replace(/\0.*$/s,'');entries.push(name);const size=Number.parseInt(new TextDecoder().decode(archive.slice(offset+124,offset+136)).replace(/\0.*$/s,'').trim()||'0',8);offset+=Math.ceil(size/512)*512;}assert(entries.includes('workflow/jobs/c1-relax/calculation.json'));assert(entries.includes('workflow/workflow.json'));
});
test('rejects workflow packages with run claims, unsafe identifiers or forward dependencies',()=>{
  const context={workflow:plan()};context.workflow.calculationHasRun=true;assert.throws(()=>scaffold.augment(base(),context),/blocked research workflow/);
  context.workflow=plan();context.workflow.jobs[0].id='../oops';assert.throws(()=>scaffold.augment(base(),context),/uniquely named and ordered/);
  context.workflow=plan();context.workflow.jobs[0].dependsOn=['c2'];assert.throws(()=>scaffold.augment(base(),context),/uniquely named and ordered/);
});
test('fails clearly when the expanded scaffold would exceed the archive file limit',()=>{
  const files=base();for(let i=0;i<30;i++)files[`input-${i}.txt`]='draft';assert.throws(()=>scaffold.augment(files,{workflow:plan()}),/file limit/);
});
test('copies validated paper provenance into every standalone job record',()=>{
  const workflow=plan();workflow.source={id:'L01',title:'Nitrogen incorporation on diamond',url:'https://example.org/paper',locators:['Main text §2']};workflow.jobs[0].sourceLocator='Table 1';
  const out=scaffold.augment(base(),{workflow});const job=JSON.parse(out['workflow/jobs/c1-relax/calculation.json']);
  assert.deepEqual(job.source,{paper:{id:'L01',title:'Nitrogen incorporation on diamond',url:'https://example.org/paper'},locators:['Main text §2'],jobLocator:'Table 1'});
  for(const source of [{...workflow.source,url:'http://example.org/paper'},{...workflow.source,locators:[]}]){workflow.source=source;assert.throws(()=>scaffold.augment(base(),{workflow}),/paper provenance/);}
});
