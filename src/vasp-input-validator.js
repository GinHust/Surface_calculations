/* Structural checks for draft VASP inputs. Passing these checks is not scientific validation. */
(function(scope){
  'use strict';
  const requiredRelax=['ENCUT','EDIFF','ISPIN','IBRION','NSW'];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>Math.sqrt(dot(a,a));
  function inverse3(m){const d=dot(m[0],cross(m[1],m[2]));if(!Number.isFinite(d)||Math.abs(d)<1e-9)return null;return [[m[1][1]*m[2][2]-m[1][2]*m[2][1],m[0][2]*m[2][1]-m[0][1]*m[2][2],m[0][1]*m[1][2]-m[0][2]*m[1][1]],[m[1][2]*m[2][0]-m[1][0]*m[2][2],m[0][0]*m[2][2]-m[0][2]*m[2][0],m[0][2]*m[1][0]-m[0][0]*m[1][2]],[m[1][0]*m[2][1]-m[1][1]*m[2][0],m[0][1]*m[2][0]-m[0][0]*m[2][1],m[0][0]*m[1][1]-m[0][1]*m[1][0]]].map(row=>row.map(x=>x/d));}
  function rowMul(a,m){return [0,1,2].map(j=>a[0]*m[0][j]+a[1]*m[1][j]+a[2]*m[2][j]);}
  function parsePoscar(text){
    const lines=text.trim().split(/\r?\n/),scales=(lines[1]||'').trim().split(/\s+/).map(Number),rawCell=lines.slice(2,5).map(line=>line.trim().split(/\s+/).slice(0,3).map(Number));
    if(![1,3].includes(scales.length)||scales.some(x=>!Number.isFinite(x))||scales.length===3&&scales.some(x=>x<=0)||scales.length===1&&scales[0]===0||rawCell.length!==3||rawCell.some(r=>r.length!==3||r.some(x=>!Number.isFinite(x))))return {error:'POSCAR scale factor or lattice vectors are malformed.'};
    const rawVolume=dot(rawCell[0],cross(rawCell[1],rawCell[2]));if(Math.abs(rawVolume)<1e-9)return {error:'POSCAR lattice cell has zero volume.'};
    const scalar=scales.length===1?(scales[0]<0?Math.cbrt(Math.abs(scales[0]/rawVolume)):scales[0]):1;
    const cell=rawCell.map(row=>row.map((x,j)=>scales.length===3?x*scales[j]:x*scalar));
    const species=(lines[5]||'').trim().split(/\s+/),counts=(lines[6]||'').trim().split(/\s+/).map(Number),selective=/^s/i.test((lines[7]||'').trim()),mode=(lines[selective?8:7]||'').trim(),count=counts.reduce((a,b)=>a+b,0),start=selective?9:8,coord=lines.slice(start,start+count);
    const valid=species.length>0&&species.every(x=>/^[A-Z][a-z]?$/.test(x))&&counts.length===species.length&&counts.every(x=>Number.isSafeInteger(x)&&x>0)&&count<=100000&&/^(Direct|Cartesian|K|C)/i.test(mode)&&coord.length===count&&coord.every(line=>{const parts=line.trim().split(/\s+/);return parts.length>=(selective?6:3)&&parts.slice(0,3).every(x=>Number.isFinite(Number(x)))&&(!selective||parts.slice(3,6).every(x=>/^(T|F)$/i.test(x)));});
    if(!valid)return {error:'POSCAR species, counts, coordinate mode, selective flags or coordinate rows are malformed.'};
    const inv=inverse3(cell);if(!inv)return {error:'POSCAR scaled lattice cell is singular.'};
    const direct=/^d/i.test(mode),positions=coord.map(line=>{const xyz=line.trim().split(/\s+/).slice(0,3).map(Number);return direct?xyz:rowMul(xyz.map((x,i)=>scales.length===3?x*scales[i]:x*scalar),inv);});
    const selectiveFlags=coord.map(line=>selective?line.trim().split(/\s+/).slice(3,6).map(x=>/^t$/i.test(x)):[true,true,true]);
    return {structure:{species,counts,count,cell,positions,selective,coordinateMode:mode,selectiveFlags},volume:Math.abs(dot(cell[0],cross(cell[1],cell[2])))};
  }
  function summarizeSelectiveDynamics(text){
    const parsed=parsePoscar(String(text||''));if(parsed.error)return {error:parsed.error};
    const s=parsed.structure,groups=new Map();for(const flags of s.selectiveFlags){const key=flags.map(x=>x?'T':'F').join(' ');groups.set(key,(groups.get(key)||0)+1);}
    return {atomCount:s.count,selective:s.selective,coordinateMode:/^d/i.test(s.coordinateMode)?'Direct (fractional lattice directions)':'Cartesian (Cartesian directions)',groups:[...groups].map(([flags,count])=>({flags,count})),freeCounts:[0,1,2].map(axis=>s.selectiveFlags.filter(flags=>flags[axis]).length)};
  }
  function minimumPeriodicDistance(structure){const n=structure.count;if(n<2)return {singleAtom:true};if(n>300)return {skipped:true};let best=Infinity,pair=null;const speciesAt=index=>{let end=0;for(let i=0;i<structure.counts.length;i++){end+=structure.counts[i];if(index<end)return structure.species[i];}return '?';};for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const d=structure.positions[j].map((x,k)=>x-structure.positions[i][k]-Math.round(x-structure.positions[i][k]));for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)for(let z=-2;z<=2;z++){const f=[d[0]+x,d[1]+y,d[2]+z],r=[0,1,2].map(k=>f[0]*structure.cell[0][k]+f[1]*structure.cell[1][k]+f[2]*structure.cell[2][k]),dist=norm(r);if(dist<best){best=dist;pair={first:i+1,second:j+1,firstSpecies:speciesAt(i),secondSpecies:speciesAt(j)};}}}return {distance:best,pair};}
  function inspectGeometry(text){const parsed=parsePoscar(String(text||''));if(!parsed.structure)return {level:'invalid',detail:parsed.error};const proximity=minimumPeriodicDistance(parsed.structure);if(proximity.skipped)return {level:'skipped',detail:'Pair-distance screen skipped above 300 atoms; inspect this image manually.'};if(proximity.singleAtom)return {level:'information',detail:'One atom; no distinct pair can be screened.'};const {pair,distance}=proximity,atoms=`atoms ${pair.first} (${pair.firstSpecies}) and ${pair.second} (${pair.secondSpecies})`;if(distance<0.35)return {level:'error',distance,pair,detail:`Near-overlap: ${atoms} are ${distance.toFixed(4)} Å apart under periodic boundaries.`};if(distance<0.65)return {level:'warning',distance,pair,detail:`Close periodic pair: ${atoms} are ${distance.toFixed(4)} Å apart; review this image.`};return {level:'ok',distance,pair,detail:`Shortest periodic pair distance: ${distance.toFixed(4)} Å. This screen does not validate bonding or chemistry.`};}
  function validate(files={}){
    const checks=[],errors=[],blockers=[],warnings=[],information=[];let structure=null;
    const add=(name,status,detail)=>{checks.push({name,status,detail});if(status==='error')errors.push(detail);if(status==='blocked')blockers.push(detail);if(status==='warning')warnings.push(detail);if(status==='information')information.push(detail);};
    const poscar=String(files.POSCAR||'');
    if(!poscar||/^\s*#/.test(poscar))add('POSCAR','blocked','A reviewed periodic POSCAR is required.');
    else {const parsed=parsePoscar(poscar);if(parsed.structure)structure=parsed.structure;add('POSCAR',structure?'pass':'error',structure?`${structure.count} coordinates, scaled cell and ${structure.species.length} ordered species blocks parsed.`:parsed.error);
      if(structure){add('Cell geometry','pass',`Periodic cell volume: ${parsed.volume.toFixed(5)} Å³. Scale factor and lattice are non-singular.`);const proximity=minimumPeriodicDistance(structure);if(proximity.skipped)add('Minimum-image distance','information','Periodic pair-distance screen skipped for more than 300 atoms; inspect the structure in a geometry tool.');else if(proximity.singleAtom)add('Minimum-image distance','information','A single-atom structure has no distinct atom pair to screen.');else if(proximity.distance<0.35)add('Minimum-image distance','error',`Near-overlap: atoms ${proximity.pair.first} (${proximity.pair.firstSpecies}) and ${proximity.pair.second} (${proximity.pair.secondSpecies}) are ${proximity.distance.toFixed(4)} Å apart under periodic boundaries.`);else if(proximity.distance<0.65)add('Minimum-image distance','warning',`Close periodic pair: atoms ${proximity.pair.first} (${proximity.pair.firstSpecies}) and ${proximity.pair.second} (${proximity.pair.secondSpecies}) are ${proximity.distance.toFixed(4)} Å apart; review this geometry.`);else add('Minimum-image distance','pass',`Shortest periodic pair distance: ${proximity.distance.toFixed(4)} Å. This screen does not validate bonding or chemistry.`);}
    }
    const incar=String(files.INCAR||'');
    if(!incar)add('INCAR','error','INCAR is missing.');
    else {const tags=new Map(),duplicates=[];for(const line of incar.split(/\r?\n/)){const m=/^\s*([A-Z][A-Z0-9_]*)\s*=\s*([^#!]+)\s*(?:[#!].*)?$/.exec(line);if(m){if(tags.has(m[1]))duplicates.push(m[1]);tags.set(m[1],m[2].trim());}}
      let manifestTask='';try{manifestTask=JSON.parse(String(files['run-manifest.json']||'{}')).task||'';}catch{}const isVibrational=manifestTask==='vib',isDOS=/\bDOS\b/i.test(tags.get('SYSTEM')||'')||tags.get('ICHARG')==='11';const required=isVibrational?['ENCUT','EDIFF','ISPIN','IBRION','NSW','ISIF','NFREE','POTIM','ISYM']:isDOS?['ENCUT','EDIFF','ISPIN','ICHARG','ISMEAR','NSW']:requiredRelax;
      const missing=required.filter(k=>!tags.has(k));add('INCAR required tags',missing.length||duplicates.length?'error':'pass',missing.length||duplicates.length?[...(missing.length?[`Missing tags: ${missing.join(', ')}`]:[]),...(duplicates.length?[`Duplicate tags: ${[...new Set(duplicates)].join(', ')}`]:[])].join('; '):'Core calculation tags are present.');
      if(isVibrational){const settingsOkay=tags.get('IBRION')==='5'&&Number(tags.get('NFREE'))>=2&&Number(tags.get('POTIM'))>0&&tags.get('ISYM')==='0'&&Number(tags.get('EDIFF'))<=1e-7;add('Finite-difference settings',settingsOkay?'pass':'error',settingsOkay?'Finite-difference mode, central differences, displacement, symmetry and tight EDIFF are present.':'Review IBRION=5, NFREE≥2, positive POTIM, ISYM=0 and EDIFF≤1E-7.');}      add('INCAR review status','blocked',!/^\s*#\s*DRAFT ONLY/im.test(incar)?'Draft status marker is missing; manual review is still required.':'Input is explicitly a draft and requires VASP-version and scientific review.');
    }
    const kp=String(files.KPOINTS||'').trim().split(/\r?\n/),mesh=(kp[3]||'').trim().split(/\s+/).map(Number);
    const kvalid=kp.length>=5&&Number(kp[1])===0&&/^(Gamma|Monkhorst-Pack)$/i.test((kp[2]||'').trim())&&mesh.length===3&&mesh.every(x=>Number.isInteger(x)&&x>0)&&/^0\s+0\s+0$/.test((kp[4]||'').trim());
    add('KPOINTS',kvalid?'pass':kp.length?'error':'blocked',kvalid?`Valid three-dimensional mesh: ${mesh.join(' × ')}.`:kp.length?'KPOINTS mesh format or values are invalid.':'KPOINTS is missing.');
    const potcar=files.POTCAR;
    if(!structure)add('Licensed POTCAR','blocked','Cannot check POTCAR order until a valid POSCAR is available.');
    else if(!potcar||typeof potcar.text!=='string'||!potcar.manifest)add('Licensed POTCAR','blocked','Assemble the licensed PAW datasets locally and supply their in-memory bytes and generated manifest for order checks.');
    else {
      const m=potcar.manifest,records=Array.isArray(m.datasets)?m.datasets:[],vrhfin=[...potcar.text.matchAll(/\bVRHFIN\s*=\s*([A-Z][a-z]?)\s*:/g)].map(x=>x[1]),titles=[...potcar.text.matchAll(/^\s*TITEL\s*=\s*(.+)$/gm)];
      const manifestMatches=JSON.stringify(m.species_order)===JSON.stringify(structure.species)&&JSON.stringify(m.atom_counts)===JSON.stringify(structure.counts)&&records.length===structure.species.length&&records.every((x,i)=>x.element===structure.species[i]&&Number(x.count)===structure.counts[i]);
      const bytesMatch=vrhfin.length===structure.species.length&&vrhfin.every((x,i)=>x===structure.species[i])&&titles.length===structure.species.length&&records.every((record,i)=>{const dataset=record.dataset||record.dataset_name;return typeof dataset==='string'&&titles[i][1].trim().split(/\s+/)[1]===dataset;});
      if(!manifestMatches||!bytesMatch)add('Licensed POTCAR','error','POTCAR block identities or manifest species/count order do not match the current POSCAR. Rebuild it from this exact structure.');
      else add('Licensed POTCAR','pass','Local POTCAR bytes and manifest match the POSCAR species/count order. Dataset suitability, release and license remain for user review.');
    }
    add('Scientific convergence','blocked','Converge cutoff, k-points, slab thickness, vacuum and force criteria for this model.');
    return {status:errors.length?'invalid':blockers.length?'draft-blocked':'structural-checks-passed',checks,errors,blockers,warnings,information,calculationHasRun:false};
  }
  const api={validate,summarizeSelectiveDynamics,inspectGeometry};if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceVaspInputValidator=api;
})(globalThis);
