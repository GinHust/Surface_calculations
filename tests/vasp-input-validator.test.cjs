const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validate,summarizeSelectiveDynamics,inspectGeometry}=require('../src/vasp-input-validator.js');
test('reports POSCAR selective dynamics by coordinate direction without treating them as fixed layers',()=>{
  const poscar=['Diamond slab','1','4 0 0','0 4 0','0 0 18','C H','2 1','Selective dynamics','Direct','0 0 0 F F T','.5 .5 .5 F F T','.25 .25 .25 T T T'].join('\n');
  const summary=summarizeSelectiveDynamics(poscar);assert.equal(summary.atomCount,3);assert.equal(summary.selective,true);assert.equal(summary.coordinateMode,'Direct (fractional lattice directions)');assert.deepEqual(summary.groups,[{flags:'F F T',count:2},{flags:'T T T',count:1}]);assert.deepEqual(summary.freeCounts,[1,1,3]);
  const free=summarizeSelectiveDynamics(poscar.replace('Selective dynamics\n',''));assert.equal(free.selective,false);assert.deepEqual(free.groups,[{flags:'T T T',count:3}]);
});
const files={POSCAR:['Diamond slab','1','4 0 0','0 4 0','0 0 18','C H','2 1','Selective dynamics','Direct','0 0 0 T T F','.5 .5 .5 T T T','.25 .25 .25 T T T'].join('\n'),INCAR:'# DRAFT ONLY: review required\nENCUT = 500\nEDIFF = 1E-6\nISPIN = 2\nIBRION = 2\nNSW = 100',KPOINTS:['User mesh','0','Monkhorst-Pack','3 3 1','0 0 0'].join('\n')};
test('valid structural files pass syntax checks and stay blocked on licensed inputs and convergence',()=>{
  const r=validate(files);assert.equal(r.status,'draft-blocked');assert(r.checks.filter(x=>['POSCAR','KPOINTS'].includes(x.name)).every(x=>x.status==='pass'));assert.equal(r.calculationHasRun,false);assert(r.blockers.some(x=>x.includes('licensed PAW')));
});
test('malformed POSCAR, KPOINTS and duplicate INCAR tags are reported as errors',()=>{
  const r=validate({...files,POSCAR:files.POSCAR.replace('0 0 18','0 0 0'),KPOINTS:files.KPOINTS.replace('3 3 1','3 0 1'),INCAR:files.INCAR+'\nENCUT = 600'});
  assert.equal(r.status,'invalid');assert(r.errors.length>=2);
});
test('DOS drafts use their own required INCAR set',()=>{
  const r=validate({...files,INCAR:'# DOS draft\nSYSTEM = diamond DOS\nENCUT=500\nEDIFF=1e-7\nISPIN=2\nICHARG=11\nISMEAR=-5\nNSW=0'});
  assert(r.checks.find(x=>x.name==='INCAR required tags').status==='pass');
});
test('validates scaled cell geometry and periodic minimum-image overlaps',()=>{
  const poscar=['Diamond cell','1','4 0 0','0 4 0','0 0 18','C','2','Direct','0 0 0','0.95 0 0'].join('\n'),r=validate({...files,POSCAR:poscar});
  assert.equal(r.status,'invalid');assert.match(r.errors.find(x=>x.includes('Near-overlap')),/0\.2000 Å/);assert.match(r.checks.find(x=>x.name==='Cell geometry').detail,/volume: 288\.00000 Å³/);
});
test('path-image geometry screen reports close periodic pairs and keeps chemistry review explicit',()=>{
  const close=['Interpolated image','1','4 0 0','0 4 0','0 0 18','C','2','Direct','0 0 0','0.95 0 0'].join('\n'),near=inspectGeometry(close);
  assert.equal(near.level,'error');assert.match(near.detail,/Near-overlap/);assert(Math.abs(near.distance-.2)<1e-12);
  const clean=inspectGeometry(files.POSCAR);assert.equal(clean.level,'ok');assert.match(clean.detail,/does not validate bonding or chemistry/);
  assert.equal(inspectGeometry('invalid').level,'invalid');
});
test('supports VASP target-volume and anisotropic POSCAR scaling with Cartesian coordinates',()=>{
  const target=['Volume-scaled cell','-64','1 0 0','0 1 0','0 0 1','C H','1 1','Cartesian','0 0 0','0.5 0.5 0.5'].join('\n'),r=validate({...files,POSCAR:target});
  assert.notEqual(r.checks.find(x=>x.name==='POSCAR').status,'error');assert.match(r.checks.find(x=>x.name==='Cell geometry').detail,/64\.00000 Å³/);
  const anisotropic=target.replace('-64','2 3 4');assert.notEqual(validate({...files,POSCAR:anisotropic}).checks.find(x=>x.name==='POSCAR').status,'error');
});
test('rejects invalid selective-dynamics flags instead of accepting partial rows',()=>{
  const poscar=files.POSCAR.replace('0 0 0 T T F','0 0 0 T F X'),r=validate({...files,POSCAR:poscar});assert.equal(r.checks.find(x=>x.name==='POSCAR').status,'error');
});
test('accepts an in-memory licensed POTCAR only when bytes, manifest and current POSCAR species order agree',()=>{
  const potcar={text:'VRHFIN = C: s2p2\nTITEL = PAW_PBE C 01Jan2000\nEnd of Dataset\nVRHFIN = H: s1\nTITEL = PAW_PBE H 01Jan2000\nEnd of Dataset\n',manifest:{status:'assembled-locally-review-before-use',species_order:['C','H'],atom_counts:[2,1],datasets:[{element:'C',count:2,dataset:'C'},{element:'H',count:1,dataset:'H'}]}};
  const r=validate({...files,POTCAR:potcar});assert.equal(r.checks.find(x=>x.name==='Licensed POTCAR').status,'pass');assert(r.blockers.some(x=>x.includes('Converge cutoff')));assert.equal(r.calculationHasRun,false);
  const order=validate({...files,POTCAR:{...potcar,manifest:{...potcar.manifest,species_order:['H','C']}}});assert.equal(order.checks.find(x=>x.name==='Licensed POTCAR').status,'error');
  const bytes=validate({...files,POTCAR:{...potcar,text:potcar.text.replace('VRHFIN = H:','VRHFIN = N:')}});assert.equal(bytes.checks.find(x=>x.name==='Licensed POTCAR').status,'error');
  const variant=validate({...files,POTCAR:{...potcar,text:potcar.text.replace('PAW_PBE C ','PAW_PBE C_sv ')}});assert.equal(variant.checks.find(x=>x.name==='Licensed POTCAR').status,'error');
});
