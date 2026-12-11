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
