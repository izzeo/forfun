import { createRequire } from 'module'; import fs from 'fs'; const require = createRequire('/tmp/w/'); const { chromium } = require('playwright'); import sharp from 'sharp';
const OUT='/home/user/forfun/citygame/models/trees/';fs.mkdirSync(OUT,{recursive:true});
const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']}),p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://127.0.0.1:8130/tree.html');await p.waitForFunction(()=>window.ready,null,{timeout:30000});
const raw=async u=>(await sharp(Buffer.from(u.split(',')[1],'base64')).ensureAlpha().raw().toBuffer());
for(const name of process.argv.slice(2)){const r=await p.evaluate(n=>bake(n),name);
 const A=await raw(r.leaf),I=await raw(r.imp),out=Buffer.alloc(1024*512*4),tint=[r.tint>>16,(r.tint>>8)&255,r.tint&255];
 const fix=(src,ox,grey)=>{let s=[0,0,0],n=0;for(let i=0;i<512*512;i++)if(src[i*4+3]>200){for(let k=0;k<3;k++)s[k]+=src[i*4+k];n++}s=s.map(v=>v/n);console.log(name,ox,'mean',s.map(Math.round));
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){const i=(y*512+x)*4,o=(y*1024+x+ox)*4,a=src[i+3];const c=a<128?s:[src[i],src[i+1],src[i+2]];const mx=Math.max(...c),green=ox===0||(mx-Math.min(...c))/Math.max(1,mx)>.35;
   if(green&&r.tint!==0xffffff){const l=(c[0]*.5+c[1]*.4+c[2]*.1)/((s[0]*.5+s[1]*.4+s[2]*.1));for(let k=0;k<3;k++)out[o+k]=Math.min(255,tint[k]*.62*l)}else for(let k=0;k<3;k++)out[o+k]=c[k];out[o+3]=Math.max(1,a)}};
 fix(A,0);fix(I,512);
 const atlas=await sharp(out,{raw:{width:1024,height:512,channels:4}}).webp({quality:78,alphaQuality:75,effort:6}).toBuffer(),bark=await sharp(Buffer.from(r.bark.split(',')[1],'base64')).webp({quality:72}).toBuffer();
 await sharp(atlas).flatten({background:'#9fb4c8'}).png().toFile(`/tmp/w/tree_${name}.png`);
 const n=r.P.length/3,um=Math.max(...r.UV.map(Math.abs));const pos=new Int16Array(r.P.map(v=>Math.round(v*5000))),nor=new Int8Array(n*4),uv=new Int16Array(r.UV.map(v=>Math.round(v/um*32767)));for(let i=0;i<n;i++){for(let k=0;k<3;k++)nor[i*4+k]=Math.round(r.N[i*3+k]*127);nor[i*4+3]=r.CARD[i]?127:0}
 const parts={near:new Uint16Array(r.near),far:new Uint16Array(r.far),pos,nor,uv,atlas,bark},head={verts:n,uvMax:um,repeat:r.rep,width:r.W,shift:r.cx,at:{}},bufs=[];let off=0;
 for(const[k,v]of Object.entries(parts)){const B=Buffer.from(v.buffer,v.byteOffset,v.byteLength),pad=(4-B.length%4)%4;head.at[k]=[off,B.length];bufs.push(B,Buffer.alloc(pad));off+=B.length+pad}
 let h=Buffer.from(JSON.stringify(head));h=Buffer.concat([h,Buffer.alloc((4-h.length%4)%4,32)]);const len=Buffer.alloc(4);len.writeUInt32LE(h.length);const f=Buffer.concat([len,h,...bufs]);fs.writeFileSync(OUT+name+'.bin',f);
 console.log(name,'verts',n,'near',r.near.length/3,'far',r.far.length/3,'quads',r.quads,'atlas',atlas.length,'bark',bark.length,'file',f.length,'flip',r.flip,'rep',r.rep,'uvmax',um.toFixed(1));if(name==='oak')console.log(r.o)}
await b.close();
