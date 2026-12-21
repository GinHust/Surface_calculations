/* Deterministic one-site substitution from user-supplied POSCAR coordinates. */
(function(scope){
  'use strict';
  const elements=new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' '));
  function substitute(text,oneBasedIndex,element){
    if(typeof text!=='string'||text.length>5*1024*1024)throw Error('Load a POSCAR no larger than 5 MB.');
    if(!elements.has(element))throw Error('Choose a valid element symbol.');
    const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);if(lines.length<8)throw Error('POSCAR is incomplete.');
    const species=lines[5].trim().split(/\s+/),counts=lines[6].trim().split(/\s+/).map(Number);
    if(species.length!==counts.length||species.some(x=>!elements.has(x))||counts.some(x=>!Number.isInteger(x)||x<1))throw Error('POSCAR species/count rows are invalid.');
    const count=counts.reduce((a,b)=>a+b,0);if(count>10000)throw Error('This browser tool supports up to 10,000 atoms.');
    const selective=/^s/i.test(lines[7].trim()),modeIndex=selective?8:7,mode=lines[modeIndex].trim();
    if(!/^(direct|cartesian|k)/i.test(mode)||lines.slice(modeIndex+1,modeIndex+1+count).length!==count)throw Error('POSCAR coordinate section is invalid.');
    if(!Number.isInteger(oneBasedIndex)||oneBasedIndex<1||oneBasedIndex>count)throw Error(`Enter an atom index from 1 to ${count}.`);
    let old=0;const atoms=[];species.forEach((el,block)=>{for(let i=0;i<counts[block];i++){old++;atoms.push({oldIndex:old,element:el,line:lines[modeIndex+1+old-1]});}});
    const selected=atoms[oneBasedIndex-1],fromElement=selected.element;if(fromElement===element)throw Error('Selected atom already has this element.');selected.element=element;
    const orderedSpecies=species.filter(el=>atoms.some(atom=>atom.element===el));if(!orderedSpecies.includes(element))orderedSpecies.push(element);
    const ordered=orderedSpecies.flatMap(el=>atoms.filter(atom=>atom.element===el));const newCounts=orderedSpecies.map(el=>atoms.filter(atom=>atom.element===el).length);const mapping={};ordered.forEach((atom,i)=>mapping[atom.oldIndex]=i+1);
    const result=[lines[0],lines[1],...lines.slice(2,5),orderedSpecies.join(' '),newCounts.join(' '),...(selective?[lines[7]]:[]),mode,...ordered.map(atom=>atom.line)].join('\n');
    const viewer=scope.SurfaceStructureViewer;if(viewer)viewer.prepareFile('configuration.vasp',result);
    return {name:'substitutional-'+fromElement+'-to-'+element+'.vasp',text:result,atomCount:count,selectedInputIndex:oneBasedIndex,fromElement,toElement:element,oldToNewIndex:mapping,mode:'deterministic-substitution-unrelaxed'};
  }
  function insertAtom(text,element,coordinates){
    if(typeof text!=='string'||text.length>5*1024*1024)throw Error('Load a POSCAR no larger than 5 MB.');
    if(!elements.has(element))throw Error('Choose a valid element symbol.');
    const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);if(lines.length<8)throw Error('POSCAR is incomplete.');
    const species=lines[5].trim().split(/\s+/),counts=lines[6].trim().split(/\s+/).map(Number),total=counts.reduce((a,b)=>a+b,0);
    if(species.length!==counts.length||species.some(x=>!elements.has(x))||counts.some(x=>!Number.isInteger(x)||x<1)||total>=10000)throw Error('POSCAR species/count rows are invalid or the atom limit was reached.');
    if(!Array.isArray(coordinates)||coordinates.length!==3||coordinates.some(x=>!Number.isFinite(Number(x))))throw Error('Enter three finite coordinates in the source POSCAR coordinate mode.');
    const selective=/^s/i.test(lines[7].trim()),modeIndex=selective?8:7,mode=lines[modeIndex].trim();if(!/^(direct|cartesian|k)/i.test(mode))throw Error('POSCAR coordinate mode is invalid.');
    const oldAtoms=[];let oldIndex=0;species.forEach((el,i)=>{for(let j=0;j<counts[i];j++)oldAtoms.push({oldIndex:++oldIndex,element:el,line:lines[modeIndex+1+oldIndex-1]});});
    const orderedSpecies=[...species];if(!orderedSpecies.includes(element))orderedSpecies.push(element);const oldToNewIndex={},ordered=[];let inserted;for(const el of orderedSpecies){for(const atom of oldAtoms.filter(a=>a.element===el)){oldToNewIndex[atom.oldIndex]=ordered.length+1;ordered.push(atom);}if(el===element){inserted={element,line:coordinates.map(x=>Number(x).toString()).join(' ')+(selective?' T T T':'')};ordered.push(inserted);}}
    const newCounts=orderedSpecies.map(el=>ordered.filter(a=>a.element===el).length),newAtomIndex=ordered.indexOf(inserted)+1;
    const result=[lines[0],lines[1],...lines.slice(2,5),orderedSpecies.join(' '),newCounts.join(' '),...(selective?[lines[7]]:[]),mode,...ordered.map(a=>a.line)].join('\n');
    const viewer=scope.SurfaceStructureViewer;if(viewer)viewer.prepareFile('configuration.vasp',result);
    return {name:'explicit-'+element+'-insertion.vasp',text:result,atomCount:total+1,insertedElement:element,coordinates:coordinates.map(Number),coordinateMode:mode,newAtomIndex,oldToNewIndex,mode:'user-coordinate-insertion-unrelaxed'};
  }
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function create({initial,onChange}={}){
    let host,source=initial?.source||null,result=initial?.result||null,notice='';
    function render(){if(!host)return;let n=0;if(source){try{const l=source.text.split(/\r?\n/),k=/^s/i.test(l[7]?.trim())?8:7;n=l.slice(k+1).length;}catch(_){}}
      host.innerHTML=`<section class="panel"><h2>Build a structure configuration</h2><p class="muted">Substitute a selected POSCAR atom or insert one atom at explicit coordinates. No coordinates, adsorption site or geometry are inferred.</p>${source?`<p class="small">Source: ${esc(source.name)} · ${n} atom rows</p><details><summary>Substitutional site change</summary><div class="fields"><label>POSCAR atom index (1-based)<input type="number" min="1" max="${n}" step="1" data-sc-index value="${esc(result?.selectedInputIndex||1)}"></label><label>Replacement element<input type="text" maxlength="2" pattern="[A-Z][a-z]?" data-sc-element value="${esc(result?.toElement||'N')}"></label></div><button type="button" class="button" data-sc-action="build">Build substitution and preview</button></details><details><summary>Insert one atom at supplied coordinates</summary><p class="small">Coordinates use the source POSCAR mode: Direct (fractional) or Cartesian (Å). A new atom is fully free when selective dynamics is present.</p><div class="fields"><label>Element<input type="text" maxlength="2" pattern="[A-Z][a-z]?" data-sc-insert-element value="H"></label><label>Coordinate 1<input type="number" step="any" data-sc-x></label><label>Coordinate 2<input type="number" step="any" data-sc-y></label><label>Coordinate 3<input type="number" step="any" data-sc-z></label></div><button type="button" class="button" data-sc-action="insert">Insert atom and preview</button></details>${result?`<div class="row"><button type="button" class="button" data-sc-action="export">Export atom-index mapping</button></div><div class="banner">${result.fromElement?`${esc(result.fromElement)} → ${esc(result.toElement)} at input atom ${result.selectedInputIndex}`:`Inserted ${esc(result.insertedElement)} as atom ${result.newAtomIndex}`} · ${result.atomCount} atoms · unrelaxed</div><p class="small">Species blocks may be regrouped; old-to-new indices are recorded in the mapping.</p>`:''}`:'<div class="empty">Upload a periodic POSCAR in the structure viewer above to enable configuration building.</div>'}<p class="small" role="status">${esc(notice)}</p></section>`;}
    function mount(target){if(host!==target){host=target;host.addEventListener('click',e=>{const action=e.target.closest('[data-sc-action]')?.dataset.scAction;if(!action)return;try{if(action==='build'){if(!source)throw Error('Load a POSCAR first.');const idx=Number(host.querySelector('[data-sc-index]').value),el=host.querySelector('[data-sc-element]').value.trim();result=substitute(source.text,idx,el);}else if(action==='insert'){if(!source)throw Error('Load a POSCAR first.');const el=host.querySelector('[data-sc-insert-element]').value.trim(),xyz=['x','y','z'].map(k=>Number(host.querySelector(`[data-sc-${k}]`).value));result=insertAtom(source.text,el,xyz);}else if(action==='export'&&result){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));a.download='atom-index-mapping.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return;}source={...source,appliedResult:result.name};notice=result.mode==='user-coordinate-insertion-unrelaxed'?'Atom inserted at the coordinates you supplied; starting geometry is not relaxed.':'Substitution generated; starting geometry is not relaxed.';onChange?.({source,result});render();}catch(error){notice=error.message;render();}});}host=target;render();}
    return {mount,restore(value){source=value?.source||null;result=value?.result||null;render();},setSource(value){source=value;result=null;notice='';render();}};
  }
  const api={substitute,insertAtom,create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceStructureConfiguration=api;
})(globalThis);
