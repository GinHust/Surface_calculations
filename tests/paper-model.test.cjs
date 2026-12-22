const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const model=require('../src/paper-model.js');
const handoff=require('../src/l01-model-handoff.js');
const planner=require('../src/research-planner.js');
const viewer=require('../src/structure-viewer.js');
const profile=require('../data/l01-model.json');
const sources=require('../data/literature-seed.json').sources;
const distance=(a,b,cell)=>Math.hypot(...a.map((v,i)=>{const d=v-b[i];return d-Math.round(d/cell[i])*cell[i];}));

test('L01 drafts reproduce the declared lattice-site count and the explicit C-H -> N construction rule',()=>{
  const pair=model.generatePair(),[cc,cn]=pair.models;
  assert.equal(pair.settings.a,3.573);assert.equal(cc.heavyAtoms,240);assert.equal(cc.carbonLayers,12);
  assert.deepEqual(cc.counts,{C:240,H:40});assert.deepEqual(cn.counts,{C:239,N:1,H:39});
  assert.equal(cc.atoms.length,280);assert.equal(cn.atoms.length,279);
  assert.equal(cn.nitrogenPOSCAR,240);assert.equal(cn.atoms[239].element,'N');
  const host=cn.atoms.find(a=>a.element==='N');assert.equal(host.layer,11);assert(!cn.atoms.some(a=>a.element==='H'&&a.hostSite===host.site));
  for(const item of pair.models)assert.equal(viewer.prepareFile(item.name,item.text).format,'vasp');
});
test('vacuum, dimers, bonds and selective-dynamics constraints are encoded in the exported coordinates',()=>{
  const pair=model.generatePair();
  for(const item of pair.models){
    const z=item.atoms.map(a=>a.position[2]);assert(Math.abs(Math.min(...z)-5)<1e-8);assert(Math.abs(item.cell[2]-Math.max(...z)-5)<1e-8);
    for(const atom of item.atoms){assert(atom.position.every(Number.isFinite));assert.equal(atom.free[0],atom.layer>=8);assert.equal(atom.free[1],atom.layer>=8);assert.equal(atom.free[2],true);}
    const [a,b]=item.dimerSites.map(id=>item.atoms.find(a=>a.site===id));
    assert(Math.abs(distance(a.position,b.position,item.cell)-(item.key==='CN'?1.54*.945:1.54))<1e-8);
    for(const h of item.atoms.filter(a=>a.element==='H')){const c=item.atoms.find(a=>a.site===h.hostSite);assert(Math.abs(distance(h.position,c.position,item.cell)-1.09)<1e-8);}
    let minimum=Infinity;for(let i=0;i<item.atoms.length;i++)for(let j=i+1;j<item.atoms.length;j++)minimum=Math.min(minimum,distance(item.atoms[i].position,item.atoms[j].position,item.cell));
    assert(minimum>.75,`Overlapping generated atoms: ${minimum}`);
    assert(item.text.includes('Selective dynamics\nCartesian'));assert(item.text.includes('F F T'));assert(item.text.includes('T T T'));
  }
});
test('invalid cells and unsupported repeat choices are rejected instead of producing misleading structures',()=>{
  for(const options of [{a:NaN},{ny:3},{nx:1},{pucZ:3},{vacuum:0},{cc:0},{ch:5},{nx:10,ny:10,pucZ:12}])assert.throws(()=>model.generatePair(options));
  const small=model.generatePair({nx:2,ny:2,pucZ:2});assert.equal(small.models[0].heavyAtoms,16);
});
test('paper-to-planner export focuses on two models and a downloadable VASP draft bundle',()=>{
  const pair=model.generatePair(),study=model.buildStudy(pair,profile);
  assert.deepEqual(model.summarizeConstraints(pair.models.find(item=>item.key==='CN')),{coordinateMode:'Cartesian',atomCount:279,groups:[{flags:'F F T',count:180},{flags:'T T T',count:99}]});
  assert.equal(study.configurations.length,2);assert.equal(study.configurations.filter(c=>c.attachment).length,2);assert.equal(study.groups.length,0);
  assert.equal(study.protocol.cutoff,'600');assert.equal(study.protocol.kpoints,'1 1 1');assert.equal(study.protocol.vacuum,'10');assert.equal(study.protocol.layers,'12');
  assert(study.configurations[0].label.includes('Reference system'));assert(study.configurations[1].label.includes('N-promoted system'));
  const raw={version:1,locale:'en',activeId:study.id,studies:[study]};const restored=planner.validateDocument(raw,sources.map(s=>s.id),viewer.prepareFile);assert.deepEqual(restored,raw);
  assert(study.configurations.filter(c=>c.attachment).every(c=>c.assumptions.includes('Construction values:')));
  const jobs=planner.jobPlan(study,viewer.prepareFile).jobs;assert.equal(jobs.length,4);assert(jobs.filter(j=>j.task==='relax').every(j=>j.status==='blocked'));
  const problemOnly=model.buildStudy(null,profile);assert.equal(problemOnly.configurations.length,2);assert(problemOnly.configurations.every(c=>c.attachment===null));assert(problemOnly.criterion.includes('within'));assert(problemOnly.question.includes('lower the activation barriers'));
  const bundle=model.calculationBundle(pair,profile),paths=bundle.map(([path])=>path);
  assert(paths.includes('L01-two-model-comparison/01-reference-CC/POSCAR'));
  assert(paths.includes('L01-two-model-comparison/02-nitrogen-CN/POSCAR'));
  assert(paths.includes('L01-two-model-comparison/03-pathway-drafts/CC_4_to_6/INCAR.draft'));
  assert(paths.includes('L01-two-model-comparison/03-pathway-drafts/CN_4_to_5/INCAR.draft'));
  assert(paths.includes('L01-two-model-comparison/03-pathway-drafts/CN_5_to_6/INCAR.draft'));
  const workflow=JSON.parse(bundle.find(([path])=>path.endsWith('/workflow.json'))[1]);
  assert.equal(model.validateWorkflow(workflow),true);
  assert.equal(workflow.source.id,'L01');assert(workflow.source.url.startsWith('https://'));assert.equal(workflow.jobs[0].sourceLocator,'Main text §1 Method; Supplement §1.2; Table 1');
  assert.equal(workflow.status,'draft-not-run');assert.equal(workflow.calculationHasRun,false);assert.equal(workflow.jobs.length,8);
  const byId=Object.fromEntries(workflow.jobs.map(job=>[job.id,job]));
  assert.deepEqual(byId['prepare-cc-4-to-6'].dependsOn,['relax-cc-surface']);
  assert.deepEqual(byId['prepare-cn-4-to-5'].dependsOn,['relax-cn-surface']);
  assert.deepEqual(byId['prepare-cn-5-to-6'].dependsOn,['relax-cn-surface']);
  assert.deepEqual(byId['neb-cc-4-to-6'].dependsOn,['prepare-cc-4-to-6']);
  assert.deepEqual(byId['neb-cn-4-to-5'].dependsOn,['prepare-cn-4-to-5']);
  assert.deepEqual(byId['neb-cn-5-to-6'].dependsOn,['prepare-cn-5-to-6']);
  const seen=new Set();for(const job of workflow.jobs){assert(job.dependsOn.every(id=>seen.has(id)),`Dependencies must precede ${job.id}`);assert(job.requiredInputs.length&&job.expectedOutputs.length&&job.blockers.length);seen.add(job.id);}
  assert(byId['prepare-cn-4-to-5'].blockers.some(text=>text.includes('not present')));
  assert(workflow.jobs.every(job=>job.status==='blocked'));assert.equal(byId['neb-cn-4-to-5'].status,'blocked');
  const manifest=JSON.parse(bundle.find(([path])=>path.endsWith('/manifest.json'))[1]);assert.equal(manifest.workflowJobCount,8);assert.equal(manifest.workflowFile,'workflow.json');
  const ccRun=JSON.parse(bundle.find(([path])=>path.endsWith('/01-reference-CC/run-manifest.json'))[1]),cnRun=JSON.parse(bundle.find(([path])=>path.endsWith('/02-nitrogen-CN/run-manifest.json'))[1]);assert.deepEqual(ccRun.selectiveDynamics,model.summarizeConstraints(pair.models[0]));assert.deepEqual(cnRun.selectiveDynamics,model.summarizeConstraints(pair.models[1]));assert.match(bundle.find(([path])=>path.endsWith('/02-nitrogen-CN/README.md'))[1],/F F T: 180 atoms; T T T: 99 atoms/);
  for(const [path,script] of bundle.filter(([path])=>path.endsWith('/job.slurm.draft'))){assert.match(script,/^#!\/bin\/bash/);assert.match(script,/if \[\[ -z "\$\{VASP_EXEC:-\}" \]\]; then/);assert.match(script,/srun "\$VASP_EXEC" > vasp\.out/);assert(!script.includes('module load <your-vasp-module>'),`${path} must not contain a shell-invalid placeholder command`);}
  assert.deepEqual([manifest.paperBenchmarks_eV.CC_4_to_6_effective_PBE,manifest.paperBenchmarks_eV.CN_4_to_5_PBE_table,manifest.paperBenchmarks_eV.CN_4_to_5_B3LYP_table,manifest.paperBenchmarks_eV.CN_4_to_5_PBE_text_approx,manifest.paperBenchmarks_eV.CN_5_to_6_PBE_table],[0.959,0.057,0.094,0.005,0.571]);
  assert.match(manifest.paperBenchmarks_eV.discrepancy,/0\.005 eV.*0\.057 eV/);assert.match(bundle.find(([path])=>path.endsWith('/README.md'))[1],/differs from the 0\.057 eV PBE Table 1 entry/);
  const host={innerHTML:'',addEventListener(){}};model.create({profile}).mount(host);assert.match(host.innerHTML,/0\.094 eV for B3LYP/);assert.match(host.innerHTML,/0\.057 and 0\.571 eV/);assert.match(host.innerHTML,/differing from the PBE table entry/);
  const archive=model.zipStore(bundle);assert.equal(archive[0],0x50);assert.equal(archive[1],0x4b);assert(bundle.find(([path])=>path.endsWith('/README.md'))[1].includes('not computed outputs'));
});

test('L01 workflow validator rejects runnable claims, unsafe or duplicate jobs, invalid dependencies and incomplete review records',()=>{
  const valid=JSON.parse(model.calculationBundle(model.generatePair(),profile).find(([path])=>path.endsWith('/workflow.json'))[1]);
  const invalid=mutate=>{const value=JSON.parse(JSON.stringify(valid));mutate(value);assert.throws(()=>model.validateWorkflow(value));};
  invalid(value=>{value.calculationHasRun=true;});
  invalid(value=>{value.source.url='javascript:alert(1)';});
  invalid(value=>{value.jobs[0].status='ready';});
  invalid(value=>{value.jobs[0].sourceLocator='';});
  invalid(value=>{value.jobs[0].id='../escape';});
  invalid(value=>{value.jobs[1].id=value.jobs[0].id;});
  invalid(value=>{value.jobs[0].dependsOn=['neb-cn-4-to-5'];});
  invalid(value=>{value.jobs[0].requiredInputs=[];});
  invalid(value=>{value.jobs[0].blockers=['  '];});
  invalid(value=>{value.jobs[0].directory='../outside';});
});

test('L01 screen defines the eight dependency-gated jobs before optional structure generation',()=>{
  const handlers={},host={innerHTML:'',addEventListener(type,fn){handlers[type]=fn;},querySelector(){return {};}};
  model.create({profile,createViewer:()=>({mount(){},loadFile(){}})}).mount(host);
  assert.match(host.innerHTML,/Calculation sequence and review gates/);
  assert.match(host.innerHTML,/Generate and preview the two starting slabs/);
  assert.match(host.innerHTML,/Show all eight steps, prerequisites and blockers/);
  for(const text of ['Relax N-free C–C slab','Relax surface C–N slab','Review C–C state 4 and 6','Review C–N state 4 and 5','Review C–N state 5 and 6','NEB · C–C 4 → 6','NEB · C–N 4 → 5','NEB · C–N 5 → 6','Reaction-state coordinates are missing'])assert(host.innerHTML.includes(text),`Missing workflow UI text: ${text}`);
  assert.equal((host.innerHTML.match(/Blocked · \d+ review items/g)||[]).length,8);
});

test('selected L01 geometric slab hands off to the shared structure viewer and input state',()=>{
  const handlers={},host={innerHTML:'',addEventListener(type,fn){handlers[type]=fn;},querySelector(){return {};}};let handedOff=null;
  const pair=model.generatePair(),ui=model.create({profile,createViewer:()=>({mount(){},loadFile(){}}),onUseModel(value){handedOff=value;}});ui.mount(host);
  handlers.change({stopPropagation(){},target:{hasAttribute:name=>name==='data-pm-accept',checked:true}});
  handlers.click({stopPropagation(){},target:{closest:()=>({dataset:{pmAction:'generate'}})}});
  assert.match(host.innerHTML,/Use this unrelaxed slab in Problem &amp; Conditions/);
  handlers.click({stopPropagation(){},target:{closest:()=>({dataset:{pmAction:'use-model'}})}});
  assert.equal(handedOff.name,pair.models.find(value=>value.key==='CN').name);
  assert.match(handedOff.text,/C N H\n239 1 39/);
});

test('L01 slab preview opens the shared NEB builder with endpoint requirements explicit',()=>{
  const handlers={},host={innerHTML:'',addEventListener(type,fn){handlers[type]=fn;},querySelector(){return {};}};let selected=null;
  const pair=model.generatePair(),ui=model.create({profile,createViewer:()=>({mount(){},loadFile(){}}),onOpenNEB(value){selected=value;}});ui.mount(host);
  handlers.change({stopPropagation(){},target:{hasAttribute:name=>name==='data-pm-accept',checked:true}});
  handlers.click({stopPropagation(){},target:{closest:()=>({dataset:{pmAction:'generate'}})}});
  assert.match(host.innerHTML,/Open endpoint &amp; NEB builder/);
  assert.match(host.innerHTML,/separately reviewed and relaxed initial\/final reaction-state POSCARs/);
  handlers.click({stopPropagation(){},target:{closest:()=>({dataset:{pmAction:'open-neb'}})}});
  assert.equal(selected.name,pair.models.find(value=>value.key==='CN').name);
});

test('L01 handoff replaces generic form defaults with paper protocol and selected slab settings',()=>{
  const pair=model.generatePair(),cn=pair.models.find(value=>value.key==='CN'),cc=pair.models.find(value=>value.key==='CC');
  const transferred=handoff.create(cn,pair.settings);
  assert.equal(transferred.task,'relax');assert.equal(transferred.engine,'VASP');assert.equal(transferred.xc,'PBE');
  assert.equal(transferred.cutoff,600);assert.equal(transferred.k,'1 1 1');assert.deepEqual([transferred.relaxKx,transferred.relaxKy,transferred.relaxKz],[1,1,1]);
  assert.equal(transferred.scf,'0.0001');assert.equal(transferred.force,.05);assert.equal(transferred.vacuum,10);assert.equal(transferred.layers,12);
  assert.equal(transferred.nsite,'표면 매입 N');assert.equal(transferred.inputStructure.name,cn.name);assert.equal(transferred.inputStructure.text,cn.text);
  assert.equal(handoff.create(cc,pair.settings,'neb').task,'neb');assert.throws(()=>handoff.create(cc,pair.settings,'dos'),/supported L01 handoff task/);
  const alternate=handoff.create(cc,{...pair.settings,vacuum:14,pucZ:4});
  assert.equal(alternate.vacuum,14);assert.equal(alternate.layers,8);assert.equal(alternate.nsite,'N-free');
  assert.throws(()=>handoff.create({key:'CN',text:''}),/generated L01/);
});

test('L01 NEB handoff keeps the endpoint builder expanded after shared-state renders',()=>{
  const app=fs.readFileSync(require.resolve('../src/app.html'),'utf8');
  assert.match(app,/state\.nebBuilderOpen=task==='neb'/);
  assert.match(app,/if\(state\.nebBuilderOpen\)\{const details=root\.querySelector\('\.neb-path-builder details'\);if\(details\)details\.open=true;\}/);
  assert.match(app,/root\.addEventListener\('toggle',e=>\{if\(e\.target\.matches\?\.\('\.neb-path-builder details'\)\)state\.nebBuilderOpen=e\.target\.open;\},true\)/);
});

test('planner accepts a generated study without replacing existing problems or losing coordinate files',()=>{
  const ui=planner.create({sources,parser:viewer.prepareFile});const original=ui.snapshot();const study=model.buildStudy(model.generatePair(),profile);
  assert.equal(ui.addStudy(study),true);const result=ui.snapshot();assert.equal(result.studies.length,2);assert.equal(result.studies[0].id,original.studies[0].id);assert.equal(result.activeId,study.id);assert.equal(result.studies[1].configurations.filter(c=>c.attachment).length,2);
});
