/* Structural checks for draft VASP inputs. Passing these checks is not scientific validation. */
(function(scope){
  'use strict';
  const requiredRelax=['ENCUT','EDIFF','ISPIN','IBRION','NSW'];
  function validate(files={}){
    const checks=[],errors=[],blockers=[];
    const add=(name,status,detail)=>{checks.push({name,status,detail});if(status==='error')errors.push(detail);if(status==='blocked')blockers.push(detail);};
    const poscar=String(files.POSCAR||'');
    if(!poscar||/^\s*#/.test(poscar))add('POSCAR','blocked','A reviewed periodic POSCAR is required.');
    else {const lines=poscar.trim().split(/\r?\n/),species=(lines[5]||'').trim().split(/\s+/),counts=(lines[6]||'').trim().split(/\s+/).map(Number),selective=/^s/i.test((lines[7]||'').trim()),mode=(lines[selective?8:7]||'').trim();
      const count=counts.reduce((a,b)=>a+b,0),coord=lines.slice((selective?9:8),(selective?9:8)+count);
      const valid=species.length>0&&species.every(x=>/^[A-Z][a-z]?$/.test(x))&&counts.length===species.length&&counts.every(x=>Number.isInteger(x)&&x>0)&&/^(Direct|Cartesian|K|C)/i.test(mode)&&coord.length===count&&coord.every(line=>line.trim().split(/\s+/).slice(0,3).length===3&&line.trim().split(/\s+/).slice(0,3).every(x=>Number.isFinite(Number(x))));
      add('POSCAR',valid?'pass':'error',valid?`${count} coordinates and ${species.length} ordered species blocks parsed.`:'POSCAR species, counts, coordinate mode or coordinate rows are malformed.');
    }
    const incar=String(files.INCAR||'');
    if(!incar)add('INCAR','error','INCAR is missing.');
    else {const tags=new Map(),duplicates=[];for(const line of incar.split(/\r?\n/)){const m=/^\s*([A-Z][A-Z0-9_]*)\s*=\s*([^#!]+)\s*(?:[#!].*)?$/.exec(line);if(m){if(tags.has(m[1]))duplicates.push(m[1]);tags.set(m[1],m[2].trim());}}
      const isDOS=/\bDOS\b/i.test(tags.get('SYSTEM')||'')||tags.get('ICHARG')==='11';const required=isDOS?['ENCUT','EDIFF','ISPIN','ICHARG','ISMEAR','NSW']:requiredRelax;
      const missing=required.filter(k=>!tags.has(k));add('INCAR required tags',missing.length||duplicates.length?'error':'pass',missing.length||duplicates.length?[...(missing.length?[`Missing tags: ${missing.join(', ')}`]:[]),...(duplicates.length?[`Duplicate tags: ${[...new Set(duplicates)].join(', ')}`]:[])].join('; '):'Core calculation tags are present.');
      if(!/^\s*#\s*DRAFT ONLY/im.test(incar))add('INCAR review status','blocked','Draft status marker is missing; manual review is still required.');else add('INCAR review status','blocked','Input is explicitly a draft and requires VASP-version and scientific review.');
    }
    const kp=String(files.KPOINTS||'').trim().split(/\r?\n/);const mesh=(kp[3]||'').trim().split(/\s+/).map(Number);
    const kvalid=kp.length>=5&&Number(kp[1])===0&&/^(Gamma|Monkhorst-Pack)$/i.test((kp[2]||'').trim())&&mesh.length===3&&mesh.every(x=>Number.isInteger(x)&&x>0)&&/^0\s+0\s+0$/.test((kp[4]||'').trim());
    add('KPOINTS',kvalid?'pass':kp.length?'error':'blocked',kvalid?`Valid three-dimensional mesh: ${mesh.join(' × ')}.`:kp.length?'KPOINTS mesh format or values are invalid.':'KPOINTS is missing.');
    add('Licensed POTCAR','blocked','POTCAR must be assembled from the local licensed PAW library in POSCAR species order.');
    add('Scientific convergence','blocked','Converge cutoff, k-points, slab thickness, vacuum and force criteria for this model.');
    return {status:errors.length?'invalid':blockers.length?'draft-blocked':'structural-checks-passed',checks,errors,blockers,calculationHasRun:false};
  }
  const api={validate};if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceVaspInputValidator=api;
})(globalThis);
