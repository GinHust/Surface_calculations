const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validate}=require('../src/vasp-input-validator.js');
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
