/* Reproducible demo inputs are built by the surface generator, never by guessed coordinates. */
(function(scope){
  'use strict';
  function hydrogenatedDiamondRelaxation(builder){
    if(!builder||typeof builder.generate!=='function')throw Error('The deterministic hydrogenated-surface builder is unavailable.');
    const model=builder.generate({a:3.573,nx:2,ny:2,pucZ:4,vacuum:15,fixedBottomLayers:2,cc:1.54,ch:1.09});
    return {id:'demo-diamond-100-2x1-surface-relaxation',label:'Hydrogenated diamond (100)-(2×1) surface relaxation',problem:'Inspect and prepare a VASP surface-relaxation draft for the deterministic, symmetric H-terminated diamond (100)-(2×1) starting slab.',engine:'VASP',task:'relax',xc:'PBE',cutoff:600,scf:'1e-6',force:0.02,spin:'1',charge:0,vacuum:15,layers:8,base:2,relaxKpoints:[3,3,1],structure:model,calculationHasRun:false,execution:'demo-only'};
  }
  const api={hydrogenatedDiamondRelaxation};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceDemoProject=api;
})(globalThis);
