const {test} = require('node:test');
const assert = require('node:assert/strict');
const {create, prepareFile, normalizePOSCAR, parseEditablePOSCAR, serializeEditablePOSCAR, measurePeriodicGeometry, demo} = require('../src/structure-viewer.js');

function poscar(scale = '1', mode = 'Direct', position = '.25 .5 .75') {
  return ['Test', scale, '2 0 0', '0 3 0', '0 0 4', 'C', '1', mode, position].join('\n');
}
const lines = text => text.split('\n');

test('direct coordinates stay fractional while lattice is scaled', () => {
  const out = lines(normalizePOSCAR(poscar('2')));
  assert.deepEqual(out.slice(1, 5), ['1', '4 0 0', '0 6 0', '0 0 8']);
  assert.equal(out[8], '0.25 0.5 0.75');
});
test('Cartesian coordinates use the same scale as the cell', () => {
  const out = lines(normalizePOSCAR(poscar('2', 'Cartesian')));
  assert.equal(out[8], '0.5 1 1.5');
});
test('negative scale encodes target volume, not negative lengths', () => {
  const out = lines(normalizePOSCAR(poscar('-192')));
  assert.deepEqual(out.slice(2, 5), ['4 0 0', '0 6 0', '0 0 8']);
});
test('three scale factors apply by Cartesian component, including a skew cell', () => {
  const out = lines(normalizePOSCAR(poscar('2 3 4', 'Cartesian').replace('2 0 0', '2 1 0')));
  assert.deepEqual(out.slice(2, 5), ['4 3 0', '0 9 0', '0 0 16']);
  assert.equal(out[8], '0.5 1.5 3');
});
test('editable POSCAR conversion preserves Cartesian geometry and selective flags through round trip',()=>{
  const input=['Edit test','2','2 0 0','0 3 0','0 0 4','C H','1 1','Selective dynamics','Cartesian','2 3 4 T F T','0 0 0 F F F'].join('\n');
  const parsed=parseEditablePOSCAR(input);assert.deepEqual(parsed.positions[0],[1,1,1]);assert.deepEqual(parsed.flags,[[true,false,true],[false,false,false]]);parsed.positions[0]=[.25,.5,.75];const serialized=serializeEditablePOSCAR(parsed),roundtrip=parseEditablePOSCAR(serialized);assert.deepEqual(roundtrip.positions[0],[.25,.5,.75]);assert.deepEqual(roundtrip.flags,parsed.flags);assert.deepEqual(roundtrip.cell,[[4,0,0],[0,6,0],[0,0,8]]);
});
test('editable POSCAR parser interprets negative target-volume scaling and rejects malformed fixed flags',()=>{
  const input=['Target volume','-192','2 0 0','0 3 0','0 0 4','C','1','Direct','0 0 0'].join('\n');assert.deepEqual(parseEditablePOSCAR(input).cell,[[4,0,0],[0,6,0],[0,0,8]]);assert.throws(()=>parseEditablePOSCAR(input.replace('Direct\n0 0 0','Selective dynamics\nDirect\n0 0 0 T F X')),/invalid/);
});
test('periodic measurements use the minimum image for distances and three-atom angles',()=>{
  const structure={cell:[[10,0,0],[0,10,0],[0,0,10]],species:['C'],counts:[3],positions:[[.95,0,0],[.05,0,0],[.05,.1,0]]};const distance=measurePeriodicGeometry(structure,[1,2]);assert.equal(distance.distance_A,1);const angle=measurePeriodicGeometry(structure,[1,2,3]);assert.equal(angle.angle_deg,90);assert.deepEqual(angle.armDistances_A,[1,1]);assert.throws(()=>measurePeriodicGeometry(structure,[1,1]),/invalid/);
});
test('periodic dihedral uses four consecutive minimum-image bonds and a signed angle',()=>{
  const structure={cell:[[10,0,0],[0,10,0],[0,0,10]],species:['C'],counts:[4],positions:[[.1,0,0],[0,0,0],[0,.1,0],[0,.1,.1]]};const result=measurePeriodicGeometry(structure,[1,2,3,4]);assert.equal(result.kind,'periodic-dihedral');assert.equal(result.dihedral_deg,-90);assert.deepEqual(result.bondDistances_A,[1,1,1]);assert.throws(()=>measurePeriodicGeometry(structure,[1,2,3,3]),/invalid/);
});
test('minimum-image search finds short translations beyond two cells in a skew lattice',()=>{
  const structure={cell:[[1,0,0],[10.1,.01,0],[0,0,10]],species:['C'],counts:[2],positions:[[0,0,0],[.49,.49,0]]};const result=measurePeriodicGeometry(structure,[1,2]);assert(result.distance_A<.34);assert.match(result.minimumImageSearch,/certified in a reduced lattice basis; searched ±1 translations/);
});
test('3D atom picking edits POSCAR and updates the model; undo restores the previous coordinates',async()=>{
  const nodes=new Map(),handlers={};const node=()=>({value:'',hidden:false,disabled:false,checked:true,style:{},setAttribute(){},setCustomValidity(){},reportValidity(){}});
  for(const key of ['.structure-canvas','.structure-status','.structure-error','.structure-empty','.structure-editor','[data-sv-cell]','[data-sv-bonds]','[data-sv-poscar]','[data-sv-atom-editor]','[data-sv-atom-index]','[data-sv-atom-element]','[data-sv-atom-x]','[data-sv-atom-y]','[data-sv-atom-z]','[data-sv-flags]','[data-sv-flag-x]','[data-sv-flag-y]','[data-sv-flag-z]','[data-sv-add-element]','[data-sv-add-x]','[data-sv-add-y]','[data-sv-add-z]','[data-sv-measure-a]','[data-sv-measure-b]','[data-sv-measure-c]','[data-sv-measure-d]','[data-sv-measure-result]','[data-sv-action="apply-edits"]','[data-sv-action="apply-atom"]','[data-sv-action="add-atom"]','[data-sv-action="delete-atom"]','[data-sv-action="measure-geometry"]','[data-sv-action="undo"]','[data-sv-action="redo"]'])nodes.set(key,node());
  const panel={dataset:{},set innerHTML(_){},querySelector:key=>nodes.get(key)||node(),querySelectorAll:()=>[],addEventListener:(type,handler)=>handlers[type]=handler};
  let picked=null,activeModel,activeAtoms=[];
  const viewer={addModel(text){const parsed=parseEditablePOSCAR(text);activeAtoms=parsed.positions.map((position,index)=>({elem:parsed.species.find((_,group)=>index<parsed.counts.slice(0,group+1).reduce((a,b)=>a+b,0)),x:position[0],y:position[1],z:position[2],index}));activeModel={selectedAtoms:()=>activeAtoms,getCrystData:()=>({}),setClickable:(_selection,_enabled,callback)=>picked=callback};return activeModel;},removeModel(){},removeUnitCell(){},removeAllModels(){},setStyle(){},addUnitCell(){},render(){},setConfig(){},setProjection(){},getView:()=>Array(8).fill(0),setView(){},rotate(){},zoomTo(){},zoom(){},resize(){},pngURI(){return '';}};
  const oldMol=global.$3Dmol,oldResize=global.ResizeObserver,oldDocument=global.document;global.$3Dmol={createViewer:()=>viewer};global.ResizeObserver=class{observe(){}};global.document={createElement:()=>panel};
  try{
    const api=create(),text=poscar('1','Direct','.25 .5 .75'),click=action=>handlers.click({target:{closest:()=>({dataset:{svAction:action},disabled:false})}}),settle=()=>new Promise(resolve=>setImmediate(resolve));await api.loadFile('POSCAR',text);assert.equal(typeof picked,'function');picked(activeAtoms[0]);assert.equal(nodes.get('[data-sv-atom-index]').value,'1');nodes.get('[data-sv-atom-x]').value='.125';click('apply-atom');await settle();assert.match(nodes.get('[data-sv-poscar]').value,/0\.125000000000 0\.500000000000 0\.750000000000/);click('undo');await settle();assert.match(nodes.get('[data-sv-poscar]').value,/\.25 \.5 \.75/);click('redo');await settle();assert.match(nodes.get('[data-sv-poscar]').value,/0\.125000000000 0\.500000000000 0\.750000000000/);nodes.get('[data-sv-add-element]').value='H';nodes.get('[data-sv-add-x]').value='.5';nodes.get('[data-sv-add-y]').value='.5';nodes.get('[data-sv-add-z]').value='.5';click('add-atom');await settle();assert.match(nodes.get('[data-sv-poscar]').value,/C H\n1 1/);nodes.get('[data-sv-measure-a]').value='1';nodes.get('[data-sv-measure-b]').value='2';click('measure-geometry');assert.match(nodes.get('[data-sv-measure-result]').textContent,/1\.250000 Å/);picked(activeAtoms[1]);click('delete-atom');await settle();assert.match(nodes.get('[data-sv-poscar]').value,/C\n1\nDirect/);click('undo');await settle();assert.match(nodes.get('[data-sv-poscar]').value,/C H\n1 1/);
  }finally{if(oldMol===undefined)delete global.$3Dmol;else global.$3Dmol=oldMol;if(oldResize===undefined)delete global.ResizeObserver;else global.ResizeObserver=oldResize;if(oldDocument===undefined)delete global.document;else global.document=oldDocument;}
});
test('lowercase selective dynamics and K Cartesian notation are recognized', () => {
  const out = lines(normalizePOSCAR(poscar('2', 'selective dynamics\nk', '.25 .5 .75 T F T')));
  assert.equal(out[7], 'Cartesian');
  assert.equal(out[8], '0.5 1 1.5');
});
test('bare POSCAR/CONTCAR names and VASP extensions load', () => {
  for (const name of ['POSCAR', 'CONTCAR', 'POSCAR.relaxed', 'slab.VASP', 'slab.poscar']) {
    assert.equal(prepareFile(name, demo).format, 'vasp');
  }
});
test('missing species, singular cells and incomplete coordinates are rejected', () => {
  assert.throws(() => normalizePOSCAR(poscar().replace('C\n1', '1')), /species/);
  assert.throws(() => normalizePOSCAR(poscar().replace('0 0 4', '0 0 0')), /invalid/);
  assert.throws(() => normalizePOSCAR(poscar().replace('C\n1', 'C\n2')), /invalid/);
  assert.throws(() => normalizePOSCAR(poscar('NaN')), /invalid/);
  assert.throws(() => normalizePOSCAR(poscar('2 -3 4')), /invalid/);
});
test('XYZ reads only the first frame and supports scientific notation', () => {
  const out = prepareFile('test.xyz', '2\nFrame 1\nC 0 0 0\nH 1D-1 0 0\n1\nFrame 2\nO 0 0 0');
  assert.equal(out.text, '2\nFrame 1\nC 0 0 0\nH 0.1 0 0');
});
test('malformed files and limits fail without silently accepting partial models', () => {
  assert.throws(() => prepareFile('test.xyz', '2\nMissing atom\nC 0 0 0'), /invalid/);
  assert.throws(() => prepareFile('test.xyz', '1\nBad coordinate\nC NaN 0 0'), /invalid/);
  assert.throws(() => prepareFile('test.xyz', '10001\nToo many'), /limit/);
  assert.throws(() => prepareFile('test.in', 'ATOMIC_POSITIONS'), /format/);
  assert.throws(() => prepareFile('test.cif', 'data_empty'), /invalid/);
});
