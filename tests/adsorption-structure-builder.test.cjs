const {test}=require('node:test');
const assert=require('node:assert/strict');
const neb=require('../src/neb-path-builder.js');
const builder=require('../src/adsorption-structure-builder.js');
const poscar='Test surface\n1\n10 0 0\n0 10 0\n0 0 20\nC H\n1 1\nSelective dynamics\nDirect\n0.5 0.5 0.5 F F F\n0.5 0.5 0.5545 T T T\n';
test('defines matched clean, combined and isolated CH3 structures with explicit atom balance',()=>{
 const r=builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2});
 const clean=neb.parse(r.clean),combined=neb.parse(r.combined),gas=neb.parse(r.adsorbate);
 assert.equal(r.status,'unrelaxed-starting-geometry-drafts');assert.equal(r.calculationHasRun,false);
 assert.deepEqual(clean.counts,[1,0]);assert.deepEqual(combined.species,['C','H']);assert.deepEqual(combined.counts,[2,3]);assert.deepEqual(gas.species,['C','H']);assert.deepEqual(gas.counts,[1,3]);
 assert.equal(r.mapping.surfaceCarbonIndex,1);assert.equal(r.mapping.removedHydrogenIndex,2);
 assert(Math.abs(Math.hypot(...combined.cell.map((row,k)=>row.reduce((s,x,j)=>s+x*(combined.atoms[1].xyz[j]-combined.atoms[0].xyz[j]),0)))-1.54)<1e-8);
 assert(r.limitations.some(x=>x.includes('not a paper-derived')));
});
test('requires explicit carbon and bonded passivating hydrogen indices and valid starting distances',()=>{
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:2,passivatingHydrogenIndex:1}),/valid 1-based/);
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:1}),/valid 1-based/);
 assert.throws(()=>builder.build(poscar.replace('0.5545','0.60'),{surfaceCarbonIndex:1,passivatingHydrogenIndex:2}),/actual bonded pair/);
 assert.throws(()=>builder.build(poscar,{surfaceCarbonIndex:1,passivatingHydrogenIndex:2,cc_A:3}),/Review C–C/);
});
