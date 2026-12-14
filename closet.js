const $ = (id) => document.getElementById(id);
const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const button = (text, action, className) => {
  const element = make("button", text, className);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
};
const image = (file, alt = "", className) => {
  const element = make("img", "", className);
  element.src = "moette/" + file;
  element.alt = alt;
  element.decoding = "async";
  return element;
};

const rooms = [
  { name:"The Letter", ko:"편지", photo:"moette/angelcore-letter.jpg?v=20261214", crop:.50,
    hint:"안녕하세요 공주님!\n모에트에서 편지가 도착했어요! 한번 열어 볼까요?",
    spots:[[.50,.555,"+","편지 확인","letter"],[.90,.68,"+","내부 둘러보기","hall"]] },
  { name:"The Collection", ko:"콜렉션", photo:"moette/collection-room-rectangular.webp?v=20261214d", crop:.50,
    hint:"아카이브 양쪽에 시그니처 룩과 시즌 룩이 걸려 있어요. 마음에 드는 룩을 골라 보세요.",
    spots:[[.205,.44,"+","시그니처 룩","signature"],[.795,.44,"+","시즌 룩","season"]] },
  { name:"The Atelier", ko:"아틀리에", photo:"moette/atelier-room-2.jpg?v=20261214", crop:.50,
    hint:"아틀리에 카운터에서 나만의 컵케이크에 룩을 입혀 보세요.",
    spots:[[.46,.6,"+","컵케이크 꾸미기","atelier"]] },
  { name:"Photo Diary", ko:"포토 다이어리", photo:"moette/v3-diary.jpg?v=20261214", crop:.56,
    hint:"모에트의 모델 컷과 손님들이 남긴 사진을 펼쳐 보세요.",
    spots:[[.56,.43,"◎","사진첩 열기","gallery"]] },
  { name:"The Invitation", ko:"초대장", photo:"moette/v3-invitation.jpg?v=20261214", crop:.50,
    hint:"라운지에 놓인 모에트의 초대장을 열어 보세요.",
    spots:[[.50,.53,"✉","초대장 열기","invitation"]] },
];
const looks = [
  ["첫 데이트 원피스","First Date Dress"],
  ["코코아 카디건","Cocoa Cardigan"],
  ["그린 플리츠 스커트","Green Pleated Skirt"],
  ["트위드 재킷","Tweed Jacket"],
  ["이세계 독버섯 · 민트","Wonderland Mushroom · Mint"],
  ["이세계 독버섯 · 도트","Wonderland Mushroom · Dot"],
  ["이세계 독버섯 · 로그","Wonderland Mushroom · Log"],
];

const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const mix = (a,b,t) => a + (b-a)*t;
const smooth = (t) => t*t*(3-2*t);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const delay = (ms) => new Promise((resolve)=>setTimeout(resolve,ms));
const experience = $("experience");
const hall = $("hall");
// The room description card is an envelope: closed on arrival, it opens a moment after you step in, and a tap closes / opens it again.
const roomCard = document.querySelector(".room-title");
let cardTimer = 0;
// p: 0 = closed envelope, 1 = open with the letter out. The flap folds up first (p 0→.45), then the letter slides up (p .4→1).
const cardMotion = { p:0, target:0, raf:0, last:0, from:0, t0:0, dur:1, hv:0, hvTarget:0 };
const smoothStep = (x)=>{ x=Math.min(1,Math.max(0,x)); return x*x*(3-2*x); };
function renderCard(p,hv=0) {
  if (!roomCard) return;
  const h = roomCard.offsetHeight || 270;
  const st = roomCard.style;
  // the flap swings on its hinge first (180° → 0°, in front of the letter while it is still more than 90° over), then the letter slides up out of the pocket
  const angle = -180*(1-smoothStep(p/.5)) - 26*hv;   // hovering leans the flap back toward closing
  const rise = smoothStep((p-.38)/.62);
  const slide = ((1-rise)*h*.307 + hv*h*.2).toFixed(1)+"px";   // ...and lets the letter sink a little
  roomCard.dataset.fz = angle<-90 ? "front" : "back";
  // fully closed / fully open: show the finished pictures; only while it moves are the separate pieces used
  roomCard.dataset.st = (p<.001 && hv<.01) ? "closed" : (p>.999 && hv<.01) ? "open" : "move";
  // two finished pictures only: the closed one melts into the open one while the open one settles up from the pocket
  const mixed = smoothStep((p-.28)/.44) * (1-.5*hv);
  st.setProperty("--oo", mixed.toFixed(3));
  st.setProperty("--oc", (1-mixed).toFixed(3));
  st.setProperty("--os", (.8+.2*smoothStep(p)-.06*hv).toFixed(3));
  st.setProperty("--ang", angle.toFixed(1)+"deg");
  st.setProperty("--py", slide);
  st.setProperty("--dy", slide);
  // the front pocket is nearly solid while the letter is tucked in, and goes see-through once it is out
  st.setProperty("--fo2", (.95-.53*smoothStep((p-.5)/.5)).toFixed(3));
  st.setProperty("--t", (smoothStep((p-.62)/.3)*(1-.35*hv)).toFixed(3));
}
function stepCard(now) {
  const m = cardMotion;
  const dt = m.last ? Math.min(.05,(now-m.last)/1000) : 1/60;
  m.last = now;
  if (!m.t0) m.t0 = now;
  // one long ease-in-out (slow start, slow landing) so nothing jumps
  const q = Math.min(1,(now-m.t0)/m.dur);
  m.p = m.from + (m.target-m.from)*(.5-.5*Math.cos(Math.PI*q));
  m.hv += (m.hvTarget-m.hv)*(1-Math.exp(-dt*8));
  if (Math.abs(m.hvTarget-m.hv)<.003) m.hv = m.hvTarget;
  renderCard(m.p,m.hv);
  if (q>=1) m.ready = m.target===1;   // hover only plays once the automatic opening has fully finished
  m.raf = (q>=1 && m.hv===m.hvTarget) ? 0 : requestAnimationFrame(stepCard);
}
function leanCard(value) {
  const m = cardMotion;
  m.hvTarget = value;
  if (!m.raf) { m.last = 0; m.from = m.p; m.target = m.p; m.t0 = 0; m.dur = 1; m.raf = requestAnimationFrame(stepCard); }
}
function moveCard(target,{instant=false}={}) {
  const m = cardMotion;
  m.target = target;
  m.hvTarget = 0;
  m.ready = false;
  if (instant || reduced.matches) {
    cancelAnimationFrame(m.raf);
    m.raf = 0; m.p = target; m.hv = 0;
    renderCard(target,0);
    return;
  }
  m.from = m.p; m.t0 = 0;
  m.dur = Math.max(200,Math.abs(target-m.p)*(target>m.p ? 620 : 520));
  if (!m.raf) { m.last = 0; m.raf = requestAnimationFrame(stepCard); }
}
function setCard(state) {
  if (!roomCard) return;
  roomCard.dataset.open = state;
  roomCard.setAttribute("aria-expanded", String(state==="true"));
  moveCard(state==="true"?1:0,{instant:state==="init"});
}
if (roomCard) {
  roomCard.setAttribute("role","button");
  roomCard.tabIndex = 0;
  const layer = (cls,parent=roomCard)=>{
    const node = make("span","",cls);
    node.setAttribute("aria-hidden","true");
    parent.append(node);
    return node;
  };
  layer("ev ev-back");
  layer("ev ev-flap");
  layer("ev ev-paper");
  layer("ev ev-front");
  layer("ev ev-bow");
  layer("ev still ev-sc");
  layer("ev still ev-so");
  layer("ev still ev-sf");
  // hovering an open card makes the letter dip back toward the pocket, as if it were about to fold; a click folds it all the way
  const hoverIn = (event)=>{ if (event.pointerType==="mouse" && roomCard.dataset.open==="true" && cardMotion.ready && cardMotion.hvTarget!==1) leanCard(1); };
  roomCard.addEventListener("pointerenter",hoverIn);
  roomCard.addEventListener("pointermove",hoverIn);
  roomCard.addEventListener("pointerleave",()=>{ if (cardMotion.hvTarget!==0) leanCard(0); });
  setCard("init");
  const flip = ()=>{
    clearTimeout(cardTimer);
    const wasOpen = roomCard.dataset.open==="true";
    setCard(wasOpen?"false":"true");
    playSound(wasOpen?"close":"open");
  };
  roomCard.addEventListener("click",flip);
  roomCard.addEventListener("keydown",(event)=>{
    if (event.key==="Enter" || event.key===" ") { event.preventDefault(); flip(); }
  });
}
const entrance = "moette/angelcore-letter.jpg?v=20261214";
const maxDoor = rooms.length - 1;
const space = 5.34;
const rest = 8.24;
const ajar = 2.34;
const openAngle = ajar + .18;
const threshold = .18;
const camera = { x:0,z:rest,lookX:0,openIndex:-1,angle:ajar };
const readyPhotos = new Map();
let stage = null;
let stageLoad;
let view = "intro";
let index = 0;
let inside = -1;
let busy = false;
let fadeTimer = 0;
let pointerMove = null;
let wheelTimer = 0;
let sound = true;
// Hall camera: the camera never jumps to a door, it glides toward `target` with damping,
// leans into the direction of travel and keeps breathing while idle.
const glide = { target:0, frame:0, last:0, dx:0, dy:0, tx:0, ty:0, breath:0, dragging:false, samples:[] };
let audio;

// ---- sound kit: everything is synthesized (no audio files) — music-box bells, satin whooshes, a shutter.
let bus=null, ambientTimer=0, ambientStep=0;
function ctx() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  if (!audio) {
    audio = new Audio();
    const master=audio.createGain(); master.gain.value=.9;
    // tiny room: a filtered feedback delay gives the bells a soft tail
    const delay=audio.createDelay(); delay.delayTime.value=.19;
    const fb=audio.createGain(); fb.gain.value=.28;
    const tone=audio.createBiquadFilter(); tone.type="lowpass"; tone.frequency.value=3200;
    const wet=audio.createGain(); wet.gain.value=.32;
    delay.connect(tone).connect(fb).connect(delay);
    tone.connect(wet).connect(master);
    master.connect(audio.destination);
    bus={ dry:master, wet:delay };
  }
  if (audio.state === "suspended") audio.resume().catch(()=>{});
  return audio;
}
function bell(freq,t,vol=.05,len=1.1) {
  // music-box tine: sine fundamental + quiet inharmonic partials
  [[1,1],[2.76,.28],[5.4,.09]].forEach(([mult,amp])=>{
    const o=audio.createOscillator(), g=audio.createGain();
    o.type="sine"; o.frequency.value=freq*mult;
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(vol*amp,t+.008);
    g.gain.exponentialRampToValueAtTime(.0001,t+len/(mult>1?mult*.6:1));
    o.connect(g); g.connect(bus.dry); g.connect(bus.wet);
    o.start(t); o.stop(t+len+.05);
  });
}
function noise(t,len,{from=600,to=2400,q=.8,vol=.05,type="bandpass"}={}) {
  const n=audio.createBuffer(1,Math.ceil(audio.sampleRate*len),audio.sampleRate);
  const d=n.getChannelData(0); for (let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
  const s=audio.createBufferSource(); s.buffer=n;
  const f=audio.createBiquadFilter(); f.type=type; f.Q.value=q;
  f.frequency.setValueAtTime(from,t); f.frequency.exponentialRampToValueAtTime(to,t+len);
  const g=audio.createGain();
  g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(vol,t+len*.35);
  g.gain.exponentialRampToValueAtTime(.0001,t+len);
  s.connect(f).connect(g); g.connect(bus.dry); g.connect(bus.wet);
  s.start(t); s.stop(t+len);
}
function thud(t,freq=110,vol=.07) {
  const o=audio.createOscillator(), g=audio.createGain();
  o.type="sine"; o.frequency.setValueAtTime(freq,t); o.frequency.exponentialRampToValueAtTime(freq*.55,t+.22);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+.01); g.gain.exponentialRampToValueAtTime(.0001,t+.28);
  o.connect(g).connect(bus.dry); o.start(t); o.stop(t+.3);
}
const NOTE = { C5:523.25,D5:587.33,E5:659.25,G5:783.99,A5:880,C6:1046.5,D6:1174.66,E6:1318.5,G6:1567.98 };
function playSound(kind="tap") {
  if (!sound || !ctx()) return;
  const t=audio.currentTime+.01;
  try {
    switch (kind) {
      case "enter": // big doors: satin whoosh, a soft latch, then a rising music-box arpeggio
        noise(t,1.1,{from:300,to:1800,vol:.06});
        thud(t+.05,92,.06);
        ["C5","E5","G5","C6","E6"].forEach((n,i)=>bell(NOTE[n],t+.18+i*.09,.045,1.4));
        break;
      case "door": // walking through one wardrobe door
        noise(t,.9,{from:500,to:2600,vol:.05});
        ["G5","C6","E6"].forEach((n,i)=>bell(NOTE[n],t+.1+i*.08,.04,1.2));
        break;
      case "back": // stepping back out
        noise(t,.7,{from:2200,to:420,vol:.045});
        ["E6","C6","G5"].forEach((n,i)=>bell(NOTE[n],t+.05+i*.08,.032,.9));
        break;
      case "slide": // gliding along the hall
        noise(t,.55,{from:700,to:1700,q:1.2,vol:.03});
        bell(NOTE.A5,t+.12,.02,.7);
        break;
      case "open": // a panel unfolds
        bell(NOTE.E6,t,.035,1); bell(NOTE.G6,t+.07,.03,1.2);
        noise(t,.35,{from:3000,to:7000,q:.6,vol:.012,type:"highpass"});
        break;
      case "close":
        bell(NOTE.G5,t,.025,.6); bell(NOTE.D5,t+.06,.02,.7);
        break;
      case "shutter": // purikura flip
        noise(t,.06,{from:4000,to:2500,q:.7,vol:.06});
        noise(t+.09,.08,{from:2500,to:1500,q:.7,vol:.05});
        bell(NOTE.C6,t+.16,.02,.6);
        break;
      case "sparkle":
        ["E6","G6"].forEach((n,i)=>bell(NOTE[n]*(1+Math.random()*.01),t+i*.05,.014,.6));
        break;
      default: // tap: a tiny pearl tick
        bell(NOTE.C6*(Math.random()>.5?1:1.122),t,.022,.4);
    }
  } catch {}
}
// quiet music-box loop while sound is on
const LULLABY=["E5","G5","C6","G5","A5","G5","E5",null,"D5","E5","G5","E5","D5",null,"C5",null];
function ambient(on) {
  clearInterval(ambientTimer);
  if (!on || reduced.matches) return;
  ambientTimer=setInterval(()=>{
    if (!sound || document.hidden || !ctx()) return;
    const n=LULLABY[ambientStep++%LULLABY.length];
    if (n) bell(NOTE[n],audio.currentTime+.02,.012,1.6);
  },460);
}

function preload(url) {
  if (!readyPhotos.has(url)) {
    const asset = new Image();
    asset.src = url;
    readyPhotos.set(url,asset.decode().catch(()=>{}));
  }
  return readyPhotos.get(url);
}

function loadStage() {
  if (!stageLoad) {
    stageLoad = import("./stage.js?v=collection-space3").then(({createStage})=>{
      stage = createStage($("stage"),rooms,{space,ajar,threshold});
      draw();
    }).catch(()=>{
      $("stage").classList.remove("webgl");
    });
  }
  return stageLoad;
}

function setView(next) {
  view = next;
  document.body.dataset.view = next;
  $("welcome").hidden = next !== "intro";
  $("hall").hidden = next !== "hall";
  $("room").hidden = next !== "room";
  clearTimeout(cardTimer);
  setCard("init");
  if (next==="room") cardTimer = setTimeout(()=>{ if (view==="room") setCard("true"); }, reduced.matches?0:300);
}

function setBusy(value) {
  busy = value;
  for (const id of ["welcome","hall","room"]) $(id).inert = value;
  for (const control of hall.querySelectorAll("button")) control.disabled = value;
  $("back").disabled = value;
  if (value) haltHall();
  else {
    setActive(index);
    if (view==="hall") {
      glide.target = camera.x;
      runHall();
    }
  }
}

// Letter-by-letter rise, like a title being pulled up from under a hem.
function splitText(element,text) {
  if (element.dataset.text===text) return;
  element.dataset.text = text;
  element.setAttribute("aria-label",text);
  const line = make("span","","split");
  line.setAttribute("aria-hidden","true");
  [...text].forEach((letter,i)=>{
    const glyph = make("span",letter===" "?" ":letter,"ch");
    glyph.style.setProperty("--i",i);
    line.append(glyph);
  });
  element.replaceChildren(line);
}

function setActive(next) {
  index = clamp(next,0,maxDoor);
  [...$("fallback-wall").children].forEach((door,i)=>door.classList.toggle("is-active",i===index));
  splitText($("hall-ko"),rooms[index].ko);
  splitText($("hall-title"),rooms[index].name);
  $("hall-previous").disabled = busy || index===0;
  $("hall-next").disabled = busy || index===maxDoor;
  $("door-enter").setAttribute("aria-label",rooms[index].name+" 문 열고 들어가기");
  for (const container of [$("door-index"),$("directory-list")]) {
    [...container.children].forEach((control,i)=>control.setAttribute("aria-current",String(i===index)));
  }
}

function drawFallback() {
  const wall = $("fallback-wall");
  const shown = wall.children[0];
  if (!shown) return;
  const unit = shown.offsetWidth + parseFloat(getComputedStyle(wall).columnGap);
  const fill = Math.max(experience.clientWidth/(shown.offsetWidth*.562),
                        experience.clientHeight/(shown.offsetHeight*.75))*1.12;
  const scale = clamp(rest/Math.max(.1,camera.z),.70,fill);
  const px = -shown.offsetWidth/2 - camera.x/space*unit;
  wall.style.transformOrigin = (-px) + "px 100%";
  wall.style.transform = "translate3d("+px+"px,0,0) scale("+scale+")";
  [...wall.children].forEach((door,i)=>{
    const swing=i===camera.openIndex?camera.angle-ajar:0;
    door.style.setProperty("--door-swing",swing+"rad");
  });
}

function draw() {
  if (!experience.classList.contains("fallback-entry") && stage?.update(camera)) return;
  drawFallback();
}

function tween(ms, tick) {
  if (reduced.matches) {
    tick(1);
    return Promise.resolve();
  }
  return new Promise((resolve)=>{
    let start;
    function step(timestamp) {
      start ??= timestamp;
      const t = Math.min(1,(timestamp-start)/ms);
      tick(t);
      if (t===1) resolve();
      else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
}

function runHall() {
  if (glide.frame || busy || view!=="hall") return;
  glide.last = 0;
  glide.frame = requestAnimationFrame(hallStep);
}

function haltHall() {
  cancelAnimationFrame(glide.frame);
  glide.frame = 0;
  glide.dragging = false;
  glide.breath = 0;
  hall.classList.remove("moving");
  clearTimeout(wheelTimer);
}

function hallStep(now) {
  glide.frame = 0;
  if (busy || view!=="hall") return;
  const dt = glide.last ? Math.min(.05,(now-glide.last)/1000) : 1/60;
  glide.last = now;
  const still = reduced.matches;
  const from = camera.x;
  // Exponential damping: frame-rate independent, never overshoots, feels like silk settling.
  if (still) camera.x = glide.target;
  else camera.x += (glide.target-camera.x)*(1-Math.exp(-dt*(glide.dragging?11:4.6)));
  const velocity = (camera.x-from)/dt;
  const ease = (rate)=>1-Math.exp(-dt*rate);
  glide.dx += (glide.tx-glide.dx)*ease(2.6);
  glide.dy += (glide.ty-glide.dy)*ease(2.6);
  glide.breath += ((still?0:1)-glide.breath)*ease(.9);
  const t = now/1000, b = glide.breath;
  // Lean the gaze into the travel and drift back from the wall a little while moving.
  camera.lookX = camera.x+clamp(velocity*.075,-1.1,1.1);
  camera.z = rest+Math.min(.5,Math.abs(velocity)*.05)+b*Math.sin(t*.37)*.05;
  camera.driftX = glide.dx*.23+b*Math.sin(t*.41)*.04;
  camera.driftLook = glide.dx*.72+b*Math.sin(t*.29+1.3)*.07;
  camera.eyeY = -glide.dy*.06+b*Math.sin(t*.53)*.024;
  camera.lookY = -glide.dy*.27+b*Math.sin(t*.47+.6)*.035;
  hall.classList.toggle("moving",Math.abs(velocity)>1.4);
  draw();
  const settled = Math.abs(glide.target-camera.x)<.001 && Math.abs(glide.tx-glide.dx)<.001 && Math.abs(glide.ty-glide.dy)<.001;
  if (!(still && settled)) glide.frame = requestAnimationFrame(hallStep);
}

function slideTo(next,{announce=true}={}) {
  if (busy || view!=="hall") return;
  if (clamp(next,0,maxDoor)!==index) playSound("slide");
  setActive(next);
  clearTimeout(wheelTimer);
  glide.target = index*space;
  if (announce) $("announcement").textContent = rooms[index].name+" · "+rooms[index].ko;
  runHall();
}

async function startHall(next=0) {
  if (busy) return;
  setBusy(true);

  playSound("enter");
  setActive(next);
  const finish=index*space;
  Object.assign(camera,{x:finish,lookX:finish,z:rest+2.35,openIndex:-1,angle:ajar});
  draw();
  experience.classList.add("traveling");
  $("image-world").style.setProperty("--photo-scale","1.32");
  // Start the shot immediately even if the optional WebGL module is still loading.
  loadStage();
  if (!reduced.matches) await delay(190);
  setView("hall");
  await tween(760,(t)=>{
    camera.z=mix(rest+2.35,rest,smooth(t));
    draw();
  });
  setBusy(false);
  experience.classList.remove("traveling");
  $("hall-title").focus({preventScroll:true});
}

function placeHotspots() {
  if (inside < 0) return;
  const room=rooms[inside];
  const photo=$("scene-photo");
  const w=experience.clientWidth,h=experience.clientHeight;
  const aspect=photo.naturalWidth && photo.naturalHeight ? photo.naturalWidth/photo.naturalHeight : 16/9;
  const pw=Math.max(w,h*aspect)*1.055, ph=pw/aspect;
  const overflowX=Math.max(w,h*aspect)-w;
  const left=(w-pw)/2 + overflowX*(.5-room.crop);
  [...$("room-hotspots").children].forEach((spot,i)=>{
    const [fx,fy,,,action]=room.spots[i];
    const min=w<650?64:104;
    const isLetter=action==="letter";
    const px=isLetter?left+fx*pw:clamp(left+fx*pw,min,w-min);
    const photoY=(h-ph)/2+fy*ph;
    const py=isLetter?photoY:clamp(photoY,142,h-(w<700?256:183));
    spot.style.left=px+"px";
    spot.style.top=py+"px";
    // the envelope in the wide photo is about 3.1% x 3.5% of the picture: size the light to the letter itself
    if (isLetter) { spot.style.setProperty("--gw",(pw*.034).toFixed(1)+"px"); spot.style.setProperty("--gh",(pw*.024).toFixed(1)+"px"); }
  });
}

function neutralLook() {
  Object.assign(camera,{lookY:0,eyeY:0,driftX:0,driftLook:0});
  Object.assign(glide,{dx:0,dy:0,tx:0,ty:0});
  const layer=experience.style;
  for (const prop of ["--photo-x","--photo-y"]) layer.setProperty(prop,"0px");
}

function prepareRoom(next) {
  const room=rooms[next];
  inside=next;
  letterZoomed=false;
  clearLetterUi();
  $("room-hotspots").style.visibility="";
  $("room-hotspots").style.opacity="";
  $("image-plane").style.transition="";
  $("scene-photo").src=room.photo;
  $("image-world").style.setProperty("--room-photo-filter",next===1 ? "saturate(.80) contrast(.88) brightness(1.03)" : "none");
  neutralLook();
  $("image-world").style.setProperty("--crop-x",room.crop*100+"%");
  $("image-world").style.setProperty("--photo-origin","50% 49%");
  $("room-ko").textContent=room.ko;
  splitText($("room-title"),room.name);
  $("room-hint").textContent=room.hint;
  $("room-hotspots").replaceChildren();
  for (const [x,y,symbol,label,action] of room.spots) {
    const spot=button(null,()=>useSpot(action,x,y),"spot");
    spot.style.setProperty("--i",$("room-hotspots").children.length);
    const mark=make("i",symbol);
    mark.setAttribute("aria-hidden","true");
    if (action==="letter") {
      // the letter keeps its sparkle: a soft glow and little twinkles around the button
      spot.classList.add("has-fx");
      mark.append(make("span","","letter-glow"));
      [[-.2,.12,22,0],[1.15,.2,18,.7],[.88,-.22,24,1.4],[.1,-.26,16,2.1],[1.2,.82,20,.35],[-.2,.78,17,1.75],[.52,-.32,14,1.05],[.3,1.2,13,2.4],[.74,1.25,14,.9]].forEach(([tx,ty,size,delay])=>{
        const star=make("span","","twinkle");
        star.style.cssText=`--x:${tx*100}%;--y:${ty*100}%;--s:${size}px;--d:${delay}s`;
        mark.append(star);
      });
    }
    spot.append(mark,make("span",label));
    $("room-hotspots").append(spot);
  }
  placeHotspots();
}

async function enterDoor(target=index) {
  if (busy || view!=="hall") return;
  setBusy(true);
  const next=clamp(target,0,maxDoor);
  setActive(next);

  playSound("door");
  experience.classList.add("traveling");
  await preload(rooms[next].photo);
  prepareRoom(next);
  const scenePhoto = $("scene-photo");
  await scenePhoto.decode().catch(()=>{});
  const world = $("image-world");
  const x0=camera.x, look0=camera.lookX, z0=camera.z;
  const x1=next*space;
  // Let the idle sway and pointer lean fade out with the shot instead of snapping.
  const drift0={driftX:camera.driftX||0,driftLook:camera.driftLook||0,eyeY:camera.eyeY||0,lookY:camera.lookY||0};
  camera.openIndex=next;
  experience.classList.toggle("fallback-entry",!$("stage").classList.contains("webgl"));
  experience.classList.add("door-entry");
  await tween(1370,(t)=>{
    const align=smooth(clamp(t/.35,0,1));
    const swing=smooth(clamp((t-.02)/.60,0,1));
    const step=smooth(clamp((t-.14)/.86,0,1));
    camera.x=mix(x0,x1,align);
    camera.lookX=mix(look0,x1,align);
    camera.z=mix(z0,threshold,step);
    camera.angle=mix(ajar,openAngle,swing);
    for (const key in drift0) camera[key]=drift0[key]*(1-align);
    world.style.setProperty("--arrival-opacity",smooth(clamp((t-.89)/.11,0,1)));
    world.style.setProperty("--photo-scale",1.055);
    draw();
  });
  neutralLook();
  setView("room");
  experience.classList.remove("door-entry","fallback-entry");
  world.style.removeProperty("--arrival-opacity");
  setBusy(false);
  experience.classList.remove("traveling");
  $("room-title").focus({preventScroll:true});
}

async function leaveRoom(destination=index) {
  if (busy || view!=="room") return;
  setBusy(true);
  playSound("back");
  experience.classList.add("traveling");
  neutralLook();
  $("image-world").style.setProperty("--photo-scale","1.075");
  clearLetterUi();
  const previous=inside;
  const at=previous*space;
  Object.assign(camera,{x:at,lookX:at,z:threshold,openIndex:previous,angle:openAngle});
  draw();
  if (!reduced.matches) await delay(135);
  setView("hall");
  setActive(previous);
  await tween(990,(t)=>{
    camera.z=mix(threshold,rest,smooth(t));
    camera.angle=mix(openAngle,ajar,smooth(clamp((t-.22)/.78,0,1)));
    draw();
  });
  camera.openIndex=-1;
  inside=-1;
  setBusy(false);
  experience.classList.remove("traveling");
  if (destination!==previous) slideTo(destination);
  $("hall-title").focus({preventScroll:true});
}

async function home() {
  if (busy || view==="intro") return;
  setBusy(true);
  playSound("back");

  experience.classList.add("traveling");
  $("transition").classList.add("flush");
  if (!reduced.matches) await delay(250);
  inside=-1;
  clearLetterUi();
  camera.openIndex=-1;
  $("scene-photo").src=entrance;
  neutralLook();
  $("image-world").style.setProperty("--photo-scale","1.055");
  setView("intro");
  $("transition").classList.remove("flush");
  experience.classList.remove("traveling");
  setBusy(false);
  $("enter").focus({preventScroll:true});
}

// Reset the shared display for the next visitor after 60 seconds without interaction.
{
  const idleMs=45000, noticeMs=5000;
  let lastActivity=Date.now(), warningAt=0, returning=false;
  const notice=make("section","","idle-return");
  notice.setAttribute("role","status");
  const copy=make("p","잠시 후 처음 화면으로 돌아갈게요.");
  const choices=make("div","","idle-return-actions");
  const resume=()=>{lastActivity=Date.now(); warningAt=0; notice.remove();};
  const returnHome=async()=>{
    if (returning || busy) return;
    returning=true;
    notice.remove(); warningAt=0;
    document.querySelectorAll("dialog[open]").forEach(d=>d.close());
    const frame=$("dressup");
    frame?.removeAttribute("src");
    await home();
    lastActivity=Date.now(); returning=false;
  };
  choices.append(button("처음으로 돌아가기",returnHome,"chip idle-home"),button("계속 둘러보기",resume,"chip idle-stay"));
  notice.append(copy,choices);
  const activity=(event)=>{
    if (event && notice.contains(event.target)) return;
    resume();
  };
  const listen=(doc)=>{
    for(const type of ["pointerdown","touchstart","keydown","wheel","scroll","input"])
      doc.addEventListener(type,activity,{capture:true,passive:true});
    doc.addEventListener("pointermove",event=>{if(event.buttons) activity(event);},{passive:true});
  };
  listen(document);
  $("dressup")?.addEventListener("load",()=>{
    try {if($("dressup").contentDocument) listen($("dressup").contentDocument);} catch {}
  });
  setInterval(()=>{
    if (returning || document.hidden) return;
    const now=Date.now();
    if(view==="intro" && !document.querySelector("dialog[open]")) {resume(); return;}
    if(now-lastActivity<idleMs || busy) return;
    if(!warningAt) warningAt=now;
    const remaining=Math.max(0,Math.ceil((noticeMs-(now-warningAt))/1000));
    if(!remaining) {returnHome(); return;}
    copy.textContent=remaining+"초 후 처음 화면으로 돌아갈게요.";
    const host=[...document.querySelectorAll("dialog[open]")].pop() || document.body;
    if(notice.parentNode!==host) host.append(notice);
  },250);
}

function focusDoor(next) {
  if (view==="intro") startHall(next);
  else if (view==="room") leaveRoom(next);
  else slideTo(next);
}

for (const [i,room] of rooms.entries()) {
  const node=make("div","","fallback-portal");
  node.append(image(room.photo.replace("moette/","")),make("span",null,"fallback-door-left"),make("span",null,"fallback-door-right"));
  if (i===1) node.querySelector("img").style.filter="saturate(.80) contrast(.88) brightness(1.03)";
  $("fallback-wall").append(node);
  const dot=button("",()=>slideTo(i));
  dot.setAttribute("aria-label",room.ko+" 문");
  $("door-index").append(dot);
  const item=button("",()=>{
    $("directory").close();
    focusDoor(i);
  });
  item.append(make("strong",room.name),make("span",room.ko));
  $("directory-list").append(item);
}
setActive(0);
drawFallback();

// A gentle rubber band past the first and last door.
function band(x) {
  const lo=0, hi=maxDoor*space, give=space*.35;
  if (x<lo) return lo-give*(1-Math.exp((x-lo)/give));
  if (x>hi) return hi+give*(1-Math.exp((hi-x)/give));
  return x;
}

hall.addEventListener("pointerdown",(event)=>{
  if (busy || event.button!==0 || event.target.closest("button")) return;
  clearTimeout(wheelTimer);
  pointerMove={ id:event.pointerId, from:event.clientX, start:glide.target, startIndex:index, dragged:false };
  glide.samples=[[performance.now(),event.clientX]];
  hall.setPointerCapture(event.pointerId);
});
hall.addEventListener("pointermove",(event)=>{
  if (pointerMove?.id!==event.pointerId || busy) return;
  const dx=event.clientX-pointerMove.from;
  if (Math.abs(dx)<7 && !pointerMove.dragged) return;
  pointerMove.dragged=true;
  glide.dragging=true;
  hall.classList.add("dragging");
  const dragRange=Math.max(300,experience.clientWidth*.70);
  glide.target=band(pointerMove.start-dx*space/dragRange);
  glide.samples.push([performance.now(),event.clientX]);
  if (glide.samples.length>6) glide.samples.shift();
  setActive(Math.round(clamp(glide.target,0,maxDoor*space)/space));
  runHall();
});

function pickDoor(x,y) {
  if (stage && $("stage").classList.contains("webgl") && !$("stage").classList.contains("lost")) return stage.pick(x,y);
  return [...$("fallback-wall").children].findIndex((door)=>{
    const r=door.getBoundingClientRect();
    return x>=r.left && x<=r.right && y>=r.top && y<=r.bottom;
  });
}

hall.addEventListener("pointerup",(event)=>{
  if (pointerMove?.id!==event.pointerId) return;
  const {dragged,from,startIndex}=pointerMove;
  pointerMove=null;
  glide.dragging=false;
  hall.classList.remove("dragging");
  if (dragged) {
    // Throw: project the release velocity forward, then settle on the nearest door.
    const dragRange=Math.max(300,experience.clientWidth*.70);
    const [t0,x0]=glide.samples[0];
    const elapsed=Math.max(16,performance.now()-t0);
    const flick=-(event.clientX-x0)/elapsed*1000*space/dragRange;
    const dx=event.clientX-from;
    let next=Math.round((glide.target+flick*.18)/space);
    if (next===startIndex && Math.abs(dx)>45) next=startIndex+(dx<0?1:-1);
    slideTo(next);
    return;
  }
  const target=pickDoor(event.clientX,event.clientY);
  if (target<0) {
    slideTo(index,{announce:false});
    return;
  }
  if (target===index && Math.abs(camera.x-index*space)<space*.3) enterDoor(target);
  else slideTo(target);
});
hall.addEventListener("pointercancel",()=>{
  pointerMove=null;
  glide.dragging=false;
  hall.classList.remove("dragging");
  slideTo(index);
});

experience.addEventListener("pointermove",(event)=>{
  if (busy || reduced.matches || document.querySelector("dialog[open]")) return;
  const x=clamp((event.clientX/experience.clientWidth-.5)*2,-1,1);
  const y=clamp((event.clientY/experience.clientHeight-.5)*2,-1,1);
  if (view==="hall" && event.pointerType==="mouse") {
    glide.tx=pointerMove?.dragged?0:x;
    glide.ty=pointerMove?.dragged?0:y;
    runHall();
  }
  if (view==="room" || view==="intro") {
    if (event.pointerType!=="mouse" && !event.buttons) return;
    const layer=experience.style;
    const amount=Math.min(16,experience.clientWidth*.015);
    layer.setProperty("--photo-x",(-x*amount).toFixed(2)+"px");
    layer.setProperty("--photo-y",(-y*8).toFixed(2)+"px");
  }
});
experience.addEventListener("pointerleave",()=>{
  if (busy) return;
  glide.tx=glide.ty=0;
  if (view==="hall") runHall();
  else neutralLook();
});

// Wheel and trackpad feed the target, the camera eases after it (smooth-scroll feel).
hall.addEventListener("wheel",(event)=>{
  if (busy || view!=="hall" || event.ctrlKey) return;
  event.preventDefault();
  const amount=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
  const units=event.deltaMode===1?17:event.deltaMode===2?300:1;
  glide.target=band(glide.target+amount*units*.009);
  setActive(Math.round(clamp(glide.target,0,maxDoor*space)/space));
  runHall();
  clearTimeout(wheelTimer);
  wheelTimer=setTimeout(()=>slideTo(index),200);
},{passive:false});

document.addEventListener("keydown",(event)=>{
  if (event.altKey || event.metaKey || event.ctrlKey || busy) return;
  if ($("lightbox").open) {
    if (event.key==="ArrowLeft" || event.key==="ArrowRight") {
      event.preventDefault();
      updatePhoto(activePhoto+(event.key==="ArrowLeft"?-1:1));
    }
    return;
  }
  if (document.querySelector("dialog[open]")) return;
  if (view==="hall" && ["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) {
    event.preventDefault();
    const next = { ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:maxDoor }[event.key];
    slideTo(next);
  }
  if (view==="room" && event.key==="Escape") leaveRoom();
});

// A few tiny stars glint softly now and then over the intro wardrobe and every room (not the hall). Each one fades up,
// twinkles, fades out, and then reappears somewhere else, so it never loops in one spot.
(function sparkleLayer() {
  if (reduced.matches) return;
  const layer=make("div","","sparkle-layer");
  layer.setAttribute("aria-hidden","true");
  const place=(star)=>{
    star.style.setProperty("--x",(4+Math.random()*92).toFixed(1)+"%");
    star.style.setProperty("--y",(6+Math.random()*80).toFixed(1)+"%");
  };
  for (let i=0;i<15;i++) {
    const star=make("i");
    const size=5+Math.random()*8;
    star.style.setProperty("--s",size.toFixed(1)+"px");
    star.style.setProperty("--d",(4+Math.random()*3).toFixed(2)+"s");
    star.style.setProperty("--w",(-Math.random()*6).toFixed(2)+"s");
    place(star);
    star.addEventListener("animationiteration",()=>place(star));
    layer.append(star);
  }
  experience.append(layer);
})();

$("scene-photo").addEventListener("load",placeHotspots);
new ResizeObserver(()=>{
  if (view==="room") placeHotspots();
  else draw();
}).observe(experience);

$("enter").onclick=async ()=>{
  if (busy || view!=="intro") return;
  setBusy(true);
  const scene=$("intro-scene");
  const opening=scene.querySelector(".intro-opening");
  const {clientWidth:w,clientHeight:h}=experience;
  const sw=scene.offsetWidth,sh=scene.offsetHeight;
  const ow=sw*312/1675,oh=sh*489/939;
  const dx=sw*(.5-837/1675),dy=sh*(.5-371.5/939);
  const close=Math.max(1.45,Math.min(2.35,h*.77/oh));
  const finish=Math.max(w/ow,h/oh)*1.14;
  const world=$("image-world");
  playSound("enter");
  ambient(sound);
  try {
    prepareRoom(0);
    await $("scene-photo").decode().catch(()=>{});
    world.style.setProperty("--photo-scale","1.055");
    scene.style.setProperty("--intro-crop",rooms[0].crop*100+"%");
    experience.classList.add("intro-travel");
    await tween(2400,(t)=>{
      // First approach the intact photograph; then swing both doors out; finally pass the threshold.
      const approach=smooth(clamp(t/.37,0,1));
      const swing=smooth(clamp((t-.37)/.35,0,1));
      const step=smooth(clamp((t-.30)/.70,0,1));
      const scale=Math.pow(close,approach)*Math.pow(finish/close,step);
      scene.style.setProperty("--intro-scale",scale.toFixed(5));
      scene.style.setProperty("--intro-x",(dx*scale*approach).toFixed(3)+"px");
      scene.style.setProperty("--intro-y",(dy*scale*approach).toFixed(3)+"px");
      scene.style.setProperty("--intro-angle",(-100*swing).toFixed(3)+"deg");
      const photoScale=mix(.86,1.055,step)/scale;
      scene.style.setProperty("--intro-photo-width",w*photoScale+"px");
      scene.style.setProperty("--intro-photo-height",h*photoScale+"px");
      if(t>=.37) scene.classList.add("intro-opening-active");
      experience.style.setProperty("--intro-reveal",smooth(clamp((t-.86)/.14,0,1)));
    });
    setView("room");
  } finally {
    experience.classList.remove("intro-travel");
    experience.style.removeProperty("--intro-reveal");
    scene.classList.remove("intro-opening-active");
    for(const key of ["--intro-angle","--intro-x","--intro-y","--intro-scale","--intro-photo-width","--intro-photo-height","--intro-crop"]) scene.style.removeProperty(key);
    setBusy(false);
  }
  if(view==="room") $("room-title").focus({preventScroll:true});
};
$("home").onclick=home;
$("restart").onclick=()=>{ document.querySelectorAll("dialog[open]").forEach((d)=>d.close()); home(); };
$("back").onclick=()=>leaveRoom();
$("explore").onclick=()=>{ if (busy) return; const slot=$("space-slot"); if (slot && !slot.children.length) slot.append(spaceGuide()); $("directory").showModal(); };
$("sound").onclick=()=>{
  sound=!sound;
  $("sound").textContent=sound?"Sound on":"Sound off";
  $("sound").setAttribute("aria-pressed",String(sound));
  if (sound) { playSound("sparkle"); if (view!=="intro") ambient(true); } else ambient(false);
};
$("hall-previous").onclick=()=>slideTo(index-1);
$("hall-next").onclick=()=>slideTo(index+1);
$("door-enter").onclick=()=>enterDoor();

for (const dialog of document.querySelectorAll("dialog")) {
  dialog.querySelector("[data-close]").onclick=()=>dialog.close();
  dialog.addEventListener("click",(event)=>{ if (event.target===dialog) dialog.close(); });
}

function resetCameraFocus() {
  if (document.querySelector("dialog[open]")) return;
  clearTimeout(fadeTimer);
  fadeTimer=setTimeout(()=>{
    $("image-world").style.setProperty("--photo-scale","1.055");
    neutralLook();
  },40);
}
for (const dialog of document.querySelectorAll("dialog")) dialog.addEventListener("close",resetCameraFocus);

// the atelier's new-window link isn't available right now: say so instead of opening anything
{
  const link=document.querySelector(".atelier-top a");
  link?.addEventListener("click",(event)=>{
    event.preventDefault();
    let note=document.querySelector(".atelier-note");
    if (!note) {
      note=make("span","","atelier-note");
      note.setAttribute("role","status");
      link.after(note);
    }
    note.textContent="지금은 새 창으로 열기 어려워요";
    note.classList.add("show");
    clearTimeout(note._timer);
    note._timer=setTimeout(()=>note.classList.remove("show"),2800);
  });
}

// Every popup opens at its very top. A dialog keeps its old scroll position and the browser may scroll
// to the focused control, so reset it right away and again as images settle (unless the person already scrolled).
{
  const nativeShow=HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal=function() {
    nativeShow.call(this);
    if (this.id==="lightbox" || this.id==="atelier") return;
    const dialog=this;
    let touched=false;
    const mark=()=>{ touched=true; };
    dialog.addEventListener("wheel",mark,{once:true,passive:true});
    dialog.addEventListener("touchstart",mark,{once:true,passive:true});
    dialog.addEventListener("keydown",mark,{once:true});
    const top=()=>{
      dialog.scrollTop=0;
      const paper=dialog.querySelector(".paper");
      if (paper) paper.scrollTop=0;
    };
    top();
    requestAnimationFrame(top);
    for (const ms of [60,180,420,900]) setTimeout(()=>{ if (!touched && dialog.open) top(); },ms);
  };
}

// Titles with their own lettering artwork (PNG in moette/). Add more as "Title": "file.png?v=20261214".
const TITLE_ART = {
  "Dear you,": "title-dear-you.png?v=20261214",
  "The menu.": "title-the-menu.png?v=20261214",
  "See you at Moette.": "title-see-you.png?v=20261214",
  "The Invitation": "title-the-invitation.png?v=invite-latest1",
  "Photo diary.": "title-photo-diary.png?v=20261214",
  "The closet.": "title-the-closet.png?v=20261214",
  "The Atelier": "title-the-atelier.png?v=20261214",
};
function setTitle(element,title) {
  const art=TITLE_ART[title];
  element.classList.toggle("has-art",!!art);
  if (art) {
    const img=image(art,title,"title-art");
    element.replaceChildren(img);
    gemSparkle(element,img,art);
  }
  else element.textContent=title;
}
// the crystal lettering of every popup title: a soft light sweeps across the letters and tiny stars glint on them
function gemSparkle(host,img,art) {
  if (reduced.matches) return;
  const fx=make("span","","gem-fx");
  fx.setAttribute("aria-hidden","true");
  fx.style.setProperty("--gem",`url("moette/${art}")`);
  fx.append(make("span","","gem-shine"));
  const points=[[12,29],[36,12],[68,21],[87,48]];
  for (let i=0;i<points.length;i++) {
    const star=make("i");
    star.style.setProperty("--x",points[i][0]+"%");
    star.style.setProperty("--y",points[i][1]+"%");
    star.style.setProperty("--s",(i===1?13:10)+"px");
    star.style.setProperty("--d","5.4s");
    star.style.setProperty("--w",(i*1.3)+"s");
    fx.append(star);
  }
  host.append(fx);
  const fit=()=>{
    fx.style.left=img.offsetLeft+"px";
    fx.style.top=img.offsetTop+"px";
    fx.style.width=img.offsetWidth+"px";
    fx.style.height=img.offsetHeight+"px";
  };
  new ResizeObserver(fit).observe(img);
  fit();
}
// static panel titles get their lettering too
setTitle($("diary-title"),"Photo diary.");
setTitle($("directory-title"),"The closet.");
setTitle($("atelier-title"),"The Atelier");
function openDetail(kicker,title,...content) {
  $("detail").classList.remove("wide");
  if (!$("detail").dataset.frame) $("detail").dataset.frame="look";
  $("detail-kicker").textContent=kicker;
  setTitle($("detail-title"),title);
  $("detail-content").replaceChildren(...content);
  if (!$("detail").open) $("detail").showModal();
  $("detail").querySelector(".paper").scrollTop=0;
  $("detail").scrollTop=0;
}
function openWide(kicker,title,...content) {
  openDetail(kicker,title,...content);
  $("detail").classList.add("wide");
}

function actions(...controls) {
  const group=make("div","","detail-actions");
  // no "go to the atelier" buttons inside the other rooms' popups
  group.append(...controls.filter((control)=>!/아틀리에/.test(control.textContent)));
  return group;
}
function primary(label,action) { return button(label,action,"primary"); }
function linkToDrawer(next) {
  $("detail").close();
  leaveRoom(next);
}
const html = (tag,className,markup) => { const el=make(tag,"",className); el.innerHTML=markup; return el; };

/* ---------- menu data ---------- */
const SHEETS = { vanilla:["바닐라 코튼","부드럽고 담백한 기본 시트",150,.8,"sheet-vanilla.webp?v=20261214"], cocoa:["코코아 벨벳","진한 카카오, 촉촉한 식감",160,.6,"sheet-cocoa.webp?v=20261214"], almond:["아몬드 트위드","아몬드가루로 고소하게",175,.7,"sheet-almond.webp?v=20261214"] };
const CREAMS = { vanilla:["바닐라 밀크","크림치즈 베이스",95,.9,"cream-vanilla.webp?v=20261214"], strawberry:["딸기 프릴","상큼한 베리, 시그니처",85,1.2,"cream-strawberry.webp?v=20261214"], matcha:["말차 실크","은은하게 쌉싸름",90,.5,"cream-matcha.webp?v=20261214"], choco:["초코 레이스","무가당 카카오 가나슈",110,.4,"cream-choco.webp?v=20261214"] };
const DECOS = { cherry:["체리 젤리","모에트 시그니처 체리",10,.8,"d-cherry.webp?v=20261214"], crunch:["딸기 크런치","바삭한 비즈",8,.6,"deco-crunch.webp?v=20261214"], button:["초코 버튼","저당 초콜릿",25,.2,"d-button.webp?v=20261214"], pearl:["펄 스프링클","천연 색소로 만든 진주",12,.1,"deco-pearl.webp?v=20261214"], heart:["하트 헤어클립","하트 모양 화이트초코",30,.3,"d-heart.webp?v=20261214"], wing:["화이트 엔젤 윙","화이트초코 천사 날개",35,.3,"d-wing.webp?v=20261214"] };
const RECIPES = [
  ["vanilla","strawberry",["cherry"],"딸기 프릴 드레스에 체리 하나를 살짝 얹었어요. 모에트를 가장 닮은 첫 룩이에요."],
  ["cocoa","vanilla",["button","button"],"포근한 코코아 니트에 초코 단추를 하나하나 채워 보았어요."],
  ["vanilla","matcha",["wing","cherry"],"말차 실크 스커트에 천사 날개와 체리를 달아 주었어요."],
  ["almond","strawberry",["heart"],"고소한 아몬드 트위드에 하트 클립 하나로 마무리했어요."],
  ["vanilla","matcha",["pearl"],"이번 시즌 한정 룩이에요. 민트 버섯 위에 진주 도트를 흩뿌렸어요."],
  ["vanilla","strawberry",["pearl","heart"],"이번 시즌 한정 룩이에요. 핑크 버섯 위에 진주와 하트를 올렸어요."],
  ["cocoa","choco",["crunch"],"이번 시즌 한정 룩이에요. 나무 그루터기를 초코 레이스로 포근히 감쌌어요."],
];
function lookFacts(i) {
  const [s,c,d]=RECIPES[i];
  const kcal=SHEETS[s][2]+CREAMS[c][2]+d.reduce((n,k)=>n+DECOS[k][2],0);
  const sugar=SHEETS[s][3]+CREAMS[c][3]+d.reduce((n,k)=>n+DECOS[k][3],0);
  const deco=[...new Set(d)].map((k)=>DECOS[k][0]+(d.filter((x)=>x===k).length>1?" ×"+d.filter((x)=>x===k).length:"")).join(", ");
  return { sheet:SHEETS[s][0], cream:CREAMS[c][0], deco, kcal, sugar:sugar.toFixed(1), line:RECIPES[i][3] };
}
function lookImage(i,className) {
  return image("look0"+(i+1)+".webp",looks[i][0],className);
}

/* ---------- 01 · the letter: what MOETTE is ---------- */
function showLetter() {
  $("detail").dataset.frame="letter";
  const intro=html("div","letter-intro",
    `<p class="lead">모에트는 옷을 만드는 <b>패션 하우스</b>에서 태어난 브랜드예요. 이번 겨울, 우리 옷장을 활짝 열어 작은 팝업을 꾸며 보았어요.<br>걸려 있는 옷을 둘러보고, 오늘의 룩을 고르듯 <b>컵케이크를 골라 보세요</b>.</p>`);
  const fashion=make("section","","letter-sec");
  fashion.append(html("div","sec-head",`<span class="num">01</span><div><p class="eyebrow en">Fashion house</p><h3>모에트를 소개합니다</h3></div>`));
  const looksRow=make("div","","fashion-row");
  [["fashion-look-1.webp?v=20261214","Look 01","Mint Candy Frill Dress"],["fashion-look-2.webp?v=20261214","Look 02","Flower Hoodie &amp; Candy Bag Set"],["fashion-look-3.webp?v=20261214","Look 03","Quilted Hood Zip-up &amp; Pleated Skirt"],["fashion-look-4.webp?v=20261214","Look 04","Fur Hood &amp; Ribbon Skirt"]].forEach(([file,no,cap])=>{
    const fig=make("figure","","fashion-fig");
    fig.append(image(file,cap),html("figcaption","",`<span class="en">${no}</span>${cap}`));
    looksRow.append(fig);
  });
  fashion.append(looksRow,html("p","sec-copy","옷장 곳곳에서 이번 시즌 콜렉션 의상을 만나 볼 수 있어요.<br>모델 컷과 함께 전시 중이랍니다. 아, 이번 팝업에서는 의상 판매는 하지 않고 있어요. 대신 룩이 가진 매력을 컵케이크에 마음껏 담아 보았어요."));

  const visit=make("section","","letter-sec");
  visit.append(html("div","sec-head",`<span class="num">02</span><div><p class="eyebrow en">Look &amp; Taste</p><h3>이렇게 즐겨 보세요</h3></div>`));
  visit.append(html("ol","play-steps",
    `<li><img src="moette/step-collection.webp?v=20261214" alt=""><b>콜렉션 둘러보기</b><span>옷장 속 모에트 콜렉션을 천천히 둘러보세요.</span></li>
     <li><img src="moette/step-look.webp?v=20261214" alt=""><b>오늘의 룩 고르기</b><span>나만의 컵케이크를 만들어 보세요. 완성된 룩을 골라도, 직접 입혀 보아도 좋아요.</span></li>
     <li><img src="moette/step-puri.webp?v=20261214" alt=""><b>사진으로 추억 남기기</b><span>컵케이크를 맛보고, 포토부스에서 프리쿠라도 남겨 보세요.</span></li>`));

  const zero=make("section","","letter-sec zero");
  zero.append(html("div","sec-head",`<span class="num">03</span><div><p class="eyebrow en">Zero is a taste</p><h3>제로도 하나의 취향이에요</h3></div>`));
  const facts=lookFacts(0);
  zero.append(html("div","zero-body",
    `<div><p class="sec-copy">모에트의 컵케이크는 모든 소녀들을 위해 <b>저당</b>으로 만들어졌어요. 우리는 무엇을 뺐는지보다는 무엇을 골랐는지를 이야기하고 싶어요. 모에트가 추구하는 제로 디저트는 대체제로 즐기는 게 아닌, 오늘 입고 싶은 옷처럼 고르는 하나의 취향이니까요.</p>
      <div class="zero-cards">
        <div class="zero-card"><b>저당 시트 · 크림</b><span>시트와 크림 모두 설탕을 줄여 만들었어요.</span></div>
        <div class="zero-card"><b>칼로리 태그</b><span>모든 룩에 칼로리와 당류를 옷의 택처럼 달아 두었어요.</span></div>
        <div class="zero-card"><b>함께 고르는 룩</b><span>식단 중인 친구와 함께 와도, 같은 룩을 나란히 골라 볼 수 있어요.</span></div>
      </div></div>
     <div class="zero-tag" aria-label="가격표"><p class="en">Look 01</p><strong>${looks[0][0]}</strong><div class="nutrition"><em>${facts.kcal} kcal</em><small>당류 ${facts.sugar} g</small></div><footer>${facts.sheet} · ${facts.cream} · ${facts.deco}</footer></div>`));

  openWide("A LETTER FROM MOETTE","Dear you,",intro,fashion,visit,zero,
    actions(button("콜렉션 둘러보기",()=>linkToDrawer(1),"zero-cta")));
}

/* ---------- 02 · the collection: one full menu board ---------- */
function lookCard(i) {
  const f=lookFacts(i);
  const card=button("",()=>displayLook(i),"menu-card");
  card.append(html("span","menu-ph",`<i class="aura"></i><img src="moette/look0${i+1}.webp" alt="" loading="lazy">`),
    html("span","menu-meta",`<span class="en no">Look 0${i+1}</span><b>${looks[i][0]}</b><span class="en name-en">${looks[i][1]}</span><span class="menu-comp">${f.sheet} · ${f.cream} · ${f.deco}</span><span class="menu-kcal">${f.kcal} kcal · 당류 ${f.sugar} g</span>`));
  return card;
}
function ingredientCol(title,en,data) {
  const col=make("div","","ing-col");
  col.append(html("p","ing-title",`<span class="en">${en}</span>${title}`));
  const list=make("ul");
  Object.values(data).forEach(([name,sub,kcal,sugar,file])=>{
    list.append(html("li","",`<img src="moette/${file}" alt="" loading="lazy"><span><b>${name}</b><small>${sub}</small></span><em>${kcal} kcal<br>당류 ${sugar} g</em>`));
  });
  col.append(list);
  return col;
}
/* iPadOS/iOS Safari has a long-standing bug: position:sticky never actually sticks on an
   element inside a <dialog> (it just scrolls away with everything else). Fake it with an
   IntersectionObserver instead — the instant the sentinel above the tabs leaves the dialog's
   scrollport, switch the tabs to position:fixed at their own measured spot; a shell div
   keeps their place in the layout so nothing jumps. Sticky stays as the CSS default for
   browsers where it already works fine; this only steps in to correct it. */
function stickyTabs(sentinel,shell,tabs) {
  const io=new IntersectionObserver(([entry])=>{
    const stuck=!entry.isIntersecting;
    if (stuck) {
      const r=shell.getBoundingClientRect();
      shell.style.height=r.height+"px";
      tabs.style.left=(r.left+14)+"px";
      tabs.style.width=(r.width-28)+"px";
      tabs.classList.add("is-stuck");
    } else {
      tabs.classList.remove("is-stuck");
      shell.style.height="";
      tabs.style.left=tabs.style.width="";
    }
  },{root:$("detail"),threshold:0});
  io.observe(sentinel);
  addEventListener("resize",()=>{
    if (!tabs.classList.contains("is-stuck")) return;
    const r=shell.getBoundingClientRect();
    tabs.style.left=(r.left+14)+"px";
    tabs.style.width=(r.width-28)+"px";
  });
}
function openMenu(focus) {
  $("detail").dataset.frame="menu";
  const board=make("div","","menu-board");
  const sig=make("section","","menu-sec");
  sig.id="menu-signature";
  sig.append(html("div","menu-sec-head",`<h3><span class="en">Signature</span> 시그니처</h3>`));
  const g1=make("div","","menu-grid"); [0,1,2,3].forEach((i)=>g1.append(lookCard(i))); sig.append(g1);
  const sea=make("section","","menu-sec");
  sea.id="menu-season";
  sea.append(html("div","menu-sec-head",`<h3><span class="en">Season</span> 시즌! ~이세계 독버섯~ ★</h3>`));
  const g2=make("div","","menu-grid three"); [4,5,6].forEach((i)=>g2.append(lookCard(i))); sea.append(g2);
  const own=make("section","","menu-sec");
  own.id="menu-own";
  own.append(html("div","menu-sec-head",`<h3><span class="en">Make your own</span> 커스텀 종류</h3>`));
  const ing=make("div","","ing-grid");
  ing.append(ingredientCol("시트","A · Fabric",SHEETS),ingredientCol("크림","B · Dress",CREAMS),ingredientCol("장식","C · Accessory",DECOS));
  own.append(ing);
  const tabsSentinel=make("div","","menu-tabs-sentinel");
  const tabsShell=make("div","","menu-tabs-shell");
  const tabs=make("nav","","menu-tabs");
  [["menu-signature","시그니처"],["menu-season","시즌"],["menu-own","커스텀 종류"]].forEach(([id,label])=>{
    tabs.append(button(label,()=>document.getElementById(id)?.scrollIntoView({behavior:reduced.matches?"auto":"smooth",block:"start"}),"chip"));
  });
  tabsShell.append(tabs);
  board.append(tabsSentinel,tabsShell,sig,sea,own,html("p","menu-note","메뉴판의 칼로리와 당류는 레시피 기준 수치예요. 정확한 가격과 영양 정보는 매장에서 확인해 주세요."));
  stickyTabs(tabsSentinel,tabsShell,tabs);
  openWide("THE COLLECTION · MENU","The menu.",board,
    actions(primary("아틀리에에서 직접 입히기",()=>{ $("detail").close(); openAtelier(); })));
  if (focus) {
    // jump to that part of the board (the popup is still sliding in and the pictures are still sizing themselves, so it is repeated a few times)
    const scroller=$("detail");
    const go=()=>{
      const sec=document.getElementById("menu-"+focus);
      if (!sec) return;
      const top=sec.getBoundingClientRect().top-scroller.getBoundingClientRect().top+scroller.scrollTop;
      scroller.scrollTop=Math.max(0,top-80);
    };
    requestAnimationFrame(go);
    [120,350,800].forEach((ms)=>setTimeout(go,ms));
  }
}
function displayLook(i) {
  $("detail").dataset.frame="look";
  const [name,english]=looks[i];
  const f=lookFacts(i);
  const body=make("div","","look-detail");
  body.append(html("div","look-ph",`<i class="aura"></i><img src="moette/look0${i+1}.webp" alt="${name}">`),
    html("div","look-info",`<p class="en look-en">${english}</p><p class="sec-copy">${f.line}</p>
      <dl><dt>A 시트</dt><dd>${f.sheet}</dd><dt>B 크림</dt><dd>${f.cream}</dd><dt>C 장식</dt><dd>${f.deco}</dd></dl>
      <p class="menu-kcal big">${f.kcal} kcal · 당류 ${f.sugar} g</p>`));
  openDetail((i<4?"SIGNATURE":"SEASON")+" · LOOK 0"+(i+1),name,body,
    actions(primary("아틀리에에서 꾸미기",()=>{ $("detail").close(); openAtelier(i); }),
      button("다음 룩",()=>displayLook((i+1)%looks.length),"chip"),
      button("전체 메뉴판",()=>openMenu(),"chip")));
}

function openAtelier(look = null) {
  const frame=$("dressup");
  if (!frame.hasAttribute("src")) frame.src="dressup.html";
  if (look!==null) {
    const selectLook=()=>{
      const controls=frame.contentDocument?.querySelectorAll("#looks button");
      controls?.[look]?.click();
    };
    if (frame.contentDocument?.querySelector("#looks button")) selectLook();
    else frame.addEventListener("load",selectLook,{once:true});
  }
  if (!$("atelier").open) $("atelier").showModal();
}

/* ---------- 04 · photo diary: purikura booth + auto-scrolling archive ---------- */
const FRAMES = [
  { key:"wing", name:"Angel Wing", ko:"엔젤 윙", shots:["diary-18.webp","puri-wing-2d.webp"] },
  { key:"star", name:"Pearl Star", ko:"펄 스타", shots:["diary-20.webp","puri-star-2b.webp"] },
  { key:"ribbon", name:"Ribbon Curtain", ko:"리본 커튼", shots:["puri-ribbon-1f.webp","puri-ribbon-2e.webp"] },
  { key:"heart", name:"Lace Heart", ko:"레이스 하트", shots:["puri-heart-1e.webp","puri-heart-2b.webp"] },
];
const ALBUM = {
  model: ["diary-extra-01.png","diary-extra-19.png","model-1.png","diary-extra-03.png","diary-15.webp","diary-extra-17.png","campaign-friends.webp","diary-extra-02.png","diary-extra-14.png","model-2.png","diary-extra-08.png","diary-01.webp","diary-extra-06.png","diary-17.webp","diary-extra-20.png","diary-extra-10.png","model-3.png","diary-extra-13.png","diary-06.webp","diary-extra-18.png","diary-16.webp","diary-extra-09.png","diary-extra-04.png","campaign-booth.webp","diary-extra-07.png","diary-13.webp","diary-extra-11.png","diary-extra-12.png","diary-12.webp","diary-extra-15.png","diary-extra-05.png","diary-extra-16.png"].map((file)=>({file})),
  guest: [
    {who:"@yu***",text:"진짜 옷장 속으로 들어가는 기분이었어요!!",stars:5},
    {who:"@so***",text:"저당인 것 보고 너무 맛있어서 하나 더 시켰어요. 죄책감 없이 먹을 수 있어서 좋았어요.",stars:5},
    {who:"@ha***",text:"새로운 브랜드를 알게 돼서 좋아요.",stars:4},
    {who:"@mi***",text:"구경 잘하고 갑니다!"},
    {who:"@je***",text:"귀여워요!!!",stars:5},
    {who:"@da***",text:"친구랑 사진 찍고 재미있게 놀았어요 ㅎㅎ"},
    {who:"@so_yeon",text:"사쟅님이 친절하셔서 더 기분 좋게 구경했어요.",stars:5},
    {who:"@jiwoo_d",text:"사진 찍기 좋은 포토존이었어요 추천해요!"},
    {who:"@emily_k",text:"Such a dreamy little pop-up, the cupcakes were adorable!",stars:5},
    {who:"@sophie.rae",text:"Loved styling my own look here, definitely coming back with friends."},
    {who:"@noah.w",text:"A bit small and crowded on weekends, but very cute overall.",stars:4},
    {who:"@claire_h",text:"Worth the wait, the whole closet concept is so charming."},
    {who:"@ゆかちゃん",text:"かわいすぎる…写真もたくさん撃てて大満足でした！",stars:5},
    {who:"@mina_jp",text:"クローゼットの中に入る体験が新鮮で楽しかったです。"},
    {who:"@hana.t",text:"ケーキも可愛くて美味しかったです〜",stars:5},
    {who:"@rin88",stars:5},
    {who:"@bokyung",stars:4},
    {who:"@claire_p",stars:5},
    {who:"@user_8821",stars:3},
    {who:"@taeyeon_",stars:5},
  ],
};
let photoList=[];
let activePhoto=0;
let boothIndex=0;
let boothTimer=0;
let boothPaused=reduced.matches;
let albumTab="model";

function puriMarkup(fr) {
  return `<div class="puri-sheet puri-${fr.key}">
    ${fr.shots.map((s,i)=>`<figure class="puri-print p${i}"><img src="moette/${s}" alt="${fr.ko} 프레임 프리쿠라 ${i+1}" loading="lazy"></figure>`).join("")}
  </div>`;
}
function setBooth(i) {
  boothIndex=(i+FRAMES.length)%FRAMES.length;
  $("booth-track").style.transform="translate3d("+(-boothIndex*100)+"%,0,0)";
  [...$("booth-frames").children].forEach((b,j)=>b.setAttribute("aria-pressed",String(j===boothIndex)));
  $("booth-name").textContent=FRAMES[boothIndex].name;
}
function loopBooth() {
  clearInterval(boothTimer);
  if (boothPaused) return;
  boothTimer=setInterval(()=>{ if ($("photo-diary").open && !$("lightbox").open) { setBooth(boothIndex+1); playSound("shutter"); } },3400);
}
function renderAlbum() {
  const track=$("album-grid");
  const list=ALBUM[albumTab];
  const guest=albumTab==="guest";
  track.classList.toggle("guest-wall",guest);
  track.classList.toggle("model-wall",!guest);
  if (guest) {
    const stars=(n)=>"★".repeat(n)+"☆".repeat(5-n);
    const chip=(item)=>{
      const el=make("div","","review-card"+(item.text?"":" stars-only"));
      if (item.who) el.append(html("b","review-who",item.who));
      if (item.text) el.append(html("p","review-text",item.text));
      if (item.stars) el.append(html("span","review-stars",stars(item.stars)));
      return el;
    };
    const rows=[make("div","","review-row"),make("div","","review-row rev")];
    list.forEach((item,i)=>rows[i%2].append(chip(item)));
    list.forEach((item,i)=>rows[i%2].append(chip(item)));
    const wrap=make("div","","review-wall-rows");
    rows.forEach((r)=>wrap.append(r));
    track.replaceChildren(wrap);
  } else {
    const pin=(item,i,clone)=>{
      const el=button("",()=>{ photoList=list; updatePhoto(i); $("lightbox").showModal(); },"model-pin");
      if (clone) { el.setAttribute("aria-hidden","true"); el.tabIndex=-1; }
      el.append(image(item.file,""));
      return el;
    };
    const rows=[make("div","","model-row"),make("div","","model-row rev")];
    list.forEach((item,i)=>rows[i%2].append(pin(item,i,false)));
    list.forEach((item,i)=>rows[i%2].append(pin(item,i,true)));
    const wrap=make("div","","model-wall-rows");
    rows.forEach((r)=>wrap.append(r));
    track.replaceChildren(wrap);
  }
  [...$("album-tabs").children].forEach((b)=>b.setAttribute("aria-pressed",String(b.dataset.tab===albumTab)));
  $("album-note").textContent="";
}
function showDiary() {
  if (!$("booth-track").children.length) {
    $("booth-track").innerHTML=FRAMES.map(puriMarkup).join("");
    FRAMES.forEach((fr,i)=>{
      const b=button("",()=>{ boothPaused=true; paintPause(); clearInterval(boothTimer); setBooth(i); playSound("shutter"); },"frame-chip chip-"+fr.key);
      b.append(make("i"),make("span",fr.ko));
      $("booth-frames").append(b);
    });
    $("booth-track").addEventListener("click",(e)=>{
      const shot=e.target.closest(".puri-print img"); if (!shot) return;
      photoList=FRAMES.flatMap((fr)=>fr.shots.map((file)=>({file})));
      updatePhoto(photoList.findIndex((p)=>shot.src.endsWith(p.file)));
      $("lightbox").showModal();
    });
  }
  setBooth(boothIndex);
  renderAlbum();
  $("photo-diary").showModal();
  paintPause();
  loopBooth();
}
function paintPause() {
  $("diary-pause").setAttribute("aria-pressed",String(boothPaused));
  $("diary-pause").textContent=boothPaused?"자동 넘김 켜기":"멈추기";
}
function updatePhoto(i) {
  if (!photoList.length) return;
  activePhoto=(i+photoList.length)%photoList.length;
  const current=$("lightbox-image");
  current.src="moette/"+photoList[activePhoto].file;
  current.alt="";
}
$("diary-pause").onclick=()=>{ boothPaused=!boothPaused; paintPause(); loopBooth(); };
$("booth-prev").onclick=()=>{ boothPaused=true; paintPause(); clearInterval(boothTimer); setBooth(boothIndex-1); playSound("shutter"); };
$("booth-next").onclick=()=>{ boothPaused=true; paintPause(); clearInterval(boothTimer); setBooth(boothIndex+1); playSound("shutter"); };
for (const b of $("album-tabs").children) b.onclick=()=>{ albumTab=b.dataset.tab; renderAlbum(); };
$("photo-diary").addEventListener("close",()=>clearInterval(boothTimer));
$("lightbox").addEventListener("close",()=>$("album-grid").classList.remove("hold"));
$("lightbox").addEventListener("toggle",()=>{ if ($("lightbox").open) $("album-grid").classList.add("hold"); });
$("photo-prev").onclick=()=>updatePhoto(activePhoto-1);
$("photo-next").onclick=()=>updatePhoto(activePhoto+1);

/* ---------- space guide (guest view) ---------- */
const SPACE = [
  ["sp-01-entrance.webp?v=20261214","01","입구 · 옷장 문","커다란 옷장 문을 열고 들어오세요. 입구에서 주문용 태블릿을 드려요."],
  ["sp-02-archive.webp?v=20261214","02","콜렉션 아카이브","양옆 진열장에 이번 시즌 콜렉션과 컵케이크 룩이 나란히 걸려 있어요."],
  ["sp-03-satin.webp?v=20261214","03","아카이브 홀 포토 존","아카이브 홀 한가운데, 커다란 컵케이크와 콜렉션을 배경으로 사진을 남겨 보세요."],
  ["sp-04-counter.webp?v=20261214","04","아틀리에 카운터","시트와 크림, 장식을 선택해 나만의 컵케이크를 주문하는 곳이에요."],
  ["v3-diary.jpg?v=20261214","05","포토부스","네 가지 프레임 중 하나를 골라 프리쿠라 사진을 촬영하고 추억을 남기는 곳이에요."],
  ["sp-05-lounge.webp?v=20261214","06","라운지 · 픽업","완성된 컵케이크는 라운지에서 맛보거나, 옷장 상자에 담아 가져가셔도 좋아요."],
];
function spaceGuide() {
  const wrap=make("section","","space-guide");
  wrap.append(html("div","sec-head",`<div><p class="eyebrow en">Inside the closet</p><h3>공간 안내</h3></div>`));
  const list=make("ol","","space-list");
  SPACE.forEach(([file,no,title,copy,extra])=>{
    const extraImg=extra?`<img class="space-extra" src="moette/${extra}" alt="${title} 주문용 태블릿 UI" loading="lazy">`:"";
    list.append(html("li","",`<img src="moette/${file}" alt="${title}" loading="lazy">${extraImg}<span class="space-no en">${no}</span><b>${title}</b><small>${copy}</small>`));
  });
  wrap.append(list,html("p","space-note","입구에서 라운지까지 한 방향으로 둘러보시면 돼요. 포토부스만 들르거나 바로 픽업하셔도 괜찮아요."));
  return wrap;
}

/* ---------- 05 · invitation (place set as a working example) ---------- */
const VISIT = {
  dates:"2026.12.14 (월) – 12.27 (일)",
  hours:"11:00 – 20:00 · 입장 마감 19:30",
  place:"서울 성동구 연무장길 41, 1층",
  placeName:"MOETTE Closet 성수",
  subway:"2호선 성수역 4번 출구에서 도보 약 7분",
  booking:"현장 입장과 사전 예약 모두 가능해요. 예약하시면 기다리지 않고 들어오실 수 있어요.",
};
function saveCalendar() {
  const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const contents=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MOETTE//Closet//KO","BEGIN:VEVENT",
    "UID:moette-closet-20261214@moette","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:20261214","DTEND;VALUE=DATE:20261228",
    "SUMMARY:MOETTE · Your Little Dessert Closet","LOCATION:"+VISIT.placeName+"\\, "+VISIT.place,
    "DESCRIPTION:운영 "+VISIT.hours,"END:VEVENT","END:VCALENDAR",""].join("\r\n");
  const url=URL.createObjectURL(new Blob([contents],{type:"text/calendar;charset=utf-8"}));
  const download=make("a");
  download.href=url;
  download.download="MOETTE-2026-12-14.ics";
  download.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function showInvitation() {
  $("detail").dataset.frame="invite";
  const ticket=make("div","","invite-card");
  ticket.append(html("div","invite-date",`<time datetime="2026-12-14">2026. 12. 14 — 12. 27</time><span><em class="en">2 WEEKS ONLY</em> · 2주간</span>`));
  ticket.append(make("p","12월, 모에트의 옷장으로 초대할게요. 콜렉션을 둘러보고, 마음에 드는 룩의 컵케이크와 그날의 프리쿠라를 함께 남겨 보세요."));
  ticket.append(html("div","visit-info",
    `<dl>
      <dt>장소</dt><dd><b>${VISIT.placeName}</b><br>${VISIT.place}</dd>
      <dt>기간</dt><dd>${VISIT.dates}</dd>
      <dt>운영</dt><dd>${VISIT.hours}</dd>
      <dt>오시는 길</dt><dd>${VISIT.subway}</dd>
      <dt>예약</dt><dd>${VISIT.booking}</dd>
    </dl>
    <figure class="mini-map" aria-label="약도">
      <img src="moette/map-seongsu.svg?v=20261214" width="320" height="220" alt="성수역 4번 출구에서 연무장길 41 모에트까지 도보 약 7분 약도" style="display:block;width:100%;height:auto;border-radius:8px">
      <svg hidden viewBox="0 0 320 220" aria-hidden="true">
        <rect width="320" height="220" fill="#f6eef2"/>
        <path d="M0 64H320" stroke="#e4d2dc" stroke-width="16"/><path d="M0 150H320" stroke="#efe2e8" stroke-width="10"/>
        <path d="M96 0V220" stroke="#efe2e8" stroke-width="10"/><path d="M228 0V220" stroke="#efe2e8" stroke-width="10"/>
        <text x="8" y="56" font-size="10" fill="#8d7686">아차산로</text><text x="8" y="142" font-size="10" fill="#8d7686">연무장길</text>
        <rect x="70" y="52" width="52" height="24" rx="12" fill="#5f8a6f"/><text x="96" y="68" font-size="10" fill="#fff" text-anchor="middle">성수역</text>
        <path d="M106 76 C 130 110, 170 120, 196 142" fill="none" stroke="#d07fa5" stroke-width="2.5" stroke-dasharray="5 5"/>
        <circle cx="204" cy="150" r="9" fill="#d07fa5"/><circle cx="204" cy="150" r="3.5" fill="#fff"/>
        <text x="216" y="176" font-size="11" fill="#4b3a41">MOETTE</text>
        <text x="118" y="104" font-size="9" fill="#8d7686">4번 출구 · 도보 7분</text>
      </svg>
      <figcaption>약도 · 실제 축척과 다를 수 있어요</figcaption>
    </figure>`));
  const calendarButton=primary("일정 파일 받기",()=>{});
  calendarButton.disabled=true;
  ticket.append(spaceGuide(),actions(calendarButton));
  openWide("MOETTE POP-UP INVITATION","The Invitation",ticket);
}

// The Letter room opens on the wide room. "편지 확인" pushes in on the envelope, dissolves to the
// close-up photo, and then the letter itself opens. Closing the letter returns to the wide room.
const LETTER_CLOSE="moette/letter-closeup.jpg?v=20261214";
let letterZoomed=false;
async function openLetterRoom(x,y) {
  setBusy(true);
  $("room").classList.add("letter-zoomed");
  const plane=$("image-plane"), world=$("image-world"), quick=reduced.matches;
  await preload(LETTER_CLOSE);
  // The wide photo only pushes in a little (so it never gets blurry) while the sharp close-up photo
  // grows out of the envelope and takes over: one continuous dive instead of a blown-up crop.
  const dive=make("img","","letter-dive");
  dive.src=LETTER_CLOSE; dive.alt="";
  await dive.decode().catch(()=>{});
  world.append(dive);
  playSound("open");
  plane.style.transition="transform 1.3s cubic-bezier(.45,.05,.25,1)";
  world.style.setProperty("--photo-origin",x*100+"% "+y*100+"%");
  world.style.setProperty("--photo-scale","2");
  $("room-hotspots").style.transition="opacity .5s";
  $("room-hotspots").style.opacity="0";
  const grow=dive.animate([
    {opacity:0,transform:"scale(.5)",offset:0},
    {opacity:0,transform:"scale(.6)",offset:.3},
    {opacity:1,transform:"scale(1.055)",offset:1},
  ],{duration:quick?1:1300,easing:"cubic-bezier(.45,.05,.25,1)",fill:"forwards"});
  await grow.finished.catch(()=>{});
  $("scene-photo").src=LETTER_CLOSE;
  await $("scene-photo").decode().catch(()=>{});
  plane.style.transition="none";
  world.style.setProperty("--photo-origin","50% 49%");
  world.style.setProperty("--photo-scale","1.055");
  dive.remove();
  $("room-hotspots").style.visibility="hidden";
  letterZoomed=true;
  requestAnimationFrame(()=>{ plane.style.transition=""; });
  // the close-up waits: the letter sparkles and opens on the next tap
  letterFx();
  letterBackChip();
  playSound("sparkle");
  setBusy(false);
}
function clearLetterUi() {
  $("room").classList.remove("letter-zoomed");
  document.querySelectorAll(".letter-fx,.letter-back").forEach((node)=>node.remove());
}
function letterBackChip() {
  const back=button("← 방 전체 보기",()=>restoreLetterRoom(),"chip letter-back");
  $("room").append(back);
}
function letterFx() {
  const photo=$("scene-photo"), w=experience.clientWidth, h=experience.clientHeight;
  const aspect=photo.naturalWidth && photo.naturalHeight ? photo.naturalWidth/photo.naturalHeight : 16/9;
  const pw=Math.max(w,h*aspect)*1.055, ph=pw/aspect;
  const left=(w-pw)/2 + (Math.max(w,h*aspect)-w)*(.5-rooms[0].crop);
  const fx=button("",()=>{ if (!busy) { playSound("open"); showLetter(); } },"spot letter-object letter-fx");
  fx.setAttribute("aria-label","편지 열기");
  // measured on letter-closeup.jpg: the envelope spans x 34.3%–67.7%, y 34.7%–73.5% (centre 51.0%, 54.0%)
  fx.style.left=(left+.510*pw)+"px";
  fx.style.top=((h-ph)/2+.540*ph)+"px";
  fx.style.width=pw*.335+"px";
  fx.style.height=ph*.388+"px";
  // the close-up photo is softly out of focus, so a light, drawn envelope outline traces the letter's shape on top of it
  fx.append(make("span","","letter-glow"),make("span","","letter-sheen"));
  [[-.06,.12,26,0],[1.05,.2,20,.7],[.88,-.12,30,1.4],[.1,-.16,18,2.1],[1.1,.82,24,.35],[-.1,.78,19,1.75],[.52,-.22,16,1.05],[.3,.06,14,2.4],[.74,.9,15,.9]].forEach(([tx,ty,size,d])=>{
    const star=make("span","","twinkle");
    star.style.cssText=`--x:${tx*100}%;--y:${ty*100}%;--s:${size}px;--d:${d}s`;
    fx.append(star);
  });
  $("room").append(fx);
  return fx;
}
async function restoreLetterRoom() {
  if (!letterZoomed || busy) return;
  setBusy(true);
  letterZoomed=false;
  const plane=$("image-plane"), world=$("image-world"), photo=$("scene-photo");
  const wide=new Image();
  wide.src=rooms[0].photo;
  await wide.decode().catch(()=>{});
  const retreat=wide.cloneNode();
  retreat.className="letter-dive";
  retreat.alt="";
  world.append(retreat);
  retreat.style.opacity="0";
  retreat.style.transform="scale(1.5)";
  const quick=reduced.matches;
  const motion=retreat.animate([
    {opacity:0,transform:"scale(1.5)",offset:0},
    {opacity:1,transform:"scale(1.12)",offset:.38},
    {opacity:1,transform:"scale(1.055)",offset:1}
  ],{duration:quick?1:1100,easing:"cubic-bezier(.45,.05,.25,1)",fill:"forwards"});
  await motion.finished.catch(()=>{});
  photo.src=rooms[0].photo;
  await photo.decode().catch(()=>{});
  world.style.setProperty("--photo-origin","50% 49%");
  world.style.setProperty("--photo-scale","1.055");
  plane.style.transition="";
  retreat.remove();
  clearLetterUi();
  $("room-hotspots").style.visibility="";
  $("room-hotspots").style.opacity="";
  setBusy(false);
}

function useSpot(action,x,y) {
  if (busy) return;
  playSound("open");
  const style=$("image-world").style;
  style.setProperty("--photo-origin",x*100+"% "+y*100+"%");
  style.setProperty("--photo-scale","1.14");
  switch (action) {
    case "letter": openLetterRoom(x,y); break;
    case "hall": leaveRoom(); break;
    case "signature": openMenu("signature"); break;
    case "season": openMenu("season"); break;
    case "atelier": openAtelier(); break;
    case "gallery": showDiary(); break;
    case "invitation": showInvitation(); break;
  }
}

function prime() {
  loadStage();
  rooms.forEach(({photo})=>preload(photo));
}
if ("requestIdleCallback" in window) requestIdleCallback(prime,{timeout:1300});
else setTimeout(prime,600);

// ---- Cursor: a small pearl that trails the pointer and opens into a labelled ring.
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
// An iPad with a Bluetooth mouse / trackpad reports a touch-first device (pointer: coarse), so the media query alone misses it.
// The same cursor is therefore also switched on the first time a real mouse pointer moves.
let cursorOn = false;
function startCursor() {
  if (cursorOn) return;
  cursorOn = true;
  const pearl = make("div","","cursor");
  pearl.setAttribute("aria-hidden","true");
  const ring = make("span","","cursor-ring");
  const label = make("span","","cursor-label");
  pearl.append(ring,label);
  document.body.append(pearl);
  document.body.classList.add("has-cursor");
  const at = { x:-200,y:-200,tx:-200,ty:-200,frame:0,last:0 };
  const follow = (now)=>{
    const dt = at.last ? Math.min(.05,(now-at.last)/1000) : 1/60;
    at.last = now;
    const k = reduced.matches ? 1 : 1-Math.exp(-dt*16);
    at.x += (at.tx-at.x)*k;
    at.y += (at.ty-at.y)*k;
    pearl.style.transform = "translate3d("+at.x.toFixed(1)+"px,"+at.y.toFixed(1)+"px,0)";
    if (Math.abs(at.tx-at.x)+Math.abs(at.ty-at.y)>.2) at.frame = requestAnimationFrame(follow);
    else { at.frame = 0; at.last = 0; }
  };
  const mode = (state,text="")=>{
    if (pearl.dataset.state!==state) pearl.dataset.state = state;
    if (label.textContent!==text) label.textContent = text;
  };
  const sense = (event)=>{
    if (document.querySelector("dialog[open]")) return mode("hidden");
    const control = event.target.closest?.("button, a, summary");
    if (busy) return mode("dot");
    if (view==="intro" && event.target.closest?.("#enter")) return mode("label","Open");
    if (view==="hall") {
      if (pointerMove?.dragged) return mode("press");
      if (control) return mode("hover");
      return pickDoor(event.clientX,event.clientY)===index ? mode("label","Enter") : mode("label","Drag");
    }
    if (control) return mode("hover");
    mode("dot");
  };
  document.addEventListener("pointermove",(event)=>{
    if (event.pointerType!=="mouse") return;
    at.tx = event.clientX;
    at.ty = event.clientY;
    if (at.x<-100) { at.x = at.tx; at.y = at.ty; }
    sense(event);
    if (!at.frame) at.frame = requestAnimationFrame(follow);
  },{passive:true});
  document.addEventListener("pointerdown",()=>pearl.classList.add("down"));
  document.addEventListener("pointerup",()=>pearl.classList.remove("down"));
  document.documentElement.addEventListener("pointerleave",()=>mode("hidden"));
  for (const dialog of document.querySelectorAll("dialog")) dialog.addEventListener("close",()=>mode("dot"));
  return { at, sense, follow };
}
if (finePointer.matches) startCursor();
else document.addEventListener("pointermove",function once(event){
  if (event.pointerType!=="mouse") return;
  document.removeEventListener("pointermove",once);
  startCursor();
},{passive:true});

// ---- Loader: count the intro wardrobe in, then lift the veil.
{
  const veil = $("loader");
  const count = veil?.querySelector(".loader-count");
  if (veil) {
    const files = ["moette/intro-original-full.webp?v=20261214c", "moette/v3-wall.jpg?v=20261214",entrance];
    let loaded = 0, shown = 0, done = false;
    const started = performance.now();
    files.forEach((file)=>preload(file).then(()=>{ loaded++; }));
    const finish = ()=>{
      if (done) return;
      done = true;
      veil.classList.add("done");
      experience.classList.remove("preload");
      setTimeout(()=>veil.remove(),1400);
    };
    const tick = (now)=>{
      if (done) return;
      const goal = Math.min(loaded/files.length, (now-started)/(reduced.matches?1:900)) * 100;
      shown += (goal-shown)*.12;
      if (goal-shown<.6) shown = goal;
      count.textContent = String(Math.round(shown)).padStart(3,"0");
      veil.style.setProperty("--progress",(shown/100).toFixed(3));
      if (shown>=100) setTimeout(finish,reduced.matches?0:260);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(finish,7000);
  }
}

// small UI sounds: taps on buttons, a chime when the lightbox opens, a soft close for every panel
document.addEventListener("click",(e)=>{
  const b=e.target.closest("button,a,summary");
  if (!b || b.closest(".spot") || b.id==="enter" || b.id==="sound" || b.closest("#hall-previous,#hall-next,#door-enter,#booth-frames,#booth-prev,#booth-next,#home,#back")) return;
  playSound("tap");
},true);
for (const dialog of document.querySelectorAll("dialog")) dialog.addEventListener("close",()=>playSound("close"));
$("lightbox").addEventListener("toggle",()=>{ if ($("lightbox").open) playSound("sparkle"); });
document.addEventListener("pointerover",(e)=>{ const s=e.target.closest?.(".spot"); if (s && s!==e.relatedTarget?.closest?.(".spot") && finePointer.matches) playSound("sparkle"); });

// full-width lace band under the clip (and above the bottom ribbon) on the laced sheets
for (const paper of document.querySelectorAll("#detail > .paper, #directory > .paper, #photo-diary > .paper")) {
  for (const side of ["top","bottom"]) {
    const band=document.createElement("span");
    band.className="lace-band lace-band-"+side;
    band.setAttribute("aria-hidden","true");
    paper.prepend(band);
  }
}
