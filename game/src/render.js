import { CFG } from './config.js';
import { clamp, lerp } from './random.js';

const C = CFG.colors;
const TAU = Math.PI * 2;

export function project(point, camera) {
  const dx = point.x-camera.x, dy = point.y-camera.y, dz = point.z-camera.z;
  const x = dx*camera.cos-dz*camera.sin;
  const forward = dx*camera.sin+dz*camera.cos;
  const y = dy*camera.cp-forward*camera.sp;
  const z = forward*camera.cp+dy*camera.sp;
  return { x: camera.w/2+x*camera.f/z, y: camera.h*CFG.camera.horizon-y*camera.f/z, z };
}

function tint(hex, amount, fog = 0) {
  const n = parseInt(hex.slice(1),16), hn = parseInt(C.haze.slice(1),16);
  const v = shift => Math.round(lerp(clamp(((n >> shift)&255)*amount,0,255),(hn >> shift)&255,fog));
  return `rgb(${v(16)},${v(8)},${v(0)})`;
}

export function drawScene(ctx, state, world) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const scale = Math.min(w/1440,h/900);
  const sh = Math.sin(state.heading), ch = Math.cos(state.heading);
  const cameraBack = state.camera?.back ?? CFG.camera.back;
  const cameraAbove = state.camera?.above ?? CFG.camera.above;
  const cpitch = state.camera?.pitch ?? (-0.105 + state.pitch * 0.22);
  const camera = {
    x: state.x-sh*cameraBack, y: state.y+cameraAbove,
    z: state.z-ch*cameraBack, sin: sh, cos: ch,
    cp: Math.cos(cpitch), sp: Math.sin(cpitch), w, h,
    f: h*CFG.camera.focal,
  };
  const sky = ctx.createLinearGradient(0,0,0,h*0.7);
  sky.addColorStop(0,C.skyTop); sky.addColorStop(0.65,'#779eae'); sky.addColorStop(1,C.skyBottom);
  ctx.fillStyle = sky; ctx.fillRect(0,0,w,h);
  const sunX = w*0.73-sh*w*0.35, sunY = h*0.16+state.pitch*h*0.08;
  const glow = ctx.createRadialGradient(sunX,sunY,3,sunX,sunY,h*0.32);
  glow.addColorStop(0,'#fff1c088'); glow.addColorStop(0.2,'#ffe9ac22'); glow.addColorStop(1,'#ffe9ac00');
  ctx.fillStyle = glow; ctx.fillRect(0,0,w,h);
  ctx.fillStyle = '#fff0c8'; ctx.beginPath(); ctx.arc(sunX,sunY,h*0.029,0,TAU); ctx.fill();
  // Layered silhouettes keep the horizon continuous beyond the terrain mesh.
  for (let layer=0;layer<3;layer++) {
    ctx.beginPath(); ctx.moveTo(0,h);
    for (let x=0;x<=w+16;x+=16) {
      const t=x/w;
      const y=h*(0.32+layer*0.035 - Math.abs(t-0.5)*0.25
        -0.055*Math.sin(t*21+layer*2+world.phase+state.heading*2)
        -0.025*Math.sin(t*47+layer));
      ctx.lineTo(x,y);
    }
    ctx.lineTo(w,h); ctx.closePath();
    ctx.fillStyle=['#809b9f','#78908e','#6b827b'][layer]; ctx.fill();
  }

  const faces = [];
  function face(points,color,options={}) {
    // Clip against the near plane instead of dropping whole nearby terrain tiles.
    let poly = points.map(p => project(p,camera));
    const clipped=[];
    for(let i=0;i<poly.length;i++) {
      const a=poly[i], b=poly[(i+1)%poly.length], inside=a.z>=CFG.world.near, next=b.z>=CFG.world.near;
      if(inside) clipped.push(a);
      if(inside!==next) {
        const t=(CFG.world.near-a.z)/(b.z-a.z);
        // Interpolate camera-space coordinates, then reproject the intersection.
        const azx=(a.x-w/2)*a.z/camera.f, bzx=(b.x-w/2)*b.z/camera.f;
        const azy=(h*CFG.camera.horizon-a.y)*a.z/camera.f, bzy=(h*CFG.camera.horizon-b.y)*b.z/camera.f;
        clipped.push({x:w/2+lerp(azx,bzx,t)*camera.f/CFG.world.near,
          y:h*CFG.camera.horizon-lerp(azy,bzy,t)*camera.f/CFG.world.near,z:CFG.world.near});
      }
    }
    poly=clipped;
    if(poly.length<3 || poly.every(p=>p.x<0) || poly.every(p=>p.x>w) || poly.every(p=>p.y<0) || poly.every(p=>p.y>h)) return;
    const depth=poly.reduce((sum,p)=>sum+p.z,0)/poly.length;
    faces.push({poly,color,depth,...options});
  }
  function quad(x1,z1,x2,z2,y,color) {
    face([{x:x1,y,z:z1},{x:x2,y,z:z1},{x:x2,y,z:z2},{x:x1,y,z:z2}],color);
  }
  const grid=CFG.world.grid;
  const z0=Math.floor((state.z-1300)/grid)*grid;
  const x0=Math.floor((state.x-CFG.world.halfWidth)/grid)*grid;
  for(let z=z0;z<state.z+CFG.world.drawDistance;z+=grid) {
    for(let x=x0;x<state.x+CFG.world.halfWidth;x+=grid) {
      const pts=[{x,z},{x:x+grid,z},{x:x+grid,z:z+grid},{x,z:z+grid}].map(p=>({...p,y:world.heightAt(p.x,p.z)}));
      const avg=pts.reduce((s,p)=>s+p.y,0)/4;
      const color=avg>990?C.snow:avg>620?C.rock:((x/grid+z/grid)%2===0?C.grassLight:C.grass);
      const light=clamp(0.9+(pts[0].y-pts[1].y)/330,0.65,1.13);
      face(pts,color,{light});
    }
  }
  for(let z=z0;z<state.z+CFG.world.drawDistance;z+=75) {
    if(world.runways.some(r=>Math.abs(z-r.z)<r.length/2+70)) continue;
    const a=world.riverX(z),b=world.riverX(z+75);
    face([{x:a-29,y:world.heightAt(a-29,z)+1.5,z},{x:a+29,y:world.heightAt(a+29,z)+1.5,z},
      {x:b+29,y:world.heightAt(b+29,z+75)+1.5,z:z+75},{x:b-29,y:world.heightAt(b-29,z+75)+1.5,z:z+75}],C.river);
    face([{x:a-3,y:world.heightAt(a,z)+2,z},{x:a+2,y:world.heightAt(a,z)+2,z},
      {x:b+2,y:world.heightAt(b,z+75)+2,z:z+75},{x:b-3,y:world.heightAt(b,z+75)+2,z:z+75}],C.riverLight);
  }
  for(const r of world.runways) {
    const start=r.z-r.length/2,end=r.z+r.length/2;
    for(let z=start;z<end;z+=60) {
      const ze=Math.min(z+60,end);
      quad(r.x-r.width/2-7,z,r.x+r.width/2+7,ze,r.y+0.7,'#aaad98');
      quad(r.x-r.width/2,z,r.x+r.width/2,ze,r.y+1,C.runway);
      quad(r.x-1.8,z+8,r.x+1.8,Math.min(z+35,end),r.y+1.3,'#e2e4cf');
      for(const side of [-1,1]) {
        const x=r.x+side*(r.width/2-3);
        quad(x-0.7,z,x+0.7,ze,r.y+1.3,'#aebdb5');
      }
    }
    for(const edge of [start+25,end-48]) for(let i=-3;i<=3;i++) if(i) quad(r.x+i*11-3,edge,r.x+i*11+3,edge+38,r.y+1.4,'#e2e4cf');
    for(let z=start;z<=end;z+=80) for(const side of [-1,1]) {
      const x=r.x+side*(r.width/2+4);
      face([{x:x-1.5,y:r.y+2,z:z-1.5},{x:x+1.5,y:r.y+2,z:z-1.5},{x,y:r.y+5,z}], '#b4ffe2',{glow:5});
    }
    // Aiming-point blocks on each approach.
    for(const x of [-26,26]) quad(r.x+x-5,start+200,r.x+x+5,start+245,r.y+1.5,'#edf0da');
  }
  for(const t of world.trees) {
    const dz=t.z-state.z,dx=t.x-state.x;
    if(dz*ch+dx*sh < -220 || Math.hypot(dx,dz)>4200) continue;
    const radius=t.height*0.23, color=t.shade>0.5?'#344f41':'#3e5d47';
    const top={x:t.x,y:t.y+t.height,z:t.z};
    for(let j=0;j<4;j++) {
      const a=j*TAU/4,b=(j+1)*TAU/4;
      face([{x:t.x+Math.cos(a)*radius,y:t.y,z:t.z+Math.sin(a)*radius},
        {x:t.x+Math.cos(b)*radius,y:t.y,z:t.z+Math.sin(b)*radius},top],color,{light:0.8+j*0.09});
    }
  }
  for(const b of world.buildings) {
    const p=(x,y,z)=>({x:b.x+x,y:b.y+y,z:b.z+z});
    face([p(-b.w,0,-b.d),p(b.w,0,-b.d),p(b.w,b.h,-b.d),p(-b.w,b.h,-b.d)],'#bcb69b');
    face([p(b.w,0,-b.d),p(b.w,0,b.d),p(b.w,b.h,b.d),p(b.w,b.h,-b.d)],'#878e81');
    face([p(-b.w,b.h,-b.d),p(0,b.h+10,-b.d),p(0,b.h+10,b.d),p(-b.w,b.h,b.d)],'#536568');
    face([p(0,b.h+10,-b.d),p(b.w,b.h,-b.d),p(b.w,b.h,b.d),p(0,b.h+10,b.d)],'#6d7e7d');
  }
  world.rings.forEach((r,index)=>{
    if(index<state.ringIndex) return;
    const next=index===state.ringIndex;
    for(let i=0;i<48;i++) {
      const a=i*TAU/48,b=(i+1)*TAU/48;
      const point=(angle,radius)=>({x:r.x+Math.cos(angle)*radius,y:r.y+Math.sin(angle)*radius,z:r.z});
      face([point(a,r.radius),point(b,r.radius),point(b,r.radius-(next?5:2.3)),point(a,r.radius-(next?5:2.3))],
        next?C.ring:C.ringInactive,{glow:next?12:0,unfogged:next});
    }
  });
  // Airframe uses local 3D vertices: positive z is the nose, positive x the right wing.
  const sb=Math.sin(state.bank),cb=Math.cos(state.bank),sp=Math.sin(state.pitch),cp=Math.cos(state.pitch);
  function plane(x,y,z) {
    const bx=x*cb+y*sb, by=y*cb-x*sb;
    const py=by*cp+z*sp,pz=z*cp-by*sp;
    return {x:state.x+bx*ch+pz*sh,y:state.y+py,z:state.z+pz*ch-bx*sh};
  }
  const airframe = { top: '#f5eed8', side: '#687f84', underside: '#40575f', accent: '#e65b3b' };
  const body=(pts,color)=>face(pts.map(p=>plane(...p)),color,{unfogged:true,airframe:true});
  for(const side of [-1,1]) {
    const wing=[[side*2,0,-10],[side*18,-0.2,-5],[side*18,0.1,-1],[side*2,1,3]];
    const lower=wing.map(([x,y,z])=>[x,y-0.75,z]);
    body(lower,airframe.underside);
    for(let edge=0;edge<wing.length;edge++) {
      const next=(edge+1)%wing.length;
      body([wing[edge],wing[next],lower[next],lower[edge]],airframe.side);
    }
    const stripeRoot=[side*2,12/13,2],stripeTip=[side*18,0.025,-2];
    body([wing[0],wing[1],stripeTip,stripeRoot],airframe.top);
    // Separate adjoining faces keep the stripe visible with painter sorting.
    body([stripeRoot,stripeTip,wing[2],wing[3]],airframe.accent);
    body([[side*2,-0.8,-5],[side*11,-0.2,-1],[side*11,-0.1,0],[side*2,-0.3,-4]],'#526463');
    body([[side*1.6,-0.9,-13],[side*2.5,-0.9,5],[0,0.2,12],
      [0,1.2,12],[side*2.5,0,5],[side*1.6,0,-13]],airframe.side);
  }
  body([[-1.6,-0.9,-13],[-2.5,-0.9,5],[0,0.2,12],[2.5,-0.9,5],[1.6,-0.9,-13]],airframe.underside);
  body([[-1.6,0,-13],[0,2,-9],[0,3.4,3],[0,1.2,12],[-2.5,0,5]],airframe.top);
  body([[1.6,0,-13],[2.5,0,5],[0,1.2,12],[0,3.4,3],[0,2,-9]],airframe.side);
  body([[-1.5,1.5,0],[-1.3,2.8,4],[0,3.5,5],[1.3,2.8,4],[1.5,1.5,0],[0,2.6,-2]],'#275762');
  body([[-7,1,-11],[-7,1,-8],[0,1.5,-7],[7,1,-8],[7,1,-11],[0,1,-12]],airframe.top);
  body([[0,1,-12],[0,6,-12],[0,6,-10],[0,1,-6]],airframe.accent);
  const disc=[];
  for(let i=0;i<20;i++) disc.push(plane(Math.cos(i*TAU/20)*5,1+Math.sin(i*TAU/20)*5,12));
  face(disc,'rgba(220,244,224,0.18)',{unfogged:true,airframe:true});
  if(state.gear) for(const side of [-1,1]) {
    body([[side*3,-1,-3],[side*4,-4,-3],[side*4.5,-4,-1],[side*3,-1,-1]],'#3b4544');
    body([[side*3.3,-4.7,-3],[side*4.7,-4.7,-3],[side*4.7,-2.7,-1],[side*3.3,-2.7,-1]],'#202f32');
  }
  // The chase aircraft is the foreground subject. Coarse runway/terrain quads
  // must not overpaint it just because their average depth is nearer.
  faces.sort((a,b)=>Number(!!a.airframe)-Number(!!b.airframe) || b.depth-a.depth);
  for(const f of faces) {
    const fog=f.unfogged?0:clamp((f.depth-900)/7200,0,0.82);
    ctx.fillStyle=f.color.startsWith('#')?tint(f.color,f.light||1,fog):f.color;
    ctx.beginPath(); f.poly.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)); ctx.closePath();
    if(f.glow) {ctx.shadowColor=f.color;ctx.shadowBlur=f.glow*scale;}
    ctx.fill(); ctx.shadowBlur=0;
    if(!f.glow && f.color.startsWith('#')) {ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=0.45;ctx.stroke();}
  }
  drawHUD(ctx,state,world,w,h);
}

function drawHUD(ctx,s,world,w,h) {
  // Logical coordinates keep the complete dashboard visible on small displays.
  const u=Math.min(w/1440,h/900), W=w/u,H=h/u;
  ctx.save(); ctx.scale(u,u);
  const text=(str,x,y,size=14,color=C.hud,align='left',font='monospace')=>{
    ctx.font=`${size>=30?'600 ':''}${size}px ${font}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(str,x,y);
  };
  const panel=(x,y,pw,ph)=>{
    ctx.fillStyle='rgba(7,23,29,0.84)';ctx.fillRect(x,y,pw,ph);
    ctx.strokeStyle='#92c7ba40';ctx.lineWidth=1;ctx.strokeRect(x+0.5,y+0.5,pw-1,ph-1);
  };
  const top=ctx.createLinearGradient(0,0,0,150);top.addColorStop(0,'#071b2bd9');top.addColorStop(1,'#071b2b00');
  ctx.fillStyle=top;ctx.fillRect(0,0,W,150);
  text('RIDGELINE',38,44,23,'#f4f0d8','left','sans-serif');
  text('R U N   /   ALPINE AIR RALLY',39,67,10,C.hud);
  text('NORTH CASCADE RANGE',W/2,38,11,C.hud,'center');
  text(`SECTOR ${String(Math.min(s.ringIndex+1,8)).padStart(2,'0')}  /  08`,W/2,61,16,'#f2eed8','center');
  text(`${Math.floor(s.score).toLocaleString('en-US')} PTS`,W-38,43,21,'#f4efd9','right');
  text(`FLIGHT ${String(Math.floor(s.elapsed/60)).padStart(2,'0')}:${String(Math.floor(s.elapsed%60)).padStart(2,'0')}`,W-38,67,11,C.muted,'right');
  // Heading tape.
  const heading=(s.heading*180/Math.PI+360)%360;
  for(let d=-30;d<=30;d+=10) {
    const x=W/2+d*4;ctx.strokeStyle='#b8f8e270';ctx.beginPath();ctx.moveTo(x,87);ctx.lineTo(x,94);ctx.stroke();
    text(String(Math.round((heading+d+360)%360)).padStart(3,'0'),x,111,10,C.hud,'center');
  }
  text('▼',W/2,83,12,C.amber,'center');
  if(s.mode==='flying' || s.shot) {
    const target=world.rings[s.ringIndex];
    const distance=target?Math.hypot(target.x-s.x,target.z-s.z):Math.max(0,world.runways[1].z-world.runways[1].length/2-s.z);
    panel(38,130,230,72);
    text(target?'NEXT CHECKPOINT':'FINAL APPROACH',54,153,10,C.muted);
    text(target?`RING ${s.ringIndex+1}  ·  ${(distance/1000).toFixed(2)} KM`:'NORTH PASS  /  RWY 36',54,180,16);
    if(!target) text('GEAR DOWN · REDUCE THROTTLE',W/2,151,13,C.amber,'center');
    if(s.message && s.messageTime>0) text(s.message,W/2,H*0.29,21,C.amber,'center');
  }
  // Small flight-director reticle.
  if(s.mode==='flying' || s.shot) {
    ctx.strokeStyle='#b8f8e27a';ctx.lineWidth=1.5;
    const x=W/2,y=H*0.43;
    ctx.beginPath();ctx.moveTo(x-29,y);ctx.lineTo(x-10,y);ctx.lineTo(x,y+6);ctx.lineTo(x+10,y);ctx.lineTo(x+29,y);ctx.stroke();
  }
  const dashY=H-143;
  panel(38,dashY,W-76,104);
  const cells=[{label:'ALTITUDE',value:Math.round(s.y*3.28084).toLocaleString('en-US'),unit:'FT MSL'},
    {label:'AIRSPEED',value:Math.round(s.speed*1.94384),unit:'KT'},
    {label:'HEADING',value:String(Math.round(heading)%360).padStart(3,'0'),unit:'DEG'}];
  const cellW=Math.min(175,(W-76)*0.15);
  cells.forEach((c,i)=>{
    const x=58+i*cellW;text(c.label,x,dashY+23,10,C.muted);text(String(c.value),x,dashY+62,32);text(c.unit,x,dashY+84,10,C.muted);
  });
  const ax=58+cellW*3,ay=dashY+14,aw=160,ah=74;
  ctx.save();ctx.beginPath();ctx.rect(ax,ay,aw,ah);ctx.clip();
  ctx.fillStyle='#35596b';ctx.fillRect(ax,ay,aw,ah);
  ctx.translate(ax+aw/2,ay+ah/2);ctx.rotate(-s.bank);
  ctx.fillStyle='#6e6a47';ctx.fillRect(-200,s.pitch*95,400,200);
  ctx.strokeStyle='#d8efdb';ctx.beginPath();ctx.moveTo(-200,s.pitch*95);ctx.lineTo(200,s.pitch*95);ctx.stroke();
  for(const offset of [-20,20]) {ctx.beginPath();ctx.moveTo(-20,s.pitch*95+offset);ctx.lineTo(20,s.pitch*95+offset);ctx.stroke();}
  ctx.restore();ctx.strokeStyle='#a4ccbd';ctx.strokeRect(ax,ay,aw,ah);
  ctx.strokeStyle=C.amber;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(ax+42,ay+37);ctx.lineTo(ax+69,ay+37);ctx.lineTo(ax+80,ay+43);ctx.lineTo(ax+91,ay+37);ctx.lineTo(ax+118,ay+37);ctx.stroke();
  const barX=ax+188,barW=Math.max(80,(W-barX-225)/2);
  const bar=(label,value,x,color)=>{
    text(label,x,dashY+24,10,C.muted);text(`${Math.round(value*100)}%`,x+barW,dashY+24,11,color,'right');
    ctx.fillStyle='#22423f';ctx.fillRect(x,dashY+39,barW,10);ctx.fillStyle=color;ctx.fillRect(x,dashY+39,barW*clamp(value,0,1),10);
  };
  bar('THROTTLE',s.throttle,barX,C.hud);bar('FUEL',s.fuel/100,barX+barW+28,s.fuel<20?C.amber:C.hud);
  text(`RINGS  ${s.ringIndex} / ${CFG.ringCount}`,barX,dashY+82,14);
  text(s.damage>0?`AIRFRAME ${Math.round(100-s.damage)}%`:'AIRFRAME OK',barX+barW+28,dashY+82,11,s.damage>25?C.amber:C.muted);
  const warnings=[];
  if(s.stall && s.mode==='flying') warnings.push('STALL · LOWER NOSE');
  if(s.damage>25) warnings.push('AIRFRAME DAMAGE');
  if(s.fuel<15) warnings.push('LOW FUEL');
  if(warnings.length) {panel(W/2-210,dashY-42,420,30);text(warnings.join('  /  '),W/2,dashY-22,12,C.amber,'center');}
  text('W / S  THROTTLE     ← → / A D  BANK     ↑ ↓  PITCH     MOUSE  STEER',W/2,H-16,10,'#c4e3d6','center');

  if(s.mode==='title' && !s.shot) {
    const x=64,y=H*0.26;
    const shade=ctx.createLinearGradient(0,0,W*0.75,0);shade.addColorStop(0,'#071c27d9');shade.addColorStop(1,'#071c2700');
    ctx.fillStyle=shade;ctx.fillRect(0,125,W*0.8,H-290);
    text('A LITTLE AIRPLANE. A GREAT BIG WILDERNESS.',x,y,11,C.hud);
    text('Ridgeline',x,y+76,70,'#f7f0d9','left','sans-serif');
    text('Run.',x,y+151,80,'#f7f0d9','left','sans-serif');
    text('Thread eight rings through the alpine valley.',x,y+192,16,'#c4d6cd','left','sans-serif');
    text('Bring it home with a gentle landing at North Pass.',x,y+218,16,'#c4d6cd','left','sans-serif');
    ctx.fillStyle=C.hud;ctx.fillRect(x,y+251,290,49);
    text('SPACE / CLICK TO TAKE OFF  →',x+18,y+282,13,'#112c31');
    text('W to accelerate · ↓ to lift the nose',x,y+328,12,C.hud);
    text('Follow the glowing rings. S to slow on final.',x,y+351,12,C.muted);
  }
  if(s.mode==='crashed' || s.mode==='landed') {
    ctx.fillStyle='#071b25aa';ctx.fillRect(0,120,W,H-280);
    const bw=530,bh=330,x=(W-bw)/2,y=(H-bh)/2-30;panel(x,y,bw,bh);
    text(s.mode==='landed'?'WELCOME TO NORTH PASS':'FLIGHT ENDED',W/2,y+44,12,s.mode==='landed'?C.hud:C.amber,'center');
    text(s.mode==='landed'?'Beautiful arrival.':'Mayday.',W/2,y+102,43,'#f2ecd7','center','sans-serif');
    text(s.mode==='landed'?`LANDING GRADE  ${s.landingGrade}`:s.reason,W/2,y+143,15,s.mode==='landed'?C.hud:C.amber,'center');
    text(`${Math.round(s.score).toLocaleString('en-US')} PTS    /    ${s.ringIndex} OF 8 RINGS`,W/2,y+193,21,C.hud,'center');
    text(`FLIGHT TIME  ${Math.floor(s.elapsed)} SEC`,W/2,y+229,12,C.muted,'center');
    text('PRESS R TO FLY AGAIN',W/2,y+288,15,'#f2ecd7','center');
  }
  ctx.restore();
}
