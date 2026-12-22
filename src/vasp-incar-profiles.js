/* Task-specific, review-required INCAR draft profiles. No profile certifies convergence. */
(function(scope){
  'use strict';
  const profiles={
    'surface-relaxation':{label:'Surface ionic relaxation',tags:(s)=>[['IBRION','2','Conjugate-gradient ionic relaxation'],['NSW','200','Maximum ionic steps; increase only after reviewing convergence'],['ISIF','2','Relax ions while holding the slab cell fixed'],['EDIFFG',String(-Math.abs(s.force)),'Ionic stopping threshold in eV/Å']]},
    'bulk-relaxation':{label:'Bulk cell and ionic relaxation',tags:(s)=>[['IBRION','2','Conjugate-gradient ionic relaxation'],['NSW','200','Maximum ionic steps'],['ISIF','3','Relax ions, cell shape and volume'],['EDIFFG',String(-Math.abs(s.force)),'Ionic stopping threshold in eV/Å']]},
    'molecule-relaxation':{label:'Molecular ionic relaxation',tags:(s)=>[['IBRION','2','Conjugate-gradient ionic relaxation'],['NSW','200','Maximum ionic steps'],['ISIF','2','Relax molecular coordinates with cell fixed'],['EDIFFG',String(-Math.abs(s.force)),'Ionic stopping threshold in eV/Å']]},
    'static-scf':{label:'Static self-consistent energy',tags:()=>[['IBRION','-1','Do not move ions'],['NSW','0','Static calculation'],['ISIF','2','Cell held fixed; stress is not used to relax it']]},
    'neb':{label:'Climbing-image NEB draft',tags:()=>[['IBRION','3','Damped molecular dynamics optimizer for the band'],['POTIM','0','Use the recommended NEB optimizer step convention'],['NSW','200','Maximum ionic steps'],['ISIF','2','Keep the shared endpoint cell fixed'],['IMAGES','5','Five intermediate images; endpoint folders are separate'],['SPRING','-5','NEB spring convention; review for installed VASP version'],['LCLIMB','.FALSE.','First relax the band; enable climbing image in a reviewed refinement stage']]},
    'vibrational-frequencies':{label:'Finite-difference vibrational frequencies',tags:()=>[['IBRION','5','Finite-difference Hessian; review symmetry and mobile-atom scope'],['NSW','1','One force evaluation per displacement'],['ISIF','2','Cell fixed during finite displacements'],['NFREE','2','Central differences'],['POTIM','0.015','Displacement amplitude in Å'],['ISYM','0','Disable symmetry for a general finite-difference calculation']],notes:['EDIFF is tightened to 1E-8 for force differences.','Use a fully relaxed reactant or refined candidate transition-state structure as POSCAR; this profile does not find or verify a saddle point.','Keep the displacement scope and fixed-atom treatment consistent between reactant and transition-state frequency calculations.','For a candidate transition state, inspect the eigenvector and confirm the single imaginary mode follows the intended reaction coordinate.']}
  };
  function create(key,settings={}){
    const profile=profiles[key];if(!profile)throw Error(`Unsupported VASP calculation profile: ${key}`);
    const cutoff=Number(settings.cutoff),force=Number(settings.force),ediff=Number(settings.ediff);
    if(!Number.isFinite(cutoff)||cutoff<=0)throw Error('ENCUT must be a positive finite value.');
    if(!Number.isFinite(force)||force<=0)throw Error('Force threshold must be a positive finite value.');
    if(!Number.isFinite(ediff)||ediff<=0)throw Error('EDIFF must be a positive finite value.');
    const spin=Number(settings.spin);if(![1,2].includes(spin))throw Error('ISPIN must be 1 or 2.');
    const lines=['# DRAFT ONLY: review structure, PAW datasets, version, spin, k-points and convergence before use',`SYSTEM = ${String(settings.system||profile.label).replace(/[\r\n]/g,' ').slice(0,120)}`,'PREC = Accurate',`ENCUT = ${cutoff}`,`EDIFF = ${key==='vibrational-frequencies'?'1E-8':ediff}`,`ISPIN = ${spin}`,'GGA = PE',...(settings.xc==='HSE06'?['LHFCALC = .TRUE.','HFSCREEN = 0.2','AEXX = 0.25','# HSE06 draft: verify the hybrid k-point protocol and installed VASP version.']:[]),'ISMEAR = 0','SIGMA = 0.05',`LREAL = ${key==='vibrational-frequencies'?'.FALSE.':'Auto'}`,'LWAVE = .FALSE.','LCHARG = .FALSE.'];
    const rationale=[];for(const [tag,value,reason] of profile.tags({force})){lines.push(`${tag} = ${value} # ${reason}`);rationale.push({tag,value,reason});}
    lines.push('# Add/review MAGMOM, dipole correction, charge, parallel settings and version-specific tags for this structure.');
    return {key,label:profile.label,incar:lines.join('\n'),rationale,assumptions:['Values are starting drafts, not converged settings.','No POTCAR is included; use the locally licensed PAW datasets in exact POSCAR species order.','Review atom count, spin, charge, vacuum, dipole treatment, k-point density and installed VASP version.',...(profile.notes||[])],calculationHasRun:false};
  }
  const api={profiles,create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceVaspIncarProfiles=api;
})(globalThis);
