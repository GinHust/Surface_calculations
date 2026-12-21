const {test}=require('node:test');const assert=require('node:assert/strict');const builder=require('../src/diamond-slab-builder.js');const viewer=require('../src/structure-viewer.js');
test('builds valid POSCARs for the supported diamond facets with explicit bare-slab labels',()=>{
  for(const facet of ['100','110','111']){const m=builder.build({facet,nx:2,ny:2,repeats:3,vacuum:14});assert.equal(viewer.prepareFile(m.name,m.text).format,'vasp');assert(m.text.includes('unrelaxed'));assert.equal(m.atomCount,Number(m.text.split('\n')[6]));assert.equal(m.status,'geometric-starting-slab-unrelaxed-unreconstructed-unpassivated');}
});
test('slab atom counts match the transformed cell volume and in-plane vectors match each Miller normal',()=>{
  const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0),cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  for(const facet of ['100','110','111']){const m=builder.build({facet,nx:2,ny:3,repeats:4}),f=builder.facets[facet],rows=m.text.split('\n').slice(2,5).map(x=>x.trim().split(/\s+/).map(Number)),area=cross(rows[0],rows[1]);assert(Math.abs(dot(rows[0],f.h))<1e-8);assert(Math.abs(dot(rows[1],f.h))<1e-8);assert(dot(area,f.h)>0);assert(m.atomCount>0);}
  assert.equal(builder.build({facet:'100',nx:2,ny:3,repeats:4}).atomCount,192);
  assert.equal(builder.build({facet:'110',nx:2,ny:3,repeats:4}).atomCount,384);
  assert.equal(builder.build({facet:'111',nx:2,ny:3,repeats:4}).atomCount,576);
});
test('thickness, vacuum and fixed bottom layers change only the stated slab model settings',()=>{
  const free=builder.build({facet:'100',repeats:2,vacuum:10}),fixed=builder.build({facet:'100',repeats:2,vacuum:10,fixedBottom:2}),cellLength=m=>Math.hypot(...m.text.split('\n')[4].trim().split(/\s+/).map(Number));assert.equal(free.atomCount,fixed.atomCount);assert(free.text.includes('F F F')===false);assert(fixed.text.includes('F F F'));assert.equal(cellLength(builder.build({facet:'100',repeats:2,vacuum:12}))-cellLength(free),2);assert.throws(()=>builder.build({facet:'100',repeats:2,fixedBottom:100}),/Fixed bottom depth/);
});
test('rejects unsupported facets and unsafe size or parameter requests',()=>{assert.throws(()=>builder.build({facet:'210'}),/Supported diamond facets/);assert.throws(()=>builder.build({nx:9}),/Use a=/);assert.throws(()=>builder.build({a:NaN}),/Use a=/);});
