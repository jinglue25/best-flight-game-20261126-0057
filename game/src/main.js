import { CFG } from './config.js';
import { clamp, lerp, wrapAngle } from './random.js';
import { buildWorld } from './world.js';
import { createInput } from './input.js';
import { drawScene } from './render.js';
import { parseShot } from './shots.js';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d', { alpha: false });
const status = document.querySelector('#status');
const input = createInput(canvas);
const fixedShot = parseShot();
const seedParam = Number(new URLSearchParams(location.search).get('seed') ?? CFG.seed);
const world = buildWorld(fixedShot?.seed ?? (Number.isFinite(seedParam) ? seedParam >>> 0 : CFG.seed));

function initialState() {
  return {
    mode: 'title', x: 0, y: CFG.world.floor+CFG.physics.clearance, z: 150,
    speed: 0, heading: 0, pitch: 0, bank: 0, throttle: 0.16,
    fuel: 100, damage: 0, ringIndex: 0, score: 0, elapsed: 0,
    verticalSpeed: 0, grounded: true, gear: true, stall: false,
    message: '', messageTime: 0, reason: '', landingGrade: '—', shot: null,
  };
}
let state = { ...initialState(), ...fixedShot };

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
  canvas.width = Math.round(window.innerWidth*ratio);
  canvas.height = Math.round(window.innerHeight*ratio);
}
window.addEventListener('resize', resize);
resize();

function announce(message, seconds = 3) {
  state.message = message; state.messageTime = seconds;
  status.textContent = message;
}
function crash(reason) {
  state.mode = 'crashed'; state.reason = reason; state.throttle = 0;
  status.textContent = `Flight ended: ${reason}. Press R to restart.`;
}

function step(dt) {
  if (fixedShot) return;
  if (input.take('KeyR')) { state = initialState(); input.reset(); return; }
  const start = input.take('Space') || input.takeClick();
  if (state.mode === 'title') {
    if (start) {
      state.mode = 'flying'; state.throttle = 0.82; input.reset();
      announce('TAKEOFF · BUILD SPEED, THEN HOLD ↓ TO LIFT', 7);
    }
    return;
  }
  if (state.mode !== 'flying') return;
  const p = CFG.physics, a = input.axes();
  state.elapsed += dt;
  state.messageTime = Math.max(0,state.messageTime-dt);
  state.throttle = clamp(state.throttle+a.throttle*p.throttleRate*dt,0,1);
  state.fuel = Math.max(0,state.fuel-(0.025+state.throttle*p.fuelBurn)*dt);
  if (state.fuel === 0) state.throttle = 0;
  state.bank = lerp(state.bank,a.roll*p.bankMax,1-Math.exp(-p.response*dt));
  state.pitch = lerp(state.pitch,a.pitch*p.pitchMax,1-Math.exp(-p.pitchRate*5*dt));
  state.stall = !state.grounded && state.speed < p.stallSpeed;
  if (state.stall) state.pitch = lerp(state.pitch,-0.32,1-Math.exp(-2.5*dt));
  const thrust = state.throttle * p.maxSpeed;
  state.speed = clamp(state.speed + ((thrust-state.speed)*0.16 - p.gravity*Math.sin(state.pitch)
    - (state.grounded ? state.speed*p.groundDrag : 0))*dt,0,p.maxSpeed*1.25);
  state.heading = wrapAngle(state.heading + Math.sin(state.bank)*p.turnRate*(60/Math.max(40,state.speed))*dt);
  const previous = {x:state.x,y:state.y,z:state.z};
  const horizontalSpeed = state.speed*Math.cos(state.pitch);
  state.x += Math.sin(state.heading)*horizontalSpeed*dt;
  state.z += Math.cos(state.heading)*horizontalSpeed*dt;
  if (state.grounded && state.speed > p.takeoffSpeed && state.pitch > 0.045) {
    state.grounded = false; announce('AIRBORNE · FOLLOW THE GLOWING RINGS',4);
  }
  if (!state.grounded) {
    const sink = 0.45 + Math.max(0,p.stallSpeed-state.speed)*0.7;
    state.verticalSpeed = state.speed*Math.sin(state.pitch)-sink;
    state.y += state.verticalSpeed*dt;
  } else {
    state.verticalSpeed = 0;
    state.y = world.heightAt(state.x,state.z)+p.clearance;
  }
  state.gear = state.grounded || state.ringIndex === CFG.ringCount || state.y-world.heightAt(state.x,state.z)<28;

  const ring = world.rings[state.ringIndex];
  if (ring && (previous.z-ring.z)*(state.z-ring.z)<=0 && state.z!==previous.z) {
    const t=(ring.z-previous.z)/(state.z-previous.z);
    const distance=Math.hypot(lerp(previous.x,state.x,t)-ring.x,lerp(previous.y,state.y,t)-ring.y);
    if (distance < ring.radius-3) {
      state.ringIndex++;
      const bonus=Math.max(0,Math.round(CFG.physics.missionTime-state.elapsed)*CFG.scoring.timeBonus);
      state.score += CFG.scoring.ring+bonus;
      announce(state.ringIndex===CFG.ringCount?'ALL RINGS CLEARED · LAND AT NORTH PASS':`RING ${state.ringIndex} / 8  +${CFG.scoring.ring+bonus}`,4);
    } else announce('RING MISSED · TURN BACK TO THE GLOWING RING',5);
  }

  const terrain = world.heightAt(state.x,state.z);
  const runway = world.runways.find(r=>Math.abs(state.x-r.x)<r.width/2-5 && Math.abs(state.z-r.z)<r.length/2);
  if (state.grounded && !runway) {
    crash('You rolled off the runway. Lift off sooner.'); return;
  }
  if (!state.grounded && state.y <= terrain+p.clearance) {
    const sink = Math.max(0,-state.verticalSpeed), alignment=Math.abs(wrapAngle(state.heading));
    if (runway && sink<=p.safeSink && state.speed<=p.landingSpeed && state.speed>p.stallSpeed*0.72
        && alignment<p.safeHeading && Math.abs(state.bank)<0.17) {
      state.y=runway.y+p.clearance;state.grounded=true;state.verticalSpeed=0;
      if (runway===world.runways[1] && state.ringIndex===CFG.ringCount) {
        state.landingGrade=sink<1.4 && alignment<0.07 && state.speed<48?'A · BUTTER':sink<2.5?'B · SMOOTH':'C · SAFE';
        state.score+=Math.round(CFG.scoring.landing*(1-sink/10)*(1-state.damage/200));
        state.mode='landed';state.pitch=0;state.bank=0;state.throttle=0;
        status.textContent=`Successful landing. ${state.landingGrade}. Score ${state.score}. Press R to fly again.`;
      } else if (runway===world.runways[1]) crash('North Pass reached before all eight rings.');
      else announce('BACK AT ALDER FIELD · TAKE OFF TO CONTINUE',4);
    } else {
      const impact=runway?18+sink*7+Math.max(0,state.speed-p.landingSpeed)*2+alignment*60:55+sink*8+state.speed*0.45;
      state.damage=clamp(state.damage+impact,0,100);
      if (state.damage>=100 || !runway || sink>9) {
        crash(runway?'Hard landing: slow down, level the wings and ease the descent.':'Terrain impact in the valley.');
      } else {
        state.y=terrain+p.clearance+2;state.pitch=0.1;state.speed*=0.88;
        announce('HARD TOUCHDOWN · GO AROUND',4);
      }
    }
  }
  if (state.fuel===0 && state.grounded && state.speed<1) crash('Fuel exhausted.');
  if (Math.abs(state.x)>CFG.world.halfWidth+1000 || state.z>CFG.world.length+2300 || state.z < -2500)
    crash('You left the flight corridor.');
}

let last = performance.now();
function frame(now) {
  const elapsed = Math.min((now-last)/1000,0.1);last=now;
  const steps=Math.max(1,Math.ceil(elapsed/CFG.physics.maxDt));
  for(let i=0;i<steps;i++) step(elapsed/steps);
  drawScene(ctx,state,world);
  requestAnimationFrame(frame);
}
status.textContent = fixedShot ? `Fixed ${fixedShot.shot} screenshot scene, seed ${world.seed}.` : 'Ridgeline Run. Press Space or click to start.';
requestAnimationFrame(frame);
