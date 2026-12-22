/* Extracts explicit VASP output markers; it does not run or scientifically validate calculations. */
(function(scope){
  'use strict';
  const MAX_BYTES=25*1024*1024;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function seriesChart(title,points,color,unit){if(points.length<2)return '';const values=points.map(point=>point.value),min=Math.min(...values),max=Math.max(...values),span=max-min||Math.max(Math.abs(max)*.05,1),x=i=>38+i*324/(points.length-1),y=value=>12+(max-value)*100/span,path=points.map((point,i)=>`${i?'L':'M'}${x(i).toFixed(2)},${y(point.value).toFixed(2)}`).join(' ');return `<div class="record"><b>${esc(title)}</b><p class="small">${points.length} parsed markers · ${esc(unit)} · x axis follows source order</p><svg viewBox="0 0 380 138" role="img" aria-label="${esc(title)}"><path d="M38 12V112H362" fill="none" stroke="currentColor" opacity=".35"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.5"/><text x="8" y="17" font-size="9">${esc(max.toPrecision(4))}</text><text x="8" y="112" font-size="9">${esc(min.toPrecision(4))}</text><text x="38" y="130" font-size="9">1</text><text x="350" y="130" font-size="9">${points.length}</text></svg></div>`;}
  function parseVibrations(lines,file){
    const starts=[];lines.forEach((line,index)=>{if(/Eigenvectors and eigenvalues of the dynamical matrix/i.test(line))starts.push(index);});
    if(!starts.length)return null;
    const start=starts.at(-1),modes=[];
    for(let i=start+1;i<lines.length;i++){
      const line=lines[i],m=/^\s*(\d+)\s+(f\/i|f)\s*=\s*([-+\d.Ee]+)\s*THz\b.*?([-+\d.Ee]+)\s*cm-1\b.*?([-+\d.Ee]+)\s*meV\b/i.exec(line);
      if(!m)continue;
      const mode={index:Number(m[1]),type:m[2].toLowerCase()==='f/i'?'imaginary':'real',frequency_THz:Number(m[3]),frequency_cm1:Number(m[4]),energy_meV:Number(m[5]),file,line:i+1,marker:m[2].toLowerCase()==='f/i'?'OUTCAR f/i= imaginary mode':'OUTCAR f= real mode'};
      if(Object.values(mode).some(value=>typeof value==='number'&&!Number.isFinite(value)))continue;
      modes.push(mode);
    }
    if(!modes.length)return {modes:[],zpe:null,issue:'Vibrational dynamical-matrix marker found, but no readable frequency rows followed it.',file};
    const imaginary=modes.filter(mode=>mode.type==='imaginary');
    return {modes,zpe:imaginary.length?null:Number((modes.reduce((sum,mode)=>sum+mode.energy_meV,0)/2000).toFixed(8)),zpeStatus:imaginary.length?'withheld-imaginary-modes-present':'reported-real-mode-sum-needs-scope-review',imaginaryModeCount:imaginary.length,file,limitations:['ZPE is one half of the sum of the listed real-mode energies; imaginary modes are not included.','Confirm the frequency calculation converged and the listed modes cover the intended mobile atoms before using this estimate.','This parser does not verify a transition-state reaction mode or establish a minimum.']};
  }
  const methodTags=['ENCUT','PREC','GGA','METAGGA','LHFCALC','HFSCREEN','AEXX','ISPIN','ISMEAR','SIGMA','EDIFF','LASPH','LREAL','ISYM'];
  function parseMethod(lines,file){
    const tags={},tagLines={},potcarTitles=[];
    lines.forEach((line,index)=>{
      const match=/^\s*(ENCUT|PREC|GGA|METAGGA|LHFCALC|HFSCREEN|AEXX|ISPIN|ISMEAR|SIGMA|EDIFF|LASPH|LREAL|ISYM)\s*=\s*([^\s!]+)/i.exec(line);
      if(match){const key=match[1].toUpperCase(),raw=match[2],numeric=Number(raw);tags[key]=Number.isFinite(numeric)&&raw.trim()!==''?numeric:raw.replace(/^\.(TRUE|FALSE)\.$/i,(_,value)=>value.toUpperCase()==='TRUE'?'TRUE':'FALSE').toUpperCase();tagLines[key]=index+1;}
      const title=/^\s*(?:TITEL\s*=|POTCAR:\s*)(.*?)\s*$/i.exec(line);if(title&&title[1]&&!potcarTitles.some(item=>item.value===title[1].trim()))potcarTitles.push({value:title[1].trim(),line:index+1});
    });
    return {tags,tagLines,potcarTitles,file};
  }
  function parseKpoints(lines,file){
    const count=Number((lines[1]||'').trim()),mode=(lines[2]||'').trim(),mesh=(lines[3]||'').trim().split(/\s+/).map(Number),shift=(lines[4]||'').trim().split(/\s+/).map(Number);
    if(count!==0||!/^(?:Gamma|Monkhorst-Pack)$/i.test(mode)||mesh.length!==3||mesh.some(value=>!Number.isInteger(value)||value<1)||shift.length!==3||shift.some(value=>!Number.isFinite(value)))return {error:'Only valid automatic Gamma or Monkhorst-Pack KPOINTS meshes can be compared for adsorption.',file};
    return {mode:mode.toLowerCase(),mesh,shift,file};
  }
  function adsorptionKpointsIssue(runs){
    const slabA=runs.clean.kpoints,slabB=runs.combined.kpoints,gas=runs.adsorbate.kpoints;
    if([slabA,slabB,gas].some(value=>!value||value.error))return `Adsorption energy withheld: provide valid automatic KPOINTS files for all three references${[slabA,slabB,gas].find(value=>value?.error)?.error?` (${[slabA,slabB,gas].find(value=>value?.error).error})`:'.'}`;
    if(slabA.mode!==slabB.mode||slabA.mesh.some((value,index)=>value!==slabB.mesh[index])||slabA.shift.some((value,index)=>Math.abs(value-slabB.shift[index])>1e-8))return 'Adsorption energy withheld: clean and combined slab KPOINTS mode, mesh and shift must match for their identical cells.';
    if(gas.mesh.some(value=>value!==1)||gas.shift.some(value=>Math.abs(value)>1e-8))return 'Adsorption energy withheld: isolated adsorbate reference must use a Γ-only 1 × 1 × 1 mesh with zero shift.';
    return null;
  }
  function adsorptionMethodIssue(runs){
    const roles=['clean','adsorbate','combined'],methods=Object.fromEntries(roles.map(role=>[role,runs[role].out.method]));
    const required=['ENCUT','PREC','GGA','ISPIN','ISMEAR','SIGMA','EDIFF'];
    for(const tag of required)if(roles.some(role=>methods[role].tags[tag]===undefined))return `Adsorption energy withheld: OUTCAR method record is missing ${tag} in at least one reference.`;
    const allTags=new Set(roles.flatMap(role=>Object.keys(methods[role].tags)));
    for(const tag of methodTags)if(allTags.has(tag)){
      if(roles.some(role=>methods[role].tags[tag]===undefined))return `Adsorption energy withheld: OUTCAR method record does not report ${tag} for every reference.`;
      if(roles.some(role=>methods[role].tags[tag]!==methods.clean.tags[tag]))return `Adsorption energy withheld: ${tag} differs between the clean, adsorbate and combined references.`;
    }
    const structures=Object.fromEntries(roles.map(role=>[role,runs[role].pos.structure])),titleMaps={};
    for(const role of roles){const species=structures[role].species,titles=methods[role].potcarTitles;if(titles.length!==species.length)return `Adsorption energy withheld: OUTCAR must report one POTCAR TITEL for each ${role} POSCAR species block.`;titleMaps[role]=Object.fromEntries(species.map((element,index)=>[element,titles[index].value]));}
    for(let i=0;i<roles.length;i++)for(let j=i+1;j<roles.length;j++){const left=roles[i],right=roles[j],common=structures[left].species.filter(element=>structures[right].species.includes(element));for(const element of common)if(titleMaps[left][element]!==titleMaps[right][element])return `Adsorption energy withheld: POTCAR TITEL differs for shared element ${element} between ${left} and ${right}.`;}
    return null;
  }
  function parse(files){
    if(!Array.isArray(files)||!files.length)throw Error('Upload an OUTCAR, OSZICAR or vasprun.xml file.');
    const records=[];
    for(const file of files){
      if(!file||typeof file.name!=='string'||typeof file.text!=='string'||file.text.length>MAX_BYTES)throw Error('Each result file must contain a name and at most 25 MB of text.');
      const lines=file.text.split(/\r?\n/),lower=file.name.toLowerCase();
      if(!/(?:outcar|oszicar|poscar|kpoints)(?:\.draft)?(?:\.|$)/.test(lower)&&!/(?:^|[\\/])vasprun\.xml$/i.test(file.name))throw Error('Only OUTCAR, OSZICAR, POSCAR, KPOINTS and vasprun.xml files are supported.');
      const energies=[];
      if(/(?:^|[\\/])vasprun\.xml$/i.test(file.name)){
        if(/<!DOCTYPE|<!ENTITY/i.test(file.text))throw Error('vasprun.xml with document types or entities is not accepted.');
        if(!/<modeling(?:\s|>)/i.test(file.text))throw Error('vasprun.xml is missing its modeling root element.');
        const calculations=[...file.text.matchAll(/<calculation\b[^>]*>([\s\S]*?)<\/calculation\s*>/gi)];
        if(calculations.length){const block=calculations.at(-1)[1],energyBlocks=[...block.matchAll(/<energy\b[^>]*>([\s\S]*?)<\/energy\s*>/gi)];if(energyBlocks.length){const marker=/<i\b(?=[^>]*\bname\s*=\s*["']e_fr_energy["'])[^>]*>\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?)\s*<\/i\s*>/i.exec(energyBlocks.at(-1)[1]);if(marker){const at=file.text.indexOf(marker[0]);energies.push({value:Number(marker[1].replace(/[dD]/,'E')),unit:'eV',file:file.name,line:file.text.slice(0,at).split(/\r?\n/).length,marker:'vasprun.xml final calculation e_fr_energy'});}}}
      }
      lines.forEach((line,index)=>{
        const m=/free\s+energy\s+TOTEN\s*=\s*([-+]?\d+(?:\.\d*)?(?:[EeDd][-+]?\d+)?)/i.exec(line);
        if(m)energies.push({value:Number(m[1].replace(/[dD]/,'E')),unit:'eV',file:file.name,line:index+1,marker:'free energy TOTEN'});
        if(/oszicar/i.test(file.name)){const e=/\bE0\s*=\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?)/i.exec(line);if(e)energies.push({value:Number(e[1].replace(/[dD]/,'E')),unit:'eV',file:file.name,line:index+1,marker:'OSZICAR E0 (last electronic step)'});}
      });
      const converged=lines.findIndex(line=>/reached required accuracy\s*-\s*stopping structural energy minimisation/i.test(line));
      const electronicConverged=lines.findIndex(line=>/aborting loop because EDIFF is reached/i.test(line));
      const iterations=lines.filter(line=>/^\s*(?:DAV|RMM|CG|F)\s*:\s*\d+/i.test(line)).length;
      const vibrationalAnalysis=/outcar/i.test(file.name)?parseVibrations(lines,file.name):null;
      let structure=null;if(/poscar(?:\.|$)/i.test(file.name)){const species=(lines[5]||'').trim().split(/\s+/),counts=(lines[6]||'').trim().split(/\s+/).map(Number);let scale=Number((lines[1]||'').trim());const cell=lines.slice(2,5).map(x=>x.trim().split(/\s+/).slice(0,3).map(Number));if(Number.isFinite(scale)&&scale>0&&cell.length===3&&cell.flat().every(Number.isFinite)&&species.length===counts.length&&counts.every(x=>Number.isInteger(x)&&x>0))structure={species,counts,cell:cell.map(row=>row.map(x=>x*scale))};}
      let maxForce=null;const forceSteps=[];for(let i=0;i<lines.length;i++){if(!/TOTAL-FORCE\s*\(eV\/Angst\)/i.test(lines[i]))continue;let values=[];for(let j=i+2;j<lines.length;j++){const parts=lines[j].trim().split(/\s+/);if(parts.length<6||parts.slice(0,6).some(v=>!Number.isFinite(Number(v))))break;values.push(Math.hypot(Number(parts[3]),Number(parts[4]),Number(parts[5])));}if(values.length){maxForce={value:Math.max(...values),unit:'eV/Å',file:file.name,line:i+3,marker:'maximum force in last TOTAL-FORCE block'};forceSteps.push({index:forceSteps.length+1,value:maxForce.value,file:file.name,line:i+3,marker:'maximum force in TOTAL-FORCE block'});}}
      const kind=/(?:^|[\\/])vasprun\.xml$/i.test(file.name)?'vasprun.xml':/outcar/i.test(file.name)?'OUTCAR':/oszicar/i.test(file.name)?'OSZICAR':/kpoints(?:\.draft)?(?:\.|$)/i.test(lower)?'KPOINTS':/poscar(?:\.draft)?(?:\.|$)/i.test(lower)?'POSCAR':'unknown';records.push({file:file.name,kind,energyCount:energies.length,energies,structure,method:kind==='OUTCAR'?parseMethod(lines,file.name):null,kpoints:kind==='KPOINTS'?parseKpoints(lines,file.name):null,relaxationConverged:converged>=0?{value:true,file:file.name,line:converged+1,marker:'reached required accuracy'}:null,electronicConverged:electronicConverged>=0?{value:true,file:file.name,line:electronicConverged+1,marker:'aborting loop because EDIFF is reached'}:null,maxForce,forceSteps,electronicIterationLines:iterations,vibrationalAnalysis});
    }
    const all=records.flatMap(x=>x.energies),lastEnergy=all.at(-1)||null,relaxation=records.find(x=>x.kind==='OUTCAR')?.relaxationConverged||null,maxForce=records.find(x=>x.kind==='OUTCAR')?.maxForce||null;
    const imageRecords=records.filter(x=>x.kind==='OUTCAR').map(x=>{const m=/(?:^|[\\/])((?:\d{2,}))[/\\]OUTCAR$/i.exec(x.file);return m&&x.energies.length?{index:Number(m[1]),energy:x.energies.at(-1),converged:Boolean(x.relaxationConverged)}:null;}).filter(Boolean).sort((a,b)=>a.index-b.index);
    let pathAnalysis=null,pathAnalysisIssue=null;
    if(imageRecords.length>=2){
      const indexes=imageRecords.map(x=>x.index),unique=new Set(indexes).size===indexes.length,contiguous=unique&&indexes[0]===0&&indexes.every((value,i)=>value===i);
      if(!contiguous)pathAnalysisIssue='Path barrier withheld: image folders must be unique and contiguous from 00.';
      else {
        const structures=records.filter(x=>x.kind==='POSCAR'&&/(?:^|[\\/])\d{2,}[/\\]POSCAR$/i.test(x.file));
        if(structures.length!==imageRecords.length)pathAnalysisIssue='Path barrier withheld: provide exactly one POSCAR for every image OUTCAR.';
        else {
          const sig=structures.map(x=>x.structure);
          if(sig.some(x=>!x)||sig.some(x=>JSON.stringify(x.species)!==JSON.stringify(sig[0].species)||JSON.stringify(x.counts)!==JSON.stringify(sig[0].counts)||x.cell.some((row,i)=>row.some((v,j)=>Math.abs(v-sig[0].cell[i][j])>1e-4))))pathAnalysisIssue='Path barrier withheld: image POSCAR species order, counts or cells differ.';
          else if(imageRecords.some(x=>!x.converged))pathAnalysisIssue='Path barrier withheld: every image OUTCAR must report the required-accuracy convergence marker.';
        }
      }
      if(!pathAnalysisIssue){const e0=imageRecords[0].energy.value,ef=imageRecords.at(-1).energy.value,peak=Math.max(...imageRecords.map(x=>x.energy.value)),round=x=>Number(x.toFixed(8));pathAnalysis={source:'last TOTEN from every contiguous image OUTCAR',structureCheck:'one POSCAR per image; species order, counts and cell matched',convergenceCheck:'every image reports reached required accuracy',images:imageRecords.map(x=>({index:x.index,energy_eV:x.energy.value,file:x.energy.file,line:x.energy.line,converged:x.converged})),forwardBarrier_eV:round(peak-e0),reverseBarrier_eV:round(peak-ef),reactionEnergy_eV:round(ef-e0),tsStatus:'candidate-maximum-only-not-verified',limitations:['Electronic energies only; no ZPE, vibrational or finite-temperature correction.','A maximum along images is not a verified transition state; refine and inspect the reaction mode.','Convergence markers do not prove atom mapping, endpoint chemistry or a shared XC/POTCAR/spin protocol.']};}
    }
    const adsorptionRoles=['clean','adsorbate','combined'],adsorptionRuns={};
    for(const role of adsorptionRoles){const out=records.filter(x=>x.kind==='OUTCAR'&&new RegExp('(?:^|[\\/])adsorption[\\/]'+role+'[\\/]OUTCAR$','i').test(x.file)),pos=records.filter(x=>x.kind==='POSCAR'&&new RegExp('(?:^|[\\/])adsorption[\\/]'+role+'[\\/]POSCAR$','i').test(x.file)),kpoints=records.filter(x=>x.kind==='KPOINTS'&&new RegExp('(?:^|[\\/])adsorption[\\/]'+role+'[\\/]KPOINTS(?:\.draft)?$','i').test(x.file));if(out.length===1&&pos.length===1&&kpoints.length===1)adsorptionRuns[role]={out:out[0],pos:pos[0],kpoints:kpoints[0].kpoints};}
    let adsorptionAnalysis=null,adsorptionAnalysisIssue=null;
    if(records.some(x=>/(?:^|[\\/])adsorption[\\/](?:clean|adsorbate|combined)[\\/](?:OUTCAR|POSCAR|KPOINTS(?:\.draft)?)$/i.test(x.file))){
      if(adsorptionRoles.some(role=>!adsorptionRuns[role]))adsorptionAnalysisIssue='Adsorption energy withheld: provide exactly one OUTCAR, POSCAR and KPOINTS for each adsorption/{clean,adsorbate,combined} reference.';
      else {
        const invalid=adsorptionRoles.find(role=>!adsorptionRuns[role].out.energies.length||!adsorptionRuns[role].out.electronicConverged||!adsorptionRuns[role].pos.structure);
        if(invalid)adsorptionAnalysisIssue=`Adsorption energy withheld: ${invalid} run needs an explicit energy, the electronic EDIFF convergence marker, and a parseable POSCAR.`;
        else {
          const sig=Object.fromEntries(adsorptionRoles.map(role=>[role,adsorptionRuns[role].pos.structure]));
          const totals={clean:{},adsorbate:{},combined:{}};for(const role of adsorptionRoles)for(let i=0;i<sig[role].species.length;i++)totals[role][sig[role].species[i]]=(totals[role][sig[role].species[i]]||0)+sig[role].counts[i];
          const elements=new Set([...Object.keys(totals.clean),...Object.keys(totals.adsorbate),...Object.keys(totals.combined)]),balanced=[...elements].every(el=>(totals.clean[el]||0)+(totals.adsorbate[el]||0)===(totals.combined[el]||0));
          const sameSlabCell=sig.clean.cell.every((row,i)=>row.every((v,j)=>Math.abs(v-sig.combined.cell[i][j])<=1e-4));
          const methods=Object.fromEntries(adsorptionRoles.map(role=>[role,adsorptionRuns[role].out.method])),methodIssue=adsorptionMethodIssue(adsorptionRuns),kpointsIssue=adsorptionKpointsIssue(adsorptionRuns);
          if(!balanced)adsorptionAnalysisIssue='Adsorption energy withheld: combined POSCAR composition must equal clean slab plus isolated adsorbate.';
          else if(!sameSlabCell)adsorptionAnalysisIssue='Adsorption energy withheld: clean and combined slab cells differ.';
          else if(methodIssue)adsorptionAnalysisIssue=methodIssue;
          else if(kpointsIssue)adsorptionAnalysisIssue=kpointsIssue;
          else {const energy=role=>adsorptionRuns[role].out.energies.at(-1),value=energy('combined').value-energy('clean').value-energy('adsorbate').value;adsorptionAnalysis={formula:'E_ads = E(combined) − E(clean slab) − E(isolated adsorbate)',value_eV:Number(value.toFixed(8)),convention:'Negative values indicate exothermic adsorption under this reference convention.',references:Object.fromEntries(adsorptionRoles.map(role=>[role,{energy_eV:energy(role).value,file:energy(role).file,line:energy(role).line,composition:totals[role]}])),method:{sharedOutcarTags:methods.clean.tags,potcarTitles:Object.fromEntries(adsorptionRoles.map(role=>[role,methods[role].potcarTitles.map(item=>({value:item.value,file:methods[role].file,line:item.line}))])),kpoints:Object.fromEntries(adsorptionRoles.map(role=>[role,{mode:adsorptionRuns[role].kpoints.mode,mesh:adsorptionRuns[role].kpoints.mesh,shift:adsorptionRuns[role].kpoints.shift,file:adsorptionRuns[role].kpoints.file}]))},checks:['Each run reports the electronic EDIFF convergence marker.','Combined composition equals clean slab plus isolated adsorbate.','Clean and combined slab cells match.','Required OUTCAR settings match across the three reference runs.','Reported POTCAR TITEL identities match for elements shared between references.','Clean and combined slab KPOINTS match; isolated adsorbate is Γ-only.'],limitations:['User-uploaded files and output records; calculation provenance and scientific validity are not independently verified.','K-point and supercell convergence, charge neutrality/corrections and energy conventions still require researcher review.','POTCAR TITEL comparison identifies the reported dataset title but does not verify a file checksum.','No zero-point, vibrational or finite-temperature correction is included.']};}
        }
      }
    }
    const vibrationalAnalysis=records.findLast(x=>x.vibrationalAnalysis)?.vibrationalAnalysis||null;
    return {schema:'surface-compute/vasp-result-extract/v1',source:'user-uploaded-vasp-output',status:lastEnergy?'extracted-reported-values':'incomplete-no-total-energy-marker',calculationHasRun:false,energy:lastEnergy,energyRecordCount:all.length,relaxationConverged:relaxation,maxForce,pathAnalysis,pathAnalysisIssue,pathImageCount:imageRecords.length,adsorptionAnalysis,adsorptionAnalysisIssue,vibrationalAnalysis,files:records,limitations:['Values are copied from uploaded output text; convergence and scientific validity are not established.','No result is attributed to this website or a verified run without an external run manifest.']};
  }
  function create({initial,onChange,onExport}={}){
    let host,files=[],result=initial||null,notice='';
    function render(){if(!host)return;host.innerHTML=`<section class="panel"><h2>Extract reported VASP outputs</h2><p class="muted">Upload OUTCAR, OSZICAR or vasprun.xml to extract explicit markers, including separate electronic EDIFF and ionic relaxation status. Files are parsed in this browser and are not uploaded to a server. For path summaries, include 00/OUTCAR, 01/OUTCAR, and matching POSCARs. For adsorption energy, include adsorption/clean, adsorption/adsorbate, and adsorption/combined folders, each with OUTCAR, POSCAR and KPOINTS.</p><label>VASP output files<input type="file" multiple webkitdirectory accept=".outcar,.oszicar,.xml,.txt,.vasp,.poscar,.kpoints" data-vrp-files></label><div class="row"><button type="button" class="button primary" data-vrp-action="parse" ${files.length?'':'disabled'}>Extract output markers</button>${result?'<button type="button" class="button" data-vrp-action="export">Export extraction JSON</button>':''}</div>${result?`<div class="inventory-counts"><div><strong>${result.energy?result.energy.value+' eV':'Not found'}</strong><span>Last explicit energy marker</span></div><div><strong>${result.relaxationConverged?'Marker found':'Not established'}</strong><span>Relaxation status</span></div><div><strong>${result.maxForce?result.maxForce.value.toFixed(5)+' eV/Å':'Not found'}</strong><span>Maximum force marker</span></div></div><p class="small">Status: ${result.status} · Calculation submitted by this site: No</p>${result.files.flatMap(f=>[seriesChart(`${f.file} · reported energy markers`,f.energies.map((point,index)=>({value:point.value,index:index+1})),'#78a9ff','eV'),seriesChart(`${f.file} · maximum force by force block`,f.forceSteps||[],'#e59867','eV/Å')].join(''))}${result.vibrationalAnalysis?`<div class="record"><b>Vibrational modes · ${result.vibrationalAnalysis.modes.length} reported</b><p>${result.vibrationalAnalysis.imaginaryModeCount?`${result.vibrationalAnalysis.imaginaryModeCount} imaginary mode(s); ZPE withheld.`:`Reported-mode ZPE estimate: ${result.vibrationalAnalysis.zpe.toFixed(6)} eV`}</p><p class="small">${esc(result.vibrationalAnalysis.zpeStatus||result.vibrationalAnalysis.issue)}. ${result.vibrationalAnalysis.limitations?.map(esc).join(' ')||''}</p></div>`:''}${result.pathAnalysis?`<div class="record"><b>Ordered image-path summary</b><p>Electronic forward barrier: ${result.pathAnalysis.forwardBarrier_eV.toFixed(6)} eV · Reverse barrier: ${result.pathAnalysis.reverseBarrier_eV.toFixed(6)} eV · Reaction energy: ${result.pathAnalysis.reactionEnergy_eV.toFixed(6)} eV · TS status: candidate maximum only</p><p class="small">${result.pathAnalysis.limitations.join(' ')}</p>${seriesChart('NEB electronic energy profile relative to image 00',result.pathAnalysis.images.map(image=>({index:image.index,value:image.energy_eV-result.pathAnalysis.images[0].energy_eV})),'#b68cff','eV relative to image 00')}</div>`:''}${result.pathAnalysisIssue?`<div class="notice">${esc(result.pathAnalysisIssue)}</div>`:''}${result.adsorptionAnalysis?`<div class="record"><b>Adsorption energy · explicit three-run reference</b><p>${result.adsorptionAnalysis.value_eV.toFixed(6)} eV</p><p class="small">${esc(result.adsorptionAnalysis.formula)}. ${esc(result.adsorptionAnalysis.convention)}</p><p class="small">Shared OUTCAR tags: ${Object.entries(result.adsorptionAnalysis.method?.sharedOutcarTags||{}).map(([key,value])=>`${esc(key)}=${esc(value)}`).join(' · ')}</p><p class="small">KPOINTS meshes: ${Object.entries(result.adsorptionAnalysis.method?.kpoints||{}).map(([role,value])=>`${esc(role)} ${esc(value.mode)} ${esc(value.mesh.join(' × '))}`).join(' · ')}</p><p class="small">${result.adsorptionAnalysis.limitations.map(esc).join(' ')}</p></div>`:''}${result.adsorptionAnalysisIssue?`<div class="notice">${esc(result.adsorptionAnalysisIssue)}</div>`:''}<div class="tablebox"><table><thead><tr><th>File</th><th>Marker</th><th>Value / status</th><th>Line</th></tr></thead><tbody>${result.files.flatMap(f=>[...f.energies.map(e=>`<tr><td>${esc(e.file)}</td><td>${esc(e.marker)}</td><td>${e.value} ${e.unit}</td><td>${e.line}</td></tr>`),...(f.vibrationalAnalysis?.modes||[]).map(mode=>`<tr><td>${esc(mode.file)}</td><td>${esc(mode.marker)}</td><td>${mode.frequency_cm1} cm⁻¹ · ${mode.energy_meV} meV</td><td>${mode.line}</td></tr>`),...(f.relaxationConverged?[`<tr><td>${esc(f.file)}</td><td>Relaxation convergence marker</td><td>Reported</td><td>${f.relaxationConverged.line}</td></tr>`]:[]),...(f.maxForce?[`<tr><td>${esc(f.file)}</td><td>Maximum force marker</td><td>${f.maxForce.value} ${f.maxForce.unit}</td><td>${f.maxForce.line}</td></tr>`]:[])]).join('')||'<tr><td colspan="4">No supported markers found.</td></tr>'}</tbody></table></div><div class="notice">Extraction preserves reported values. It does not prove convergence, scientific correctness, or provenance to a verified run.</div>`:''}<p class="small" role="status">${esc(notice)}</p></section>`;}
    function mount(target){if(host!==target){host=target;host.addEventListener('change',async e=>{if(!e.target.matches('[data-vrp-files]'))return;try{const selection=[...e.target.files].filter(file=>/(?:^|[\\/])(?:OUTCAR|OSZICAR|POSCAR|KPOINTS)(?:\.draft)?(?:\.|$)/i.test(file.webkitRelativePath||file.name)||/(?:^|[\\/])vasprun\.xml$/i.test(file.webkitRelativePath||file.name));if(!selection.length)throw Error('No OUTCAR, OSZICAR, vasprun.xml, KPOINTS or image POSCAR files were selected.');if(selection.length>80)throw Error('Select at most eighty output and image files.');const total=selection.reduce((sum,file)=>sum+file.size,0);if(selection.some(file=>file.size>MAX_BYTES)||total>100*1024*1024)throw Error('Output upload is limited to 25 MB per file and 100 MB total.');const contents=await Promise.all(selection.map(async file=>({name:file.webkitRelativePath||file.name,text:await file.text()})));files=contents;notice=`${files.length} supported output/structure file(s) ready; other folder files were ignored.`;onChange?.(result);render();}catch(error){files=[];notice=error.message;render();}});host.addEventListener('click',e=>{const action=e.target.closest('[data-vrp-action]')?.dataset.vrpAction;if(!action)return;try{if(action==='parse'){result=parse(files);notice='Extraction complete. Review source line references and limitations.';onChange?.(result);render();}if(action==='export'&&result)onExport?.(result);}catch(error){notice=error.message;render();}});}host=target;render();}
    return {mount,restore(value){result=value||null;files=[];render();}};
  }
  const api={MAX_BYTES,parse,parseVibrations,create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceVaspResultParser=api;
})(globalThis);
