/* Transfer the L01 paper model and its construction settings into the shared input form. */
(function(scope){
  'use strict';
  function create(model,construction={},task='relax'){
    if(!model||!['CC','CN'].includes(model.key)||typeof model.text!=='string'||!model.text.trim())throw new Error('A generated L01 C–C or C–N slab is required.');
    if(!['relax','neb'].includes(task))throw new Error('Choose a supported L01 handoff task.');
    const number=(key,fallback)=>{const value=Number(construction[key]??fallback);if(!Number.isFinite(value))throw new Error('L01 construction settings must be finite.');return value;};
    const vacuum=number('vacuum',10),layers=2*number('pucZ',6);
    return {
      problem:'For H-terminated diamond (100), does surface-embedded nitrogen lower the activation barriers for carbon insertion into a surface dimer?',
      task,engine:'VASP',xc:'PBE',cutoff:600,scf:'0.0001',force:0.05,
      k:'1 1 1',relaxKx:1,relaxKy:1,relaxKz:1,
      spin:'2',charge:0,vacuum,layers,base:0,
      // Keep the select's persisted option key; visible labels are localized separately.
      nsite:model.key==='CN'?'표면 매입 N':'N-free',
      structure:model.name+' · unrelaxed geometric starting guess · review required',
      inputStructure:{name:model.name,text:model.text}
    };
  }
  const api={create};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceL01ModelHandoff=api;
})(globalThis);
