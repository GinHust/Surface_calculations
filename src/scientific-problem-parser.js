/* Deterministic first-pass parser. It extracts explicit text and proposes reviewable workflow steps; it never creates coordinates or results. */
(function(scope){
  'use strict';
  const SCHEMA='surface-compute/scientific-problem/v1',MAX_TEXT=12000;
  const copy=value=>JSON.parse(JSON.stringify(value));
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clean=value=>String(value??'').replace(/\s+/g,' ').trim();
  function capture(text,regex,transform=x=>x){const m=regex.exec(text);return m?{value:transform(m[1]||m[0]),evidence:clean(m[0])}:null;}
  function objectiveType(text){
    if(/hydrogen\s+abstraction|H\s+abstraction|t(?:a|á|ấ|ắ|ạ|ặ|ách)\s+H|lấy\s+H\s+khỏi|bứt\s+H/i.test(text))return 'hydrogen-abstraction';
    if(/adsorption|adsorb(?:ed|ate)?|hấp\s+phụ|hap\s+phu/i.test(text))return 'adsorption';
    if(/surface\s+(?:diffusion|migration)|diffusion|migration|khuếch\s+tán|khuếch\s+trên|dịch\s+chuyển\s+bề\s+mặt/i.test(text))return 'surface-migration';
    if(/surface\s+energy|năng\s+lượng\s+bề\s+mặt/i.test(text))return 'surface-energy';
    if(/transition[- ]state|\bNEB\b|nudged elastic band|trạng thái chuyển tiếp|tìm trạng thái chuyển tiếp/i.test(text))return 'reaction-path';
    if(/relax(?:ation)?|optimi[sz](?:e|ation)|tối ưu(?:\s+hóa)?/i.test(text))return 'structure-relaxation';
    if(/surface|slab|bề mặt|mặt tinh thể/i.test(text))return 'surface-model';
    return 'unresolved';
  }
  function taskName(type){return ({'hydrogen-abstraction':'Hydrogen abstraction','adsorption':'Adsorption','surface-migration':'Surface migration','surface-energy':'Surface energy','reaction-path':'Reaction path','structure-relaxation':'Structure relaxation','surface-model':'Surface model definition',unresolved:'Unresolved research task'})[type];}
  function addParameter(list,name,value,evidence,source='explicit-text'){
    if(value!==null&&value!==undefined&&value!=='')list.push({name,value,source,evidence:evidence||''});
  }
  function job(id,task,purpose,dependsOn=[],requiredInputs=[],expectedOutputs=[]){return {id,task,purpose,dependsOn,requiredInputs,expectedOutputs,status:'blocked',blockers:['Researcher review is pending.','Validated structures and matching local potentials are not attached.','A compatible solver environment has not been selected.']};}
  function graph(type,quantity,reaction){
    const jobs=[];
    if(type==='adsorption'){
      jobs.push(job('c1','relax','Relax the clean surface model.',[],['Reviewed surface POSCAR','Surface termination and fixed-layer definition'],['CONTCAR','OSZICAR','OUTCAR']));
      jobs.push(job('c2','relax','Relax the isolated adsorbate in a suitable gas-phase cell.',[],['Molecular POSCAR','Spin and charge review'],['CONTCAR','OSZICAR','OUTCAR']));
      jobs.push(job('c3','relax','Relax the adsorbed surface model.',[],['Reviewed adsorbed POSCAR','Adsorption site and orientation review'],['CONTCAR','OSZICAR','OUTCAR']));
      jobs.push(job('c4','scf','Compute a consistent static energy for the relaxed clean surface.',['c1'],['c1/CONTCAR','Shared static XC, cutoff, spin and convergence protocol'],['E_surface from OUTCAR']));
      jobs.push(job('c5','scf','Compute a consistent static energy for the relaxed isolated adsorbate.',['c2'],['c2/CONTCAR','Gas-phase cell and Γ-point review','Shared static XC, cutoff, spin and convergence protocol'],['E_adsorbate from OUTCAR']));
      jobs.push(job('c6','scf','Compute a consistent static energy for the relaxed adsorbed system.',['c3'],['c3/CONTCAR','Shared static XC, cutoff, spin and convergence protocol'],['E_surface+adsorbate from OUTCAR']));
      jobs.push(job('c7','analysis','Evaluate adsorption energy using the three matched static references.',['c4','c5','c6'],['E_surface+adsorbate','E_surface','E_adsorbate','Balanced composition and same energy convention'],['E_ads and provenance record']));
    }else if(type==='hydrogen-abstraction'||type==='reaction-path'||type==='surface-migration'){
      const r=reaction||'Explicit atom-balanced reaction and endpoint structures are missing.';
      jobs.push(job('c1','structure','Define and review the initial state.',[],['Initial-state composition','Initial-state POSCAR or deterministic construction specification'],['Reviewed initial-state structure']));
      jobs.push(job('c2','structure','Define and review the final state.',[],['Final-state composition','Final-state POSCAR or deterministic construction specification'],['Reviewed final-state structure']));
      jobs.push(job('c3','relax','Relax the initial state.',['c1'],['c1/reviewed structure','Selected spin and charge'],['Relaxed initial-state CONTCAR','E_IS']));
      jobs.push(job('c4','relax','Relax the final state.',['c2'],['c2/reviewed structure','Same path composition, cell and atom ordering'],['Relaxed final-state CONTCAR','E_FS']));
      jobs.push(job('c5','neb-prepare','Map atoms and generate interpolation images from the relaxed endpoints.',['c3','c4'],['E_IS structure','E_FS structure','Reviewed atom mapping','Same atom count and cell'],['NEB image folders']));
      jobs.push(job('c6','neb','Run a climbing-image NEB calculation.',['c5'],['Validated NEB folders','Version-compatible VASP settings','MPI layout'],['NEB energy profile','Candidate saddle-point image']));
      jobs.push(job('c7','ts-refine','Refine the candidate transition state and verify its reaction mode.',['c6'],['Candidate saddle-point structure','TS refinement protocol'],['Refined TS structure','E_TS','Vibrational modes']));
      jobs.push(job('c8','vibrations','Calculate initial-state vibrational modes for a stated thermodynamic model.',['c3'],['Relaxed initial state','Displacement and convergence protocol'],['Frequencies_IS','ZPE_IS']));
      jobs.push(job('c9','vibrations','Calculate transition-state vibrational modes and inspect the reaction coordinate.',['c7'],['Refined transition state','Mode analysis protocol'],['Frequencies_TS','ZPE_TS']));
      jobs.push(job('c10','vibrations','Calculate final-state vibrational modes for the same thermodynamic model.',['c4'],['Relaxed final state','Displacement and convergence protocol'],['Frequencies_FS','ZPE_FS']));
      jobs.push(job('c11','analysis','Calculate forward/reverse electronic barriers and reaction energy from matched states.',['c3','c4','c7'],['E_IS','E_FS','E_TS','Consistent energy references'],['Ea_forward','Ea_reverse','Delta_E']));
      jobs.push(job('c12','analysis','Apply zero-point corrections using the reviewed vibrational calculations.',['c8','c9','c10','c11'],['Frequencies_IS','Frequencies_TS','Frequencies_FS','Electronic barriers'],['ZPE-corrected energies']));
      jobs.push(job('c13','kinetics','Calculate temperature-dependent rates only after selecting a kinetic model and prefactors.',['c12'],['Temperature range','Reaction model','Entropy and prefactor assumptions'],['Rate constants','Arrhenius summary']));
    }else{
      jobs.push(job('c1','structure','Define and validate the periodic model.',[],['Material and crystal orientation','Cell, slab, termination and fixed-atom decisions'],['Reviewed POSCAR']));
      jobs.push(job('c2','relax','Relax the reviewed model.',[],['c1/Reviewed POSCAR','INCAR and KPOINTS convergence protocol'],['Relaxed CONTCAR','OUTCAR']));
      jobs.push(job('c3','scf','Compute the requested static observable from a relaxed structure.',['c2'],['c2/CONTCAR','Matching POTCAR','Consistent energy protocol'],['Energy and electronic outputs']));
      jobs.push(job('c4','analysis','Extract and report only quantities supported by completed outputs.',['c3'],['Converged solver outputs','Quantity definition'],['Provenance-linked result record']));
    }
    const ids=new Set();for(const item of jobs){if(item.dependsOn.some(d=>!ids.has(d)))throw Error('Invalid workflow dependency order.');ids.add(item.id);}
    return {status:'draft-not-run',calculationHasRun:false,jobs,edges:jobs.flatMap(x=>x.dependsOn.map(from=>({from,to:x.id})))};
  }
  function parse(text){
    if(typeof text!=='string'||!text.trim())throw Error('Enter a research problem before analysis.');
    if(text.length>MAX_TEXT)throw Error('Research description must be 12,000 characters or fewer.');
    const normalized=text.normalize('NFC'),type=objectiveType(normalized),userDefined=[],physicallyDerived=[],recommended=[],missingOrAmbiguous=[];
    const material=capture(normalized,/(?:\bdiamond\b|kim\s+cương|kim\s+cuong)/i,()=> 'Diamond');
    const hkl=capture(normalized,/(?:Miller\s+(?:index|plane|indices?)\s*(?:of|is|=|:)?\s*)?\(([01]{3})\)|\b(?:diamond|surface|slab)\s+([01]{3})\b/i,m=>m.replace(/[()\s]/g,''));
    // Capture the first explicit crystallographic plane only; do not infer a facet from material name.
    const hklValue=hkl?.value||null;
    const reconstruction=capture(normalized,/(?:\(?\s*)?(2\s*[×xX]\s*1)(?:\s*\)?)\s*(?:reconstruction|surface|reconstruction)?/i,m=>m.replace(/\s/g,'').replace(/[xX]/,'×'));
    const termination=capture(normalized,/(partially\s+(?:H|hydrogen)[- ]?(?:terminated|hydrogenated)|fully\s+(?:H|hydrogen)[- ]?(?:terminated|hydrogenated)|(?:H|hydrogen)[- ]?terminated|hydrogenated|đã\s+hydro\s+hóa|hydro\s+hóa|bão\s+hòa\s+H)/i,m=>/partially/i.test(m)||/một\s+phần/i.test(m)?'Partially hydrogenated':/fully/i.test(m)?'Fully hydrogenated':'Hydrogen-terminated');
    const speciesPattern=/(\b(?:CH\s*[₃3]|CH\s*[₂2]|CH\s*[₄4]|CH|H\s*[₂2]|H|hydrogen\s+atom|methyl\s+radical|methyl|gốc\s+CH\s*[₃3]|nguyên\s+tử\s+H)\b)/i;
    let adsorbate=capture(normalized,speciesPattern,m=>{
      const v=m.replace(/\s+/g,'').toUpperCase().replace('₃','3').replace('₂','2').replace('₄','4');
      if(v.includes('CH3')||/METHYL|GỐCCH3/.test(v))return 'CH3';if(v.includes('CH2'))return 'CH2';if(v.includes('CH4'))return 'CH4';if(v==='CH')return 'CH';if(v.includes('H2'))return 'H2';if(v==='H'||/HYDROGENATOM|NGUYÊNTỬH/.test(v))return 'H';return null;
    });
    const site=capture(normalized,/(?:dangling\s+bond|unsaturated\s+(?:site|dimer)|dimer\s+site|top\s+site|bridge\s+site|hollow\s+site|vị\s+trí\s+(?:liên\s+kết\s+)?chưa\s+bão\s+hòa|dangling\s+bond)/i,m=>clean(m));
    const arrow=/(?:^|[\n.;])\s*([^\n.;]{1,180}?)\s*(?:->|→|⟶)\s*([^\n.;]{1,180})/m.exec(normalized);
    const equation=arrow?{initial:clean(arrow[1]),final:clean(arrow[2]),evidence:clean(arrow[0])}:null;
    const quantityRules=[
      ['activation-energy',/(?:activation\s+(?:energy|barrier)|energy\s+barrier|\bEa\b|năng\s+lượng\s+hoạt\s+hóa|hàng\s+rào\s+năng\s+lượng)/i],
      ['reaction-energy',/(?:reaction\s+energy|reaction\s+energetics|năng\s+lượng\s+phản\s+ứng)/i],
      ['adsorption-energy',/(?:adsorption\s+energy|binding\s+energy|năng\s+lượng\s+hấp\s+phụ)/i],
      ['vibrational-frequencies',/(?:vibrational\s+frequenc(?:y|ies)|phonon\s+modes|tần\s+số\s+dao\s+động)/i],
      ['zero-point-energy',/(?:zero[- ]point\s+energy|\bZPE\b|năng\s+lượng\s+điểm\s+không)/i],
      ['temperature-dependent-rate',/(?:rate\s+constant|reaction\s+rate|Arrhenius|hằng\s+số\s+tốc\s+độ|tốc\s+độ\s+phản\s+ứng)/i],
      ['relaxed-structure',/(?:stable\s+structure|most\s+stable|optimized\s+structure|cấu\s+trúc\s+ổn\s+định|cấu\s+trúc\s+tối\s+ưu)/i]
    ];
    const quantities=[];for(const [id,regex] of quantityRules){const match=capture(normalized,regex,m=>m);if(match)quantities.push({id,label:({ 'activation-energy':'Activation energy / barrier','reaction-energy':'Reaction energy','adsorption-energy':'Adsorption energy','vibrational-frequencies':'Vibrational frequencies','zero-point-energy':'Zero-point energy','temperature-dependent-rate':'Temperature-dependent reaction rate','relaxed-structure':'Relaxed structure'})[id],evidence:match.evidence});}
    const engine=capture(normalized,/\b(VASP|Quantum\s+ESPRESSO|QE)\b/i,m=>/^QE$/i.test(m)?'Quantum ESPRESSO':m.toUpperCase()==='VASP'?'VASP':'Quantum ESPRESSO');
    const dft=capture(normalized,/(?:\bDFT\b|density\s+functional\s+theory|lý\s+thuyết\s+hàm\s+mật\s+độ)/i,m=>m);
    const objective={type, label:taskName(type), userText:normalized};
    addParameter(userDefined,'research-objective',taskName(type),normalized.slice(0,Math.min(500,normalized.length)));
    addParameter(userDefined,'material',material?.value,material?.evidence);
    addParameter(userDefined,'miller-index',hklValue,hkl?.evidence);
    addParameter(userDefined,'surface-reconstruction',reconstruction?.value,reconstruction?.evidence);
    addParameter(userDefined,'surface-termination',termination?.value,termination?.evidence);
    addParameter(userDefined,'reactive-species',adsorbate?.value,adsorbate?.evidence);
    addParameter(userDefined,'reaction-site',site?.value,site?.evidence);
    if(equation)addParameter(userDefined,'reaction-equation',equation.initial+' → '+equation.final,equation.evidence);
    if(quantities.length)addParameter(userDefined,'requested-observables',quantities.map(x=>x.label),quantities.map(x=>x.evidence).join(' | '));
    addParameter(userDefined,'electronic-structure-method',dft?.value,dft?.evidence);
    addParameter(userDefined,'solver',engine?.value,engine?.evidence);

    if(type==='adsorption')physicallyDerived.push({name:'adsorption-energy definition',value:'E_ads = E(surface + adsorbate) − E(surface) − E(adsorbate)',basis:'Requires the combined system, matching clean surface, and an explicitly defined isolated adsorbate reference.',status:'derived-workflow-requirement'});
    if(quantities.some(q=>q.id==='activation-energy'))physicallyDerived.push({name:'barrier references',value:'E_a,forward = E_TS − E_IS; E_a,reverse = E_TS − E_FS',basis:'Initial, final and transition-state energies must use a consistent model and energy convention.',status:'derived-workflow-requirement'});
    if(quantities.some(q=>q.id==='reaction-energy')&&equation)physicallyDerived.push({name:'reaction-energy definition',value:'ΔE = E_FS − E_IS',basis:'Applied to the explicitly parsed reaction endpoints only after atom balance and energy-reference review.',status:'derived-workflow-requirement'});

    if(type==='adsorption')recommended.push({name:'Matched adsorption references',value:'Relax the clean slab, isolated adsorbate and adsorbed slab; compare consistent static energies.',reason:'Needed to evaluate the adsorption-energy expression without mixing incompatible references.'});
    if(['hydrogen-abstraction','reaction-path','surface-migration'].includes(type))recommended.push({name:'Reaction-path method',value:'Relax atom-balanced IS and FS, map atoms, generate a reviewed NEB path, then refine and vibrationally inspect the candidate TS.',reason:'An energy maximum along an NEB path alone does not verify a transition state.'});
    if(material||hklValue||type.includes('surface'))recommended.push({name:'Slab convergence',value:'Converge lateral cell, slab thickness, vacuum, fixed layers, cutoff and k-point mesh for the selected termination.',reason:'These choices can change surface energies and reaction energetics; no values are inferred from this text.'});
    if(!engine&&dft)recommended.push({name:'Solver choice',value:'Choose VASP or another supported DFT engine explicitly.',reason:'DFT identifies a method family, not an executable or input dialect.'});

    const ask=(key,question,why)=>missingOrAmbiguous.push({key,question,why,status:'unresolved'});
    if(!material)ask('material','Which material and composition should be modeled?','Material identity changes the crystal model, pseudopotentials and electronic state.');
    if(!hklValue&&type.includes('surface'))ask('miller-index','Which Miller plane should the surface use?','The facet defines surface geometry and periodic cell.');
    if(!termination&&type.includes('surface'))ask('termination','What surface termination and coverage should be modeled?','Termination changes active sites, stoichiometry and the reference slab.');
    if(!reconstruction&&type.includes('surface'))ask('reconstruction','Is a specific surface reconstruction required?','Reconstruction changes the surface dimer pattern and atom count.');
    if(type==='adsorption'&&!site)ask('adsorption-site','Which adsorption site, orientation and initial height should be tested?','Different placements can represent different physical hypotheses.');
    if(['hydrogen-abstraction','reaction-path','surface-migration'].includes(type)&&!equation)ask('reaction-endpoints','What are the atom-balanced initial and final states?','Reaction stoichiometry and atom mapping determine whether a path can be constructed.');
    if(!quantities.length)ask('observable','Which physical observable should the workflow calculate?','A workflow depends on the requested measurable output.');
    if(!/\b(?:\d\s*[x×]\s*\d|supercell|layers?|slab\s+thickness|lớp)\b/i.test(normalized))ask('cell-size','What supercell dimensions and slab thickness should be used?','Periodic image interactions and slab size need a stated model.');
    if(type.includes('surface')&&!/vacuum|Å|angstrom|ångström/i.test(normalized))ask('vacuum','What vacuum thickness should be used?','The surface-normal periodic image separation is unspecified.');
    if(!/(?:spin|magnetic|spin-polarized|spin polarized|gốc tự do|trạng thái spin)/i.test(normalized))ask('spin','What charge and spin state should each configuration use?','Radicals and adsorbates can require a different electronic state.');
    ask('coordinates','Which reviewed coordinates or deterministic structure-construction specification define the required configurations?','The parser does not generate atomic coordinates from free text.');
    ask('potentials','Which licensed PAW datasets and release should be used?','POTCAR identity and species order must be selected and checked locally.');
    ask('convergence','What cutoff, k-point, force and SCF convergence protocol should be used?','No convergence values are inferred from the research sentence.');
    if(type==='adsorption'&&!adsorbate)ask('adsorbate','Which adsorbate or radical and spin state should be studied?','Adsorption references depend on the exact species.');

    const workflow=graph(type,quantities,equation?equation.initial+' → '+equation.final:null);
    const questions=missingOrAmbiguous.slice(0,12).map((x,i)=>({id:'q'+(i+1),key:x.key,question:x.question,why:x.why}));
    return {schema:SCHEMA,createdBy:'deterministic-rule-parser',input:{text:normalized,language:/[À-ỹ]|(?:tôi|muốn|nghiên cứu|bề mặt|tính toán|xác định)/i.test(normalized)?'vi':'en'},analysis:{objective,material:material?.value||null,surface:{millerIndex:hklValue,reconstruction:reconstruction?.value||null,termination:termination?.value||null},adsorbate:adsorbate?.value||null,reaction:equation,site:site?.value||null,observables:quantities,method:{family:dft?.value||null,engine:engine?.value||null}},parameters:{userDefined,physicallyDerived,recommended,missingOrAmbiguous},clarificationQuestions:questions,workflow,review:{status:'researcher-review-required',parserValidation:'not-scientific-validation',calculationHasRun:false}};
  }
  function validate(doc){
    if(!doc||doc.schema!==SCHEMA||doc.createdBy!=='deterministic-rule-parser'||!doc.input||typeof doc.input.text!=='string'||doc.input.text.length>MAX_TEXT||!doc.analysis||!doc.parameters||!doc.workflow)throw Error('Invalid scientific-problem document schema.');
    if(!['en','vi'].includes(doc.input.language)||!Array.isArray(doc.parameters.userDefined)||!Array.isArray(doc.parameters.physicallyDerived)||!Array.isArray(doc.parameters.recommended)||!Array.isArray(doc.parameters.missingOrAmbiguous))throw Error('Invalid parameter classification.');
    const ids=new Set();for(const item of doc.workflow.jobs){if(!item||typeof item.id!=='string'||ids.has(item.id)||!Array.isArray(item.dependsOn)||item.dependsOn.some(id=>!ids.has(id))||item.status!=='blocked')throw Error('Workflow must be an ordered DAG of blocked draft jobs.');ids.add(item.id);}
    if(doc.workflow.calculationHasRun!==false||doc.review?.calculationHasRun!==false)throw Error('Parser output cannot claim that a calculation has run.');
    return doc;
  }
  function inputHandoff(doc,currentEngine='VASP'){
    validate(doc);
    const selectedStep=doc.workflow.jobs.find(item=>['relax','scf','neb'].includes(item.task))||null;
    const task=selectedStep?.task==='neb'?'neb':selectedStep?.task==='scf'?'scf':'relax';
    const requested=doc.analysis.method.engine;
    const engine=requested==='VASP'||requested==='Quantum ESPRESSO'?requested:currentEngine;
    return {problem:doc.input.text,objective:copy(doc.analysis.objective),observables:copy(doc.analysis.observables),workflow:copy(doc.workflow),selectedStep:selectedStep?{id:selectedStep.id,task:selectedStep.task,purpose:selectedStep.purpose}:null,task,engine,structureReady:false,calculationReady:false,blockers:[...doc.parameters.missingOrAmbiguous.map(x=>x.key),'The selected input task is only the first compatible solver step; the full research workflow remains blocked.','Reviewed coordinates and convergence protocol are still required.']};
  }
  function create({initial,onChange,onApply,onExport}={}){
    let host,textValue=typeof initial?.input?.text==='string'?initial.input.text:'',result=initial?(()=>{try{return validate(copy(initial));}catch(_){return null;}})():null,editor=result?JSON.stringify(result,null,2):'',reviewed=false,notice='';
    function snapshot(){return {text:textValue,result:result?copy(result):null,editor,reviewed};}
    function save(){onChange?.(snapshot());}
    function render(){if(!host)return;
      const r=result;
      const entries=items=>items.length?`<ul>${items.map(x=>`<li><b>${esc(x.name||x.key||'Parameter')}</b>: ${esc(Array.isArray(x.value)?x.value.join(', '):x.value??x.question??'Unspecified')}<span class="small">${esc(x.evidence||x.basis||x.reason||x.why||'')}</span></li>`).join('')}</ul>`:'<p class="small">None identified from the current description.</p>';
      host.innerHTML=`<section class="panel scientific-problem-parser"><div class="small">PHASE 1 · SCIENTIFIC PROBLEM PARSER</div><h2>Define your research problem</h2><p class="muted">Describe the research goal in English or Vietnamese. This transparent local parser extracts explicit facts, lists missing decisions and proposes a blocked workflow draft. It does not invent atomic coordinates or run DFT.</p>
      <label>Research description<textarea rows="4" maxlength="12000" data-spp-text placeholder="Example: I want to study CH3 adsorption on a hydrogen-terminated diamond (100)-(2×1) surface and calculate adsorption energy.">${esc(textValue)}</textarea></label><div class="row"><button type="button" class="button primary" data-spp-action="analyze">Analyze research problem</button>${r?'<button type="button" class="button" data-spp-action="export">Export JSON</button>':''}</div>
      ${r?`<div class="inventory-counts"><div><strong>${esc(r.analysis.objective.label)}</strong><span>Detected task</span></div><div><strong>${esc(r.analysis.material||'Unspecified')}</strong><span>Material</span></div><div><strong>${r.parameters.missingOrAmbiguous.length}</strong><span>Open decisions</span></div></div>
      <div class="record"><b>Explicitly found</b><p>Surface: ${esc([r.analysis.surface.millerIndex,r.analysis.surface.reconstruction,r.analysis.surface.termination].filter(Boolean).join(' · ')||'Not fully specified')}</p><p>Adsorbate: ${esc(r.analysis.adsorbate||'Not identified')} · Observable(s): ${esc(r.analysis.observables.map(x=>x.label).join(', ')||'Not identified')} · Method: ${esc([r.analysis.method.family,r.analysis.method.engine].filter(Boolean).join(' / ')||'Not specified')}</p></div>
      <h3>Model decisions to review</h3><div class="record"><b>User-defined parameters</b>${entries(r.parameters.userDefined,'evidence')}</div><div class="record"><b>Physically derived relationships</b>${entries(r.parameters.physicallyDerived,'basis')}</div><div class="record"><b>Recommended calculation choices</b>${entries(r.parameters.recommended,'reason')}</div><div class="record"><b>Missing or ambiguous inputs · ${r.parameters.missingOrAmbiguous.length} open</b>${entries(r.parameters.missingOrAmbiguous,'why')}</div>
      <details><summary>Edit structured JSON and inspect calculation dependencies</summary><p class="small">Edit values, then validate the edited document. Extracted statements remain distinct from derived relationships and recommendations.</p><label>Reviewed problem JSON<textarea rows="18" data-spp-json spellcheck="false">${esc(editor)}</textarea></label><button type="button" class="button" data-spp-action="validate">Validate JSON edits</button><h3>Proposed calculation dependencies</h3><div class="tablebox"><table><thead><tr><th>Step</th><th>Purpose</th><th>Depends on</th><th>Status</th></tr></thead><tbody>${r.workflow.jobs.map(j=>`<tr><td>${esc(j.id)} · ${esc(j.task)}</td><td>${esc(j.purpose)}</td><td>${esc(j.dependsOn.join(', ')||'—')}</td><td>Blocked · review required</td></tr>`).join('')}</tbody></table></div></details>
      <label class="check"><input type="checkbox" data-spp-reviewed ${reviewed?'checked':''}>I reviewed the extracted facts and the assumptions above.</label><button type="button" class="button" data-spp-action="apply" ${reviewed?'':'disabled'}>Use reviewed task in Input Builder</button>
      `:''}<p class="small" role="status" data-spp-notice>${esc(notice)}</p></section>`;
    }
    function status(value){notice=value;const el=host?.querySelector('[data-spp-notice]');if(el)el.textContent=value;}
    function bind(){host.addEventListener('input',event=>{event.stopPropagation();if(event.target.hasAttribute('data-spp-text')){textValue=event.target.value;result=null;editor='';reviewed=false;notice='Text changed. Analyze it again to refresh the proposed workflow.';save();const note=host.querySelector('[data-spp-notice]');if(note)note.textContent=notice;}});
      host.addEventListener('change',event=>{event.stopPropagation();if(event.target.hasAttribute('data-spp-reviewed')){reviewed=event.target.checked;save();}});
      host.addEventListener('click',event=>{event.stopPropagation();const action=event.target.closest('[data-spp-action]')?.dataset.sppAction;if(!action)return;
        try{if(action==='analyze'){result=parse(textValue);editor=JSON.stringify(result,null,2);reviewed=false;notice='Rule-based extraction complete. Review every detected value, open question and dependency before use.';save();render();}
          else if(action==='validate'){const value=host.querySelector('[data-spp-json]')?.value;const next=validate(JSON.parse(value));result=copy(next);editor=JSON.stringify(result,null,2);reviewed=false;notice='Edited JSON passed schema and dependency-order checks. Scientific correctness still requires researcher review.';save();render();}
          else if(action==='apply'){if(!reviewed)throw Error('Review and check the problem before applying it.');if(!result)throw Error('Analyze and validate the problem first.');onApply?.(copy(result));}
          else if(action==='export'){if(!result)throw Error('Analyze the problem first.');onExport?.(copy(result));}
        }catch(error){status(error.message||'Could not process the research problem.');}
      });
    }
    return {mount(target){if(host!==target){host=target;bind();}render();},restore(value){textValue=typeof value?.text==='string'?value.text:'';result=value?.result?(()=>{try{return validate(copy(value.result));}catch(_){return null;}})():null;editor=result?JSON.stringify(result,null,2):'';reviewed=false;notice='';render();},snapshot};
  }
  const api={SCHEMA,MAX_TEXT,parse,validate,inputHandoff,create};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceScientificProblemParser=api;
})(globalThis);
