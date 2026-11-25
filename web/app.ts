import * as T from 'three';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {makeSky,windMesh,makeTraffic,makeCityDetails,exteriorTone,setAtmosphereTime,night} from './atmosphere';
import {ambience} from './sound';
import { rooms,roomAt,worldX,worldZ,planX,planZ,splitWalls,furniture,guide,type Rect } from './plan';

const byId=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
const stage=byId('stage');
const joystick=byId('joystick');
const stick=joystick.querySelector('span')!;
const intro=byId('intro');
const nav=byId('nav');
const help=byId('help');
const dayButton=byId<HTMLButtonElement>('day');
const nightButton=byId<HTMLButtonElement>('night');
const soundButton=byId<HTMLButtonElement>('sound');
const announcement=byId('announcement');
const helpPanel=byId('help-panel');
const mouseLook=byId<HTMLButtonElement>('mouse-look');
const mouseNote=byId('mouse-note');
const pins=byId('room-pins');
const progress=byId('progress');
const skip=byId('skip');
const walk=byId('walk');
const plan=byId('plan');
const replay=byId('replay');
const title=byId('room-title');
const context=byId('context');
const veil=byId('veil');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const eye=1.59;
const radius=.131;
const scene=new T.Scene();
const sky=new T.Color('#353831');
scene.background=sky;
const fog=new T.FogExp2('#a8bccb',.008);
const landingMarker=new T.Mesh(new T.RingGeometry(.077,.103,30),new T.MeshBasicMaterial({color:'#f3dcac',transparent:true,opacity:.62,depthWrite:false}));
landingMarker.rotation.x=-Math.PI/2;
landingMarker.visible=false;
scene.add(landingMarker);
const camera=new T.PerspectiveCamera(50,1,.036,116);
camera.rotation.order='YXZ';
let renderer:T.WebGLRenderer;
try {
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
} catch(error) {
  byId('error').textContent='This walkthrough requires WebGL. Try opening the file in Chrome or Safari with hardware acceleration enabled.';
  byId('error').hidden=false;
  throw error;
}
const displayScale=matchMedia('(pointer:coarse)').matches?1.25:1.5;
renderer.setPixelRatio(Math.min(devicePixelRatio,displayScale));
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.AgXToneMapping;
renderer.toneMappingExposure=1.22;
stage.setAttribute('aria-busy','true');
renderer.domElement.setAttribute('aria-label','Three-dimensional view of the residence');
stage.prepend(renderer.domElement);
const env=new RoomEnvironment();
const pmrem=new T.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(env,.085).texture;
env.dispose();
pmrem.dispose();
const hemi=new T.HemisphereLight('#eeefff','#b6a58c',.67);
scene.add(hemi);
const daylight=new T.DirectionalLight('#fff1d6',1);
daylight.position.set(6,10,-2);
scene.add(daylight);
const warmFill=new T.PointLight('#ffdcab',5,7,2);
warmFill.position.set(worldX(324),2.47,worldZ(345));
scene.add(warmFill);
const cutawaySky='#33352e';
const skyDome=makeSky();
const traffic=makeTraffic();
const cityDetails=makeCityDetails();
const sound=ambience();
scene.add(skyDome,traffic.container,cityDetails.group);
const rooftoneDay=new T.Color('#e7d9c3');
const rooftoneNight=new T.Color('#b68556');
const windowTone=new T.Color('#ffb16a');
const roofFinish=new Set<T.MeshStandardMaterial>();
const glowing=new Set<T.MeshStandardMaterial>();
const cityWindows=new Set<T.MeshStandardMaterial>();
const outdoorFinish=new Set<T.MeshStandardMaterial>();
const indoorFinish=new Set<T.MeshStandardMaterial>();
const practicals=[
  {at:[254,185,1.97],light:new T.PointLight('#ffd3a1',0,4.9,2),day:1.8,night:13.8},
  {at:[281,455,.75],light:new T.PointLight('#ffc07d',0,2.6,2),day:.4,night:4.4},
  {at:[314,387,2.57],light:new T.PointLight('#ffd0a0',0,4.7,2),day:.8,night:8.1},
  {at:[112,459,.36],light:new T.PointLight('#f9a25d',0,2.35,2),day:0,night:3.8},
];
for(const bulb of practicals){
  const [x,z,y]=bulb.at;
  bulb.light.position.set(worldX(x),y,worldZ(z));
  scene.add(bulb.light);
}
let rotor:T.Mesh|undefined;
let outsideEnabled=false;
let lastFrame=0;
let animatedTime=0;
let lastSoundUpdate=0;
let lastStep=0;
let traveled=0;
const previousPosition=new T.Vector3();
let lightingChange:{from:number;to:number;start:number}|undefined;
const motionKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
const pressed=new Set<string>();
const roofMeshes:T.Mesh[]=[];
const outside:T.Object3D[]=[];
let guideStart=0;
let lastRoom='';
let dirty=true;
let isBaked=false;
let pending:Animation|undefined;
let transitionId=0;
let mode:'loading'|'intro'|'guide'|'walk'|'plan'='loading';
let savedPose:{position:T.Vector3;quaternion:T.Quaternion}|undefined;
const colliders:Rect[]=[
  ...splitWalls().filter(piece=>piece.kind==='solid'||piece.kind==='window').map(piece=>piece.rect),
  ...furniture,
  [171,265,180,293],[171,364,180,391],
  [42,210,45,524],[45,210,172,213],[45,521,172,524],
  [714,334,752,336],[581,219,583,257],[535,346,537,388],
];

function coords(x:number,z:number,y:number){
  return new T.Vector3(worldX(x),y,worldZ(z));
}
function pose(position:number[],target:number[]){
  camera.position.copy(coords(position[0],position[1],position[2]));
  camera.lookAt(coords(target[0],target[1],target[2]));
  dirty=true;
}
function roofAlpha(opacity:number) {
  for(const mesh of roofMeshes){
    mesh.visible=opacity>.001;
    for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      const transparent=opacity<.995;
      if(material.transparent!==transparent){
        material.transparent=transparent;
        material.needsUpdate=true;
      }
      material.opacity=opacity;
      material.depthWrite=!transparent;
    }
  }
}
function environment(exterior:boolean,roof:number) {
  outsideEnabled=exterior;
  roofAlpha(roof);
  for(const group of outside)group.visible=exterior;
  skyDome.visible=traffic.container.visible=cityDetails.group.visible=exterior;
  scene.fog=exterior?fog:null;
  setLight();
}
function setLight(){
  const amount=outsideEnabled?night.value:0;
  if(outsideEnabled){
    exteriorTone(amount,sky);
    fog.color.copy(sky);
    fog.density=T.MathUtils.lerp(.012,.0145,amount);
  }else sky.set(cutawaySky);
  renderer.toneMappingExposure=T.MathUtils.lerp(1.23,1.02,amount);
  daylight.intensity=outsideEnabled?(isBaked?T.MathUtils.lerp(.20,.065,amount):.92):.52;
  hemi.intensity=outsideEnabled?(isBaked?T.MathUtils.lerp(.32,.07,amount):1.15):.63;
  warmFill.intensity=outsideEnabled?(isBaked?T.MathUtils.lerp(.73,.24,amount):6):0;
  for(const material of roofFinish){
    material.emissive.copy(rooftoneDay).lerp(rooftoneNight,amount);
    material.emissiveIntensity=T.MathUtils.lerp(.32,.16,amount);
  }
  for(const material of glowing)material.emissiveIntensity=T.MathUtils.lerp(.71,2.16,amount);
  for(const material of indoorFinish)material.envMapIntensity=T.MathUtils.lerp(.40,.095,amount);
  for(const material of outdoorFinish)material.envMapIntensity=T.MathUtils.lerp(.57,.12,amount);
  cityDetails.update(amount);
  for(const bulb of practicals)bulb.light.intensity=outsideEnabled?T.MathUtils.lerp(bulb.day,bulb.night,amount):0;
  for(const material of cityWindows){
    material.emissive.copy(windowTone);
    material.emissiveIntensity=amount*1.68;
  }
  dirty=true;
}
function setLighting(isNight:boolean){
  if(mode==='loading')return;
  dayButton.setAttribute('aria-pressed',String(!isNight));
  nightButton.setAttribute('aria-pressed',String(isNight));
  announcement.textContent=isNight?'Night lighting':'Daylight';
  const to=Number(isNight);
  if(reduced.matches){night.value=to;lightingChange=undefined;setLight();}
  else lightingChange={from:night.value,to,start:performance.now()};
}
dayButton.addEventListener('click',()=>setLighting(false));
nightButton.addEventListener('click',()=>setLighting(true));
soundButton.addEventListener('click',async()=>{
  const active=await sound.toggle();
  soundButton.setAttribute('aria-pressed',String(active));
  soundButton.textContent=active?'Sound on':'Sound off';
});
const path=guide.map(({t,p,aim})=>({time:t,p,target:aim}));
const overhead={p:[822,843,15.9],target:[395,303,.1]};
const guideLength=path.at(-1)!.time;
function fitCutaway(target:number[],strength=1){
  const factor=Math.max(1,.69/camera.aspect);
  if(factor===1)return;
  const look=coords(target[0],target[1],target[2]);
  camera.position.sub(look).multiplyScalar(1+(factor-1)*strength).add(look);
}
function planPose(){
  pose(overhead.p,overhead.target);
  fitCutaway(overhead.target);
}
function sample(t:number,type:'p'|'target') {
  const i=Math.max(0,path.findIndex((stop,index)=>index+1<path.length&&t>=stop.time&&t<=path[index+1].time));
  const a=path[i];
  const b=path[i+1];
  const duration=b.time-a.time;
  const q=T.MathUtils.clamp((t-a.time)/duration,0,1);
  return a[type].map((position,axis)=>{
    const next=b[type][axis];
    const slope=(next-position)/duration;
    const prev=path[i-1];
    const after=path[i+2];
    const left=prev?(position-prev[type][axis])/(a.time-prev.time):0;
    const right=after?(after[type][axis]-next)/(after.time-b.time):0;
    const tangent=(neighbor:number)=>neighbor*slope>0?2*neighbor*slope/(neighbor+slope):0;
    const h00=2*q*q*q-3*q*q+1;
    const h10=q*q*q-2*q*q+q;
    const h01=-2*q*q*q+3*q*q;
    const h11=q*q*q-q*q;
    return h00*position+h10*duration*tangent(left)+h01*next+h11*duration*tangent(right);
  });
}
function setMode(next:typeof mode){
  mode=next;
  dayButton.disabled=nightButton.disabled=next==='loading'||next==='plan';
  if(next!=='walk'&&document.pointerLockElement===renderer.domElement)document.exitPointerLock();
  document.body.dataset.mode=next;
  mouseLook.hidden=next!=='walk'||!renderer.domElement.requestPointerLock;
  intro.hidden=next!=='loading';
  nav.hidden=next==='loading';
  joystick.hidden=next!=='walk';
  replay.hidden=next==='guide';
  skip.hidden=next!=='guide';
  plan.hidden=next==='guide'||next==='plan';
  walk.hidden=next!=='plan';
  pins.hidden=next!=='plan';
  helpPanel.hidden=true;
  help.setAttribute('aria-expanded','false');
  context.textContent=next==='guide'?'Guided tour':next==='plan'?'Select a room':'Current room';
  if(next==='plan')title.textContent='Floor plan';
  if(next==='guide')title.textContent='Entry';
  pressed.clear();
  previousPosition.copy(camera.position);
  traveled=0;
  go=undefined;
  movement.set(0,0);
  thumb.set(0,0);
  stick.style.transform='';
  dirty=true;
}
function writeRoom(){
  const room=roomAt(planX(camera.position.x),planZ(camera.position.z));
  if(title.textContent!==room)title.textContent=room;
  lastRoom=room;
}
function stopChange(){
  transitionId++;
  pending?.cancel();
  pending=undefined;
}
async function reveal(change:()=>void){
  stopChange();
  const current=transitionId;
  const fade=veil.animate([{opacity:0},{opacity:1}],{duration:130,fill:'forwards',easing:'ease-out'});
  pending=fade;
  try {
    await fade.finished;
    if(current!==transitionId)return;
    change();
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    if(current!==transitionId)return;
    pending=veil.animate([{opacity:1},{opacity:0}],{duration:220,fill:'forwards',easing:'cubic-bezier(.23,1,.32,1)'});
    fade.cancel();
    await pending.finished;
    if(current===transitionId){pending.cancel();pending=undefined;}
  } catch { /* An interrupted transition yields to the newer action. */ }
}
function enterAt(room:typeof rooms[number]){
  setMode('walk');
  pose([room.x,room.z,eye],[room.aimX,room.aimZ,room===rooms[0]?1.53:1.40]);
  previousPosition.copy(camera.position);
  environment(true,1);
  writeRoom();
  stage.focus({preventScroll:true});
}
function launchGuide(){
  stopChange();
  if(reduced.matches) {
    void reveal(()=>enterAt(rooms[1]));
    return;
  }
  setMode('guide');
  environment(true,1);
  guideStart=performance.now();
  stage.focus({preventScroll:true});
}
replay.addEventListener('click',launchGuide);
skip.addEventListener('click',endGuide);
function endGuide(){setMode('walk');environment(true,1);writeRoom();stage.focus({preventScroll:true});}
plan.addEventListener('click',()=>{
  savedPose={position:camera.position.clone(),quaternion:camera.quaternion.clone()};
  void reveal(()=>{
    setMode('plan');
    planPose();
    environment(false,0);
  });
});
walk.addEventListener('click',()=>void reveal(()=>{
  if(!savedPose){enterAt(rooms[0]);return;}
  camera.position.copy(savedPose.position);
  camera.quaternion.copy(savedPose.quaternion);
  setMode('walk');
  environment(true,1);
  writeRoom();
}));
mouseLook.addEventListener('click',async()=>{
  try{
    await renderer.domElement.requestPointerLock();
    stage.focus({preventScroll:true});
  }catch{
    mouseNote.hidden=false;
    mouseNote.textContent='Mouse capture is unavailable here. Drag the view to look around.';
  }
});
document.addEventListener('pointerlockchange',()=>{
  const captured=document.pointerLockElement===renderer.domElement;
  mouseLook.hidden=captured||mode!=='walk';
  mouseNote.hidden=!captured;
  if(captured)mouseNote.textContent='Press Esc to release the mouse.';
});
document.addEventListener('mousemove',event=>{
  if(mode!=='walk'||document.pointerLockElement!==renderer.domElement)return;
  camera.rotation.y-=event.movementX*.0024;
  camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-event.movementY*.0024,-1.38,1.38);
  dirty=true;
});
help.addEventListener('click',()=>{
  helpPanel.hidden=!helpPanel.hidden;
  help.setAttribute('aria-expanded',String(!helpPanel.hidden));
});
const locations=rooms.map(room=>{
  const button=document.createElement('button');
  button.type='button';
  button.textContent=room.name;
  button.addEventListener('click',()=>void reveal(()=>enterAt(room)));
  pins.append(button);
  return {button,position:coords(room.labelX,room.labelZ,1.35)};
});
function pinRooms(){
  camera.updateMatrixWorld();
  const w=stage.clientWidth;
  const h=stage.clientHeight;
  for(const {button,position} of locations){
    const v=position.clone().project(camera);
    button.style.left=((v.x+1)*w/2)+'px';
    button.style.top=((1-v.y)*h/2)+'px';
  }
}
function canStand(x:number,z:number) {
  const px=planX(x);
  const pz=planZ(z);
  const inside=px>=173&&px<=750&&pz>=83&&pz<=520&&(px<=642||pz>=189);
  const balcony=px>=45&&px<=182&&pz>=213&&pz<=521;
  if(!inside&&!balcony)return false;
  return !colliders.some(([l,t,r,b])=>{
    const dx=x-T.MathUtils.clamp(x,worldX(l),worldX(r));
    const dz=z-T.MathUtils.clamp(z,worldZ(t),worldZ(b));
    return dx*dx+dz*dz<radius*radius;
  });
}
const movement=new T.Vector2();
const thumb=new T.Vector2();
let joystickPointer:number|undefined;
let go:{waypoints:T.Vector3[];index:number}|undefined;
let drag:{id:number;x:number;y:number;originX:number;originY:number;changed:boolean}|undefined;
const ray=new T.Raycaster();
const floor=new T.Plane(new T.Vector3(0,1,0),0);
const navMinX=worldX(42);
const navMinZ=worldZ(80);
const navStep=.105;
const navCols=108;
const navRows=70;
const grid=new Uint8Array(navCols*navRows);
for(let i=0;i<grid.length;i++){
  grid[i]=Number(canStand(navMinX+i%navCols*navStep,navMinZ+Math.floor(i/navCols)*navStep));
}
const gridX=(id:number)=>navMinX+id%navCols*navStep;
const gridZ=(id:number)=>navMinZ+Math.floor(id/navCols)*navStep;
function nearestCell(x:number,z:number,maxRadius=3){
  const ox=Math.round((x-navMinX)/navStep);
  const oz=Math.round((z-navMinZ)/navStep);
  let best=-1;
  let nearest=Infinity;
  for(let j=-maxRadius;j<=maxRadius;j++){
    for(let i=-maxRadius;i<=maxRadius;i++){
      const cx=ox+i;
      const cz=oz+j;
      if(cx<0||cx>=navCols||cz<0||cz>=navRows)continue;
      const index=cz*navCols+cx;
      if(!grid[index])continue;
      const d=(gridX(index)-x)**2+(gridZ(index)-z)**2;
      if(d<nearest){nearest=d;best=index;}
    }
  }
  return best;
}
function clearPath(x:number,z:number,u:number,v:number){
  const steps=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)/.051));
  for(let i=1;i<=steps;i++){
    const a=i/steps;
    if(!canStand(T.MathUtils.lerp(x,u,a),T.MathUtils.lerp(z,v,a)))return false;
  }
  return true;
}
function findPath(hit:T.Vector3){
  const p=camera.position;
  if(clearPath(p.x,p.z,hit.x,hit.z))return [hit];
  const start=nearestCell(p.x,p.z);
  const end=nearestCell(hit.x,hit.z);
  if(start<0||end<0||Math.hypot(gridX(end)-hit.x,gridZ(end)-hit.z)>.32)return [];
  const next=new Int32Array(grid.length).fill(-1);
  const queue=new Int32Array(grid.length);
  next[start]=start;
  queue[0]=start;
  let tail=1;
  for(let head=0;head<tail;head++){
    const id=queue[head];
    if(id===end)break;
    const c=id%navCols;
    const r=Math.floor(id/navCols);
    for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      if(c+dc<0||c+dc>=navCols||r+dr<0||r+dr>=navRows)continue;
      const to=id+dc+dr*navCols;
      if(!grid[to]||next[to]>=0||!clearPath(gridX(id),gridZ(id),gridX(to),gridZ(to)))continue;
      next[to]=id;
      queue[tail++]=to;
    }
  }
  if(next[end]<0)return [];
  const route=[];
  for(let id=end;id!==start;id=next[id])route.push(new T.Vector3(gridX(id),eye,gridZ(id)));
  route.reverse();
  if(canStand(hit.x,hit.z))route.push(hit);
  const waypoints=[];
  let origin=p;
  for(let i=0;i<route.length;){
    let furthest=i;
    while(furthest+1<route.length&&clearPath(origin.x,origin.z,route[furthest+1].x,route[furthest+1].z))furthest++;
    origin=route[furthest];
    waypoints.push(origin);
    i=furthest+1;
  }
  return waypoints;
}
function tap(x:number,y:number) {
  const bounds=renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((x-bounds.left)/bounds.width*2-1,1-(y-bounds.top)/bounds.height*2),camera);
  const hit=ray.ray.intersectPlane(floor,new T.Vector3());
  if(!hit||hit.distanceTo(camera.position)>9.0)return;
  hit.y=eye;
  const waypoints=findPath(hit);
  if(!waypoints.length)return;
  if(reduced.matches){camera.position.copy(waypoints.at(-1)!);writeRoom();dirty=true;return;}
  go={waypoints,index:0};
  const end=waypoints.at(-1)!;
  landingMarker.position.set(end.x,.018,end.z);
  dirty=true;
}
function touchMove(event:PointerEvent){
  const rect=joystick.getBoundingClientRect();
  thumb.set((event.clientX-rect.left-rect.width/2)/31,(event.clientY-rect.top-rect.height/2)/31);
  if(thumb.length()>1)thumb.normalize();
  stick.style.transform='translate('+thumb.x*29+'px,'+thumb.y*29+'px)';
}
joystick.addEventListener('pointerdown',event=>{
  if(mode!=='walk'||joystickPointer!==undefined)return;
  joystickPointer=event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  go=undefined;
  touchMove(event);
});
joystick.addEventListener('pointermove',event=>{if(event.pointerId===joystickPointer)touchMove(event);});
joystick.addEventListener('lostpointercapture',()=>{
  joystickPointer=undefined;
  thumb.set(0,0);
  stick.style.transform='';
});
renderer.domElement.addEventListener('pointerdown',e=>{
  if(e.button!==0||mode!=='walk'||document.pointerLockElement===renderer.domElement)return;
  stopChange();
  go=undefined;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,originX:e.clientX,originY:e.clientY,changed:false};
  renderer.domElement.setPointerCapture(e.pointerId);
  stage.focus({preventScroll:true});
});
renderer.domElement.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  if(!drag.changed&&Math.hypot(e.clientX-drag.originX,e.clientY-drag.originY)<5)return;
  drag.changed=true;
  camera.rotation.y-=(e.clientX-drag.x)*.0044;
  camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-drag.y)*.0044,-1.38,1.38);
  drag.x=e.clientX;
  drag.y=e.clientY;
  dirty=true;
});
renderer.domElement.addEventListener('pointerup',e=>{
  if(drag?.id===e.pointerId&&!drag.changed)tap(e.clientX,e.clientY);
  drag=undefined;
});
renderer.domElement.addEventListener('lostpointercapture',()=>{drag=undefined;});
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(mode==='guide')endGuide();
    else if(!helpPanel.hidden)help.click();
  }
  if(mode!=='walk'||!motionKeys.has(e.code)||e.metaKey||e.ctrlKey||e.altKey)return;
  e.preventDefault();
  go=undefined;
  pressed.add(e.code);
});
window.addEventListener('keyup',e=>pressed.delete(e.code));
window.addEventListener('blur',()=>{pressed.clear();thumb.set(0,0);});

const input=new T.Vector2();
function step(dt:number) {
  if(mode!=='walk'||go)return;
  const x=Number(pressed.has('KeyD'))-Number(pressed.has('KeyA'));
  const z=Number(pressed.has('KeyS')||pressed.has('ArrowDown'))-Number(pressed.has('KeyW')||pressed.has('ArrowUp'));
  const rotation=Number(pressed.has('ArrowLeft'))-Number(pressed.has('ArrowRight'));
  input.set(x+thumb.x,z+thumb.y);
  if(input.length()>1)input.normalize();
  movement.lerp(input,1-Math.exp(-dt*16));
  if(!rotation&&movement.lengthSq()<.00002)return;
  camera.rotation.y+=rotation*dt*1.77;
  const yaw=camera.rotation.y;
  const distance=dt*1.68;
  const pos=camera.position;
  const dx=(movement.x*Math.cos(yaw)+movement.y*Math.sin(yaw))*distance;
  const dz=(movement.y*Math.cos(yaw)-movement.x*Math.sin(yaw))*distance;
  if(canStand(pos.x+dx,pos.z))pos.x+=dx;
  if(canStand(pos.x,pos.z+dz))pos.z+=dz;
  const name=roomAt(planX(pos.x),planZ(pos.z));
  if(name!==lastRoom)writeRoom();
  dirty=true;
}
function resize(){
  const w=Math.max(1,stage.clientWidth);
  const h=Math.max(1,stage.clientHeight);
  camera.aspect=w/h;
  camera.fov=w/h<.85?Math.min(105,T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(53/2))/(w/h)))):T.MathUtils.mapLinear(T.MathUtils.clamp(w/h,.85,1.50),.85,1.50,65,50);
  camera.updateProjectionMatrix();
  renderer.setSize(w,h,false);
  if(mode==='intro'||mode==='plan')planPose();
  dirty=true;
}
new ResizeObserver(resize).observe(stage);
resize();
let previous=performance.now();
renderer.setAnimationLoop(time=>{
  const dt=T.MathUtils.clamp((time-previous)/1000,0,.05);
  previous=time;
  if(lightingChange){
    const t=T.MathUtils.clamp((time-lightingChange.start)/1450,0,1);
    night.value=T.MathUtils.lerp(lightingChange.from,lightingChange.to,T.MathUtils.smoothstep(t,0,1));
    setLight();
    if(t===1)lightingChange=undefined;
  }
  if(outsideEnabled&&!reduced.matches){
    animatedTime=time*.001;
    setAtmosphereTime(animatedTime);
    if(rotor)rotor.rotation.y=animatedTime*8.8;
    if(time-lastFrame>32)dirty=true;
  }
  if(outsideEnabled&&time-lastSoundUpdate>110){
    lastSoundUpdate=time;
    sound.update(planX(camera.position.x)<173,night.value,animatedTime);
  }
  if(mode==='guide'){
    const t=T.MathUtils.clamp((time-guideStart)/1000,0,guideLength);
    const target=sample(t,'target');
    pose(sample(t,'p'),target);
    const roomTitle=t<2?'Entry':t<7.4?'Living & dining':'Balcony';
    if(title.textContent!==roomTitle)title.textContent=roomTitle;
    progress.style.transform='scaleX('+(t/guideLength)+')';
    if(t>=guideLength){setMode('walk');writeRoom();}
  }
  if(mode==='walk'&&go){
    const target=go.waypoints[go.index];
    const distance=target.distanceTo(camera.position);
    if(distance<.026){go.index++;if(go.index===go.waypoints.length)go=undefined;}
    else camera.position.lerp(target,Math.min(1,dt*1.67/distance));
    writeRoom();
    dirty=true;
  }
  step(dt);
  const delta=camera.position.distanceTo(previousPosition);
  if((mode==='walk'||mode==='guide')&&delta<.47){
    traveled+=delta;
    if(traveled>.66&&time-lastStep>180){traveled=0;lastStep=time;sound.footfall(planX(camera.position.x)<173);}
  }else traveled=0;
  previousPosition.copy(camera.position);
  const markerVisible=mode==='walk'&&!!go;
  if(landingMarker.visible!==markerVisible){landingMarker.visible=markerVisible;dirty=true;}
  if(dirty){
    dirty=false;
    lastFrame=time;
    skyDome.position.copy(camera.position);
    if(outsideEnabled)traffic.update(animatedTime,night.value);
    renderer.render(scene,camera);
    if(mode==='plan')pinRooms();
  }
});
function asset(id:string){
  const raw=atob(byId(id).textContent!.trim());
  const data=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
  return data.buffer;
}
const loader=new GLTFLoader();
function atlas(id:string){
  const pixelData=new EXRLoader().parse(asset(id));
  const tex=new T.DataTexture(pixelData.data,pixelData.width,pixelData.height,pixelData.format,pixelData.type);
  tex.colorSpace=T.LinearSRGBColorSpace;
  tex.channel=1;
  tex.flipY=true;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
async function mount(){
  const contents=gunzipSync(new Uint8Array(asset('scene-asset')));
  const result=await loader.parseAsync(contents.buffer,'');
  const root=result.scene;
  const day=atlas('lighting-asset');
  const nightAtlas=atlas('night-asset');
  isBaked=true;
  const bakedMaterials=new Map<T.Material,T.Material>();
  root.updateMatrixWorld(true);
  let windPhase=0;
  function shade(material:T.Material){
    if(!(material instanceof T.MeshStandardMaterial))return material;
    const existing=bakedMaterials.get(material);
    if(existing)return existing;
    const copy=material.clone();
    for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'] as const){
      const tex=copy[key];
      if(tex&&tex.channel!==0){
        const corrected=tex.clone();
        corrected.channel=0;
        copy[key]=corrected;
      }
    }
    copy.lightMap=day;
    copy.lightMapIntensity=1.34;
    copy.envMapIntensity=.40;
    indoorFinish.add(copy);
    copy.onBeforeCompile=shader=>{
      shader.uniforms.nightLightMap={value:nightAtlas};
      shader.uniforms.nightLightAmount=night;
      shader.fragmentShader='uniform sampler2D nightLightMap; uniform float nightLightAmount;\n'+shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        T.ShaderChunk.lights_fragment_maps.replace(
          'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );',
          'vec4 lightMapTexel = mix(texture2D(lightMap,vLightMapUv), texture2D(nightLightMap,vLightMapUv) * vec4(.81,.76,.70,1.), nightLightAmount);'
        )
      );
    };
    copy.customProgramCacheKey=()=> 'two-lighting-atlases';
    copy.needsUpdate=true;
    bakedMaterials.set(material,copy);
    return copy;
  }
  root.traverse(object=>{
    const role=object.userData.preview_role;
    const types=(mesh:T.Mesh)=>Array.isArray(mesh.material)?mesh.material:[mesh.material];
    if(role==='outside'||role==='wind-tree')outside.push(object);
    if(role==='glazing'||role==='wind-curtain'){
      if(object instanceof T.Mesh)for(const m of types(object)){
        if(m instanceof T.MeshPhysicalMaterial&&m.transmission>0){m.transmission=0;m.needsUpdate=true;}
      }
    }
    if(role==='ceiling'||role==='fan-rotor'){
      object.traverse(child=>{
        if(!(child instanceof T.Mesh))return;
        child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();
        if(/Ceiling.slab|Cove.ceiling.fascia|Fan.opal.cap/.test(object.name))
          for(const material of types(child))if(material instanceof T.MeshStandardMaterial)roofFinish.add(material);
        for(const material of types(child))if(material instanceof T.MeshStandardMaterial&&/opal|indirect LED/i.test(material.name))glowing.add(material);
        if(role==='fan-rotor')rotor=child;
        roofMeshes.push(child);
      });
    }
    if(role==='wind-tree'||role==='wind-plant'||role==='wind-curtain'){
      const type=role==='wind-tree'?'tree':role==='wind-plant'?'plant':'curtain';
      object.traverse(mesh=>{if(mesh instanceof T.Mesh)windMesh(mesh,type,++windPhase*1.36);});
    }
    if(role==='outside'||role==='wind-tree'||role==='wind-plant'||role==='plant'||role==='wind-curtain'){
      object.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return;
        for(const m of types(mesh)){
          if(!(m instanceof T.MeshStandardMaterial))continue;
          if(m.name==='Occupied apartment windows')cityWindows.add(m);
          if(role==='wind-curtain')indoorFinish.add(m);
          else outdoorFinish.add(m);
        }
      });
    }
    if(role==='baked'){
      object.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return;
        mesh.material=Array.isArray(mesh.material)?mesh.material.map(shade):shade(mesh.material);
      });
    }
  });
  scene.add(root);
  enterAt(rooms[0]);
  stage.setAttribute('aria-busy','false');
}
mount().catch(error=>{
  byId('error').textContent='The residence model could not be opened in this browser.';
  byId('error').hidden=false;
  console.error(error);
});
