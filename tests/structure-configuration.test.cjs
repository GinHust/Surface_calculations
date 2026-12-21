const {test}=require('node:test');const assert=require('node:assert/strict');const {substitute}=require('../src/structure-configuration.js');
const poscar=['Two species','1','4 0 0','0 4 0','0 0 16','C N','2 1','Selective dynamics','Direct','0 0 0 T T F','.5 .5 .5 T T T','.25 .25 .25 T T T'].join('\n');
test('substitutes a selected POSCAR site, preserves geometry and returns the species-regrouping map',()=>{
  const r=substitute(poscar,2,'N'),l=r.text.split('\n');assert.equal(r.fromElement,'C');assert.equal(r.toElement,'N');assert.equal(r.mode,'deterministic-substitution-unrelaxed');assert.deepEqual(l.slice(2,5),poscar.split('\n').slice(2,5));assert.equal(l[5],'C N');assert.equal(l[6],'1 2');assert.equal(l[7],'Selective dynamics');assert.equal(r.oldToNewIndex[2],2);assert.equal(r.oldToNewIndex[3],3);assert.equal(l[10],'.5 .5 .5 T T T');
});
test('removes zero-count species and validates atom indices and element choices',()=>{
  const r=substitute(poscar.replace('2 1','2 1'),3,'C');assert.equal(r.fromElement,'N');assert.equal(r.text.split('\n')[5],'C');assert.equal(r.text.split('\n')[6],'3');assert.throws(()=>substitute(poscar,0,'N'),/atom index/);assert.throws(()=>substitute(poscar,1,'Qq'),/valid element/);assert.throws(()=>substitute(poscar,1,'C'),/already has/);
});
