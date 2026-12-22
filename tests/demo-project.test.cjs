const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const project=require('../src/demo-project.js');
const surfaces=require('../src/hydrogenated-surface-builder.js');
const viewer=require('../src/structure-viewer.js');

test('guided demo builds the eight-plane H-terminated diamond (100)-(2x1) relaxation model deterministically',()=>{
  const demo=project.hydrogenatedDiamondRelaxation(surfaces),parsed=viewer.parseEditablePOSCAR(demo.structure.text);
  assert.equal(demo.id,'demo-diamond-100-2x1-surface-relaxation');assert.equal(demo.engine,'VASP');assert.equal(demo.task,'relax');assert.equal(demo.cutoff,600);assert.deepEqual(demo.relaxKpoints,[3,3,1]);assert.equal(demo.vacuum,15);assert.equal(demo.layers,8);assert.equal(demo.base,2);assert.equal(demo.calculationHasRun,false);assert.equal(demo.execution,'demo-only');
  assert.equal(demo.structure.carbonLayers,8);assert.equal(demo.structure.fixedBottomLayers,2);assert.equal(parsed.species.join(' '),'C H');assert.equal(parsed.selective,true);assert(parsed.flags.slice(0,demo.structure.counts.C).filter(flags=>flags.every(flag=>!flag)).length>0);assert.match(demo.structure.mode,/unrelaxed/);
});

test('guided demo requires the deterministic slab builder instead of inventing atom coordinates',()=>{
  assert.throws(()=>project.hydrogenatedDiamondRelaxation(null),/builder is unavailable/);
});

test('guided surface example is wired to the app and both standalone page builders',()=>{
  const app=fs.readFileSync(require.resolve('../src/app.html'),'utf8'),python=fs.readFileSync(require.resolve('../tools/build.py'),'utf8'),node=fs.readFileSync(require.resolve('../tools/build.mjs'),'utf8');
  assert.match(app,/data-action="load-demo-project"/);assert.match(app,/SurfaceDemoProject\.hydrogenatedDiamondRelaxation\(SurfaceHydrogenatedSurfaceBuilder\)/);assert.match(app,/__DEMO_PROJECT_JS__/);assert.match(python,/__DEMO_PROJECT_JS__/);assert.match(node,/\['DEMO_PROJECT','demo-project'\]/);
});
