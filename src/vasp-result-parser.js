/* Extracts explicit VASP output markers; it does not run or scientifically validate calculations. */
(function(scope){
  'use strict';
  const MAX_BYTES=25*1024*1024;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function parse(files){
    if(!Array.isArray(files)||!files.length)throw Error('Upload an OUTCAR or OSZICAR file.');
    const records=[];
    for(const file of files){
      if(!file||typeof file.name!=='string'||typeof file.text!=='string'||file.text.length>MAX_BYTES)throw Error('Each result file must contain a name and at most 25 MB of text.');
      const lines=file.text.split(/\r?\n/),lower=file.name.toLowerCase();
      if(!/(?:outcar|oszicar)(?:\.|$)/.test(lower))throw Error('Only OUTCAR and OSZICAR files are supported.');
      const energies=[];
      lines.forEach((line,index)=>{
        const m=/free\s+energy\s+TOTEN\s*=\s*([-+]?\d+(?:\.\d*)?(?:[EeDd][-+]?\d+)?)/i.exec(line);
        if(m)energies.push({value:Number(m[1].replace(/[dD]/,'E')),unit:'eV',file:file.name,line:index+1,marker:'free energy TOTEN'});
        if(/oszicar/i.test(file.name)){const e=/\bE0\s*=\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?)/i.exec(line);if(e)energies.push({value:Number(e[1].replace(/[dD]/,'E')),unit:'eV',file:file.name,line:index+1,marker:'OSZICAR E0 (last electronic step)'});}
      });
      const converged=lines.findIndex(line=>/reached required accuracy\s*-\s*stopping structural energy minimisation/i.test(line));
      const iterations=lines.filter(line=>/^\s*(?:DAV|RMM|CG|F)\s*:\s*\d+/i.test(line)).length;
      let maxForce=null;for(let i=0;i<lines.length;i++){if(!/TOTAL-FORCE\s*\(eV\/Angst\)/i.test(lines[i]))continue;let values=[];for(let j=i+2;j<lines.length;j++){const parts=lines[j].trim().split(/\s+/);if(parts.length<6||parts.slice(0,6).some(v=>!Number.isFinite(Number(v))))break;values.push(Math.hypot(Number(parts[3]),Number(parts[4]),Number(parts[5])));}if(values.length)maxForce={value:Math.max(...values),unit:'eV/Å',file:file.name,line:i+3,marker:'maximum force in last TOTAL-FORCE block'};}
      records.push({file:file.name,kind:/outcar/i.test(file.name)?'OUTCAR':'OSZICAR',energyCount:energies.length,energies,relaxationConverged:converged>=0?{value:true,file:file.name,line:converged+1,marker:'reached required accuracy'}:null,maxForce,electronicIterationLines:iterations});
    }
    const all=records.flatMap(x=>x.energies),lastEnergy=all.at(-1)||null,relaxation=records.find(x=>x.kind==='OUTCAR')?.relaxationConverged||null,maxForce=records.find(x=>x.kind==='OUTCAR')?.maxForce||null;
    return {schema:'surface-compute/vasp-result-extract/v1',source:'user-uploaded-vasp-output',status:lastEnergy?'extracted-reported-values':'incomplete-no-total-energy-marker',calculationHasRun:false,energy:lastEnergy,energyRecordCount:all.length,relaxationConverged:relaxation,maxForce,files:records,limitations:['Values are copied from uploaded output text; convergence and scientific validity are not established.','No result is attributed to this website or a verified run without an external run manifest.']};
  }
  function create({initial,onChange,onExport}={}){
    let host,files=[],result=initial||null,notice='';
    function render(){if(!host)return;host.innerHTML=`<section class="panel"><h2>Extract reported VASP outputs</h2><p class="muted">Upload OUTCAR or OSZICAR text to extract explicit markers. Files are parsed in this browser and are not uploaded to a server.</p><label>VASP output files<input type="file" multiple accept=".outcar,.oszicar,.txt" data-vrp-files></label><div class="row"><button type="button" class="button primary" data-vrp-action="parse" ${files.length?'':'disabled'}>Extract output markers</button>${result?'<button type="button" class="button" data-vrp-action="export">Export extraction JSON</button>':''}</div>${result?`<div class="inventory-counts"><div><strong>${result.energy?result.energy.value+' eV':'Not found'}</strong><span>Last explicit energy marker</span></div><div><strong>${result.relaxationConverged?'Marker found':'Not established'}</strong><span>Relaxation status</span></div><div><strong>${result.maxForce?result.maxForce.value.toFixed(5)+' eV/Å':'Not found'}</strong><span>Maximum force marker</span></div></div><p class="small">Status: ${result.status} · Calculation submitted by this site: No</p><div class="tablebox"><table><thead><tr><th>File</th><th>Marker</th><th>Value / status</th><th>Line</th></tr></thead><tbody>${result.files.flatMap(f=>[...f.energies.map(e=>`<tr><td>${esc(e.file)}</td><td>${esc(e.marker)}</td><td>${e.value} ${e.unit}</td><td>${e.line}</td></tr>`),...(f.relaxationConverged?[`<tr><td>${esc(f.file)}</td><td>Relaxation convergence marker</td><td>Reported</td><td>${f.relaxationConverged.line}</td></tr>`]:[]),...(f.maxForce?[`<tr><td>${esc(f.file)}</td><td>Maximum force marker</td><td>${f.maxForce.value} ${f.maxForce.unit}</td><td>${f.maxForce.line}</td></tr>`]:[])]).join('')||'<tr><td colspan="4">No supported markers found.</td></tr>'}</tbody></table></div><div class="notice">Extraction preserves reported values. It does not prove convergence, scientific correctness, or provenance to a verified run.</div>`:''}<p class="small" role="status">${esc(notice)}</p></section>`;}
    function mount(target){if(host!==target){host=target;host.addEventListener('change',async e=>{if(!e.target.matches('[data-vrp-files]'))return;try{const selection=[...e.target.files];if(selection.length>8)throw Error('Select at most eight output files.');const contents=await Promise.all(selection.map(async file=>({name:file.name,text:await file.text()})));files=contents;notice=`${files.length} file(s) ready for local parsing.`;onChange?.(result);render();}catch(error){notice=error.message;render();}});host.addEventListener('click',e=>{const action=e.target.closest('[data-vrp-action]')?.dataset.vrpAction;if(!action)return;try{if(action==='parse'){result=parse(files);notice='Extraction complete. Review source line references and limitations.';onChange?.(result);render();}if(action==='export'&&result)onExport?.(result);}catch(error){notice=error.message;render();}});}host=target;render();}
    return {mount,restore(value){result=value||null;files=[];render();}};
  }
  const api={MAX_BYTES,parse,create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceVaspResultParser=api;
})(globalThis);
