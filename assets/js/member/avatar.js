const MAX=10*1024*1024;
// Canvas may attach an ICC colour profile. Store the sRGB canvas pixels without
// metadata, matching the server's strict static-WebP policy.
export function canonicalWebp(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length<12||view.getUint32(4,true)+8!==bytes.length)throw Error('画像を変換できませんでした。');
 const chunks=[];let offset=12,total=12;
 while(offset+8<=bytes.length){
  const length=view.getUint32(offset+4,true),end=offset+8+length+(length%2);
  if(end>bytes.length)throw Error('画像を変換できませんでした。');
  const type=String.fromCharCode(...bytes.slice(offset,offset+4));
  if(['VP8X','VP8 ','VP8L','ALPH'].includes(type)){
   const chunk=bytes.slice(offset,end);
   if(type==='VP8X'){if(length!==10||chunk[8]&2)throw Error('静止画像を選んでください。');chunk[8]&=0x10;}
   chunks.push(chunk);total+=chunk.length;
  }else if(!['ICCP','EXIF','XMP '].includes(type))throw Error('画像を変換できませんでした。');
  offset=end;
 }
 if(offset!==bytes.length)throw Error('画像を変換できませんでした。');
 const result=new Uint8Array(total);result.set(bytes.slice(0,12));new DataView(result.buffer).setUint32(4,total-8,true);
 offset=12;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
 return result;
}
export function canonicalPng(bytes){
 const signature=[137,80,78,71,13,10,26,10];
 if(!signature.every((n,i)=>bytes[i]===n))throw Error('画像を変換できませんでした。');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),chunks=[];let offset=8,total=8,ended=false;
 while(offset+12<=bytes.length){
  const length=view.getUint32(offset),end=offset+12+length;
  if(end>bytes.length)throw Error('画像を変換できませんでした。');
  const type=String.fromCharCode(...bytes.slice(offset+4,offset+8));
  if(['IHDR','PLTE','tRNS','IDAT','IEND'].includes(type)){const chunk=bytes.slice(offset,end);chunks.push(chunk);total+=chunk.length;}
  else if(!(bytes[offset+4]&32))throw Error('画像を変換できませんでした。');
  offset=end;if(type==='IEND'){ended=true;break;}
 }
 if(!ended||offset!==bytes.length)throw Error('画像を変換できませんでした。');
 const result=new Uint8Array(total);result.set(signature);offset=8;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}return result;
}
export function validateSource(file){
 if(!file||!file.size||file.size>MAX)throw Error('画像は10MB以内で選んでください。');
 if(!/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))throw Error('JPG・PNG・WebP・HEIC／HEIFの画像を選んでください。');
}
async function decode(file){
 let blob=file;
 // Native decode first (iPhone can decode some HEICs); lazy fallback stays on-device.
 async function load(b){const url=URL.createObjectURL(b);try{const image=new Image();image.src=url;await image.decode();return {image,url};}catch{URL.revokeObjectURL(url);throw Error('decode');}}
 try{return await load(blob);}catch{
  if(!/\.(heic|heif)$/i.test(file.name))throw Error('画像を読み込めませんでした。別の画像をお試しください。');
  try{const {default:heic2any}=await import('heic2any');const converted=await heic2any({blob:file,toType:'image/jpeg',quality:.9});blob=Array.isArray(converted)?converted[0]:converted;return await load(blob);}
  catch{throw Error('このHEIC画像は変換できませんでした。写真をJPEGで書き出してお試しください。');}
 }
}
export function createCropModel(width,height){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('画像のサイズを確認できません。');
 const base=Math.min(width,height),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 let x=width/2,y=height/2,zoom=1;
 const frame=()=>({x,y,zoom,edge:base/zoom});
 function set(nextX,nextY,nextZoom){
  if(![nextX,nextY,nextZoom].every(Number.isFinite))return frame();
  zoom=clamp(nextZoom,1,4);const half=base/zoom/2;
  x=clamp(nextX,half,width-half);y=clamp(nextY,half,height-half);return frame();
 }
 function zoomAt(nextZoom,px=.5,py=.5){
  const old=frame(),next=clamp(nextZoom,1,4),edge=base/next;
  return set(old.x+(px-.5)*(old.edge-edge),old.y+(py-.5)*(old.edge-edge),next);
 }
 return {frame,set,zoomAt,reset:()=>set(width/2,height/2,1)};
}
export async function cropAvatar(file){
 validateSource(file);const {image,url}=await decode(file);
 if(image.naturalWidth*image.naturalHeight>50000000||!image.naturalWidth||!image.naturalHeight){URL.revokeObjectURL(url);throw Error('画像の解像度が大きすぎます。縮小した画像を選んでください。');}
 return new Promise((resolve,reject)=>{
  const dialog=document.createElement('dialog');dialog.className='directory-dialog directory-crop';dialog.setAttribute('aria-labelledby','crop-title');
  dialog.innerHTML=`<div class="directory-dialog-top"><h2 id="crop-title">画像を切り抜く</h2><button type="button" data-cancel>閉じる</button></div>
  <div class="directory-dialog-body"><p id="crop-help" class="crop-help">写真をドラッグして移動<br>2本指でつまんで拡大・縮小</p>
  <div class="crop-stage" tabindex="0" role="group" aria-label="切り抜き位置。矢印キーで移動、プラス・マイナスキーで拡大縮小" aria-describedby="crop-help"><canvas width="512" height="512" role="img" aria-label="プロフィール画像の切り抜きプレビュー"></canvas><span class="crop-circle" aria-hidden="true"></span><span class="crop-guides" aria-hidden="true"></span></div>
  <div class="crop-zoom"><button type="button" data-zoom-out aria-label="写真を縮小する">−</button><input name="zoom" aria-label="写真の拡大率" type="range" min="1" max="4" step="0.01" value="1"><button type="button" data-zoom-in aria-label="写真を拡大する">＋</button></div>
  <p class="directory-note crop-note">丸い枠がアイコンに表示される範囲です。</p></div>
  <div class="directory-crop-actions"><button type="button" class="crop-reset" data-reset>位置をリセット</button><button class="member-button" type="button" data-save>この画像で保存</button><p data-crop-status role="status"></p></div>`;
  document.body.append(dialog);const previous=document.activeElement;
  const model=createCropModel(image.naturalWidth,image.naturalHeight),pointers=new Map();let anchor=null,saving=false,finished=false;
  const stage=dialog.querySelector('.crop-stage'),canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),slider=dialog.querySelector('[name=zoom]');
  const closeButton=dialog.querySelector('[data-cancel]'),saveButton=dialog.querySelector('[data-save]'),resetButton=dialog.querySelector('[data-reset]');
  const minus=dialog.querySelector('[data-zoom-out]'),plus=dialog.querySelector('[data-zoom-in]');
  const finish=(value,error)=>{if(finished)return;finished=true;pointers.clear();dialog.close();dialog.remove();URL.revokeObjectURL(url);previous?.focus?.({preventScroll:true});error?reject(error):resolve(value);};
  closeButton.onclick=()=>{if(!saving)finish(null);};dialog.addEventListener('cancel',e=>{e.preventDefault();if(!saving)finish(null);});
  function draw(){
   const f=model.frame();ctx.fillStyle='#14243e';ctx.fillRect(0,0,512,512);ctx.drawImage(image,f.x-f.edge/2,f.y-f.edge/2,f.edge,f.edge,0,0,512,512);
   slider.value=String(f.zoom);minus.disabled=saving||f.zoom<=1;plus.disabled=saving||f.zoom>=4;
   slider.setAttribute('aria-valuetext',`${Math.round(f.zoom*100)}%`);
  }
  function begin(){
   const points=[...pointers.values()].slice(0,2),r=stage.getBoundingClientRect(),f=model.frame();
   anchor=points.length?{...f,points,r}:null;
   if(points.length===2){const [a,b]=points;anchor.distance=Math.hypot(b.x-a.x,b.y-a.y);anchor.focusX=f.x+(((a.x+b.x)/2-r.left)/r.width-.5)*f.edge;anchor.focusY=f.y+(((a.y+b.y)/2-r.top)/r.height-.5)*f.edge;}
   stage.classList.toggle('is-dragging',points.length>0);
  }
  stage.addEventListener('pointerdown',e=>{
   if(saving||e.pointerType==='mouse'&&e.button!==0)return;
   e.preventDefault();stage.focus({preventScroll:true});pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});stage.setPointerCapture(e.pointerId);begin();
  });
  stage.addEventListener('pointermove',e=>{
   if(saving||!pointers.has(e.pointerId)||!anchor)return;e.preventDefault();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const points=[...pointers.values()].slice(0,2),a=anchor;
   if(points.length===2&&a.distance>1){
    const [p,q]=points,zoom=Math.max(1,Math.min(4,a.zoom*Math.hypot(q.x-p.x,q.y-p.y)/a.distance));
    const edge=Math.min(image.naturalWidth,image.naturalHeight)/zoom;
    model.set(a.focusX-(((p.x+q.x)/2-a.r.left)/a.r.width-.5)*edge,a.focusY-(((p.y+q.y)/2-a.r.top)/a.r.height-.5)*edge,zoom);
   }else if(points.length===1&&a.points.length===1){model.set(a.x-(points[0].x-a.points[0].x)*a.edge/a.r.width,a.y-(points[0].y-a.points[0].y)*a.edge/a.r.height,a.zoom);}
   draw();
  });
  const end=e=>{if(pointers.delete(e.pointerId))begin();};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,end);
  function zoomTo(value,px=.5,py=.5){if(saving)return;model.zoomAt(value,px,py);draw();if(pointers.size)begin();}
  slider.oninput=()=>zoomTo(Number(slider.value));minus.onclick=()=>zoomTo(model.frame().zoom-.2);plus.onclick=()=>zoomTo(model.frame().zoom+.2);
  stage.addEventListener('wheel',e=>{if(saving)return;e.preventDefault();const r=stage.getBoundingClientRect();zoomTo(model.frame().zoom*Math.exp(-e.deltaY*.002),(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);},{passive:false});
  const reset=()=>{if(saving)return;model.reset();draw();if(pointers.size)begin();};resetButton.onclick=reset;
  stage.addEventListener('keydown',e=>{
   if(saving)return;const f=model.frame(),step=f.edge*(e.shiftKey ? .1 : .03);let handled=true;
   if(e.key==='ArrowLeft')model.set(f.x+step,f.y,f.zoom);else if(e.key==='ArrowRight')model.set(f.x-step,f.y,f.zoom);else if(e.key==='ArrowUp')model.set(f.x,f.y+step,f.zoom);else if(e.key==='ArrowDown')model.set(f.x,f.y-step,f.zoom);else if(e.key==='+'||e.key==='=')model.zoomAt(f.zoom+.2);else if(e.key==='-')model.zoomAt(f.zoom-.2);else if(e.key==='Home')model.reset();else handled=false;
   if(handled){e.preventDefault();draw();}
  });
  saveButton.onclick=async()=>{
   if(saving)return;saving=true;pointers.clear();begin();stage.inert=true;
   for(const b of [closeButton,saveButton,resetButton,slider,minus,plus])b.disabled=true;
   const status=dialog.querySelector('[data-crop-status]');status.textContent='画像を準備しています…';
   try{let output;for(const quality of [.85,.7,.55]){output=await new Promise(r=>canvas.toBlob(r,'image/webp',quality));if(output?.type!=='image/webp'){output=await new Promise(r=>canvas.toBlob(r,'image/png'));if(output?.size>409600){const fallback=document.createElement('canvas');fallback.width=fallback.height=256;fallback.getContext('2d').drawImage(canvas,0,0,256,256);output=await new Promise(r=>fallback.toBlob(r,'image/png'));}break;}if(output.size<=409600)break;}
    if(!output||output.size>409600)throw Error('画像を圧縮できませんでした。別の画像をお試しください。');
    let bytes=new Uint8Array(await output.arrayBuffer());bytes=output.type==='image/webp'?canonicalWebp(bytes):canonicalPng(bytes);let s='';for(const b of bytes)s+=String.fromCharCode(b);finish(btoa(s));
   }catch(error){status.textContent=error.message;saving=false;stage.inert=false;for(const b of [closeButton,saveButton,resetButton,slider])b.disabled=false;draw();}
  };
  draw();dialog.showModal();
 });
}
