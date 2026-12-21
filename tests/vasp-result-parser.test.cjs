const {test}=require('node:test');const assert=require('node:assert/strict');const {parse}=require('../src/vasp-result-parser.js');
test('extracts final explicit TOTEN and relaxation marker with source file line provenance',()=>{
  const r=parse([{name:'OUTCAR',text:'header\n free energy TOTEN = -123.456 eV\nreached required accuracy - stopping structural energy minimisation'}]);
  assert.equal(r.status,'extracted-reported-values');assert.equal(r.energy.value,-123.456);assert.equal(r.energy.line,2);assert.equal(r.relaxationConverged.line,3);assert.equal(r.calculationHasRun,false);
});
test('retains OSZICAR evidence without inventing relaxation convergence',()=>{
  const r=parse([{name:'OSZICAR',text:' 1 F= -.123E+03 E0= -.124E+03\n'}]);assert.equal(r.energy,null);assert.equal(r.relaxationConverged,null);assert.equal(r.status,'incomplete-no-total-energy-marker');
});
test('rejects unsupported files and oversized uploads',()=>{assert.throws(()=>parse([{name:'INCAR',text:'ENCUT=500'}]),/OUTCAR and OSZICAR/);assert.throws(()=>parse([{name:'OUTCAR',text:'x'.repeat(25*1024*1024+1)}]),/25 MB/);});
