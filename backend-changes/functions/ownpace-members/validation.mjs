export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Validate canonical canvas-produced WebP containers, including all chunk boundaries.
// Metadata/animation chunks are rejected, and only 512x512 static images are stored.
export function validateAvatar(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<30||bytes.length>409600)throw Error('Invalid image');
 const ascii=(at,n)=>String.fromCharCode(...bytes.slice(at,at+n));
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(ascii(0,4)!=='RIFF'||ascii(8,4)!=='WEBP'||v.getUint32(4,true)+8!==bytes.length)throw Error('Invalid image');
 let off=12,frames=0,width=0,height=0;
 while(off+8<=bytes.length){
  const type=ascii(off,4),size=v.getUint32(off+4,true),start=off+8,end=start+size;
  if(end>bytes.length||!['VP8 ','VP8L','VP8X','ALPH'].includes(type))throw Error('Invalid image');
  if(type==='VP8X'){
   if(size!==10||bytes[start]&0x2e)throw Error('Invalid image');
   const u24=i=>bytes[i]+bytes[i+1]*256+bytes[i+2]*65536;
   if(u24(start+4)+1!==512||u24(start+7)+1!==512)throw Error('Invalid image');
  }
  if(type==='VP8 '){
   if(size<10||bytes[start]&1||ascii(start+3,3)!=='\x9d\x01\x2a')throw Error('Invalid image');
   width=v.getUint16(start+6,true)&0x3fff;height=v.getUint16(start+8,true)&0x3fff;frames++;
  }
  if(type==='VP8L'){
   if(size<5||bytes[start]!==0x2f)throw Error('Invalid image');
   const bits=v.getUint32(start+1,true);width=(bits&0x3fff)+1;height=((bits>>>14)&0x3fff)+1;
   if(bits>>>29)throw Error('Invalid image');frames++;
  }
  off=end+(size%2);
 }
 if(off!==bytes.length||frames!==1||width!==512||height!==512)throw Error('Invalid image');
 return true;
}
export function cleanCard(card){
 if(!card)return null;
 return {id:card.id,nickname:card.nickname,attendance_count:Number(card.attendance_count),first_attended_at:card.first_attended_at,
 shared_count:Number(card.shared_count),birthday_month:card.birthday_month,birthday_day:card.birthday_day};
}
// Canvas PNG fallback for browsers without WebP encoding. No text/EXIF chunks.
export function validateImage(bytes){
 if(bytes?.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'){
  validateAvatar(bytes);return {mime:'image/webp',extension:'webp'};
 }
 if(!(bytes instanceof Uint8Array)||bytes.length<45||bytes.length>409600||
 ![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))throw Error('Invalid image');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let offset=8,header=false,data=false,ended=false;
 while(offset+12<=bytes.length){
  const length=view.getUint32(offset),start=offset+8,end=start+length;
  if(end+4>bytes.length)throw Error('Invalid image');
  const type=String.fromCharCode(...bytes.slice(offset+4,start));
  if(!['IHDR','IDAT','IEND','sRGB','gAMA','cHRM','pHYs','iCCP'].includes(type)||!header&&type!=='IHDR')throw Error('Invalid image');
  let crc=0xffffffff;
  for(let i=offset+4;i<end;i++){crc^=bytes[i];for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  if(((crc^0xffffffff)>>>0)!==view.getUint32(end))throw Error('Invalid image');
  if(type==='IHDR'){
   const width=view.getUint32(start),height=view.getUint32(start+4);
   if(header||offset!==8||length!==13||![256,512].includes(width)||height!==width||bytes[start+8]!==8||![2,6].includes(bytes[start+9])||bytes[start+10]!==0||bytes[start+11]!==0||bytes[start+12]>1)throw Error('Invalid image');
   header=true;
  }
  if(type==='IDAT')data=true;
  offset=end+4;
  if(type==='IEND'){if(length!==0||!data||offset!==bytes.length)throw Error('Invalid image');ended=true;break;}
 }
 if(!header||!data||!ended)throw Error('Invalid image');
 return {mime:'image/png',extension:'png'};
}
