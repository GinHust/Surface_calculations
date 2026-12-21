const {test}=require('node:test');const assert=require('node:assert/strict');const {parse}=require('../src/vasp-result-parser.js');
test('extracts final explicit TOTEN and relaxation marker with source file line provenance',()=>{
  const r=parse([{name:'OUTCAR',text:'header\n free energy TOTEN = -123.456 eV\nreached required accuracy - stopping structural energy minimisation'}]);
  assert.equal(r.status,'extracted-reported-values');assert.equal(r.energy.value,-123.456);assert.equal(r.energy.line,2);assert.equal(r.relaxationConverged.line,3);assert.equal(r.calculationHasRun,false);
});
test('retains OSZICAR evidence without inventing relaxation convergence',()=>{
  const r=parse([{name:'OSZICAR',text:' 1 F= -.123E+03 E0= -.124E+03\n'}]);assert.equal(r.energy.value,-124);assert.equal(r.energy.marker,'OSZICAR E0 (last electronic step)');assert.equal(r.relaxationConverged,null);
});
test('extracts maximum force from the final OUTCAR force block',()=>{
  const text='TOTAL-FORCE (eV/Angst)\n ----\n 0 0 0 0.3 0.4 0\n 1 1 1 0 0 0.2\n ----';const r=parse([{name:'OUTCAR',text}]);assert.equal(r.maxForce.value,.5);assert.equal(r.maxForce.line,3);
});
test('rejects unsupported files and oversized uploads',()=>{assert.throws(()=>parse([{name:'INCAR',text:'ENCUT=500'}]),/OUTCAR and OSZICAR/);assert.throws(()=>parse([{name:'OUTCAR',text:'x'.repeat(25*1024*1024+1)}]),/25 MB/);});
