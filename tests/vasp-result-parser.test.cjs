const {test}=require('node:test');const assert=require('node:assert/strict');const {parse,create}=require('../src/vasp-result-parser.js');
const poscarRows=counts=>Array.from({length:counts.split(/\s+/).map(Number).reduce((sum,value)=>sum+value,0)},(_,index)=>`${index/10} 0 0`);
test('extracts final explicit TOTEN and relaxation marker with source file line provenance',()=>{
  const r=parse([{name:'OUTCAR',text:'header\n free energy TOTEN = -123.456 eV\nreached required accuracy - stopping structural energy minimisation'}]);
  assert.equal(r.status,'extracted-reported-values');assert.equal(r.energy.value,-123.456);assert.equal(r.energy.line,2);assert.equal(r.relaxationConverged.line,3);assert.equal(r.calculationHasRun,false);
});
test('retains OSZICAR evidence without inventing relaxation convergence',()=>{
  const r=parse([{name:'OSZICAR',text:' 1 F= -.123E+03 E0= -.124E+03\n'}]);assert.equal(r.energy.value,-124);assert.equal(r.energy.marker,'OSZICAR E0 (last electronic step)');assert.equal(r.relaxationConverged,null);
});
test('distinguishes electronic EDIFF convergence from ionic relaxation convergence',()=>{
  const r=parse([{name:'static/OUTCAR',text:'free energy TOTEN = -10 eV\naborting loop because EDIFF is reached'}]);assert.equal(r.files[0].electronicConverged.line,2);assert.equal(r.files[0].relaxationConverged,null);
});
test('extracts maximum force from the final OUTCAR force block',()=>{
  const text='TOTAL-FORCE (eV/Angst)\n ----\n 0 0 0 0.3 0.4 0\n 1 1 1 0 0 0.2\n ----\nTOTAL-FORCE (eV/Angst)\n ----\n 0 0 0 0.03 0.04 0\n ----';const r=parse([{name:'OUTCAR',text}]);assert.equal(r.maxForce.value,.05);assert.equal(r.maxForce.line,8);assert.deepEqual(r.files[0].forceSteps.map(point=>point.value),[.5,.05]);
});
test('renders energy and force convergence plots from uploaded OUTCAR marker series',()=>{
  const text='free energy TOTEN = -10 eV\nTOTAL-FORCE (eV/Angst)\n ----\n 0 0 0 0.3 0.4 0\n ----\nfree energy TOTEN = -10.2 eV\nTOTAL-FORCE (eV/Angst)\n ----\n 0 0 0 0.03 0.04 0\n ----';const result=parse([{name:'OUTCAR',text}]),handlers={},host={innerHTML:'',addEventListener:(type,handler)=>handlers[type]=handler};create({initial:result}).mount(host);assert.match(host.innerHTML,/reported energy markers/);assert.match(host.innerHTML,/maximum force by force block/);assert.equal((host.innerHTML.match(/<svg /g)||[]).length,2);assert.match(host.innerHTML,/-10\.2/);assert.match(host.innerHTML,/\.05/);
});
test('extracts explicit real vibrational modes and labels the one-half mode-energy sum for review',()=>{
  const text=['Eigenvectors and eigenvalues of the dynamical matrix','----------------------------------------------------',' 1 f  =   14.329944 THz    90.037693 2PiTHz   477.995462 cm-1    59.263905 meV',' 2 f  =   20.000000 THz   125.663706 2PiTHz   666.666667 cm-1    82.710000 meV'].join('\n');
  const r=parse([{name:'OUTCAR',text}]);assert.equal(r.vibrationalAnalysis.modes.length,2);assert.equal(r.vibrationalAnalysis.modes[0].frequency_cm1,477.995462);assert.equal(r.vibrationalAnalysis.zpe,0.07098695);assert.equal(r.vibrationalAnalysis.zpeStatus,'reported-real-mode-sum-needs-scope-review');assert.equal(r.files[0].vibrationalAnalysis.modes[1].line,4);
});
test('withholds the ZPE estimate whenever an explicit imaginary OUTCAR mode is present',()=>{
  const text=['Eigenvectors and eigenvalues of the dynamical matrix',' 1 f/i=   7.234000 THz   45.448000 2PiTHz   241.310000 cm-1    29.920000 meV',' 2 f  =  20.000000 THz  125.663706 2PiTHz   666.666667 cm-1    82.710000 meV'].join('\n');
  const r=parse([{name:'OUTCAR',text}]);assert.equal(r.vibrationalAnalysis.imaginaryModeCount,1);assert.equal(r.vibrationalAnalysis.zpe,null);assert.equal(r.vibrationalAnalysis.modes[0].type,'imaginary');
});
test('computes a labeled image-path electronic barrier without claiming a verified transition state',()=>{
  const poscar=['image','1','4 0 0','0 4 0','0 0 15','C H','1 1','Direct','0 0 0','0.5 0.5 0.5'].join('\n'),outcar=e=>'ENCUT = 500 eV\nPREC = Accurate\nGGA = PE\nISPIN = 2\nISMEAR = 0\nSIGMA = 0.05\nEDIFF = 1E-6\nTITEL = PAW_PBE C 08Apr2002\nTITEL = PAW_PBE H 15Jun2001\nfree energy TOTEN = '+e+' eV\nreached required accuracy - stopping structural energy minimisation',kpoints=['shared mesh','0','Gamma','1 1 1','0 0 0'].join('\n');
  const r=parse([{name:'00/OUTCAR',text:outcar(-10)},{name:'01/OUTCAR',text:outcar(-9.2)},{name:'02/OUTCAR',text:outcar(-9.7)},{name:'00/POSCAR',text:poscar},{name:'01/POSCAR',text:poscar},{name:'02/POSCAR',text:poscar},{name:'KPOINTS',text:kpoints}]);
  assert.equal(r.pathAnalysis.forwardBarrier_eV,.8);assert.equal(r.pathAnalysis.reverseBarrier_eV,.5);assert.equal(r.pathAnalysis.reactionEnergy_eV,.3);assert.equal(r.pathAnalysis.images.length,3);assert.equal(r.pathAnalysis.method.sharedOutcarTags.ENCUT,500);assert.equal(r.pathAnalysis.method.kpoints.file,'KPOINTS');assert.match(r.pathAnalysis.tsStatus,/candidate-maximum-only/);const host={innerHTML:'',addEventListener(){}};create({initial:r}).mount(host);assert.match(host.innerHTML,/NEB electronic energy profile relative to image 00/);assert.match(host.innerHTML,/eV relative to image 00/);assert.match(host.innerHTML,/Shared OUTCAR tags:/);assert.match(host.innerHTML,/Effective KPOINTS: gamma 1 × 1 × 1/);
});
test('withholds barrier estimates when image convergence markers or POSCARs are incomplete',()=>{
  const outcar=e=>'free energy TOTEN = '+e+' eV',r=parse([{name:'00/OUTCAR',text:outcar(-10)},{name:'01/OUTCAR',text:outcar(-9.2)},{name:'02/OUTCAR',text:outcar(-9.7)}]);
  assert.equal(r.pathAnalysis,null);assert.match(r.pathAnalysisIssue,/POSCAR for every image OUTCAR/);assert.equal(r.energyRecordCount,3);
  const poscar=['image','1','4 0 0','0 4 0','0 0 15','C','1','Direct','0 0 0'].join('\n'),p=parse([{name:'00/OUTCAR',text:outcar(-10)},{name:'01/OUTCAR',text:outcar(-9.2)},{name:'02/OUTCAR',text:outcar(-9.7)},{name:'00/POSCAR',text:poscar},{name:'01/POSCAR',text:poscar},{name:'02/POSCAR',text:poscar}]);
  assert.equal(p.pathAnalysis,null);assert.match(p.pathAnalysisIssue,/required-accuracy/);
});
test('withholds path barriers when numeric image folders contain a gap',()=>{
  const r=parse([{name:'00/OUTCAR',text:'free energy TOTEN = -1.0 eV'},{name:'02/OUTCAR',text:'free energy TOTEN = -0.5 eV'},{name:'03/OUTCAR',text:'free energy TOTEN = -0.6 eV'}]);assert.equal(r.pathAnalysis,null);assert.match(r.pathAnalysisIssue,/contiguous/);
});
test('does not call endpoint-only two-image data an NEB barrier path',()=>{
  const r=parse([{name:'00/OUTCAR',text:'free energy TOTEN = -1.0 eV'},{name:'01/OUTCAR',text:'free energy TOTEN = -0.5 eV'}]);assert.equal(r.pathAnalysis,null);assert.match(r.pathAnalysisIssue,/at least one intermediate image/);
});
test('withholds path summary if uploaded image POSCAR cells or species ordering differ',()=>{
  const poscar=(species)=>['image','1','4 0 0','0 4 0','0 0 15',species,'1 1','Direct','0 0 0','0.5 0.5 0.5'].join('\n');
  const files=[{name:'00/OUTCAR',text:'free energy TOTEN = -1.0 eV'},{name:'01/OUTCAR',text:'free energy TOTEN = -0.5 eV'},{name:'02/OUTCAR',text:'free energy TOTEN = -0.6 eV'},{name:'00/POSCAR',text:poscar('C N')},{name:'01/POSCAR',text:poscar('N C')},{name:'02/POSCAR',text:poscar('C N')}];
  const r=parse(files);assert.equal(r.pathAnalysis,null);assert.match(r.pathAnalysisIssue,/species order/);
});
test('withholds NEB barriers when image methods, PAW titles or effective KPOINTS differ',()=>{
  const poscar=['image','1','4 0 0','0 4 0','0 0 15','C H','1 1','Direct','0 0 0','0.5 0.5 0.5'].join('\n'),out=(energy,encut=500,c='PAW_PBE C 08Apr2002')=>`ENCUT = ${encut} eV\nPREC = Accurate\nGGA = PE\nISPIN = 2\nISMEAR = 0\nSIGMA = 0.05\nEDIFF = 1E-6\nTITEL = ${c}\nTITEL = PAW_PBE H 15Jun2001\nfree energy TOTEN = ${energy} eV\nreached required accuracy - stopping structural energy minimisation`,kp=mesh=>['mesh','0','Gamma',mesh,'0 0 0'].join('\n');
  const files=[{name:'00/OUTCAR',text:out(-10)},{name:'01/OUTCAR',text:out(-9)},{name:'02/OUTCAR',text:out(-9.5)},{name:'00/POSCAR',text:poscar},{name:'01/POSCAR',text:poscar},{name:'02/POSCAR',text:poscar},{name:'KPOINTS',text:kp('1 1 1')}];
  files[1].text=out(-9,600);assert.equal(parse(files).pathAnalysis,null);assert.match(parse(files).pathAnalysisIssue,/ENCUT differs/);
  files[1].text=out(-9,500,'PAW_PBE C 06Sep2000');assert.equal(parse(files).pathAnalysis,null);assert.match(parse(files).pathAnalysisIssue,/POTCAR TITEL identities differ/);
  files[1].text=out(-9);files.push({name:'01/KPOINTS',text:kp('2 1 1')});assert.equal(parse(files).pathAnalysis,null);assert.match(parse(files).pathAnalysisIssue,/effective KPOINTS/);
  files.pop();files.push({name:'01/POSCAR',text:poscar});assert.equal(parse(files).pathAnalysis,null);assert.match(parse(files).pathAnalysisIssue,/duplicate POSCAR/);
});
test('withholds mixed NEB roots and images without an explicit final energy',()=>{
  const poscar=['image','1','4 0 0','0 4 0','0 0 15','C','1','Direct','0 0 0'].join('\n'),out=energy=>`ENCUT = 500 eV\nPREC = Accurate\nGGA = PE\nISPIN = 2\nISMEAR = 0\nSIGMA = 0.05\nEDIFF = 1E-6\nTITEL = PAW_PBE C 08Apr2002\n${energy===null?'':'free energy TOTEN = '+energy+' eV\n'}reached required accuracy - stopping structural energy minimisation`,kp=['mesh','0','Gamma','1 1 1','0 0 0'].join('\n');
  const mixed=parse([{name:'path-a/00/OUTCAR',text:out(-2)},{name:'path-a/00/POSCAR',text:poscar},{name:'path-b/01/OUTCAR',text:out(-1)},{name:'path-b/01/POSCAR',text:poscar},{name:'path-a/KPOINTS',text:kp},{name:'path-b/KPOINTS',text:kp}]);assert.equal(mixed.pathAnalysis,null);assert.match(mixed.pathAnalysisIssue,/one NEB directory/);
  const missing=parse([{name:'00/OUTCAR',text:out(-2)},{name:'01/OUTCAR',text:out(null)},{name:'02/OUTCAR',text:out(-1.5)},{name:'00/POSCAR',text:poscar},{name:'01/POSCAR',text:poscar},{name:'02/POSCAR',text:poscar},{name:'KPOINTS',text:kp}]);assert.equal(missing.pathAnalysis,null);assert.match(missing.pathAnalysisIssue,/final explicit TOTEN/);
});
test('compares POSCAR cells after negative target-volume and anisotropic three-component scaling',()=>{
  const out=energy=>`ENCUT = 500 eV\nPREC = Accurate\nGGA = PE\nISPIN = 2\nISMEAR = 0\nSIGMA = 0.05\nEDIFF = 1E-6\nTITEL = PAW_PBE C 08Apr2002\nfree energy TOTEN = ${energy} eV\nreached required accuracy - stopping structural energy minimisation`,pos=(scale,cell=['4 0 0','0 4 0','0 0 15'])=>['scaled cell',scale,...cell,'C','1','Direct','0 0 0'].join('\n'),kp=['mesh','0','Gamma','1 1 1','0 0 0'].join('\n');
  const files=[{name:'00/OUTCAR',text:out(-2)},{name:'01/OUTCAR',text:out(-1)},{name:'02/OUTCAR',text:out(-1.5)},{name:'00/POSCAR',text:pos('-1920')},{name:'01/POSCAR',text:pos('2 3 2',['4 0 0','0 2.666666666666667 0','0 0 15'])},{name:'02/POSCAR',text:pos('-1920')},{name:'KPOINTS',text:kp}];
  assert.ok(parse(files).pathAnalysis);files[3].text=pos('2 3 3',['4 0 0','0 2.666666666666667 0','0 0 11']);assert.equal(parse(files).pathAnalysis,null);assert.match(parse(files).pathAnalysisIssue,/cells differ/);
});
test('rejects unsupported files and oversized uploads',()=>{assert.throws(()=>parse([{name:'INCAR',text:'ENCUT=500'}]),/vasprun\.xml files are supported/);assert.throws(()=>parse([{name:'OUTCAR',text:'x'.repeat(25*1024*1024+1)}]),/25 MB/);});
test('extracts the final vasprun.xml electronic free energy with file and line provenance',()=>{
  const xml=['<?xml version="1.0"?>','<modeling>','<calculation><energy><i name="e_fr_energy" type="float"> -10.125 </i></energy></calculation>','<calculation><energy><i name="e_fr_energy" type="float"> -9.875E+00 </i><i name="e_wo_entrp">-9.8</i></energy></calculation>','</modeling>'].join('\n'),r=parse([{name:'run/vasprun.xml',text:xml}]);assert.equal(r.energy.value,-9.875);assert.equal(r.energy.file,'run/vasprun.xml');assert.equal(r.energy.line,4);assert.equal(r.energy.marker,'vasprun.xml final calculation e_fr_energy');assert.equal(r.files[0].kind,'vasprun.xml');assert.equal(r.calculationHasRun,false);
});
test('rejects unsafe or structurally invalid vasprun XML without evaluating entities',()=>{
  assert.throws(()=>parse([{name:'vasprun.xml',text:'<!DOCTYPE x [<!ENTITY secret "x">]><modeling/>'}]),/document types or entities/);assert.throws(()=>parse([{name:'vasprun.xml',text:'<html>not VASP</html>'}]),/modeling root/);
});
test('computes adsorption energy from explicit balanced and converged three-run references',()=>{
  const pos=(species,counts,cell='4 0 0|0 4 0|0 0 15')=>['model','1',...cell.split('|'),species,counts,'Direct',...poscarRows(counts)].join('\n');
  const kp=(mesh,mode='Monkhorst-Pack')=>['Reference mesh','0',mode,mesh,'0 0 0'].join('\n');
  const out=(e,titles=['PAW_PBE C 08Apr2002'])=>`ENCUT = 500.0000 eV\nPREC = Accurate\nGGA = PE\nISPIN = 2\nISMEAR = 0\nSIGMA = 0.050000\nEDIFF = 1E-6\n${titles.map(title=>'TITEL = '+title).join('\n')}\nfree energy TOTEN = ${e} eV\naborting loop because EDIFF is reached\nreached required accuracy - stopping structural energy minimisation`;
  const r=parse([
    {name:'adsorption/clean/OUTCAR',text:out(-10,['PAW_PBE C 08Apr2002'])},{name:'adsorption/clean/POSCAR',text:pos('C','2')},{name:'adsorption/clean/KPOINTS',text:kp('3 3 1')},
    {name:'adsorption/adsorbate/OUTCAR',text:out(-.5,['PAW_PBE H 15Jun2001'])},{name:'adsorption/adsorbate/POSCAR',text:pos('H','1','8 0 0|0 8 0|0 0 20')},{name:'adsorption/adsorbate/KPOINTS',text:kp('1 1 1','Gamma')},
    {name:'adsorption/combined/OUTCAR',text:out(-11,['PAW_PBE C 08Apr2002','PAW_PBE H 15Jun2001'])},{name:'adsorption/combined/POSCAR',text:pos('C H','2 1')},{name:'adsorption/combined/KPOINTS',text:kp('3 3 1')}
  ]);
  assert.equal(r.adsorptionAnalysis.value_eV,-.5);assert.equal(r.adsorptionAnalysis.formula,'E_ads = E(combined) − E(clean slab) − E(isolated adsorbate)');assert.equal(r.adsorptionAnalysis.references.combined.composition.C,2);assert.deepEqual(r.adsorptionAnalysis.method.sharedOutcarTags.ISPIN,2);assert.equal(r.adsorptionAnalysis.references.combined.file,'adsorption/combined/OUTCAR');const host={innerHTML:'',addEventListener(){}};create({initial:r}).mount(host);assert.match(host.innerHTML,/Shared OUTCAR tags:/);assert.match(host.innerHTML,/ISPIN=2/);assert.match(host.innerHTML,/KPOINTS meshes:.*gamma 1 × 1 × 1/);
});
test('withholds adsorption energy when atom balance or convergence evidence is missing',()=>{
  const pos=(sp,n)=>['model','1','4 0 0','0 4 0','0 0 15',sp,n,'Direct',...poscarRows(n)].join('\n'),kp=(mesh,mode='Monkhorst-Pack')=>['Reference mesh','0',mode,mesh,'0 0 0'].join('\n'),out=(e,titles=['PAW_PBE C 08Apr2002'],ok=true)=>`ENCUT = 500.0000 eV\nPREC = Accurate\nGGA = PE\nISPIN = 2\nISMEAR = 0\nSIGMA = 0.05\nEDIFF = 1E-6\n${titles.map(title=>'TITEL = '+title).join('\n')}\nfree energy TOTEN = ${e} eV${ok?'\naborting loop because EDIFF is reached\nreached required accuracy - stopping structural energy minimisation':''}`;
  const files=[{name:'adsorption/clean/OUTCAR',text:out(-10,['PAW_PBE C 08Apr2002'])},{name:'adsorption/clean/POSCAR',text:pos('C','2')},{name:'adsorption/clean/KPOINTS',text:kp('3 3 1')},{name:'adsorption/adsorbate/OUTCAR',text:out(-.5,['PAW_PBE H 15Jun2001'])},{name:'adsorption/adsorbate/POSCAR',text:pos('H','1')},{name:'adsorption/adsorbate/KPOINTS',text:kp('1 1 1','Gamma')},{name:'adsorption/combined/OUTCAR',text:out(-11,['PAW_PBE C 08Apr2002','PAW_PBE H 15Jun2001'])},{name:'adsorption/combined/POSCAR',text:pos('C H','2 2')},{name:'adsorption/combined/KPOINTS',text:kp('3 3 1')}];
  assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/composition/);
  files[7].text=pos('C H','2 1');files[3].text=`free energy TOTEN = -.5 eV\nreached required accuracy - stopping structural energy minimisation`;assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/electronic EDIFF/);
});
test('withholds adsorption energy when OUTCAR method tags or shared-species PAW titles differ',()=>{
 const pos=(sp,n)=>['model','1','4 0 0','0 4 0','0 0 15',sp,n,'Direct',...poscarRows(n)].join('\n'),kp=(mesh,mode='Monkhorst-Pack')=>['Reference mesh','0',mode,mesh,'0 0 0'].join('\n'),out=(energy,spin=2,titles=['PAW_PBE C 08Apr2002'])=>`ENCUT = 500.0000 eV\nPREC = Accurate\nGGA = PE\nISPIN = ${spin}\nISMEAR = 0\nSIGMA = 0.05\nEDIFF = 1E-6\n${titles.map(title=>'TITEL = '+title).join('\n')}\nfree energy TOTEN = ${energy} eV\naborting loop because EDIFF is reached`;
 const files=[{name:'adsorption/clean/OUTCAR',text:out(-10)},{name:'adsorption/clean/POSCAR',text:pos('C','2')},{name:'adsorption/clean/KPOINTS',text:kp('3 3 1')},{name:'adsorption/adsorbate/OUTCAR',text:out(-1,2,['PAW_PBE H 15Jun2001'])},{name:'adsorption/adsorbate/POSCAR',text:pos('H','1')},{name:'adsorption/adsorbate/KPOINTS',text:kp('1 1 1','Gamma')},{name:'adsorption/combined/OUTCAR',text:out(-11,2,['PAW_PBE C 08Apr2002','PAW_PBE H 15Jun2001'])},{name:'adsorption/combined/POSCAR',text:pos('C H','2 1')},{name:'adsorption/combined/KPOINTS',text:kp('3 3 1')}];
 files[6].text=out(-11,1);assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/ISPIN differs/);
 files[6].text=out(-11,2,['PAW_PBE C 08Apr2002','PAW_PBE H 15Jun2001']).replace('ISPIN = 2\n','');assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/missing ISPIN/);
 files[6].text=out(-11).replace('EDIFF = 1E-6','EDIFF = 1E-5').replace('TITEL = PAW_PBE C 08Apr2002\n','TITEL = PAW_PBE C 08Apr2002\nTITEL = PAW_PBE H 15Jun2001\n');assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/EDIFF differs/);
 files[6].text=out(-11,2,['PAW_PBE C 06Sep2000','PAW_PBE H 15Jun2001']);assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/POTCAR TITEL differs.*C/);
 files[6].text=out(-11,2,['PAW_PBE C 08Apr2002','PAW_PBE H 15Jun2001']);files[8].text=kp('4 3 1');assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/clean and combined slab KPOINTS/);
 files[8].text=kp('3 3 1');files[5].text=kp('2 2 1','Gamma');assert.equal(parse(files).adsorptionAnalysis,null);assert.match(parse(files).adsorptionAnalysisIssue,/Γ-only 1 × 1 × 1/);
 const missing=parse(files.filter(file=>!file.name.endsWith('/adsorbate/KPOINTS')));assert.equal(missing.adsorptionAnalysis,null);assert.match(missing.adsorptionAnalysisIssue,/one OUTCAR, POSCAR and KPOINTS/);
});
