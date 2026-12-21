const {test}=require('node:test');
const assert=require('node:assert/strict');
const neb=require('../src/neb-path-builder.js');
const builder=require('../src/hydrogen-abstraction-builder.js');
const zipStore=require('../src/paper-model.js').zipStore;
const poscar='Hydrogenated diamond test slab\n1\n10 0 0\n0 10 0\n0 0 20\nC H\n1 1\nSelective dynamics\nDirect\n0.5 0.5 0.5 F F F\n0.5 0.5 0.555 T T T\n';
const choices={surfaceHydrogenIndex:2,gasHydrogenCartesian:[5,5,14],h2CenterCartesian:[5,5,12.5],h2OrientationCartesian:[1,0,0]};
test('constructs atom-balanced IS and FS endpoint drafts with explicit H-atom coordinates and stable index mapping',()=>{
  const r=builder.build(poscar,choices),is=neb.parse(r.initial),fs=neb.parse(r.final);
  assert.equal(r.status,'unrelaxed-endpoint-drafts');assert.equal(r.calculationHasRun,false);
  assert.deepEqual(r.species,['C','H']);assert.deepEqual(r.counts,[1,2]);assert.equal(r.atomCount,3);
  assert.equal(r.mapping.surfaceHydrogenInputIndex,2);assert.equal(r.mapping.surfaceHydrogenMappedIndex,2);assert.equal(r.mapping.gasHydrogenMappedIndex,3);assert.equal(r.mapping.nearestCarbonInputIndex,1);
  assert.deepEqual(is.counts,fs.counts);assert.equal(is.atoms.length,fs.atoms.length);
  assert(Math.abs(Math.hypot(...fs.cell.map((row,k)=>row.reduce((s,x,j)=>s+x*(fs.atoms[2].xyz[j]-fs.atoms[1].xyz[j]),0)))-.74)<1e-8);
  assert.equal(fs.atoms[1].flags.join(''),'TTT');assert.equal(fs.atoms[2].flags.join(''),'TTT');
  assert(r.limitations.some(x=>x.includes('not relaxed')));
});
test('requires an explicit selected H, explicit gas and H2 coordinates, and a plausible carbon neighbor',()=>{
  assert.throws(()=>builder.build(poscar,{...choices,surfaceHydrogenIndex:1}),/not H/);
  assert.throws(()=>builder.build(poscar,{...choices,gasHydrogenCartesian:null}),/three finite Cartesian/);
  assert.throws(()=>builder.build(poscar,{...choices,h2OrientationCartesian:[0,0,0]}),/cannot be zero/);
  assert.throws(()=>builder.build(poscar,{...choices,hhBondLength_A:2}),/0.5 to 1.2 Å/);
  assert.throws(()=>builder.build(poscar.replace('0.555','0.8'),choices),/no plausible nearby carbon/);
});
test('mounted panel takes the current POSCAR, builds endpoints and packages the draft files',()=>{
  const previous=global.document,elements=[];global.document={createElement(){const e={innerHTML:'',events:{},addEventListener(type,fn){this.events[type]=fn;},append(child){child.parentElement=this;},click(){}};elements.push(e);return e;}};
  try{let archived=[];const target={append(child){child.parentElement=this;}},panel=builder.create({archiveWriter(files){archived=files;return zipStore(files);}});panel.mount(target);panel.setPOSCAR('slab.POSCAR',poscar);const host=elements.at(-1);assert(host.innerHTML.includes('Source: slab.POSCAR'));assert(host.innerHTML.includes('value="2"'));
    for(const [key,values] of Object.entries({gasHydrogenCartesian:['5','5','14'],h2CenterCartesian:['5','5','12.5']}))for(let i=0;i<3;i++)host.events.input({target:{dataset:{haVector:key,haAxis:String(i)},value:values[i]}});
    host.events.click({target:{closest:()=>({dataset:{haAction:'build'}})}});assert(host.innerHTML.includes('3 atoms in each endpoint'));assert(host.innerHTML.includes('Download endpoint VASP draft ZIP'));
    host.events.click({target:{closest:()=>({dataset:{haAction:'download'}})}});assert(archived.some(([name])=>name==='H-abstraction-endpoint-drafts/01-initial-state/POSCAR'));assert(archived.some(([name])=>name==='H-abstraction-endpoint-drafts/02-final-state/INCAR.draft'));const workflow=JSON.parse(archived.find(([name])=>name.endsWith('/workflow.json'))[1]);assert.equal(workflow.jobs.find(x=>x.id==='neb').parents[0],'images');assert(workflow.jobs.slice(1).every(x=>x.status==='blocked'));assert.equal(workflow.calculationHasRun,false);
  }finally{global.document=previous;}
});
