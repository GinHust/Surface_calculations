/* Local file processing only: potential contents never enter saved widget state. */
(function(scope){
  'use strict';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function parsePOSCAR(text){
    const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
    const species=(lines[5]||'').trim().split(/\s+/), raw=(lines[6]||'').trim().split(/\s+/);
    if(species.every(s=>/^\d+$/.test(s)))throw Error('POSCAR has no element symbols (VASP 4). Use a POSCAR with an explicit element line.');
    if(!species.length||species.some(s=>! /^[A-Z][a-z]?$/.test(s))||raw.length!==species.length||raw.some(s=>!/^\d+$/.test(s)))throw Error('Invalid POSCAR element/count lines.');
    const counts=raw.map(Number);
    if(counts.some(n=>!Number.isSafeInteger(n))||counts.reduce((a,b)=>a+b,0)<1)throw Error('Invalid atom counts.');
    return {species,counts};
  }
  function identify(file){
    const path=file.webkitRelativePath||file.name, parts=path.replace(/\\/g,'/').split('/'), name=parts.pop();
    let dataset;
    if(/^POTCAR(?:\.gz)?$/.test(name))dataset=parts[parts.length-1];
    else dataset=/^POTCAR\.([A-Za-z][A-Za-z0-9_.-]*?)(?:\.gz)?$/.exec(name)?.[1];
    return dataset?{file,path,dataset}:null;
  }
  async function readDataset(entry,element,dataset){
    if(entry.file.size>32*1024*1024)throw Error('Potential file exceeds 32 MiB: '+entry.path);
    let stream=entry.file.stream();
    if(entry.file.name.endsWith('.gz')){
      if(typeof DecompressionStream==='undefined')throw Error('Gzip requires a current browser with DecompressionStream support.');
      stream=stream.pipeThrough(new DecompressionStream('gzip'));
    }
    const reader=stream.getReader(), chunks=[];let size=0;
    try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>32*1024*1024)throw Error('Decompressed dataset exceeds 32 MiB.');chunks.push(value);}}
    finally{await reader.cancel().catch(()=>{});}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const text=new TextDecoder().decode(bytes), titles=[...text.matchAll(/^\s*TITEL\s*=\s*(.+)$/gm)], identities=[...text.matchAll(/\bVRHFIN\s*=\s*([A-Z][a-z]?)\s*:/g)];
    if(titles.length!==1||identities.length!==1||identities[0][1]!==element||titles[0][1].trim().split(/\s+/)[1]!==dataset)throw Error('Potential identity does not match '+element+' / '+dataset+': '+entry.path);
    return bytes;
  }
  async function assemble(model,entries,choices){
    const parts=[], records=[];
    for(let i=0;i<model.species.length;i++){
      const element=model.species[i], dataset=choices[i]||element;
      if(dataset.split('_')[0]!==element)throw Error('Variant does not match element '+element);
      const matches=entries.filter(e=>e.dataset===dataset);
      if(matches.length!==1)throw Error(matches.length?'Multiple matches for '+dataset+'. Select only one library folder.':'Missing potential: '+dataset);
      const bytes=await readDataset(matches[0],element,dataset);
      parts.push(bytes);
      if(bytes.at(-1)!==10&&bytes.at(-1)!==13)parts.push(new Uint8Array([10]));
      records.push({element,count:model.counts[i],dataset,source:matches[0].path});
    }
    const blob=new Blob(parts,{type:'application/octet-stream'}),text=new TextDecoder().decode(await blob.arrayBuffer());
    return {blob,text,manifest:{status:'assembled-locally-review-before-use',species_order:model.species,atom_counts:model.counts,datasets:records}};
  }
  function create({onBuilt}={}){
    let host,model=null,poscarName='',sourceText='',entries=[],choices=[],release='POT_GGA_PAW_PBE_54',error='',status='',result=null,version=0,busy=false;
    const selected=()=>entries.filter(e=>!e.path.includes('POT_GGA_PAW_PBE')||e.path.split('/').includes(release));
    function reset(){version++;if(result)onBuilt?.(null);result=null;error='';status='';busy=false;}
    function paint(){
      if(!host)return;
      const list=selected();
      host.innerHTML=`<section class="panel"><h2>Build POTCAR in this browser</h2><p>Read POSCAR order and combine potentials from your local MY_PSP library. Files remain on this computer.</p><p class="small">Library location: C:\\Users\\DELL\\Desktop\\Server_installation\\MY_PSP\\MY_PSP\\</p><div class="fields"><label>1. POSCAR / CONTCAR<input type="file" data-pc="poscar" accept=".vasp,POSCAR,CONTCAR"></label><label>2. Library release<select data-pc="release">${['POT_GGA_PAW_PBE_54','POT_GGA_PAW_PBE'].map(r=>`<option ${r===release?'selected':''}>${r}</option>`).join('')}</select></label></div><label>3. Select the library folder (or MY_PSP containing both releases)<input type="file" data-pc="library" webkitdirectory multiple></label><p class="small">The browser requires you to select the folder to grant file access. Folder files are processed locally, without server upload. Reselect after reloading this page.</p><p>${esc(poscarName||'No POSCAR selected')} · ${list.length} potential files available in selected release</p>${model?`<div class="tablebox"><table><thead><tr><th>Block</th><th>Element / atoms</th><th>Potential</th></tr></thead><tbody>${model.species.map((el,i)=>{const variants=[...new Set(list.filter(e=>e.dataset.split('_')[0]===el).map(e=>e.dataset))].sort();const choice=choices[i]||el;return `<tr><td>${i+1}</td><td>${el} / ${model.counts[i]}</td><td><select data-pc-block="${i}" aria-label="Potential for block ${i+1}">${!variants.includes(choice)?`<option value="${esc(choice)}">${esc(choice)} — missing</option>`:''}${variants.map(v=>`<option value="${esc(v)}" ${v===choice?'selected':''}>${esc(v)}</option>`).join('')}</select></td></tr>`;}).join('')}</tbody></table></div>`:''}<p class="small">Dataset selection requires scientific review. This tool checks file identity and order; it does not establish convergence or physical suitability.</p><div class="row" style="margin-top:12px"><button class="button primary" data-pc-action="build" ${!model||!list.length||busy?'disabled':''}>${busy?'Building…':'Build POTCAR'}</button>${result?'<button class="button" data-pc-action="potcar">Download POTCAR</button><button class="button" data-pc-action="manifest">Download manifest</button>':''}</div><div role="status" aria-live="polite">${esc(status)}</div>${error?`<div class="structure-error" role="alert">${esc(error)}</div>`:''}</section>`;
    }
    function download(name,data){const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    async function change(event){
      const target=event.target;
      if(!target.dataset.pc&&!target.hasAttribute('data-pc-block'))return;
      reset();const ticket=version;
      try{
        if(target.dataset.pc==='poscar'){
          model=null;poscarName='';sourceText='';const file=target.files[0];
          if(file){if(file.size>5*1024*1024)throw Error('POSCAR exceeds 5 MiB.');const text=await file.text();if(ticket!==version)return;model=parsePOSCAR(text);sourceText=text;poscarName=file.name;choices=[...model.species];}
        }else if(target.dataset.pc==='library'){entries=Array.from(target.files).map(identify).filter(Boolean);if(!entries.length)throw Error('No POTCAR datasets found in selected folder.');}
        else if(target.dataset.pc==='release'){release=target.value;}
        else choices[Number(target.dataset.pcBlock)]=target.value;
      }catch(e){if(ticket!==version)return;error=e.message;}
      if(ticket===version)paint();
    }
    async function click(event){
      const action=event.target.closest('[data-pc-action]')?.dataset.pcAction;if(!action)return;
      if(action==='potcar'&&result){download('POTCAR',result.blob);return;}
      if(action==='manifest'&&result){download('POTCAR.manifest.json',JSON.stringify(result.manifest,null,2));return;}
      if(action!=='build'||busy||!model)return;
      reset();busy=true;const ticket=version;paint();
      try{const built=await assemble(model,selected(),choices);if(ticket!==version)return;result=built;onBuilt?.(built);status='POTCAR ready. Order: '+model.species.join(' → ')+'. '+built.blob.size+' bytes.';}
      catch(e){if(ticket!==version)return;error=e.message;}
      if(ticket===version){busy=false;paint();}
    }
    return {setPOSCAR(name,text){if(text===sourceText&&name===poscarName)return;sourceText=text||'';poscarName=name||'';reset();model=null;choices=[];if(text){try{model=parsePOSCAR(text);choices=[...model.species];}catch(e){error=e.message;}}paint();},mount(element){if(host){host.removeEventListener('change',change);host.removeEventListener('click',click);}host=element;host.addEventListener('change',change);host.addEventListener('click',click);paint();}};
  }
  const api={parsePOSCAR,identify,readDataset,assemble,create};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  scope.SurfacePotcarBuilder=api;
})(globalThis);
