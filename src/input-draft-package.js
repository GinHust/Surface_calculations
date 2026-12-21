/* Bundles generated text inputs as a reviewable draft; never makes them runnable. */
(function(scope){
  'use strict';
  const MAX_FILES=32,MAX_BYTES=20*1024*1024;
  function create(files,archiveWriter){
    if(!files||typeof files!=='object'||Array.isArray(files))throw Error('Input drafts must be a named file map.');
    if(typeof archiveWriter!=='function')throw Error('A local archive writer is required.');
    const names=Object.keys(files);if(!names.length||names.length>MAX_FILES)throw Error(`A draft package must contain 1–${MAX_FILES} files.`);
    let bytes=0;for(const name of names){const body=files[name];if(!/^[A-Za-z0-9._/-]+$/.test(name)||name.startsWith('/')||name.includes('..')||name.length>99)throw Error(`Unsafe draft path: ${name}`);if(typeof body!=='string')throw Error(`Draft file ${name} must be text.`);bytes+=new TextEncoder().encode(body).length;if(bytes>MAX_BYTES)throw Error('Draft package exceeds 20 MB.');}
    if(names.some(name=>/(?:^|\/)(?:POTCAR|[^/]+\.UPF)$/i.test(name)))throw Error('Licensed POTCAR/UPF bytes must be added from the authorized server library, not the static draft packager.');
    if(typeof files['run-manifest.json']!=='string')throw Error('The package needs run-manifest.json.');
    let manifest;try{manifest=JSON.parse(files['run-manifest.json']);}catch{throw Error('run-manifest.json is invalid.');}
    if(manifest.mode!=='draft-not-runnable'||manifest.calculationHasRun!==false)throw Error('Only explicitly blocked, unsubmitted calculation drafts can be packaged.');
    const archive=archiveWriter({...files});if(!(archive instanceof Uint8Array))throw Error('The archive writer did not return bytes.');
    return {name:'surface-calculation-draft.tar',archive,fileCount:names.length,utf8Bytes:bytes,status:'draft-not-runnable',calculationHasRun:false,files:names,omitted:['Licensed POTCAR / UPF files','Server credentials','Calculation outputs']};
  }
  const api={MAX_FILES,MAX_BYTES,create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else scope.SurfaceInputDraftPackage=api;
})(globalThis);
