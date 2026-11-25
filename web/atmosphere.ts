import * as T from 'three';
import {worldX,worldZ} from './plan';

const clock={value:0};
export const night={value:0};
const clearDay=new T.Color('#a9c3d7');
const clearNight=new T.Color('#273351');

function makeNoiseTexture(){
  const size=128;
  const bytes=new Uint8Array(size*size*4);
  let seed=2572165;
  for(let i=0;i<bytes.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    bytes[i]=seed>>>24;
    bytes[i+1]=(seed>>>13)&255;
    bytes[i+2]=(seed>>>5)&255;
    bytes[i+3]=255;
  }
  const texture=new T.DataTexture(bytes,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function makeSky(){
  const material=new T.ShaderMaterial({
    side:T.BackSide,
    depthWrite:false,
    depthTest:false,
    toneMapped:false,
    uniforms:{uTime:clock,uNight:night,uNoise:{value:makeNoiseTexture()}},
    vertexShader:`
      varying vec3 vDirection;
      void main(){
        vDirection=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader:`
      varying vec3 vDirection;
      uniform float uTime;
      uniform float uNight;
      uniform sampler2D uNoise;
      void main(){
        vec3 direction=normalize(vDirection);
        float elevation=max(0.,direction.y);
        float skyBlend=pow(elevation,.48);
        vec3 horizon=mix(vec3(.75,.82,.86),vec3(.044,.059,.101),uNight);
        vec3 zenith=mix(vec3(.205,.402,.648),vec3(.008,.017,.043),uNight);
        vec3 base=mix(horizon,zenith,skyBlend);
        vec3 sunDir=normalize(vec3(-.78,.48,-.31));
        float sunAngle=max(0.,dot(direction,sunDir));
        float sunDisc=smoothstep(.9995,.99985,sunAngle);
        float glow=pow(sunAngle,17.)*(1.-uNight);
        base+=vec3(.29,.19,.096)*glow + vec3(1.,.77,.46)*sunDisc*(1.-uNight);

        vec2 cloudUV=direction.xz/(.25+max(direction.y,0.0)) + vec2(uTime*.0014,uTime*.0004);
        float cloud=texture2D(uNoise,cloudUV*.028).r*.69;
        cloud+=texture2D(uNoise,cloudUV*.057+vec2(.31,.22)).g*.23;
        cloud+=texture2D(uNoise,cloudUV*.124+vec2(.10,.48)).b*.08;
        cloud=smoothstep(.47,.65,cloud)*smoothstep(.025,.27,elevation);
        base=mix(base,mix(vec3(.86,.90,.93),vec3(.051,.074,.123),uNight),cloud*.73);

        vec3 moonDir=normalize(vec3(-.74,.40,.42));
        float moonAngle=dot(direction,moonDir);
        float moon=smoothstep(.99978,.99991,moonAngle);
        float faintHalo=pow(max(0.,moonAngle),160.)*.08;
        base+=vec3(.71,.79,.94)*(moon+faintHalo)*uNight;
        float starSeed=fract(sin(dot(floor(direction.xz/(.15+elevation)*680.),vec2(12.9898,78.233)))*43758.5453);
        float stars=smoothstep(.9993,1.,starSeed)*smoothstep(.24,.70,elevation);
        base+=vec3(.18,.24,.37)*stars*uNight;
        gl_FragColor=vec4(base,1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky=new T.Mesh(new T.SphereGeometry(92,28,16),material);
  sky.renderOrder=-500;
  sky.frustumCulled=false;
  return sky;
}

function cloneSurface(mesh:T.Mesh, callback:(material:T.Material)=>void){
  if(Array.isArray(mesh.material)){
    mesh.material=mesh.material.map(m=>{const copy=m.clone();callback(copy);return copy;});
  }else{
    const material=mesh.material.clone();
    callback(material);
    mesh.material=material;
  }
}

export function windMesh(mesh:T.Mesh,kind:'plant'|'tree'|'curtain',phase:number){
  mesh.geometry.computeBoundingBox();
  const bounds=mesh.geometry.boundingBox!;
  const range=Math.max(.001,bounds.max.y-bounds.min.y);
  const worldScale=mesh.getWorldScale(new T.Vector3());
  const force=kind==='curtain'?.044:kind==='tree'?.32:.09;
  const amplitude=force/Math.max(.4,worldScale.x);
  const top=Number(kind==='curtain');
  const tree=Number(kind==='tree');
  cloneSurface(mesh,material=>{
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{
        uWindClock:clock,uWindBottom:{value:bounds.min.y},uWindRange:{value:1/range},
        uWindAmount:{value:amplitude},uWindPhase:{value:phase},uWindTop:{value:top},uWindTree:{value:tree}
      });
      shader.vertexShader=`
        uniform float uWindClock,uWindBottom,uWindRange,uWindAmount,uWindPhase,uWindTop,uWindTree;
      `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float along=clamp((position.y-uWindBottom)*uWindRange,0.,1.);
        float anchor=mix(along,1.-along,uWindTop);
        float gust=sin(uWindClock*.71+uWindPhase*.69)*.39
          +sin(uWindClock*1.31+uWindPhase+position.z*.59)*.32
          +sin(uWindClock*2.46+uWindPhase*.29+position.x*1.6)*.16;
        float flutter=sin(uWindClock*(3.8+uWindTree*1.4)+uWindPhase+position.z*9.2+position.x*5.7)*.17;
        float weight=anchor*anchor;
        transformed.x+=uWindAmount*weight*(gust+flutter);
        transformed.z+=uWindAmount*weight*(gust*.53-flutter*.78);
      `);
    };
    material.customProgramCacheKey=()=> 'architecture-wind-v2';
    material.needsUpdate=true;
  });
}

const roadAxes=[{x:-551,z:430,length:37},{x:-660,z:-860,length:17.1}];
const bodyColors=['#d4ceb8','#3a4b59','#9f6955','#b1ac9e','#6f777b'];
export function makeTraffic(){
  const container=new T.Group();
  const fleet:T.Group[]=[];
  const lightMaterials:T.MeshStandardMaterial[]=[];
  const glass=new T.MeshStandardMaterial({color:'#414d56',roughness:.31,metalness:.25});
  const tires=new T.MeshStandardMaterial({color:'#333231',roughness:.93});
  const chassisGeometry=new T.BoxGeometry(1.64,.39,3.70);
  const cabGeometry=new T.BoxGeometry(1.41,.43,1.98);
  const bumperGeometry=new T.BoxGeometry(1.56,.092,.12);
  for(let i=0;i<7;i++){
    const car=new T.Group();
    const finish=new T.MeshStandardMaterial({color:bodyColors[i%bodyColors.length],roughness:.43,metalness:.3});
    const lower=new T.Mesh(chassisGeometry,finish);
    const upper=new T.Mesh(cabGeometry,glass);
    lower.position.y=.46;
    upper.position.set(0,.79,-.14);
    const roof=new T.Mesh(new T.BoxGeometry(1.42,.075,1.57),finish);
    roof.position.set(0,1.04,-.18);
    car.add(lower,upper,roof);
    for(const side of [-1,1]){
      for(const axle of [-1,1]){
        const wheel=new T.Mesh(new T.CylinderGeometry(.247,.247,.17,9),tires);
        wheel.rotation.z=Math.PI/2;
        wheel.position.set(side*.80,.25,axle*1.13);
        car.add(wheel);
      }
    }
    for(const z of [-1.86,1.86]){
      const back=z<0;
      const lightColors=back?'#e1634e':'#e5dcc0';
      const material=new T.MeshStandardMaterial({color:lightColors,emissive:lightColors,emissiveIntensity:0,roughness:.44});
      lightMaterials.push(material);
      const light=new T.Mesh(bumperGeometry,material);
      light.position.set(0,.52,z);
      car.add(light);
    }
    fleet.push(car);
    container.add(car);
  }
  function update(time:number,amount:number){
    for(let i=0;i<fleet.length;i++){
      const route=roadAxes[i<5?0:1];
      const direction=i%2===0?1:-1;
      const phase=(time*(5+i%3*.49)+i*8.13)%(route.length-4)- (route.length-4)/2;
      fleet[i].position.set(worldX(route.x)+direction*1.52,-9.19,worldZ(route.z)+phase*direction);
      fleet[i].rotation.y=direction<0?Math.PI:0;
    }
    for(const light of lightMaterials)light.emissiveIntensity=amount*2.2;
  }
  return {container,update};
}

export function exteriorTone(amount:number,target:T.Color){
  target.copy(clearDay).lerp(clearNight,amount);
}
export function setAtmosphereTime(time:number){clock.value=time;}

// Small volumes and setbacks let the city catch light as the view changes.
export function makeCityDetails(){
  const group=new T.Group();
  const masses:[number,number,number,number,number][]=[
    [-860,-525,3.95,5.8,5.8],[-1390,-173,4.9,6.4,8.8],[-1780,29,6.5,7.6,11.6],
    [-1410,428,4.4,4.8,6.9],[-2075,885,6.25,4.5,7.9],[-1020,1224,5.1,4.55,5.8],
    [-715,1130,3.8,4.22,4.0],[-2150,-1230,7.9,6.2,12.5],[-2350,312,7,5.5,13.9],
    [-623,-1022,4.3,4.7,8.1],[-560,1560,5.8,4.24,10.3],[-2600,1130,7.32,4.4,6.8]
  ];
  type Piece=[number,number,number,number,number,number];
  const terraces:Piece[]=[];
  const metals:Piece[]=[];
  const distant:Piece[]=[];
  const streetGlow:Piece[]=[];
  for(const [i,[px,pz,width,depth,roof]] of masses.entries()){
    const x=worldX(px+(px-170)*.53);
    const z=worldZ(pz+(pz-340)*.33);
    const lift=pz<560?-.75:-.20;
    const stories=Math.max(5,Math.round((roof+13.15)/2.53));
    const floor=(roof+13.15)/stories;
    terraces.push([x+width*.12,roof+lift+.32,z-depth*.16,width*.43,.62,depth*.35]);
    terraces.push([x,roof+lift+.05,z,width+.18,.095,depth+.17]);
    for(let n=1;n<stories;n++){
      const position=i%2?.22:-.22;
      const y=-13.15+lift+n*floor+.045;
      const depthSize=Math.max(.86,depth*.31);
      const outerX=x+width*.5+.37;
      const zz=z+depth*position;
      if((n+i)%3!==0){
        terraces.push([outerX,y,zz,.77,.135,depthSize]);
        metals.push([outerX+.36,y+.63,zz,.046,.074,depthSize]);
        for(const side of [-1,1])metals.push([outerX+.35,y+.34,zz+side*depthSize*.47,.046,.63,.053]);
      }
      if(i%3===0)terraces.push([x+width*.5+.085,y,z,.21,.088,depth+.07]);
    }
  }
  for(let i=0;i<28;i++){
    const z=(i-13)*4.9;
    const x=-80-i%5*2.7;
    const height=8+((i*23+12)%18)*.57;
    const width=2.6+(i*7%4)*.73;
    const depth=2.3+(i*13%6)*.41;
    distant.push([x,-10+height*.5,z,width,height,depth]);
    distant.push([x+.23,-10+height+.42,z,width*.63,.89,depth*.59]);
  }
  for(const road of roadAxes){
    const x=worldX(road.x)+4.24;
    const z=worldZ(road.z);
    for(let d=-road.length/2+2;d<road.length/2;d+=7.4){
      metals.push([x,-7.63,z+d,.082,3.06,.082],[x-.38,-6.13,z+d,.82,.065,.061]);
      streetGlow.push([x-.74,-6.19,z+d,.30,.07,.13]);
    }
  }
  function instance(parts:Piece[],material:T.Material){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,parts.length);
    const transform=new T.Object3D();
    for(let i=0;i<parts.length;i++){
      const [x,y,z,w,h,d]=parts[i];
      transform.position.set(x,y,z);
      transform.scale.set(w,h,d);
      transform.updateMatrix();
      mesh.setMatrixAt(i,transform.matrix);
    }
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  const facade=new T.MeshStandardMaterial({color:'#b0a89b',roughness:.74});
  const metal=new T.MeshStandardMaterial({color:'#536069',roughness:.58,metalness:.15});
  const horizon=new T.MeshStandardMaterial({color:'#798798',roughness:.94});
  const lit=new T.MeshStandardMaterial({color:'#b9adb0',roughness:.49,emissive:'#ffbf77',emissiveIntensity:0});
  instance(terraces,facade);instance(metals,metal);instance(distant,horizon);instance(streetGlow,lit);
  return { group, update(amount:number){
    for(const material of [facade,metal,horizon])material.envMapIntensity=T.MathUtils.lerp(.54,.085,amount);
    lit.emissiveIntensity=amount*3.5;
  }};
}
