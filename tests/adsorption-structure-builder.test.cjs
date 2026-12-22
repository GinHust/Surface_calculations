const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const neb=require('../src/neb-path-builder.js');
const builder=require('../src/adsorption-structure-builder.js');
const resultParser=require('../src/vasp-result-parser.js');
const poscar='Test surface\n1\n10 0 0\n0 10 0\n0 0 20\nC H\n1 1\nSelective dynamics\nDirect\n0.5 0.5 0.5 F F F\n0.5 0.5 0.5545 T T T\n';
test('defines matched clean, combined and isolated CH3 structures with explicit atom balance',()=>{
 const r=builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2});
 const clean=neb.parse(r.clean),combined=neb.parse(r.combined),gas=neb.parse(r.adsorbate);
 assert.equal(r.status,'unrelaxed-starting-geometry-drafts');assert.equal(r.calculationHasRun,false);
 assert.deepEqual(clean.counts,[1,0]);assert.deepEqual(combined.species,['C','H']);assert.deepEqual(combined.counts,[2,3]);assert.deepEqual(gas.species,['C','H']);assert.deepEqual(gas.counts,[1,3]);
 assert.equal(r.mapping.surfaceCarbonSourceIndex,1);assert.equal(r.mapping.surfaceCarbonCleanIndex,1);assert.equal(r.mapping.removedHydrogenSourceIndex,2);assert.equal(r.mapping.addedMethylCarbonIndex,2);assert.deepEqual(r.mapping.addedMethylHydrogenIndices,[2,3,4]);
 assert(Math.abs(Math.hypot(...combined.cell.map((row,k)=>row.reduce((s,x,j)=>s+x*(combined.atoms[1].xyz[j]-combined.atoms[0].xyz[j]),0)))-1.54)<1e-8);
 assert.match(r.inputs.incar,/ENCUT = 500/);assert.match(r.inputs.incar,/ISPIN = 2/);assert.match(r.inputs.kSlab,/3 3 1/);assert.match(r.inputs.kGas,/Gamma\n1 1 1/);assert(!r.inputs.incar.includes('NELECT'));
 assert(r.limitations.some(x=>x.includes('not a paper-derived')));
});
test('requires explicit carbon and bonded passivating hydrogen indices and valid starting distances',()=>{
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:2,passivatingHydrogenIndex:1}),/valid 1-based/);
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:1}),/valid 1-based/);
 assert.throws(()=>builder.build(poscar.replace('0.5545','0.60'),{surfaceCarbonIndex:1,passivatingHydrogenIndex:2}),/actual bonded pair/);
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2,cc_A:3}),/Review C–C/);
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2,protocol:{charge:1}}),/Non-neutral cells need a POTCAR-specific NELECT/);
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2,protocol:{spin:1}}),/open-shell.*ISPIN = 2/);
 const hse=builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2,protocol:{xc:'HSE06'}});assert.match(hse.inputs.incar,/LHFCALC = \.TRUE\./);assert.match(hse.inputs.incar,/HFSCREEN = 0.2/);
});
test('app keeps the CH3 matched-reference spin protocol independent of the global spin selection',()=>{
 const app=fs.readFileSync(require.resolve('../src/app.html'),'utf8');
 assert.match(app,/adsorptionStructureBuilder\.setProtocol\(\{[^}]*spin:'2'/);
});
test('adsorption role folders are directly accepted by the output importer using synthetic markers',()=>{
 const integrationPOSCAR='Import handoff test\n1\n10 0 0\n0 10 0\n0 0 20\nC H\n1 2\nDirect\n0.5 0.5 0.5\n0.5 0.5 0.5545\n0.8 0.8 0.5\n',drafts=builder.build(integrationPOSCAR,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2}),energies={clean:-20,combined:-22,adsorbate:-1.5};
 const outcar=`ENCUT = 500.0000 eV\nPREC = Accurate\nGGA = PE\nISPIN = 2\nISMEAR = 0\nSIGMA = 0.05\nEDIFF = 1E-6\nTITEL = PAW_PBE C 08Apr2002\nTITEL = PAW_PBE H 15Jun2001\n`;
 const files=['clean','combined','adsorbate'].flatMap(role=>[
  {name:`CH3-adsorption-question/adsorption/${role}/POSCAR`,text:drafts[role==='clean'?'clean':role==='combined'?'combined':'adsorbate']},
  {name:`CH3-adsorption-question/adsorption/${role}/OUTCAR`,text:`${outcar}free energy TOTEN = ${energies[role]} eV\naborting loop because EDIFF is reached\n`},
  {name:`CH3-adsorption-question/adsorption/${role}/KPOINTS`,text:role==='adsorbate'?drafts.inputs.kGas:drafts.inputs.kSlab}
 ]);
 const extracted=resultParser.parse(files);assert.equal(extracted.adsorptionAnalysis.value_eV,-.5);assert.equal(extracted.adsorptionAnalysisIssue,null);assert.equal(extracted.adsorptionAnalysis.references.combined.file,'CH3-adsorption-question/adsorption/combined/OUTCAR');assert.equal(extracted.calculationHasRun,false);
});
test('mounted panel exports all three POSCAR, INCAR and reference-appropriate KPOINTS drafts',()=>{
 const old=global.document,elements=[];global.document={createElement(){const e={innerHTML:'',events:{},addEventListener(t,f){this.events[t]=f;},append(child){child.parentElement=this;}};elements.push(e);return e;}};
 try{let archived=[],previewed;const panel=builder.create({archiveWriter(files){archived=files;return new Uint8Array([1]);},onStructurePreview(value){previewed=value;}}),target={append(e){e.parentElement=this;}};panel.setProtocol({encut:600,kpoints:'5 5 1'});panel.setPOSCAR('slab.vasp',poscar);panel.mount(target);const host=elements.at(-1);for(const [key,value] of [['c','1'],['h','2']])host.events.input({target:{dataset:{ads:key},value}});const click=action=>host.events.click({target:{closest:selector=>selector==='[data-ads-preview]'?null:{dataset:{adsAction:action}}}});click('build');assert(host.innerHTML.includes('Three structures, six calculation drafts and the blocked dependency graph are ready for review.'));host.events.click({target:{closest:selector=>selector==='[data-ads-preview]'?{dataset:{adsPreview:'combined'}}:null}});assert.equal(previewed.kind,'combined');panel.setPOSCAR(previewed.name,previewed.text);panel.setProtocol({encut:600,kpoints:'5 5 1'});assert(host.innerHTML.includes('View isolated CH₃'));click('download');
  assert(archived.some(([n])=>n==='CH3-adsorption-question/01-clean-slab/INCAR.draft'),JSON.stringify(archived.map(x=>x[0])));assert(archived.some(([n,t])=>n==='CH3-adsorption-question/02-combined-slab-CH3/KPOINTS.draft'&&t.includes('5 5 1')));assert(archived.some(([n,t])=>n==='CH3-adsorption-question/03-isolated-CH3/KPOINTS.draft'&&t.includes('1 1 1')));assert(archived.some(([n])=>n==='CH3-adsorption-question/calculation.json'));
  const staticClean=archived.find(([n])=>n==='CH3-adsorption-question/adsorption/clean/INCAR.draft')?.[1];assert.match(staticClean,/IBRION = -1/);assert.match(staticClean,/NSW = 0/);assert.doesNotMatch(staticClean,/EDIFFG/);assert(archived.some(([n,t])=>n==='CH3-adsorption-question/adsorption/adsorbate/KPOINTS.draft'&&t.includes('Gamma\n1 1 1')));
  const workflow=JSON.parse(archived.find(([n])=>n==='CH3-adsorption-question/workflow.json')[1]);assert.equal(workflow.jobs.length,7);assert.equal(workflow.jobs.at(-1).id,'adsorption-energy');assert.deepEqual(workflow.jobs.at(-1).dependsOn,['static-clean-slab','static-combined-slab-ch3','static-isolated-ch3']);assert(workflow.jobs.every(j=>j.status==='blocked'&&j.calculationHasRun===false));assert(workflow.jobs.find(j=>j.id==='static-clean-slab').dependsOn.includes('relax-clean-slab'));assert.deepEqual(workflow.jobs.at(-1).requiredInputs,['adsorption/clean/OUTCAR','adsorption/clean/POSCAR','adsorption/combined/OUTCAR','adsorption/combined/POSCAR','adsorption/adsorbate/OUTCAR','adsorption/adsorbate/POSCAR']);for(const role of ['clean','combined','adsorbate'])assert(archived.some(([n])=>n===`CH3-adsorption-question/adsorption/${role}/INCAR.draft`));
 }finally{global.document=old;}
});
test('suggests a bonded top-face C–H pair instead of mixing bottom indices with top adsorption',()=>{
 const old=global.document,elements=[];global.document={createElement(){const e={innerHTML:'',events:{},addEventListener(t,f){this.events[t]=f;},append(child){child.parentElement=this;}};elements.push(e);return e;}};
 try{const layered='Two-sided slab\n1\n10 0 0\n0 10 0\n0 0 20\nC H\n2 2\nDirect\n0.5 0.5 0.30\n0.5 0.5 0.70\n0.5 0.5 0.2455\n0.5 0.5 0.7545\n',panel=builder.create(),target={append(e){e.parentElement=this;}};panel.setPOSCAR('layered.vasp',layered);panel.mount(target);assert(elements.at(-1).innerHTML.includes('data-ads="c" value="2"'));assert(elements.at(-1).innerHTML.includes('data-ads="h" value="4"'));assert(elements.at(-1).innerHTML.includes('<option value="top" selected>Top</option>'));}
 finally{global.document=old;}
});
