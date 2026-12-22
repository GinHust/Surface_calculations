/* 3Dmol.js integration. Coordinates stay in memory in this browser tab. */
(function (scope) {
  'use strict';
  const LIBRARY_URL = 'https://cdn.jsdelivr.net/npm/3dmol@2.5.5/build/3Dmol-min.js';
  const MAX_ATOMS = 10000;
  const MAX_BYTES = 5 * 1024 * 1024;
  const elements = new Set(('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' '));
  const fail = key => { throw new Error(key); };
  const tokens = line => (line || '').trim().split(/\s+/);
  const number = value => Number(String(value).replace(/[dD]/g, 'e'));
  function triple(line) {
    const values = tokens(line).slice(0, 3).map(number);
    if (values.length !== 3 || values.some(v => !Number.isFinite(v))) fail('invalid');
    return values;
  }
  function determinant(m) {
    const [a, b, c] = m;
    return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  function inverse3(m){const d=determinant(m);if(!Number.isFinite(d)||Math.abs(d)<1e-12)return null;return [[m[1][1]*m[2][2]-m[1][2]*m[2][1],m[0][2]*m[2][1]-m[0][1]*m[2][2],m[0][1]*m[1][2]-m[0][2]*m[1][1]],[m[1][2]*m[2][0]-m[1][0]*m[2][2],m[0][0]*m[2][2]-m[0][2]*m[2][0],m[0][2]*m[1][0]-m[0][0]*m[1][2]],[m[1][0]*m[2][1]-m[1][1]*m[2][0],m[0][1]*m[2][0]-m[0][0]*m[2][1],m[0][0]*m[1][1]-m[0][1]*m[1][0]]].map(row=>row.map(v=>v/d));}
  function rowMul(a,m){return [0,1,2].map(j=>a[0]*m[0][j]+a[1]*m[1][j]+a[2]*m[2][j]);}
  // Normalize VASP scaling to 1 before passing to 3Dmol, whose VASP parser
  // does not support negative volumes or three independent scale factors.
  function normalizePOSCAR(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
    if (lines.length < 8) fail('invalid');
    const scale = tokens(lines[1]).map(number);
    const lattice = lines.slice(2, 5).map(triple);
    const volume = Math.abs(determinant(lattice));
    if (!Number.isFinite(volume) || volume < 1e-12) fail('invalid');
    if (![1, 3].includes(scale.length) || scale.some(v => !Number.isFinite(v) || v === 0)) fail('invalid');
    if (scale.length === 3 && scale.some(v => v < 0)) fail('invalid');
    const s = scale.length === 3 ? scale : Array(3).fill(scale[0] < 0 ? Math.cbrt(-scale[0] / volume) : scale[0]);
    const species = tokens(lines[5]);
    if (species.every(v => /^\d+$/.test(v))) fail('species');
    if (species.some(v => !elements.has(v))) fail('species');
    const counts = tokens(lines[6]).map(Number);
    if (counts.length !== species.length || counts.some(v => !Number.isSafeInteger(v) || v < 0)) fail('invalid');
    const count = counts.reduce((a, b) => a + b, 0);
    if (count < 1) fail('invalid');
    if (count > MAX_ATOMS) fail('limit');
    let start = 7;
    if (/^s/i.test(lines[start].trim())) start++;
    const mode = (lines[start] || '').trim();
    if (!/^[dck]/i.test(mode)) fail('invalid');
    const cartesian = /^[ck]/i.test(mode);
    const positions = lines.slice(start + 1, start + 1 + count).map(triple);
    if (positions.length !== count) fail('invalid');
    return [lines[0].trim() || 'Structure', '1', ...lattice.map(v => v.map((x, i) => x * s[i]).join(' ')), species.join(' '), counts.join(' '), cartesian ? 'Cartesian' : 'Direct', ...positions.map(v => v.map((x, i) => cartesian ? x * s[i] : x).join(' '))].join('\n');
  }
  function prepareFile(name, text) {
    if (!text.trim()) fail('invalid');
    if (text.length > MAX_BYTES) fail('size');
    if (/\.xyz$/i.test(name)) {
      const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
      const count = Number(lines[0].trim());
      if (!Number.isSafeInteger(count) || count < 1) fail('invalid');
      if (count > MAX_ATOMS) fail('limit');
      if (lines.length < count + 2) fail('invalid');
      const positions = lines.slice(2, count + 2).map(line => {
        const [elem, ...coords] = tokens(line);
        if (!elements.has(elem)) fail('species');
        return elem + ' ' + triple(coords.join(' ')).join(' ');
      });
      return {format: 'xyz', text: [count, lines[1], ...positions].join('\n')};
    }
    if (/\.cif$/i.test(name)) {
      if (!/_atom_site_(?:fract|Cartn)[_.]x\b/i.test(text)) fail('invalid');
      return {format: 'cif', text};
    }
    if (/\.(?:vasp|poscar|contcar)$/i.test(name) || /^(?:POSCAR|CONTCAR)(?:[._-].*)?$/i.test(name)) {
      return {format: 'vasp', text: normalizePOSCAR(text)};
    }
    fail('format');
  }
  function parseEditablePOSCAR(text){
    const lines=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/),scale=tokens(lines[1]).map(number),rawCell=lines.slice(2,5).map(triple);
    if(![1,3].includes(scale.length)||scale.some(v=>!Number.isFinite(v)||v===0)||scale.length===3&&scale.some(v=>v<0))fail('invalid');
    const rawDet=determinant(rawCell);if(!Number.isFinite(rawDet)||Math.abs(rawDet)<1e-12)fail('invalid');
    const factors=scale.length===3?scale:Array(3).fill(scale[0]<0?Math.cbrt(-scale[0]/Math.abs(rawDet)):scale[0]);
    const cell=rawCell.map(row=>row.map((v,j)=>v*factors[j]));const inv=inverse3(cell);if(!inv)fail('invalid');
    const species=tokens(lines[5]),counts=tokens(lines[6]).map(Number);
    if(!species.length||species.some(v=>!elements.has(v))||species.length!==counts.length||counts.some(v=>!Number.isSafeInteger(v)||v<0))fail('invalid');
    const count=counts.reduce((a,b)=>a+b,0);if(count<1||count>MAX_ATOMS)fail(count>MAX_ATOMS?'limit':'invalid');
    let index=7,selective=false;if(/^s/i.test((lines[index]||'').trim())){selective=true;index++;}
    const mode=(lines[index]||'').trim();if(!/^[dck]/i.test(mode))fail('invalid');const direct=/^d/i.test(mode);index++;
    const rows=lines.slice(index,index+count);if(rows.length!==count)fail('invalid');
    const positions=[],flags=[],comments=[];
    for(const line of rows){const parts=tokens(line),xyz=parts.slice(0,3).map(number);if(xyz.length!==3||xyz.some(v=>!Number.isFinite(v)))fail('invalid');if(selective&&(!parts.slice(3,6).every(v=>/^(?:t|f)$/i.test(v))))fail('invalid');const physical=direct?xyz:xyz.map((v,j)=>v*factors[j]);positions.push(direct?xyz:rowMul(physical,inv));flags.push(selective?parts.slice(3,6).map(v=>/^t$/i.test(v)):null);const comment=line.match(/(?:!|#)\s*(.*)$/);comments.push(comment?comment[1]:'');}
    return {title:lines[0].trim()||'Edited structure',cell,species,counts,positions,selective,flags,comments};
  }
  function serializeEditablePOSCAR(structure){
    if(!structure||!Array.isArray(structure.positions)||structure.positions.length!==structure.counts.reduce((a,b)=>a+b,0))fail('invalid');
    const lines=[structure.title||'Edited structure','1.0',...structure.cell.map(row=>row.map(v=>Number(v).toFixed(12)).join(' ')),structure.species.join(' '),structure.counts.join(' '),...(structure.selective?['Selective dynamics']:[]),'Direct'];
    structure.positions.forEach((position,index)=>{if(position.length!==3||position.some(v=>!Number.isFinite(Number(v))))fail('invalid');const row=position.map(v=>Number(v).toFixed(12));if(structure.selective){const flags=structure.flags?.[index];if(!Array.isArray(flags)||flags.length!==3)fail('invalid');row.push(...flags.map(v=>v?'T':'F'));}if(structure.comments?.[index])row.push('! '+String(structure.comments[index]).replace(/[\r\n]/g,' '));lines.push(row.join(' '));});
    return lines.join('\n')+'\n';
  }
  function insertEditableAtom(structure,element,position,flags=[true,true,true]){
    if(!structure||!elements.has(element)||!Array.isArray(position)||position.length!==3||position.some(v=>!Number.isFinite(Number(v))))fail('invalid');
    const next={...structure,species:[...structure.species],counts:[...structure.counts],positions:structure.positions.map(row=>[...row]),flags:structure.selective?structure.flags.map(row=>[...row]):null,comments:[...(structure.comments||[])]};let group=next.species.indexOf(element),index;
    if(group<0){group=next.species.length;next.species.push(element);next.counts.push(0);index=next.positions.length;}else index=next.counts.slice(0,group+1).reduce((a,b)=>a+b,0);
    next.counts[group]++;next.positions.splice(index,0,position.map(Number));next.comments.splice(index,0,'');if(next.selective)next.flags.splice(index,0,flags.map(Boolean));return next;
  }
  function deleteEditableAtom(structure,index){
    if(!structure||!Number.isInteger(index)||index<0||index>=structure.positions.length||structure.positions.length<2)fail('invalid');
    const next={...structure,species:[...structure.species],counts:[...structure.counts],positions:structure.positions.map(row=>[...row]),flags:structure.selective?structure.flags.map(row=>[...row]):null,comments:[...(structure.comments||[])]};let group=0,end=next.counts[0];while(index>=end&&group<next.counts.length-1){group++;end+=next.counts[group];}
    next.positions.splice(index,1);next.comments.splice(index,1);if(next.selective)next.flags.splice(index,1);next.counts[group]--;if(next.counts[group]===0){next.counts.splice(group,1);next.species.splice(group,1);}return next;
  }
  function reduceLattice(cell){
    const basis=cell.map(row=>row.slice());
    const gramSchmidt=()=>{const star=[],mu=Array.from({length:3},()=>Array(3).fill(0)),norm=[];for(let i=0;i<3;i++){let v=basis[i].slice();for(let j=0;j<i;j++){mu[i][j]=basis[i].reduce((sum,x,k)=>sum+x*star[j][k],0)/norm[j];v=v.map((x,k)=>x-mu[i][j]*star[j][k]);}star.push(v);norm.push(v.reduce((sum,x)=>sum+x*x,0));}return {mu,norm};};
    let k=1,iterations=0,gs=gramSchmidt();while(k<3&&iterations++<1000){for(let j=k-1;j>=0;j--){const q=Math.round(gs.mu[k][j]);if(q){basis[k]=basis[k].map((v,axis)=>v-q*basis[j][axis]);gs=gramSchmidt();}}if(gs.norm[k]>=(.75-gs.mu[k][k-1]**2)*gs.norm[k-1])k++;else{[basis[k],basis[k-1]]=[basis[k-1],basis[k]];gs=gramSchmidt();k=Math.max(1,k-1);}}
    if(k<3||gs.norm.some(value=>!Number.isFinite(value)||value<1e-24))fail('invalid');return basis;
  }
  function measurePeriodicGeometry(structure,atomIndices){
    if(!structure||!Array.isArray(atomIndices)||![2,3,4].includes(atomIndices.length)||atomIndices.some(i=>!Number.isInteger(i)||i<1||i>structure.positions.length)||new Set(atomIndices).size!==atomIndices.length)fail('invalid');
    const reduced=reduceLattice(structure.cell),invReduced=inverse3(reduced);if(!invReduced)fail('invalid');
    const vector=(from,to)=>{const delta=structure.positions[to-1].map((v,k)=>v-structure.positions[from-1][k]),base=delta.map(v=>v-Math.round(v)),cell=structure.cell,cart=f=>[0,1,2].map(axis=>f[0]*cell[0][axis]+f[1]*cell[1][axis]+f[2]*cell[2][axis]),initial=cart(base),initialDistance=Math.hypot(...initial),center=rowMul(initial,invReduced).map(v=>v-Math.round(v)),seed=cart([0,0,0]);for(let axis=0;axis<3;axis++)seed[axis]=center[0]*reduced[0][axis]+center[1]*reduced[1][axis]+center[2]*reduced[2][axis];const bound=Math.min(initialDistance,Math.hypot(...seed)),radius=center.map((value,axis)=>Math.ceil(bound*Math.hypot(invReduced[0][axis],invReduced[1][axis],invReduced[2][axis])+Math.abs(value)));if(radius.some(value=>value>12))fail('search-limit');let best=initial,best2=initialDistance*initialDistance;for(let i=-radius[0];i<=radius[0];i++)for(let j=-radius[1];j<=radius[1];j++)for(let k=-radius[2];k<=radius[2];k++){const r=[0,1,2].map(axis=>(center[0]+i)*reduced[0][axis]+(center[1]+j)*reduced[1][axis]+(center[2]+k)*reduced[2][axis]),d2=r.reduce((sum,value)=>sum+value*value,0);if(d2<best2){best2=d2;best=r;}}return {vector:best,distance:Math.sqrt(best2),searchRadius:Math.max(...radius)};};
    const speciesAt=index=>{let total=0;for(let group=0;group<structure.counts.length;group++){total+=structure.counts[group];if(index<total)return structure.species[group];}return '?';};
    const atoms=atomIndices.map(index=>({index,element:speciesAt(index-1)}));
    if(atomIndices.length===2){const pair=vector(atomIndices[0],atomIndices[1]);return {kind:'periodic-distance',atoms,distance_A:Number(pair.distance.toFixed(8)),minimumImageSearch:`certified in a reduced lattice basis; searched ±${pair.searchRadius} translations`};}
    if(atomIndices.length===3){const left=vector(atomIndices[1],atomIndices[0]),right=vector(atomIndices[1],atomIndices[2]);if(left.distance<1e-12||right.distance<1e-12)fail('invalid');const dot=left.vector.reduce((sum,value,axis)=>sum+value*right.vector[axis],0),cos=Math.max(-1,Math.min(1,dot/(left.distance*right.distance)));return {kind:'periodic-angle',atoms,angle_deg:Number((Math.acos(cos)*180/Math.PI).toFixed(6)),armDistances_A:[Number(left.distance.toFixed(8)),Number(right.distance.toFixed(8))],minimumImageSearch:'each arm certified in a reduced lattice basis'};}
    const bonds=[vector(atomIndices[0],atomIndices[1]).vector,vector(atomIndices[1],atomIndices[2]).vector,vector(atomIndices[2],atomIndices[3]).vector],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((sum,value,axis)=>sum+value*b[axis],0),norm=v=>Math.hypot(...v),n1=cross(bonds[0],bonds[1]),n2=cross(bonds[1],bonds[2]),axisLength=norm(bonds[1]);if(norm(n1)<1e-12||norm(n2)<1e-12||axisLength<1e-12)fail('invalid');const signed= Math.atan2(dot(cross(n1,n2),bonds[1].map(value=>value/axisLength)),dot(n1,n2))*180/Math.PI;return {kind:'periodic-dihedral',atoms,dihedral_deg:Number(signed.toFixed(6)),bondDistances_A:bonds.map(value=>Number(norm(value).toFixed(8))),minimumImageSearch:'each consecutive bond certified in a reduced lattice basis'};
  }
  const demo = ['Diamond cubic cell - ideal geometry, visualization only', '3.567', '1 0 0', '0 1 0', '0 0 1', 'C', '8', 'Direct', '0 0 0', '0 .5 .5', '.5 0 .5', '.5 .5 0', '.25 .25 .25', '.25 .75 .75', '.75 .25 .75', '.75 .75 .25'].join('\n');
  const labels = {
    title: ['원자 구조 뷰어', 'Atomic Structure Viewer'],
    choose: ['구조 파일 열기', 'Open structure file'],
    sample: ['다이아몬드 예제', 'Diamond example'],
    formats: ['POSCAR / CONTCAR · .vasp · .cif · .xyz (첫 프레임) · 최대 5 MB / 10,000 원자', 'POSCAR / CONTCAR · .vasp · .cif · .xyz (first frame) · Up to 5 MB / 10,000 atoms'],
    top: ['위 · XY', 'Top · XY'], front: ['앞 · XZ', 'Front · XZ'], side: ['옆 · YZ', 'Side · YZ'], free: ['자유 회전', 'Free rotation'],
    fit: ['화면 맞춤', 'Fit'], plus: ['확대', 'Zoom in'], minus: ['축소', 'Zoom out'],
    cell: ['단위 셀', 'Unit cell'], bonds: ['추정 결합', 'Inferred bonds'],
    png: ['PNG 저장', 'Save PNG'], clear: ['구조 지우기', 'Clear structure'],
    empty: ['파일을 열거나 다이아몬드 예제를 선택하세요.', 'Open a file or choose the diamond example.'],
    loading: ['구조를 불러오는 중…', 'Loading structure…'],
    hint: ['직교 투영 · XY/XZ/YZ는 파일의 Cartesian 축 기준입니다. 자유 회전에서는 드래그로 회전합니다.', 'Orthographic projection · XY/XZ/YZ follow the file’s Cartesian axes. Drag to rotate in Free rotation mode.'],
    privacy: ['파일은 이 탭에서만 처리됩니다. 새로고침 후 다시 열어 주세요. 결합은 거리로 추정하며 계산 입력 검증을 의미하지 않습니다.', 'Files are processed in this tab only; reopen after refreshing. Bonds are inferred from distance. Viewing does not validate calculation inputs.'],
    demo: ['이상적 다이아몬드 단위 셀 예제 · 표면 slab 또는 계산 결과가 아닙니다.', 'Ideal diamond unit-cell example · Not a surface slab or a calculation result.'],
    loaded: ['원자', 'atoms'], noCell: ['셀 정보 없음', 'No cell data'],
    format: ['지원 형식: POSCAR, CONTCAR, .vasp, .cif, .xyz. QE .in은 먼저 변환해 주세요.', 'Use POSCAR, CONTCAR, .vasp, .cif or .xyz. Convert QE .in files first.'],
    invalid: ['구조를 읽을 수 없습니다. 원자 수, 셀 및 좌표를 확인하세요.', 'Could not read this structure. Check the atom count, cell and coordinates.'],
    species: ['원소 기호를 확인하세요. POSCAR에는 원소 이름 행이 필요합니다.', 'Check element symbols. POSCAR must include an element-name line.'],
    size: ['최대 파일 크기는 5 MB입니다.', 'The maximum file size is 5 MB.'],
    limit: ['최대 10,000개 원자를 표시할 수 있습니다.', 'This viewer supports up to 10,000 atoms.'],
    library: ['뷰어 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.', 'Could not load the viewer library. Check your internet connection and reopen the file.'],
    webgl: ['WebGL을 사용할 수 없습니다. 하드웨어 가속을 지원하는 브라우저에서 열어 주세요.', 'WebGL is unavailable. Open in a browser with hardware acceleration.'],
    export: ['이미지를 저장하지 못했습니다.', 'Could not save the image.']
  };
  let libraryPromise;
  function loadLibrary() {
    if (scope.$3Dmol) return Promise.resolve(scope.$3Dmol);
    if (!libraryPromise) libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => done(false), 20000);
      function done(ok) {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        if (ok && scope.$3Dmol) resolve(scope.$3Dmol);
        else { script.remove(); libraryPromise = null; reject(new Error('library')); }
      }
      script.src = LIBRARY_URL;
      script.onload = () => done(true);
      script.onerror = () => done(false);
      document.head.appendChild(script);
    });
    return libraryPromise;
  }
  function create({onLoad, onClear} = {}) {
    const panel = document.createElement('section');
    panel.className = 'panel structure-panel';
    panel.dataset.userContent = '';
    panel.innerHTML = `<div class="row between"><h2 data-sv-text="title"></h2><a href="https://3dmol.org/" target="_blank" rel="noopener noreferrer">3Dmol.js</a></div>
      <div class="row"><label class="structure-file"><span data-sv-text="choose"></span><input type="file" data-sv-file aria-describedby="sv-formats"></label><button type="button" class="button" data-sv-action="sample" data-sv-text="sample"></button></div>
      <p class="small" id="sv-formats" data-sv-text="formats"></p>
      <div class="tabs structure-toolbar" role="group"><button type="button" class="button" data-sv-view="top" data-sv-text="top"></button><button type="button" class="button" data-sv-view="front" data-sv-text="front"></button><button type="button" class="button" data-sv-view="side" data-sv-text="side"></button><button type="button" class="button" data-sv-view="free" data-sv-text="free"></button><button type="button" class="button" data-sv-action="fit" data-sv-text="fit"></button><button type="button" class="button" data-sv-action="plus" data-sv-text="plus"></button><button type="button" class="button" data-sv-action="minus" data-sv-text="minus"></button></div>
      <div class="structure-stage"><div class="structure-canvas" role="img"></div><div class="structure-empty" data-sv-text="empty"></div></div>
      <p class="small structure-status" role="status" aria-live="polite"></p><p class="small structure-error" role="alert" hidden></p>
      <details class="panel structure-editor"><summary>Edit periodic structure coordinates</summary><p class="small">Edit POSCAR text, then validate and reload the 3D preview. This checks file syntax and geometry fields; it does not validate chemistry or convergence.</p><label>POSCAR<textarea data-sv-poscar rows="12" spellcheck="false"></textarea></label><div class="row"><button type="button" class="button" data-sv-action="apply-edits">Validate and update preview</button><button type="button" class="button" data-sv-action="undo">Undo</button><button type="button" class="button" data-sv-action="redo">Redo</button></div><div class="item" data-sv-atom-editor hidden><h3>Selected atom editor</h3><p class="small">Click an atom in the 3D view, or enter its one-based POSCAR index. Coordinates are edited in Direct fractional units.</p><div class="fields"><label>Atom index<input type="number" min="1" step="1" data-sv-atom-index></label><label>Element<input data-sv-atom-element readonly></label><label>Direct x<input type="number" step="any" data-sv-atom-x></label><label>Direct y<input type="number" step="any" data-sv-atom-y></label><label>Direct z<input type="number" step="any" data-sv-atom-z></label></div><div class="row" data-sv-flags hidden><label class="check"><input type="checkbox" data-sv-flag-x>Move x</label><label class="check"><input type="checkbox" data-sv-flag-y>Move y</label><label class="check"><input type="checkbox" data-sv-flag-z>Move z</label></div><div class="row"><button type="button" class="button primary" data-sv-action="apply-atom">Apply atom edit and update POSCAR + 3D view</button><button type="button" class="button" data-sv-action="delete-atom">Delete selected atom</button></div><div class="item"><h3>Measure periodic geometry</h3><p class="small">Enter 2, 3 or 4 distinct one-based atom indices for a periodic distance, angle (at atom B) or signed dihedral (A–B–C–D).</p><div class="fields"><label>Atom A<input type="number" min="1" step="1" data-sv-measure-a></label><label>Atom B<input type="number" min="1" step="1" data-sv-measure-b></label><label>Atom C<input type="number" min="1" step="1" data-sv-measure-c></label><label>Atom D (optional)<input type="number" min="1" step="1" data-sv-measure-d></label></div><button type="button" class="button" data-sv-action="measure-geometry">Measure geometry</button><p class="small" data-sv-measure-result role="status" aria-live="polite"></p></div><div class="item"><h3>Add atom explicitly</h3><p class="small">Enter an element and Direct fractional coordinates. Existing species order is preserved; a new element adds a POSCAR block and requires POTCAR remapping.</p><div class="fields"><label>Element<input maxlength="2" data-sv-add-element placeholder="C"></label><label>Direct x<input type="number" step="any" data-sv-add-x></label><label>Direct y<input type="number" step="any" data-sv-add-y></label><label>Direct z<input type="number" step="any" data-sv-add-z></label></div><button type="button" class="button" data-sv-action="add-atom">Add atom and update POSCAR + 3D view</button></div></div></details>
      <div class="row between"><div class="row"><label class="check"><input type="checkbox" data-sv-cell checked><span data-sv-text="cell"></span></label><label class="check"><input type="checkbox" data-sv-bonds checked><span data-sv-text="bonds"></span></label></div><div class="row"><button type="button" class="button" data-sv-action="png" data-sv-text="png"></button><button type="button" class="button" data-sv-action="clear" data-sv-text="clear"></button></div></div>
      <p class="small structure-note" data-sv-text="hint"></p><p class="small" data-sv-text="privacy"></p>`;
    const canvas = panel.querySelector('.structure-canvas');
    const status = panel.querySelector('.structure-status');
    const error = panel.querySelector('.structure-error');
    const cell = panel.querySelector('[data-sv-cell]');
    const bonds = panel.querySelector('[data-sv-bonds]');
    const poscarEditor = panel.querySelector('[data-sv-poscar]');
    const atomEditor=panel.querySelector('[data-sv-atom-editor]'),atomIndex=panel.querySelector('[data-sv-atom-index]'),atomElement=panel.querySelector('[data-sv-atom-element]'),atomInputs=['x','y','z'].map(axis=>panel.querySelector(`[data-sv-atom-${axis}]`)),flagRow=panel.querySelector('[data-sv-flags]'),flagInputs=['x','y','z'].map(axis=>panel.querySelector(`[data-sv-flag-${axis}]`)),addElement=panel.querySelector('[data-sv-add-element]'),addInputs=['x','y','z'].map(axis=>panel.querySelector(`[data-sv-add-${axis}]`)),measureInputs=['a','b','c','d'].map(axis=>panel.querySelector(`[data-sv-measure-${axis}]`)),measureResult=panel.querySelector('[data-sv-measure-result]');
    let locale = 'en', viewer, model, record, editable=null, selectedAtom=null, undoStack=[],redoStack=[], angle = 'top', pending = false, request = 0, errorKey = '';
    const t = key => labels[key][locale === 'en' ? 1 : 0];
    function remember(stack,text){stack.push(text);if(stack.length>8)stack.shift();}
    function selectAtom(index){if(!editable||!Number.isInteger(index)||index<0||index>=editable.positions.length)return false;selectedAtom=index;const group=editable.counts.findIndex((_,groupIndex)=>index<editable.counts.slice(0,groupIndex+1).reduce((a,b)=>a+b,0));atomIndex.value=String(index+1);atomElement.value=editable.species[group]||'?';editable.positions[index].forEach((value,axis)=>atomInputs[axis].value=String(Number(value.toFixed(8))));flagRow.hidden=!editable.selective;if(editable.selective)editable.flags[index].forEach((value,axis)=>flagInputs[axis].checked=value);atomEditor.hidden=false;panel.querySelector('.structure-editor').open=true;return true;}
    function update() {
      panel.querySelectorAll('[data-sv-text]').forEach(el => { el.textContent = t(el.dataset.svText); });
      canvas.setAttribute('aria-label', t('title') + ' · ' + t(angle));
      panel.querySelector('.structure-empty').hidden = Boolean(model);
      panel.querySelector('.structure-empty').textContent = t(pending ? 'loading' : 'empty');
      panel.querySelectorAll('button').forEach(b => { b.disabled = pending || (!model && b.dataset.svAction !== 'sample'); });
      panel.querySelectorAll('[data-sv-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.svView === angle)));
      cell.disabled = pending || !record?.hasCell;
      bonds.disabled = pending || !model;
      panel.querySelector('[data-sv-action="apply-edits"]').disabled = pending || !record || record.format !== 'vasp';
      panel.querySelector('.structure-editor').hidden = !record || record.format !== 'vasp';
      panel.querySelector('[data-sv-action="apply-atom"]').disabled=pending||!editable||selectedAtom===null;
      panel.querySelector('[data-sv-action="delete-atom"]').disabled=pending||!editable||editable.positions.length<2||selectedAtom===null;
      panel.querySelector('[data-sv-action="add-atom"]').disabled=pending||!editable;
      panel.querySelector('[data-sv-action="measure-geometry"]').disabled=pending||!editable;
      panel.querySelector('[data-sv-action="undo"]').disabled=pending||!undoStack.length;
      panel.querySelector('[data-sv-action="redo"]').disabled=pending||!redoStack.length;
      atomIndex.disabled=pending||!editable;atomInputs.forEach(input=>input.disabled=pending||!editable);flagInputs.forEach(input=>input.disabled=pending||!editable||!editable.selective);
      addElement.disabled=pending||!editable;addInputs.forEach(input=>input.disabled=pending||!editable);
      measureInputs.forEach(input=>input.disabled=pending||!editable);
      atomEditor.hidden=!editable;
      if(atomIndex)atomIndex.max=String(editable?.positions.length||1);
      status.textContent = pending ? t('loading') : record ? `${record.name} · ${record.count} ${t('loaded')} · ${record.hasCell ? 'Å' : t('noCell')}${record.demo ? ' · ' + t('demo') : ''}` : '';
      error.hidden = !errorKey;
      error.textContent = errorKey ? t(errorKey) : '';
    }
    function orient(next) {
      angle = next;
      if (!viewer || !model) return;
      viewer.setConfig({disableMouse: next !== 'free'});
      viewer.setProjection('orthographic');
      const view = viewer.getView();
      // Quaternion components occupy indices 4–7 (x,y,z,w).
      view.splice(4, 4, 0, 0, 0, 1);
      viewer.setView(view);
      if (next === 'front') viewer.rotate(90, 'x');
      if (next === 'side') viewer.rotate(90, 'y');
      if (next === 'free') { viewer.rotate(60, 'x'); viewer.rotate(30, 'y'); }
      viewer.zoomTo();
      viewer.render();
      update();
    }
    function style() {
      if (!model) return;
      viewer.setStyle({}, {sphere: {scale: .28, colorscheme: 'Jmol'}, ...(bonds.checked ? {stick: {radius: .1, colorscheme: 'Jmol'}} : {})});
      if(selectedAtom!==null)viewer.setStyle({index:selectedAtom},{sphere:{scale:.48,color:'#f97316'},...(bonds.checked?{stick:{radius:.14,color:'#f97316'}}:{})});
      viewer.removeUnitCell(model);
      if (cell.checked && record.hasCell) viewer.addUnitCell(model, {box: {color: '#5b8496'}, alabel: 'a', blabel: 'b', clabel: 'c'});
      viewer.render();
    }
    async function load(name, read, isDemo = false, preserveHistory = false) {
      const token = ++request;
      if(!preserveHistory){undoStack=[];redoStack=[];}
      pending = true; errorKey = ''; update();
      let candidate;
      try {
        const text = await read();
        if (token !== request) return;
        const prepared = prepareFile(name, text);
        const lib = await loadLibrary();
        if (token !== request) return;
        if (!viewer) {
          try { viewer = lib.createViewer(canvas, {backgroundColor: '#f7fafb', antialias: true, orthographic: true, disableMouse: true}); }
          catch (_) { fail('webgl'); }
          if (!viewer) fail('webgl');
        }
        candidate = viewer.addModel(prepared.text, prepared.format, {doAssembly: true, duplicateAssemblyAtoms: true, normalizeAssembly: true});
        const atoms = candidate.selectedAtoms({});
        if (!atoms.length || atoms.some(a => !elements.has(a.elem) || ![a.x, a.y, a.z].every(Number.isFinite))) fail('invalid');
        if (atoms.length > MAX_ATOMS) fail('limit');
        if(prepared.format==='vasp')candidate.setClickable({},true,atom=>{if(Number.isInteger(atom.index)){selectAtom(atom.index);style();update();}});
        if (model) { viewer.removeUnitCell(model); viewer.removeModel(model); }
        model = candidate; candidate = null;
        record = {name, count: atoms.length, hasCell: Boolean(model.getCrystData()), demo: isDemo, format: prepared.format, text: prepared.format === 'vasp' ? text : null,editedFromViewer:preserveHistory};
        editable=prepared.format==='vasp'?parseEditablePOSCAR(text):null;selectedAtom=editable?.positions.length?0:null;measureInputs.forEach(input=>input.value='');measureResult.textContent='';if(selectedAtom!==null)selectAtom(selectedAtom);else atomEditor.hidden=true;
        if (poscarEditor) poscarEditor.value = record.text || '';
        style(); orient('top');
        onLoad?.(record);
      } catch (err) {
        if (candidate) viewer.removeModel(candidate);
        if (token === request) errorKey = labels[err.message] ? err.message : 'invalid';
      } finally {
        if (token === request) { pending = false; update(); }
      }
    }
    panel.addEventListener('change', e => {
      if (e.target.matches('[data-sv-file]')) {
        const file = e.target.files[0];
        e.target.value = '';
        if (file) load(file.name, () => { if (file.size > MAX_BYTES) fail('size'); return file.text(); });
      } else if (e.target === cell || e.target === bonds) style();
      else if(e.target===atomIndex){const index=Number(atomIndex.value)-1;if(!selectAtom(index)){atomIndex.setCustomValidity('Enter an atom index within the current POSCAR.');atomIndex.reportValidity();}else{atomIndex.setCustomValidity('');style();update();}}
    });
    panel.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.svView) { orient(b.dataset.svView); return; }
      switch (b.dataset.svAction) {
        case 'sample': load('diamond-demo.vasp', () => Promise.resolve(demo), true); break;
        case 'fit': viewer.zoomTo(); viewer.render(); break;
        case 'plus': viewer.zoom(1.2); viewer.render(); break;
        case 'minus': viewer.zoom(1 / 1.2); viewer.render(); break;
        case 'clear':
          request++; viewer.removeUnitCell(model); viewer.removeAllModels(); viewer.render();
          model = record = null;editable=null;selectedAtom=null;undoStack=[];redoStack=[];errorKey = ''; update(); onClear?.(); break;
        case 'apply-atom':
          if(!editable||selectedAtom===null)break;
          try{const position=atomInputs.map(input=>Number(input.value));if(position.some(value=>!Number.isFinite(value)))fail('invalid');remember(undoStack,record.text);redoStack=[];editable.positions[selectedAtom]=position;if(editable.selective)editable.flags[selectedAtom]=flagInputs.map(input=>input.checked);const text=serializeEditablePOSCAR(editable);poscarEditor.value=text;load(record.name,()=>Promise.resolve(text),record.demo,true);}catch(_){errorKey='invalid';update();}
          break;
        case 'add-atom':
          if(!editable)break;
          try{const raw=addElement.value.trim(),element=raw?raw[0].toUpperCase()+raw.slice(1).toLowerCase():'',position=addInputs.map(input=>input.value.trim()===''?NaN:Number(input.value));if(position.some(value=>!Number.isFinite(value)))fail('invalid');const next=insertEditableAtom(editable,element,position);remember(undoStack,record.text);redoStack=[];const text=serializeEditablePOSCAR(next);poscarEditor.value=text;load(record.name,()=>Promise.resolve(text),record.demo,true);}catch(_){errorKey='invalid';update();}
          break;
        case 'delete-atom':
          if(!editable||selectedAtom===null)break;
          try{const next=deleteEditableAtom(editable,selectedAtom);remember(undoStack,record.text);redoStack=[];const text=serializeEditablePOSCAR(next);poscarEditor.value=text;load(record.name,()=>Promise.resolve(text),record.demo,true);}catch(_){errorKey='invalid';update();}
          break;
        case 'measure-geometry':
          try{const indexes=measureInputs.filter(input=>input&&input.value.trim()!=='').map(input=>Number(input.value));const measured=measurePeriodicGeometry(editable,indexes);measureResult.textContent=measured.kind==='periodic-distance'?`Minimum-image distance ${measured.atoms[0].index} (${measured.atoms[0].element}) – ${measured.atoms[1].index} (${measured.atoms[1].element}): ${measured.distance_A.toFixed(6)} Å.`:measured.kind==='periodic-angle'?`Angle ${measured.atoms.map(atom=>atom.index+' ('+atom.element+')').join(' – ')}: ${measured.angle_deg.toFixed(4)}°; arms ${measured.armDistances_A.map(value=>value.toFixed(6)).join(' and ')} Å.`:`Signed dihedral ${measured.atoms.map(atom=>atom.index+' ('+atom.element+')').join(' – ')}: ${measured.dihedral_deg.toFixed(4)}°; bonds ${measured.bondDistances_A.map(value=>value.toFixed(6)).join(' and ')} Å.`;}catch(_){measureResult.textContent='Enter two, three or four distinct, valid atom indices.';}
          break;
        case 'undo':if(undoStack.length){remember(redoStack,record.text);const text=undoStack.pop();poscarEditor.value=text;load(record.name,()=>Promise.resolve(text),record.demo,true);}break;
        case 'redo':if(redoStack.length){remember(undoStack,record.text);const text=redoStack.pop();poscarEditor.value=text;load(record.name,()=>Promise.resolve(text),record.demo,true);}break;
        case 'apply-edits':
          if (!record || record.format !== 'vasp') break;
          try { prepareFile(record.name, poscarEditor.value); }
          catch (_) { errorKey = 'invalid'; update(); break; }
          remember(undoStack,record.text);redoStack=[];load(record.name, () => Promise.resolve(poscarEditor.value), record.demo,true);
          break;
        case 'png':
          try { const a = document.createElement('a'); viewer.render(); a.href = viewer.pngURI(); a.download = record.name.replace(/\.[^.]+$/, '') + '-' + angle + '.png'; a.click(); }
          catch (_) { errorKey = 'export'; update(); }
          break;
      }
    });
    // Keep one canvas/context while the surrounding app rerenders or changes pages.
    new ResizeObserver(() => { if (viewer && canvas.isConnected && canvas.clientWidth) { viewer.resize(); viewer.render(); } }).observe(canvas);
    return {
      loadFile(name, text) { return load(name, () => Promise.resolve(text)); },
      mount(host, nextLocale) { locale = 'en'; host.appendChild(panel); update(); if (viewer) { viewer.resize(); viewer.render(); } }
    };
  }
  const api = {create, prepareFile, normalizePOSCAR, parseEditablePOSCAR, serializeEditablePOSCAR, insertEditableAtom, deleteEditableAtom, measurePeriodicGeometry, demo};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else scope.SurfaceStructureViewer = api;
})(globalThis);
