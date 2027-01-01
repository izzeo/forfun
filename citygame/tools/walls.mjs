import fs from 'fs';import sharp from 'sharp';
const D='/tmp/w/pk/fitout-assets/package/models/',OUT='/home/user/forfun/citygame/models/walls/';
for(const [n,f,k] of [['plaster','wall.plaster-white',2.4],['concrete','wall.concrete',1.8],['brick','wall.brick-white',1.3]]){
 const s=fs.readFileSync(D+f+'.js','utf8'),b=Buffer.from(s.match(/[A-Za-z0-9+/=]{2000,}/)[0],'base64');const jl=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+jl)),bin=b.subarray(28+jl);
 const mat=j.materials[0],im=i=>{const t=j.textures[i],src=t.source??t.extensions.EXT_texture_webp.source,v=j.bufferViews[j.images[src].bufferView];return bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)};
 const S=512,col=await sharp(im(mat.pbrMetallicRoughness.baseColorTexture.index)).resize(S,S).removeAlpha().raw().toBuffer(),nor=await sharp(im(mat.normalTexture.index)).resize(S,S).removeAlpha().raw().toBuffer();
 let m=0;const L=new Float32Array(S*S);for(let i=0;i<S*S;i++)m+=(L[i]=col[i*3]*.3+col[i*3+1]*.6+col[i*3+2]*.1);m/=S*S;let sd=0;for(const v of L)sd+=(v/m-1)**2;sd=Math.sqrt(sd/S/S);
 const o=Buffer.alloc(S*S*3);for(let i=0;i<S*S;i++){o[i*3]=nor[i*3];o[i*3+1]=nor[i*3+1];o[i*3+2]=Math.max(0,Math.min(255,128+(L[i]/m-1)*128*k))}
 await sharp(o,{raw:{width:S,height:S,channels:3}}).webp({quality:80}).toFile(OUT+n+'.webp');await sharp(o,{raw:{width:S,height:S,channels:3}}).png().toFile(`/tmp/w/wall_${n}.png`);console.log(n,fs.statSync(OUT+n+'.webp').size,'mean',m|0,'sd',sd.toFixed(3),await sharp(im(mat.pbrMetallicRoughness.baseColorTexture.index)).metadata().then(q=>q.width));
}
