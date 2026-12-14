import * as THREE from "./moette/three.module.min.js?v=20261214";

const frame = {
  width: 3.73, height: 4.65, bottom: -.29,
  // Crop paths in the transparent photographic door plate, measured from the upper left.
  aperture: [[.219,.176],[.781,.176],[.781,.934],[.219,.934]],
  left: [[0,.083],[.224,.175],[.224,.857],[0,.955]],
  right: [[1,.083],[.776,.175],[.776,.857],[1,.955]],
  trim: [[0,0],[1,0],[1,.083],[.776,.175],[.776,.857],[1,.955],[1,1],[0,1],[0,.955],[.224,.857],[.224,.175],[0,.083]],
};
const plane = (w,h,material) => new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
const photoMaterial = (options) => new THREE.MeshBasicMaterial({toneMapped:false,...options});
const frameXY = (u,v) => [(u-.5)*frame.width,frame.bottom+(1-v)*frame.height];

function polygon(Path, points) {
  const path = new Path();
  points.forEach(([x,y],i)=>i===0?path.moveTo(x,y):path.lineTo(x,y));
  path.closePath();
  return path;
}

function frameMesh(points, material) {
  const geometry = new THREE.ShapeGeometry(polygon(THREE.Shape,points.map(([u,v])=>frameXY(u,v))));
  const {position,uv} = geometry.attributes;
  for (let i=0;i<position.count;i++) uv.setXY(i,position.getX(i)/frame.width+.5,(position.getY(i)-frame.bottom)/frame.height);
  return new THREE.Mesh(geometry,material);
}

function shadowMap(kind) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=256;
  const brush=canvas.getContext("2d");
  const d=canvas.width;
  const edge = (width,side) => {
    const axis = side<2 ? [side?d:0,0,side?d-width:width,0] : [0,side===2?0:d,0,side===2?width:d-width];
    const gradient=brush.createLinearGradient(...axis);
    gradient.addColorStop(0,"#79637155");
    gradient.addColorStop(1,"#79637100");
    brush.fillStyle=gradient;
    brush.fillRect(side===1?d-width:0,side===3?d-width:0,side<2?width:d,side<2?d:width);
  };
  if (kind==="jamb") [30,33,27].forEach(edge);
  else {
    const shade=brush.createRadialGradient(130,128,40,130,128,126);
    shade.addColorStop(0,"#694f651c");
    shade.addColorStop(1,"#694f6500");
    brush.fillStyle=shade;
    brush.fillRect(0,0,d,d);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

// Touch tablets (iPad) run out of graphics memory with the very large photos and drop the biggest ones (the door plate),
// so on touch screens every picture is shrunk once, before it goes to the graphics card.
const touchScreen = matchMedia("(pointer: coarse)").matches;
function fitTexture(texture,max) {
  const img=texture.image;
  if (!touchScreen || !img || Math.max(img.width,img.height)<=max) return texture;
  const scale=max/Math.max(img.width,img.height);
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(img.width*scale);
  canvas.height=Math.round(img.height*scale);
  canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
  texture.dispose();
  return new THREE.CanvasTexture(canvas);
}
function applyPhoto(loader,url,material,targetAspect,focus,onReady) {
  loader.load(url,(loaded)=>{
    let texture=fitTexture(loaded,2048);
    if (url.includes("collection-room")) {
      const source=texture.image;
      const toned=document.createElement("canvas");
      toned.width=source.width; toned.height=source.height;
      const ctx=toned.getContext("2d");
      ctx.filter="saturate(.80) contrast(.88) brightness(1.03)";
      ctx.drawImage(source,0,0);
      if (!("filter" in CanvasRenderingContext2D.prototype)) {
        const pixels=ctx.getImageData(0,0,toned.width,toned.height), d=pixels.data;
        for (let p=0;p<d.length;p+=4) {
          const l=.2126*d[p]+.7152*d[p+1]+.0722*d[p+2];
          for (let c=0;c<3;c++) d[p+c]=((l+.8*(d[p+c]-l))*.88+255*.06)*1.03;
        }
        ctx.putImageData(pixels,0,0);
      }
      texture.dispose();
      texture=new THREE.CanvasTexture(toned);
    }
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=touchScreen?1:4;
    if (targetAspect) {
      const sourceAspect=texture.image.width/texture.image.height;
      const width=Math.min(1,targetAspect/sourceAspect);
      const height=Math.min(1,sourceAspect/targetAspect);
      texture.repeat.set(width,height);
      texture.offset.set((1-width)*focus,(1-height)*.5);
    }
    material.map=texture;
    material.needsUpdate=true;
    onReady();
  });
}

export function createStage(surface,rooms,{space,ajar,threshold}) {
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:"low-power"});
  renderer.setClearColor("#faf3f8");
  renderer.setPixelRatio(Math.min(1.25,window.devicePixelRatio || 1));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.domElement.setAttribute("aria-hidden","true");
  surface.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(47,1,.045,80);
  const lookAt = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const loader = new THREE.TextureLoader();
  const targets=[];
  const hinges=[];
  const roomPlanes=[];
  const roomDepth=1.35;
  const [left,top]=frameXY(...frame.aperture[0]);
  const [right,bottom]=frameXY(...frame.aperture[2]);
  let active=true;
  let ready=false;
  let pose;
  let viewportW=0,viewportH=0;
  let platesReady=0;

  const end=(rooms.length-1)*space;
  const wallWidth=end+24;
  const wallHeight=6.6;
  const wallPart=polygon(THREE.Shape,[[-12,0],[end+12,0],[end+12,wallHeight],[-12,wallHeight]]);
  rooms.forEach((_,i)=>{
    wallPart.holes.push(polygon(THREE.Path,frame.aperture.map(([u,v])=>{
      const [x,y]=frameXY(u,v);
      return [x+i*space,y];
    })));
  });
  const geometry=new THREE.ShapeGeometry(wallPart);
  const {position,uv}=geometry.attributes;
  for (let i=0;i<position.count;i++) uv.setXY(i,(position.getX(i)+12)/9.5,.098+position.getY(i)/wallHeight*.902);
  const wallPhoto=photoMaterial({color:"#ffffff"});
  const wall=new THREE.Mesh(geometry,wallPhoto);
  wall.position.z=-.04;
  scene.add(wall);

  const floorPhoto=photoMaterial({color:"#ffffff"});
  const floor=plane(wallWidth,18,floorPhoto);
  floor.position.set(end/2,-.005,8.96);
  floor.rotation.x=-Math.PI/2;
  scene.add(floor);

  function repaint() {
    if (pose && ready) update(pose);
  }
  function primaryReady() {
    if (++platesReady!==2) return;
    ready=true;
    surface.classList.add("webgl");
    repaint();
  }

  loader.load("moette/v3-wall.jpg?v=20261214",(loaded)=>{
    const texture=fitTexture(loaded,2560);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.wrapS=THREE.MirroredRepeatWrapping;
    texture.anisotropy=touchScreen?1:4;
    wallPhoto.map=texture;
    wallPhoto.needsUpdate=true;
    const floorMap=texture.clone();
    floorMap.repeat.set(wallWidth/9.5,.065);
    floorMap.needsUpdate=true;
    floorPhoto.map=floorMap;
    floorPhoto.needsUpdate=true;
    primaryReady();
  });
  const door=photoMaterial({transparent:true,alphaTest:.035,side:THREE.DoubleSide});
  applyPhoto(loader,"moette/v3-door.png?v=20261214",door,null,.5,primaryReady);
  const apertureShade=photoMaterial({map:shadowMap("jamb"),transparent:true,depthWrite:false});
  const footShade=photoMaterial({map:shadowMap("floor"),transparent:true,depthWrite:false});

  // Gallery emphasis: the selected door's own wall column is never shadowed — so its lettering
  // and the room inside always stay fully readable — while every other door settles into a
  // plain, uncoloured dusk. A soft warm pool gathers on the floor at the selected door's foot,
  // like light from a fixture mounted above spilling down, without brightening the wall itself
  // (so nothing blows out). No beam silhouette, no apex, no hue on the shadow.
  const N=rooms.length;
  const lightUniforms={
    uW:{value:new Array(N).fill(0)}, uSpace:{value:space},
    uDusk:{value:0}, uColor:{value:new THREE.Color("#342e31")},
    uPool:{value:.08}, uWarm:{value:new THREE.Color("#fff3e6")},
    uApex:{value:14.0}, uTanIn:{value:.214}, uTanOut:{value:.33}, // apex far above the wall: a gentle, almost upright beam with no sharp tip; same width at the floor as before
  };
  const lightVertex="varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }";
  const lightHead=`#define N ${N}
    uniform float uW[N]; uniform float uSpace,uDusk; uniform vec3 uColor; varying vec3 vP;`;
  const lightTail="gl_FragColor=vec4(uColor,uDusk*(1.-clamp(L,0.,1.))); \n#include <colorspace_fragment>\n}";
  // A single, continuously widening cone from a point above — no cap, no kink, so it never
  // reads as a roofline. Narrow at the ceiling, it opens up steadily as it comes down to meet
  // the floor pool at roughly the same width. The area right above the door may fall in its
  // soft edge — that's fine — the door and its lettering stay inside the lit cone itself.
  const wallLight=new THREE.ShaderMaterial({uniforms:lightUniforms,transparent:true,depthWrite:false,vertexShader:lightVertex,
    fragmentShader:`${lightHead}
    uniform float uApex,uTanIn,uTanOut;
    void main(){ float L=0.;
      float dy=max(.001,uApex-vP.y);
      float inner=uTanIn*dy;
      float outer=uTanOut*dy;
      for(int i=0;i<N;i++){
        float dx=vP.x-float(i)*uSpace;
        float zone=1.-smoothstep(inner,outer,abs(dx));
        L=max(L,uW[i]*zone);
      }
      ${lightTail}`});
  const floorDark=new THREE.ShaderMaterial({uniforms:lightUniforms,transparent:true,depthWrite:false,vertexShader:lightVertex,
    fragmentShader:`${lightHead}
    void main(){ float L=0.;
      for(int i=0;i<N;i++){
        float dx=vP.x-float(i)*uSpace;
        float zone=1.-smoothstep(uSpace*.42,uSpace*.68,abs(dx));
        L=max(L,uW[i]*zone);
      }
      gl_FragColor=vec4(uColor,uDusk*.8*(1.-clamp(L,0.,1.)));
      #include <colorspace_fragment>
    }`});
  const floorPool=new THREE.ShaderMaterial({uniforms:lightUniforms,transparent:false,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:lightVertex,
    fragmentShader:`${lightHead}
    uniform float uPool; uniform vec3 uWarm;
    void main(){ float L=0.;
      for(int i=0;i<N;i++){
        float d=length(vec2((vP.x-float(i)*uSpace)/3.3,(vP.z-.35)/2.1));
        L=max(L,uW[i]*(1.-smoothstep(.2,1.0,d)));
      }
      gl_FragColor=vec4(uWarm*uPool*clamp(L,0.,1.),1.);
      #include <colorspace_fragment>
    }`});
  const floorLight=floorDark;
  const wallShade=plane(wallWidth,6.6,wallLight);
  wallShade.position.set(end/2,3.3,.03);
  scene.add(wallShade);
  const floorShade=plane(wallWidth,18,floorLight);
  floorShade.position.set(end/2,.02,8.96);
  floorShade.rotation.x=-Math.PI/2;
  scene.add(floorShade);
  const floorPoolMesh=plane(wallWidth,18,floorPool);
  floorPoolMesh.position.set(end/2,.025,8.96);
  floorPoolMesh.rotation.x=-Math.PI/2;
  scene.add(floorPoolMesh);

  rooms.forEach((room,i)=>{
    const x=i*space;
    const backing=photoMaterial({color:"#ffffff",clippingPlanes:[
      new THREE.Plane(new THREE.Vector3(1,0,0),-x+space/2),
      new THREE.Plane(new THREE.Vector3(-1,0,0),x+space/2),
    ]});
    const roomPlane=plane(space-.12,5.18,backing);
    roomPlane.position.set(x,2.30,-roomDepth);
    scene.add(roomPlane);
    roomPlanes.push({mesh:roomPlane,focus:room.crop});
    applyPhoto(loader,room.photo,backing,null,room.crop,repaint);
    const openingShadow=plane(2.25,4.04,apertureShade);
    openingShadow.position.set(x,2.03,-.085);
    scene.add(openingShadow);
    const contact=plane(frame.width*1.1,1.05,footShade);
    contact.position.set(x,.013,.27);
    contact.rotation.x=-Math.PI/2;
    scene.add(contact);

    const trim=frameMesh(frame.trim,door);
    trim.position.set(x,0,-.022);
    scene.add(trim);
    hinges.push([["left",.224,-1],["right",.776,1]].map(([name,u,side])=>{
      const [pivotX]=frameXY(u,.5);
      const hinge=new THREE.Group();
      const leaf=frameMesh(frame[name],door);
      leaf.position.x=-pivotX;
      hinge.add(leaf);
      hinge.position.set(x+pivotX,0,-.017);
      scene.add(hinge);
      return {hinge,side};
    }));
    const hit=plane(frame.width,frame.height,photoMaterial({transparent:true,opacity:0,depthWrite:false}));
    hit.position.set(x,frame.height/2,.13);
    hit.userData.index=i;
    targets.push(hit);
    scene.add(hit);
  });

  renderer.domElement.addEventListener("webglcontextlost",(event)=>{
    event.preventDefault();
    active=false;
    surface.classList.add("lost");
  });
  renderer.domElement.addEventListener("webglcontextrestored",()=>{
    active=true;
    surface.classList.remove("lost");
    repaint();
  });

  function update(next) {
    pose=next;
    if (!active||!ready) return false;
    if (surface.clientWidth!==viewportW||surface.clientHeight!==viewportH) {
      viewportW=surface.clientWidth;
      viewportH=surface.clientHeight;
      if (!viewportW||!viewportH) return false;
      camera.aspect=viewportW/viewportH;
      camera.fov=camera.aspect<.85?55:47;
      camera.updateProjectionMatrix();
      renderer.setSize(viewportW,viewportH,false);
      renderer.localClippingEnabled=true;
    }
    camera.position.set(next.x+(next.driftX||0),2.30+(next.eyeY||0),next.z);
    lookAt.set(next.lookX+(next.driftLook||0),2.30+(next.lookY||0),-roomDepth);
    camera.lookAt(lookAt);
    hinges.forEach((doorLeaves,i)=>doorLeaves.forEach(({hinge,side})=>{
      hinge.rotation.y = i===next.openIndex?-side*(next.angle-ajar):0;
    }));
    // Cover every visible ray through the doorway, including the sill.
    const halfFov=Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
    const depth=next.z+roomDepth;
    const projection=depth/Math.max(.1,next.z+.04);
    const viewHeight=2*depth*halfFov;
    const finalHeight=2*(threshold+roomDepth)*halfFov;
    roomPlanes.forEach(({mesh,focus},i)=>{
      const texture=mesh.material.map;
      if (!texture) return;
      const selected=i===next.openIndex;
      mesh.visible=next.z>=1 || next.openIndex<0 || selected;
      const aspect=texture.image.width/texture.image.height;
      const exterior=i===1 ? THREE.MathUtils.smoothstep(next.z,threshold,threshold+4) : 0;
      const framingCenter=THREE.MathUtils.lerp(2.30,(top+bottom)/2,exterior);
      mesh.position.y=2.30+(framingCenter-2.30)*projection;
      const centeredHeight=2*Math.max(top-framingCenter,framingCenter-bottom)*projection;
      const apertureHeight=Math.min(centeredHeight,viewHeight*(selected?1.01:2));
      const apertureWidth=(right-left)*projection;
      const visibleWidth=Math.min(apertureWidth,viewHeight*camera.aspect);
      const height=Math.max(apertureHeight,visibleWidth/aspect,finalHeight,
        finalHeight*camera.aspect/aspect)*1.055;
      const width=height*aspect;
      mesh.scale.set(width/(space-.12),height/5.18,1);
      const cropOffset=(width-visibleWidth)*(.5-focus);
      mesh.position.x=i*space+cropOffset;
      const halfWidth=selected && next.z<1 ? Math.max(space/2,viewHeight*camera.aspect) : space/2;
      mesh.material.clippingPlanes[0].constant=-i*space+halfWidth;
      mesh.material.clippingPlanes[1].constant=i*space+halfWidth;
    });
    // the picture light follows the camera smoothly and lifts away while walking through a door
    const at=next.x/space;
    const walking=next.openIndex>=0 ? Math.min(1,Math.max(0,(next.z-1.6)/4)) : 1;
    lightUniforms.uDusk.value=.34*walking;
    for (let i=0;i<N;i++) {
      let w=Math.min(1,Math.max(0,1-Math.abs(at-i)*1.25));
      lightUniforms.uW.value[i]=w*w*(3-2*w);
    }
    renderer.render(scene,camera);
    return true;
  }

  function pick(clientX,clientY) {
    const rect=surface.getBoundingClientRect();
    pointer.set((clientX-rect.left)*2/rect.width-1,1-(clientY-rect.top)*2/rect.height);
    ray.setFromCamera(pointer,camera);
    return ray.intersectObjects(targets,false)[0]?.object.userData.index??-1;
  }
  return {update,pick};
}
