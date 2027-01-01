// node moves.cjs: bakes models/people/moves.bin. Needs moves.html served next to three, the sources and the people.
const fs=require('fs');const OUT='/home/user/forfun/citygame/models/people/';
const P=Math.PI,LIST={ run_m:['ms','m_run_neutral',{n:20,loop:1,face:1}],run_f:['ms','f_run_neutral',{n:20,loop:1,face:1}],fast_m:['ms','m_run_fast_01',{n:18,loop:1,face:1}],fast_f:['ms','f_run_fast_01',{n:18,loop:1,face:1}],
 guard:['ual','Punch_Jab',{n:16,from:0,to:.0001,loop:1,bob:.012}],jab:['ual','Punch_Jab',{n:18}],cross:['ual','Punch_Cross',{n:20}],kick:['cmu','74_03',{n:28,from:1.1,to:2.35,yaw:P,still:1}],hit:['ual','Hit_Chest',{n:9}],
 fall:['ual','Death01',{n:30,from:0,to:1.5,still:1}],rise:['cmu','77_18',{n:48,from:.6,to:4.5,yaws:[-P/2,-P],still:1}],
 air:['ual','Jump_Loop',{n:12,loop:1,still:1}],land:['ual','Jump_Land',{n:16,from:.05,to:1,still:1}],roll:['ual','Roll',{n:26,from:.3,to:1.4,still:1}],
 talk_m:['ms','m_gestic_talk_neutral_01',{n:64,from:3,to:9.4,loop:1,melt:.15}],talk_f:['ms','f_gestic_talk_neutral_01',{n:64,from:3,to:9.4,loop:1,melt:.15}],angry:['ms','m_idle_angry_01',{n:56,from:7,to:12.6,loop:1,melt:.15}] };
require('./mv.cjs')(async(p,png)=>{
  const head={clips:{},joints:{}},q=[],h=[],L=[];
  for(const [name,a] of Object.entries(LIST)){const r=await p.evaluate(a=>bake(...a),a);head.clips[name]={frames:r.frames,seconds:+(r.seconds>.01?r.seconds:2).toFixed(3),stride:+(a[2].loop?r.stride:0).toFixed(3),at:q.length/88};q.push(...r.q);h.push(...r.h);L.push([name,r]);}
  png(await p.evaluate(l=>draw(l),L));
  const cap=s=>s[0].toUpperCase()+s.slice(1);
  for(const f of fs.readdirSync(OUT)){const m=f.match(/^(f|m)_(child_)?(\d+)\.bin/);if(!m)continue;const id=(m[1]==='f'?'Female':'Male')+(m[2]?'_Child_':'_Adult_')+m[3];const [j,y]=await p.evaluate(i=>joints(i),id);const b=fs.readFileSync(OUT+f),hh=JSON.parse(b.subarray(4,4+b.readUInt32LE(0))).height;if(Math.abs(y-hh)>.02)console.log(f,y,hh);head.joints[f.slice(0,-4)]=j.map(v=>+v.toFixed(4));}
  {const b=fs.readFileSync(OUT+'hero.bin'),hh=JSON.parse(b.subarray(4,4+b.readUInt32LE(0))).height;for(const id of ['Male_Adult_07','Male_Adult_10','Male_Adult_17']){const [j,y]=await p.evaluate(i=>joints(i,'mid'),id);console.log(id,y,hh);if(Math.abs(y-hh)<.004)head.joints.hero=j.map(v=>+v.toFixed(4));}}
  const r=await p.evaluate(()=>window.ref.p.flatMap(v=>v.toArray()));head.ref=r.map(v=>+v.toFixed(4));head.parent=await p.evaluate(()=>PARENT);
  let H=Buffer.from(JSON.stringify(head));H=Buffer.concat([H,Buffer.alloc((4-H.length%4)%4,32)]);const n=Buffer.alloc(4);n.writeUInt32LE(H.length);
  const Q=Int16Array.from(q,v=>Math.round(v*32767)),T=Int16Array.from(h,v=>Math.round(v*8000));
  fs.writeFileSync(OUT+'moves.bin',Buffer.concat([n,H,Buffer.from(Q.buffer),Buffer.from(T.buffer)]));console.log('bytes',fs.statSync(OUT+'moves.bin').size,'frames',q.length/88,Object.keys(head.joints).length);
}).catch(e=>console.log(e.message));
