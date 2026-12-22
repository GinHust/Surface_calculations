const {test}=require('node:test');const assert=require('node:assert/strict');const profiles=require('../src/vasp-incar-profiles.js');
const base={cutoff:600,ediff:'1e-6',force:.01,spin:2,xc:'PBE'};
test('surface relaxation uses fixed-cell ionic relaxation and an explicit force threshold',()=>{
  const p=profiles.create('surface-relaxation',base);assert.match(p.incar,/IBRION = 2/);assert.match(p.incar,/NSW = 200/);assert.match(p.incar,/ISIF = 2/);assert.match(p.incar,/EDIFFG = -0\.01/);assert.equal(p.calculationHasRun,false);assert(p.rationale.find(x=>x.tag==='ISIF').reason.includes('slab cell fixed'));
});
test('static and NEB profiles cannot accidentally inherit ionic relaxation settings',()=>{
  const staticRun=profiles.create('static-scf',base),neb=profiles.create('neb',base);assert.match(staticRun.incar,/IBRION = -1/);assert.match(staticRun.incar,/NSW = 0/);assert.match(neb.incar,/IMAGES = 5/);assert.match(neb.incar,/LCLIMB = \.FALSE\./);assert.match(neb.incar,/relax the band/);
});
test('finite-difference frequencies use tight EDIFF and a defined displacement setup',()=>{
  const p=profiles.create('vibrational-frequencies',base);assert.match(p.incar,/EDIFF = 1E-8/);assert.match(p.incar,/IBRION = 5/);assert.match(p.incar,/NFREE = 2/);assert.match(p.incar,/POTIM = 0\.015/);assert.match(p.incar,/ISYM = 0/);
});
test('HSE06 profile emits VASP hybrid functional tags explicitly',()=>{
  const p=profiles.create('surface-relaxation',{...base,xc:'HSE06'});assert.match(p.incar,/GGA = PE/);assert.match(p.incar,/LHFCALC = \.TRUE\./);assert.match(p.incar,/HFSCREEN = 0\.2/);assert.match(p.incar,/AEXX = 0\.25/);
});
test('profile generator rejects unsupported tasks and unsafe numerical settings',()=>{
  assert.throws(()=>profiles.create('not-a-task',base),/Unsupported/);assert.throws(()=>profiles.create('surface-relaxation',{...base,cutoff:0}),/ENCUT/);assert.throws(()=>profiles.create('static-scf',{...base,spin:3}),/ISPIN/);
});
