const {test}=require('node:test');
const assert=require('node:assert/strict');
const {File}=require('node:buffer');
const {gzipSync}=require('node:zlib');
const fs=require('node:fs');
const path=require('node:path');
const {parsePOSCAR,identify,assemble}=require('../src/potcar-builder.js');
const bytes=(el,variant=el)=>Buffer.from(`VRHFIN =${el}: synthetic\nTITEL = PAW_PBE ${variant} test\nEnd of Dataset\n`);
function entry(el,variant=el,content=bytes(el,variant)){
  return identify(new File([gzipSync(content)],`POTCAR.${variant}.gz`));
}
test('POSCAR species order and repeated blocks are retained',()=>{
  assert.deepEqual(parsePOSCAR('test\n1\n1 0 0\n0 1 0\n0 0 1\nN C N\n1 3 2\nDirect'),{species:['N','C','N'],counts:[1,3,2]});
  assert.throws(()=>parsePOSCAR('test\n1\n1 0 0\n0 1 0\n0 0 1\n1 3\nDirect'),/no element symbols/);
});
test('gzip and folder layouts identify dataset variants',()=>{
  assert.equal(entry('C').dataset,'C');
  assert.equal(entry('Si','Si_sv').dataset,'Si_sv');
  assert.equal(identify({name:'POTCAR',webkitRelativePath:'lib/Si_sv/POTCAR'}).dataset,'Si_sv');
  assert.equal(identify({name:'POTCAR.gz',webkitRelativePath:'lib/C/POTCAR.gz'}).dataset,'C');
  assert.equal(identify({name:'README.txt'}),null);
});
test('assembly decompresses once per species block, not per atom',async()=>{
  const model={species:['N','C','N'],counts:[1,3,2]};
  const built=await assemble(model,[entry('C'),entry('N')],['N','C','N']);
  assert.deepEqual(Buffer.from(await built.blob.arrayBuffer()),Buffer.concat([bytes('N'),bytes('C'),bytes('N')]));
  assert.equal(built.text,Buffer.concat([bytes('N'),bytes('C'),bytes('N')]).toString());
  assert.deepEqual(built.manifest.species_order,model.species);
});
test('variants are explicit and wrong identities, missing or duplicate data fail',async()=>{
  const model={species:['Si'],counts:[2]};
  const built=await assemble(model,[entry('Si','Si_sv')],['Si_sv']);
  assert.equal(built.manifest.datasets[0].dataset,'Si_sv');
  await assert.rejects(assemble(model,[entry('Si','Si_sv')],[]),/Missing/);
  await assert.rejects(assemble(model,[entry('Si'),entry('Si')],[]),/Multiple/);
  await assert.rejects(assemble(model,[entry('Si','Si',bytes('C'))],[]),/identity/);
  await assert.rejects(assemble(model,[entry('Si')],['C']),/Variant/);
  await assert.rejects(assemble(model,[identify(new File(['bad gzip'],'POTCAR.Si.gz'))],[]));
});
test('build integrates module and host into every exported page',()=>{
  const potcarSource=fs.readFileSync(path.join(__dirname,'..','src/potcar-builder.js'),'utf8');
  assert.match(potcarSource,/licensed PAW library selected from this computer/);
  assert.doesNotMatch(potcarSource,/C:\\\\Users\\\\DELL/);
  for(const file of ['index.html','site/index.html','docs/index.html']){
    const text=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
    assert.ok(text.includes('SurfacePotcarBuilder'));
    assert.ok(text.includes('SurfaceNEBPathBuilder'));
    assert.ok(text.includes('SurfaceHydrogenAbstractionBuilder'));
    assert.ok(text.includes('sl-potcar-host'));
    assert.ok(!text.includes('__POTCAR_BUILDER_JS__'));
      assert.ok(text.includes('SurfaceScientificProblemParser'));
      assert.ok(text.includes('sl-scientific-problem-host'));
    assert.ok(text.includes('SurfaceInputDraftPackage'));
    assert.ok(text.includes('Download complete draft package (.tar)'));
    assert.ok(text.includes('SurfaceHydrogenatedSurfaceBuilder'));
    assert.ok(text.includes('Generate a hydrogenated diamond (100)-(2×1) slab'));
    assert.ok(!text.includes('C:\\Users\\DELL'));
  }
});
test('panel selects local files, builds, and invalidates downloads on release changes',async()=>{
  const {create}=require('../src/potcar-builder.js');
  const events={}, host={innerHTML:'',addEventListener(k,fn){events[k]=fn;},removeEventListener(){}};
  let builtValue=null;create({onBuilt(value){builtValue=value;}}).mount(host);
  const change=(pc,files=[],value='')=>events.change({target:{dataset:{pc},files,value,hasAttribute:()=>false}});
  const input=new File(['test\n1\n1 0 0\n0 1 0\n0 0 1\nC H\n2 1\nDirect'],'POSCAR');
  await change('poscar',[input]);
  const files=['C','H'].map(el=>{
    const f=entry(el).file;
    Object.defineProperty(f,'webkitRelativePath',{value:'MY_PSP/POT_GGA_PAW_PBE_54/'+f.name});
    return f;
  });
  await change('library',files);
  await events.click({target:{closest:()=>({dataset:{pcAction:'build'}})}});
  assert.equal(builtValue.manifest.species_order.join(' '),'C H');assert.match(builtValue.text,/VRHFIN =H:/);
  assert.ok(host.innerHTML.includes('POTCAR ready. Order: C → H'));
  assert.ok(host.innerHTML.includes('Download POTCAR'));
  await change('release',[],'POT_GGA_PAW_PBE');
  assert.equal(builtValue,null);
  assert.ok(!host.innerHTML.includes('Download POTCAR'));
  assert.ok(host.innerHTML.includes('0 potential files'));
  await change('poscar',[new File(['bad'],'POSCAR')]);
  assert.ok(host.innerHTML.includes('Invalid POSCAR'));
});
test('panel follows the active POSCAR automatically and clears stale built data when its structure changes',()=>{
  const {create}=require('../src/potcar-builder.js'),events={},host={innerHTML:'',addEventListener(k,fn){events[k]=fn;},removeEventListener(){}};
  const panel=create();panel.mount(host);
  panel.setPOSCAR('Current POSCAR','test\n1\n1 0 0\n0 1 0\n0 0 1\nN C\n1 2\nDirect\n0 0 0\n0 0 0\n0 0 0\n');
  assert(host.innerHTML.includes('Current POSCAR'));assert(host.innerHTML.includes('N / 1'));assert(host.innerHTML.includes('C / 2'));
  panel.setPOSCAR('Changed POSCAR','test\n1\n1 0 0\n0 1 0\n0 0 1\nC\n3\nDirect\n0 0 0\n0 0 0\n0 0 0\n');
  assert(host.innerHTML.includes('Changed POSCAR'));assert(!host.innerHTML.includes('Download POTCAR'));
});
