import * as THREE from '../vendor/three/three.module.js';
import {RoomEnvironment} from '../vendor/three/addons/environments/RoomEnvironment.js';
import {Studio, clearGeometryCache, runtimeDiagnostics} from './avatar-runtime.mjs';
import {ROLE_IDS, normalizeAppearance} from './appearance-schema.mjs';
import {avatarPhase, sampleAvatarPose} from './avatar-motion.mjs';

// All entry/project controllers in this document lease this exact resource.
// Only this allocation site obtains WebGL; destination slots obtain ordinary 2D.
let shared = null;
const nowSeconds = () => (globalThis.performance?.now?.() || 0) / 1000;
const MAX_ACTORS = 24, STAGE_RESOLUTION = 132, MAIN_RESOLUTION = 160;
const MIN_DRAW_PIXELS = 384, MAX_DRAW_PIXELS = 1536, PIXEL_SUPERSAMPLING = 1.5;

function stageError(code, message) {const error = new Error(message); error.code = code; return error;}
function acquire(canvas) {
  if (shared) {shared.leases++; return shared;}
  const resource = {canvas, leases:1, renderer:null, environmentTarget:null, stages:new Set(), lost:false, error:null, startedAt:nowSeconds()};
  shared = resource;
  try {
    const renderer = resource.renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:true, preserveDrawingBuffer:true, powerPreference:'high-performance'});
    renderer.setPixelRatio(1); renderer.setSize(256,256,false);
    renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1.02;renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.shadowMap.enabled=false;renderer.setClearColor(0,0);
    const pmrem=new THREE.PMREMGenerator(renderer), room=new RoomEnvironment();
    try {resource.environmentTarget=pmrem.fromScene(room,.03);} finally {room.dispose();pmrem.dispose();}
  } catch {
    resource.renderer?.dispose();resource.renderer?.forceContextLoss?.();resource.renderer=null;
    resource.environmentTarget?.dispose();resource.environmentTarget=null;
    resource.error=stageError('WEBGL_UNAVAILABLE','3D is unavailable. Showing the selected form and accessories as a static, lower-detail preview.');
  }
  resource.onLost=event=>{
    event.preventDefault?.();resource.lost=true;
    const error=stageError('WEBGL_CONTEXT_LOST','3D was interrupted. Showing a static preview. You can still try another random look.');
    for(const stage of resource.stages)stage.error(error);
    for(const stage of resource.stages)stage.draw(true);
  };
  resource.onRestored=()=>{resource.lost=false;for(const stage of resource.stages)stage.draw(true);};
  canvas.addEventListener?.('webglcontextlost',resource.onLost);
  canvas.addEventListener?.('webglcontextrestored',resource.onRestored);
  return resource;
}
function release(resource) {
  resource.leases--;
  if(resource.leases>0)return;
  resource.canvas.removeEventListener?.('webglcontextlost',resource.onLost);
  resource.canvas.removeEventListener?.('webglcontextrestored',resource.onRestored);
  resource.environmentTarget?.dispose();resource.renderer?.dispose();resource.renderer?.forceContextLoss?.();
  resource.renderer=null;resource.environmentTarget=null;resource.stages.clear();
  clearGeometryCache();if(shared===resource)shared=null;
}

function visible(object) {for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;}
function sourcePaint(studio, position) {
  const uniforms=studio.U, color=uniforms.uBody.value.clone(), q=new THREE.Vector3();
  for(let i=0;i<uniforms.uPaintCount.value;i++){
    q.copy(position).sub(uniforms.uPaintC.value[i]).applyMatrix3(uniforms.uPaintM.value[i]);
    const radii=uniforms.uPaintR.value[i], exponent=uniforms.uPaintN.value[i];
    q.set(Math.abs(q.x)/radii.x,Math.abs(q.y)/radii.y,Math.abs(q.z)/radii.z);
    const distance=exponent>2.5?Math.pow(Math.pow(q.x,exponent)+Math.pow(q.y,exponent)+Math.pow(q.z,exponent),1/exponent):q.length();
    const blend=Math.max(0,Math.min(1,(1.025-distance)/.05));
    color.lerp(uniforms.uPaintCol.value[i],blend*blend*(3-2*blend));
  }
  return color;
}
/** CPU projection of the original source meshes when WebGL is unavailable.
 * Deliberately static/flat: exact SDF form and accessory geometry, approximate
 * finish lighting. No image or fixed mascot substitute is loaded.
 */
function drawStaticGeometry(studio, context, width, height) {
  studio.scene.updateMatrixWorld(true);studio.camera.updateMatrixWorld(true);
  const polygons=[], point=new THREE.Vector3(), normal=new THREE.Vector3(), normalMatrix=new THREE.Matrix3(), lightDirection=new THREE.Vector3(-.3,.65,.7).normalize();
  studio.puppet.traverse(object=>{
    if(!object.isMesh || !visible(object) || object.geometry.isInstancedBufferGeometry)return;
    const geometry=object.geometry, positions=geometry.attributes.position, normals=geometry.attributes.normal, indices=geometry.index;
    if(!positions)return;
    const material=Array.isArray(object.material)?object.material[0]:object.material;
    const color=object.userData.avatarPart==='body'?studio.U.uBody.value:material?.color || new THREE.Color('#777777');
    normalMatrix.getNormalMatrix(object.matrixWorld);
    const projected=new Float32Array(positions.count*3), shade=new Float32Array(positions.count);
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld).project(studio.camera);
      projected[i*3]=(point.x*.5+.5)*width;projected[i*3+1]=(-point.y*.5+.5)*height;projected[i*3+2]=point.z;
      if(normals){normal.fromBufferAttribute(normals,i).applyMatrix3(normalMatrix).normalize();shade[i]=.7+Math.max(0,normal.dot(lightDirection))*.3;}else shade[i]=.85;
    }
    const count=indices?indices.count:positions.count;
    for(let i=0;i<count;i+=3){
      const a=indices?indices.getX(i):i,b=indices?indices.getX(i+1):i+1,c=indices?indices.getX(i+2):i+2;
      const cross=(projected[b*3]-projected[a*3])*(projected[c*3+1]-projected[a*3+1])-(projected[b*3+1]-projected[a*3+1])*(projected[c*3]-projected[a*3]);
      if(cross>=0 && material?.side!==THREE.DoubleSide)continue;
      const light=(shade[a]+shade[b]+shade[c])/3;
      let painted=color;
      if(object.userData.avatarPart==='body'){
        point.set((positions.getX(a)+positions.getX(b)+positions.getX(c))/3,(positions.getY(a)+positions.getY(b)+positions.getY(c))/3,(positions.getZ(a)+positions.getZ(b)+positions.getZ(c))/3);
        painted=sourcePaint(studio,point);
      }
      const fill=painted.clone().multiplyScalar(light).getStyle(THREE.SRGBColorSpace);
      polygons.push({points:[projected[a*3],projected[a*3+1],projected[b*3],projected[b*3+1],projected[c*3],projected[c*3+1]],depth:(projected[a*3+2]+projected[b*3+2]+projected[c*3+2])/3,fill,alpha:material?.transmission>.5?.58:1});
    }
  });
  polygons.sort((a,b)=>b.depth-a.depth);
  context.clearRect(0,0,width,height);
  for(const polygon of polygons){context.globalAlpha=polygon.alpha;context.fillStyle=polygon.fill;context.beginPath();context.moveTo(polygon.points[0],polygon.points[1]);context.lineTo(polygon.points[2],polygon.points[3]);context.lineTo(polygon.points[4],polygon.points[5]);context.closePath();context.fill();}
  context.globalAlpha=1;
}

function signature(appearance){return [appearance.shape,appearance.color,appearance.material,appearance.style,appearance.gender].join('|');}
function snapshotActor(input, resource) {
  if(!input || typeof input!=='object' || typeof input.instanceId!=='string' || !/^[A-Za-z0-9_-]{1,100}$/.test(input.instanceId))throw new TypeError('Actor requires a unique safe instanceId');
  if(!ROLE_IDS.includes(input.roleId))throw new TypeError('Unknown actor roleId');
  if(!input.canvas || typeof input.canvas.getContext!=='function' || input.canvas===resource.canvas)throw new TypeError('Actor canvas must be a separate ordinary 2D destination');
  const appearance=normalizeAppearance(input.appearance);
  const width=Number.isFinite(input.width)&&input.width>0?input.width:input.canvas.clientWidth||160;
  const height=Number.isFinite(input.height)&&input.height>0?input.height:input.canvas.clientHeight||160;
  if(width>4096||height>4096)throw new RangeError('Actor slot is too large');
  // Team portraits use a full sculpt mesh, with finer contours in larger slots.
  // An unavailable GPU keeps the inexpensive static source-geometry fallback.
  // Material quality is always the main studio path, independently of slot size.
  const resolution=!resource.renderer?70:Math.min(width,height)>=160?MAIN_RESOLUTION:STAGE_RESOLUTION;
  return {...input,appearance,width,height,resolution,signature:signature(appearance),x:Number.isFinite(input.x)?input.x:0,y:Number.isFinite(input.y)?input.y:0};
}

/** One shared WebGL renderer; no timer or requestAnimationFrame is created.
 * Host calls setActors on its existing clock and supplies motion:false when
 * reduced/hidden/input-paused. instanceId, not roleId, keys scene ownership.
 */
export function createAvatarStage({canvas,onError=()=>{}}={}) {
  if(!canvas || typeof canvas.getContext!=='function')throw new TypeError('Stage requires an offscreen canvas');
  if(typeof onError!=='function')throw new TypeError('onError must be a function');
  const resource=acquire(canvas), actors=new Map();
  let disposed=false, paused=false, reportedError=null;
  const error=issue=>{if(reportedError!==issue.code){reportedError=issue.code;onError(issue);}};
  const build=actor=>{
    const context=actor.canvas.getContext('2d',{alpha:true});
    if(!context)throw new TypeError('Actor canvas must support ordinary 2D');
    const studio=new Studio(null,{main:true,renderer:resource.renderer,environment:resource.environmentTarget?.texture,noGL:!resource.renderer,transparent:true});
    studio.contact.visible=false;studio.key.castShadow=false;if(studio.ground)studio.ground.visible=false;
    // Use the original full finish, fur layers and clearance under accessories.
    // The source already scales coat layers for coarse-pointer devices.
    studio.build(actor.appearance,actor.resolution);
    return {actor,studio,context,phase:avatarPhase(actor.instanceId),fallbackKey:null,staticFrame:null};
  };
  const draw=(force=false)=>{
    if(disposed)return;
    const fallback=!resource.renderer||resource.lost;
    const seconds=nowSeconds()-resource.startedAt;
    for(const entry of actors.values()){
      const {actor,studio,context}=entry;
      // Supersample physical screen pixels as well as small logical slots so
      // fine strands and accessory edges survive the final browser downsample.
      // Apply the upper budget to both axes together so wide cells keep their aspect.
      const deviceRatio=Number.isFinite(globalThis.devicePixelRatio)?Math.max(1,Math.min(globalThis.devicePixelRatio,4)):1;
      const ratio=Math.min(Math.max(deviceRatio*PIXEL_SUPERSAMPLING,MIN_DRAW_PIXELS/Math.min(actor.width,actor.height)),MAX_DRAW_PIXELS/Math.max(actor.width,actor.height));
      const w=Math.max(1,Math.round(actor.width*ratio)), h=Math.max(1,Math.round(actor.height*ratio));
      const sizeChanged=actor.canvas.width!==w||actor.canvas.height!==h;
      if(sizeChanged){actor.canvas.width=w;actor.canvas.height=h;}
      const isStatic=paused||fallback;
      const pose=sampleAvatarPose(isStatic?{...actor,motion:false}:actor,seconds,entry.phase);
      const backend=fallback?'static-source-geometry':'webgl-source-geometry';
      // Static means no time variation; listening may still differ from idle.
      const staticFrame=pose.static?backend+'|'+w+'x'+h+'|'+JSON.stringify(pose):null;
      if(!force&&!sizeChanged&&staticFrame&&entry.staticFrame===staticFrame)continue;
      studio.applyPose(pose);studio.setSize(w,h);studio.place(1.12,true);
      if(fallback){
        const key=actor.signature+'|'+staticFrame;
        if(force||sizeChanged||entry.fallbackKey!==key){drawStaticGeometry(studio,context,w,h);entry.fallbackKey=key;}
      }else{
        studio.render();context.clearRect(0,0,w,h);context.drawImage(resource.renderer.domElement,0,0,w,h);entry.fallbackKey=null;
      }
      entry.staticFrame=staticFrame;
      if(actor.canvas.dataset){actor.canvas.dataset.avatarRendering=backend;actor.canvas.dataset.avatarShape=actor.appearance.shape;actor.canvas.dataset.avatarMaterial=actor.appearance.material;actor.canvas.dataset.avatarStyle=actor.appearance.style;actor.canvas.dataset.avatarInstance=actor.instanceId;
        actor.canvas.dataset.avatarDetail=fallback?'static':studio.main?'studio':'thumbnail';actor.canvas.dataset.avatarMeshResolution=String(actor.resolution);actor.canvas.dataset.avatarShells=fallback?'0':String(studio.coat?.geometry.instanceCount||studio.fur?.geometry.instanceCount||0);}
    }
    if(fallback)error(resource.error||stageError('WEBGL_CONTEXT_LOST','3D was interrupted; a static source-geometry preview is displayed.'));
  };
  const internal={draw,error};resource.stages.add(internal);
  function setActors(inputs) {
    if(disposed)throw new Error('Avatar stage is disposed');
    if(!Array.isArray(inputs)||inputs.length>MAX_ACTORS)throw new TypeError('Actors must be an array of at most 24 instances');
    const next=inputs.map(input=>snapshotActor(input,resource)), ids=new Set(),destinations=new Set();
    for(const actor of next){if(ids.has(actor.instanceId)||destinations.has(actor.canvas))throw new TypeError('Actor instances and destination canvases must be unique');ids.add(actor.instanceId);destinations.add(actor.canvas);}
    // Validate the complete snapshot before changing current scene ownership.
    for(const [id,entry] of actors){if(!ids.has(id)){entry.context.clearRect(0,0,entry.actor.canvas.width,entry.actor.canvas.height);entry.studio.dispose({renderer:false});actors.delete(id);}}
    for(const actor of next){
      let entry=actors.get(actor.instanceId);
      if(entry && (entry.actor.signature!==actor.signature||entry.actor.canvas!==actor.canvas||entry.actor.resolution!==actor.resolution)){
        entry.context.clearRect(0,0,entry.actor.canvas.width,entry.actor.canvas.height);entry.studio.dispose({renderer:false});actors.delete(actor.instanceId);entry=null;
      }
      if(!entry){entry=build(actor);actors.set(actor.instanceId,entry);}else entry.actor=actor;
    }
    paused=false;draw();
  }
  function resize(){draw(true);}
  function pause(){if(disposed)return;paused=true;draw(true);}
  function dispose(){
    if(disposed)return;disposed=true;
    for(const entry of actors.values()){entry.context.clearRect(0,0,entry.actor.canvas.width,entry.actor.canvas.height);entry.studio.dispose({renderer:false});}
    actors.clear();resource.stages.delete(internal);release(resource);
  }
  function diagnostics(){return {disposed,paused,stageActorScenes:actors.size,sharedStageWebGLRenderers:resource.renderer?1:0,sharedStageLeases:resource.leases,sharedActorScenes:[...resource.stages].reduce((sum,stage)=>sum+(stage.count?.()||0),0),fallback:!resource.renderer||resource.lost,internalAnimationLoops:0,...runtimeDiagnostics()};}
  internal.count=()=>actors.size;
  if(resource.error)error(resource.error);
  return {setActors,resize,pause,dispose,diagnostics};
}
