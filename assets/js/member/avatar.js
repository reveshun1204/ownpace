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
export async function cropAvatar(file){
 validateSource(file);const {image,url}=await decode(file);
 if(image.naturalWidth*image.naturalHeight>50000000||!image.naturalWidth||!image.naturalHeight){URL.revokeObjectURL(url);throw Error('画像の解像度が大きすぎます。縮小した画像を選んでください。');}
 return new Promise((resolve,reject)=>{
  const dialog=document.createElement('dialog');dialog.className='directory-dialog directory-crop';dialog.setAttribute('aria-labelledby','crop-title');
  dialog.innerHTML='<div class="directory-dialog-top"><h2 id="crop-title">画像を切り抜く</h2><button type="button" data-cancel>閉じる</button></div><div class="directory-dialog-body"><canvas width="512" height="512" aria-label="プロフィール画像の切り抜きプレビュー"></canvas><label>拡大<input name="zoom" type="range" min="1" max="3" step="0.01" value="1"></label><label>左右の位置<input name="x" type="range" min="-1" max="1" step="0.01" value="0"></label><label>上下の位置<input name="y" type="range" min="-1" max="1" step="0.01" value="0"></label><p class="directory-note">スライダーで位置を調整できます。元の写真は送信せず、切り抜いた画像だけを保存します。</p><button class="member-button" type="button" data-save>この画像で保存</button><p data-crop-status role="status"></p></div>';
  document.body.append(dialog);const previous=document.activeElement;
  const finish=(value,error)=>{dialog.close();dialog.remove();URL.revokeObjectURL(url);previous?.focus?.({preventScroll:true});error?reject(error):resolve(value);};
  dialog.querySelector('[data-cancel]').onclick=()=>finish(null);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
  const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d');
  const draw=()=>{const zoom=Number(dialog.querySelector('[name=zoom]').value),x=Number(dialog.querySelector('[name=x]').value),y=Number(dialog.querySelector('[name=y]').value);
   const edge=Math.min(image.naturalWidth,image.naturalHeight)/zoom;const sx=(image.naturalWidth-edge)/2*(x+1),sy=(image.naturalHeight-edge)/2*(y+1);
   ctx.fillStyle='#14243e';ctx.fillRect(0,0,512,512);ctx.drawImage(image,sx,sy,edge,edge,0,0,512,512);
  };
  dialog.addEventListener('input',draw);dialog.querySelector('[data-save]').onclick=async e=>{
   e.currentTarget.disabled=true;
   try{let output;for(const quality of [.85,.7,.55]){output=await new Promise(r=>canvas.toBlob(r,'image/webp',quality));if(output?.type!=='image/webp'){output=await new Promise(r=>canvas.toBlob(r,'image/png'));if(output?.size>409600){const fallback=document.createElement('canvas');fallback.width=fallback.height=256;fallback.getContext('2d').drawImage(canvas,0,0,256,256);output=await new Promise(r=>fallback.toBlob(r,'image/png'));}break;}if(output.size<=409600)break;}
    if(!output||output.size>409600)throw Error('画像を圧縮できませんでした。別の画像をお試しください。');
    let bytes=new Uint8Array(await output.arrayBuffer());if(output.type==='image/webp')bytes=canonicalWebp(bytes);let s='';for(const b of bytes)s+=String.fromCharCode(b);finish(btoa(s));
   }catch(error){dialog.querySelector('[data-crop-status]').textContent=error.message;e.currentTarget.disabled=false;}
  };
  draw();dialog.showModal();
 });
}
