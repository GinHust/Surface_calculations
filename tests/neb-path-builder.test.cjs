const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const neb=require('../src/neb-path-builder.js');
const paperModel=require('../src/paper-model.js');
const start=fs.readFileSync('tests/fixtures/POSCAR','utf8');
function endpoint({x=.9,cell=2,order='C H',counts='1 1',flags='F F F\nT T T'}={}){return `Endpoint\n2\n${cell} 0 0\n0 3 0\n0 0 4\n${order}\n${counts}\nSelective dynamics\nDirect\n0.1 0.2 0.3 ${flags.split('\n')[0]}\n${x} 0.2 0.3 ${flags.split('\n')[1]}\n`;}
test('builds five minimum-image interpolated images and POSCAR folders from explicitly reviewed endpoints',()=>{
  const initial=start.replace('0.4 0.2','0.9 0.2'),result=neb.build(initial,endpoint({x:.1}),{images:5,mappingReviewed:true});
  assert.equal(result.images,5);assert.equal(result.atomCount,2);assert.equal(result.status,'draft-not-runnable');
  assert.deepEqual(Object.keys(result.files).filter(x=>/^[0-9]{2}\/POSCAR$/.test(x)),['00/POSCAR','01/POSCAR','02/POSCAR','03/POSCAR','04/POSCAR','05/POSCAR','06/POSCAR']);
  const middle=neb.parse(result.files['03/POSCAR']);assert(Math.abs(middle.atoms[1].xyz[0]-1)<1e-10,'minimum image crosses the periodic boundary through x=1');
  assert.equal(neb.parse(result.files['00/POSCAR']).atoms[1].xyz[0],.9);
  assert.equal(neb.parse(result.files['06/POSCAR']).atoms[1].xyz[0],.1);
  assert.match(result.files['workflow.json'],/"calculationHasRun": false/);assert.match(result.files['INCAR.draft'],/IMAGES = 5/);
  const zip=paperModel.zipStore(Object.entries(result.files).map(([name,text])=>['NEB/'+name,text]));assert.equal(zip[0],0x50);assert.equal(zip[1],0x4b);assert(new TextDecoder().decode(zip).includes('NEB/05/POSCAR'));
});
test('requires reviewed index mapping and identical cells, species blocks and selective flags',()=>{
  assert.throws(()=>neb.build(start,endpoint(),{mappingReviewed:false}),/reviewed one-to-one mapping/);
  assert.throws(()=>neb.build(start,endpoint({cell:2.01}),{mappingReviewed:true}),/cells differ/);
  assert.throws(()=>neb.build(start,endpoint({order:'H C'}),{mappingReviewed:true}),/species order/);
  assert.throws(()=>neb.build(start,endpoint({flags:'F F F\nF F F'}),{mappingReviewed:true}),/flags must match/);
});
test('refuses unsupported image counts and malformed endpoint coordinates',()=>{
  assert.throws(()=>neb.build(start,endpoint(),{images:0,mappingReviewed:true}),/1–20/);
  assert.throws(()=>neb.build(start,endpoint().replace('0.9 0.2','bad 0.2'),{images:5,mappingReviewed:true}),/Invalid coordinate/);
});
test('normalizes three-component Cartesian POSCAR scaling into equivalent direct coordinates',()=>{
  const cart='Scaled cartesian\n2 3 4\n1 0 0\n0 1 0\n0 0 1\nC H\n1 1\nCartesian\n0.2 0.3 0.4\n0.8 0.6 0.4\n',p=neb.parse(cart);
  assert.deepEqual(p.cell,[[2,0,0],[0,3,0],[0,0,4]]);assert(Math.abs(p.atoms[0].xyz[0]-.2)<1e-12);assert(Math.abs(p.atoms[0].xyz[1]-.3)<1e-12);assert(Math.abs(p.atoms[0].xyz[2]-.4)<1e-12);
});
