const {test}=require('node:test');const assert=require('node:assert/strict');const {substitute,insertAtom,removeAtom,moveAtom}=require('../src/structure-configuration.js');
const poscar=['Two species','1','4 0 0','0 4 0','0 0 16','C N','2 1','Selective dynamics','Direct','0 0 0 T T F','.5 .5 .5 T T T','.25 .25 .25 T T T'].join('\n');
test('substitutes a selected POSCAR site, preserves geometry and returns the species-regrouping map',()=>{
  const r=substitute(poscar,2,'N'),l=r.text.split('\n');assert.equal(r.fromElement,'C');assert.equal(r.toElement,'N');assert.equal(r.mode,'deterministic-substitution-unrelaxed');assert.deepEqual(l.slice(2,5),poscar.split('\n').slice(2,5));assert.equal(l[5],'C N');assert.equal(l[6],'1 2');assert.equal(l[7],'Selective dynamics');assert.equal(r.oldToNewIndex[2],2);assert.equal(r.oldToNewIndex[3],3);assert.equal(l[10],'.5 .5 .5 T T T');
});
test('removes zero-count species and validates atom indices and element choices',()=>{
  const r=substitute(poscar.replace('2 1','2 1'),3,'C');assert.equal(r.fromElement,'N');assert.equal(r.text.split('\n')[5],'C');assert.equal(r.text.split('\n')[6],'3');assert.throws(()=>substitute(poscar,0,'N'),/atom index/);assert.throws(()=>substitute(poscar,1,'Qq'),/valid element/);assert.throws(()=>substitute(poscar,1,'C'),/already has/);
});
test('inserts an atom only at explicit coordinates and records regrouped indices',()=>{
  const r=insertAtom(poscar,'H',[.3,.4,.5]),l=r.text.split('\n');assert.equal(r.insertedElement,'H');assert.equal(r.newAtomIndex,4);assert.deepEqual(r.coordinates,[.3,.4,.5]);assert.equal(l[5],'C N H');assert.equal(l[6],'2 1 1');assert.equal(l.at(-1),'0.3 0.4 0.5 T T T');assert.equal(r.mode,'user-coordinate-insertion-unrelaxed');
});
test('rejects missing or non-finite insertion coordinates',()=>{assert.throws(()=>insertAtom(poscar,'H',[0,1]),/three finite/);assert.throws(()=>insertAtom(poscar,'H',[0,NaN,1]),/three finite/);});
test('removes an explicitly selected atom, drops empty species blocks and maps remaining POSCAR indices',()=>{
  const withHydrogen=['Diamond slab','1','4 0 0','0 4 0','0 0 16','C H','2 2','Selective dynamics','Cartesian','0 0 1 F F F','1 1 2 T T T','0 0 3 T T T','1 1 4 T T T'].join('\n');
  const r=removeAtom(withHydrogen,3),l=r.text.split('\n');assert.equal(r.removedElement,'H');assert.equal(r.removedInputIndex,3);assert.equal(r.atomCount,3);assert.equal(l[5],'C H');assert.equal(l[6],'2 1');assert.equal(r.oldToNewIndex[1],1);assert.equal(r.oldToNewIndex[2],2);assert.equal(r.oldToNewIndex[4],3);assert.equal(l[11],'1 1 4 T T T');assert.equal(r.mode,'user-selected-atom-removal-unrelaxed');
  const afterOne=removeAtom(withHydrogen,1),allH=removeAtom(afterOne.text,1);assert.equal(allH.text.split('\n')[5],'H');assert.equal(allH.text.split('\n')[6],'2');assert.throws(()=>removeAtom(withHydrogen,0),/atom index/);assert.throws(()=>removeAtom(['One atom','1','4 0 0','0 4 0','0 0 16','C','1','Direct','0 0 0'].join('\n'),1),/At least one atom/);
});
test('moves only the selected site, preserves selective flags and respects Cartesian POSCAR scale',()=>{
  const direct=moveAtom(poscar,2,[.1,.2,.3]),d=direct.text.split('\n'),coords=d[10].split(/\s+/).slice(0,3).map(Number);assert.equal(direct.movedElement,'C');assert.equal(direct.coordinateMode,'fractional');assert.deepEqual(coords,[.1,.2,.3]);assert.equal(d[9],'0 0 0 T T F');assert.equal(direct.oldToNewIndex[3],3);
  const cart=['Scaled cartesian','2','4 0 0','0 4 0','0 0 16','C H','1 1','Selective dynamics','Cartesian','0 0 0 T F T','1 1 1 F F F'].join('\n');const moved=moveAtom(cart,2,[4,6,8]),l=moved.text.split('\n');assert.deepEqual(l[10].split(/\s+/).slice(0,3).map(Number),[2,3,4]);assert.deepEqual(l[10].split(/\s+/).slice(3),['F','F','F']);assert.deepEqual(moved.coordinates,[4,6,8]);assert.equal(moved.coordinateMode,'angstrom');
  assert.throws(()=>moveAtom(cart,0,[1,2,3]),/atom index/);assert.throws(()=>moveAtom(cart,1,[1,Infinity,3]),/three finite/);
});
test('shows 1-based POSCAR species ranges and defaults removal to the first hydrogen atom',()=>{
  const source=['Surface','1','4 0 0','0 4 0','0 0 16','C H','2 1','Direct','0 0 0','.5 .5 .5','.25 .25 .25'].join('\n'),host={innerHTML:'',addEventListener(){}};require('../src/structure-configuration.js').create({initial:{source:{name:'surface.vasp',text:source}}}).mount(host);assert.match(host.innerHTML,/POSCAR index ranges: C 1–2 · H 3–3/);assert.match(host.innerHTML,/data-sc-remove-index value="3"/);
});
