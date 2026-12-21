const {test}=require('node:test');const assert=require('node:assert/strict');const packer=require('../src/input-draft-package.js');const workflow=require('../src/paper-workflow.js');
const drafts=()=>({INCAR:'ENCUT = 500\n',POSCAR:'# incomplete draft\n',KPOINTS:'3 3 1\n','POTCAR.manifest':'required from licensed local library\n','job.slurm.draft':'# draft only\n','run-manifest.json':JSON.stringify({mode:'draft-not-runnable',calculationHasRun:false,blocking:['validated structure','licensed POTCAR']})});
test('packages all generated text drafts and preserves the blocked run manifest without POTCAR bytes',()=>{
  const result=packer.create(drafts(),workflow.tar);assert.equal(result.name,'surface-calculation-draft.tar');assert.equal(result.status,'draft-not-runnable');assert.equal(result.calculationHasRun,false);assert.equal(result.fileCount,6);assert(result.files.includes('run-manifest.json'));assert(result.omitted.some(x=>x.includes('POTCAR')));assert(result.archive instanceof Uint8Array);assert.equal(result.archive.length%512,0);
});
test('rejects archives without a blocked draft manifest or with licensed potential bytes',()=>{
  assert.throws(()=>packer.create({INCAR:'ENCUT=500'},workflow.tar),/run-manifest/);const live=drafts();live['run-manifest.json']=JSON.stringify({mode:'draft-not-runnable',calculationHasRun:true});assert.throws(()=>packer.create(live,workflow.tar),/blocked/);const licensed=drafts();licensed.POTCAR='licensed data';assert.throws(()=>packer.create(licensed,workflow.tar),/Licensed POTCAR/);
});
test('rejects unsafe paths, binary content, missing archive writers and excessive bundle sizes',()=>{
  const manifest={'run-manifest.json':JSON.stringify({mode:'draft-not-runnable',calculationHasRun:false})};assert.throws(()=>packer.create({...manifest,'../POSCAR':'bad'},workflow.tar),/Unsafe/);assert.throws(()=>packer.create({...manifest,POSCAR:new Uint8Array([1])},workflow.tar),/must be text/);assert.throws(()=>packer.create(drafts()),/archive writer/);const huge={...manifest,POSCAR:'x'.repeat(20*1024*1024+1)};assert.throws(()=>packer.create(huge,workflow.tar),/20 MB/);
});
