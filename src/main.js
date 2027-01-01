import * as THREE from 'three';
import { ballNear, forgetFun, funFrame, gramophoneNear, gramophoneText, hideLetter, initFun, letterShown, onTrampoline, readLetter, resetLetter, shoot, songNear, spring, turnGramophone } from './fun.js';
import { clearTomatoes, initTomatoes, throwAt, tomatoFrame } from './tomato.js';
import { freshRecords, initRecords, loadRecords, mark as markName, syncRecords } from './records.js';
import { io } from 'socket.io-client';
import { server } from './desktop.js';
import { WALL_H, loadHouseKit, buildHouseVisual, DOOR as HOUSE_DOOR, styleOf } from './house.js';
import { place, createPropBatch, glowMaterials } from './props.js';
import { initFx, blinkAwake, closeEyes, openEyes, narrate, setVoice, voiceEnabled, deathCinematic, clearDeath, clearNarration, stopSpeech } from './fx.js';
import { fetchSongs, playSong, SONG_NAMES } from './music.js';
import { DANCE_MS } from '../shared/emotes.js';
import { afterDrawing, askPhoto, fireworks, hidePhoto, initParty, photoShown, partyFrame, stopParty } from './party.js';
import { createPost } from './post.js';
import { createGround, createGrass, createSky, createRain, createHalos, blowWind, duskAmount } from './scenery.js';
import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './style.css';
import { createMaterials, scaleBoxUV } from './art.js';
import { createCharacter, wrapAngle, damp } from './avatar.js';
import { HOUSE, WALL, BED, PORCH_STEP, FURNITURE, TABLE_R, SEAT_R, WELL_R, WELL_TOP, wellSpot, houseAt, toLocal, TABLE_TOP, CHAIR_R, CHAIR_TOP, seatCountFor, seatSpot, villageProps, standInfo, standHeight } from '../shared/world.js';
import { updateAmbience, thunder } from './ambience.js';
import * as sfx from './sounds.js';
import * as ui from './ui.js';
import * as voice from './voice.js';
import { initGhosts, syncGhosts, ghostFrame, toggleGhostPanel } from './ghosts.js';
import { isGhost } from '../shared/ghosts.js';
import { initDreams, offerDream, forgetDreams, dreamKey, dreamFrame, dreamNow, paintDream } from './dreams.js';
import { initReplay, closeReplay } from './replay.js';
import { initBoard, setBoard, boardEmpty, boardOpen, openBoard, closeBoard } from './dreamboard.js';

const world = document.querySelector('#world');
const menu = document.querySelector('#menu');
const hud = document.querySelector('#hud');
const loading = document.querySelector('#loading');
const interaction = document.querySelector('#interaction');
const interactionText = document.querySelector('#interactionText');
const toastEl = document.querySelector('#toast');
const sleepVeil = document.querySelector('#sleepVeil'), sleepVeilText = document.querySelector('#sleepVeilText'), sleepHeard = document.querySelector('#sleepHeard'), sleepTimer = document.querySelector('#sleepTimer');
let selfId = null; // stable player id: it survives reconnects, unlike the socket's own id
let homeHouse = null, myBedPosition = null, currentWeather = 'CLEAR', dayAmount = 0, audioContext = null, audioEnabled = true, lastLocalStep = 0, stormFlashTimer = 0, localGesture = null, localGestureUntil = 0;
const usernameInput = document.querySelector('#username');
const createRoomBtn = document.querySelector('#createRoomBtn');
const joinRoomBtn = document.querySelector('#joinRoomBtn');
const roomCodeInput = document.querySelector('#roomCodeInput');
const lobbyPanel = document.querySelector('#lobbyPanel');
const startMatchBtn = document.querySelector('#startMatchBtn');
const gamePanel = document.querySelector('#gamePanel');
const gamePhaseLabel = document.querySelector('#gamePhaseLabel');
const gamePhaseTitle = document.querySelector('#gamePhaseTitle');
const roundLabel = document.querySelector('#roundLabel');
const privateRoleCard = document.querySelector('#privateRoleCard');
const privateRoleName = document.querySelector('#privateRoleName');
const privateRoleExtra = document.querySelector('#privateRoleExtra');
const gameActionHint = document.querySelector('#gameActionHint');
const gameTargetList = document.querySelector('#gameTargetList');
const gameNotice = document.querySelector('#gameNotice');
const nextRoundBtn = document.querySelector('#nextRoundBtn');
const startMatchWorldBtn = document.querySelector('#startMatchWorldBtn');
let myRole = null, mafiaTeammateIds = [], mafiaTargetHomes = [], latestGameState = null, actionWasSubmitted = false;
let doctorSelfUsed = false, mafiaFrameEnabled = false, mafiaFramesLeft = 0, mafiaFramedTonight = false, frameChoice, mafiaKillPicks = new Set();
const mafiaFrameBox = document.querySelector('#mafiaFrameBox'), mafiaFrameTitle = document.querySelector('#mafiaFrameTitle'), mafiaFrameHint = document.querySelector('#mafiaFrameHint'), mafiaFrameList = document.querySelector('#mafiaFrameList'), confirmFrameBtn = document.querySelector('#confirmFrameBtn');
const roomCodeDisplay = document.querySelector('#roomCodeDisplay');
const connectionHint = document.querySelector('#connectionHint');
const networkDot = document.querySelector('#networkDot');
const networkStatus = document.querySelector('#networkStatus');
const socket = io(server.url, { path: '/socket.io', transports: server.transports || ['websocket', 'polling'], reconnection: true, reconnectionAttempts: Infinity, timeout: server.timeout ?? 8000 });
const RESUME_KEY = 'rg5.resumeToken';
const ROLE_HISTORY_KEY = 'rg5.roleHistory';
const VALID_ROLES = new Set(['MAFIA', 'DOCTOR', 'DETECTIVE', 'BODYGUARD', 'JESTER', 'CIVILIAN']);
function readRoleHistoryRaw(){ try { const list=JSON.parse(localStorage.getItem(ROLE_HISTORY_KEY)||'[]'); return Array.isArray(list)?list.filter(x=>x&&typeof x.m==='string'&&VALID_ROLES.has(x.r)).slice(-8):[]; } catch { return []; } }
function loadRoleHistory(){ return readRoleHistoryRaw().map(x=>x.r); }
function recordLocalRole(matchId,role){ if(!matchId||!VALID_ROLES.has(role))return; try { const list=readRoleHistoryRaw(); if(list.some(x=>x.m===matchId))return; list.push({m:matchId,r:role}); localStorage.setItem(ROLE_HISTORY_KEY,JSON.stringify(list.slice(-8))); } catch { /* storage is off */ } }
function getResumeToken(){ const make=()=>globalThis.crypto?.randomUUID?.()||`bw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`; try { let token=localStorage.getItem(RESUME_KEY); if(!token){token=make();localStorage.setItem(RESUME_KEY,token);} return token; } catch { return make(); } }
const resumeToken = getResumeToken();
let activeRoom = null;
let isRoomHost = false;
const remotePlayers = new Map();
let lastNetworkSend = 0, lastPoseSent = "";
let playerName = 'Guest';
let started = false, paused = false, firstPerson = false, crouched = false, lanternOn = true, isSleeping = false, previousCameraMode = false;
let stamina = 100, winded = false, seated = false, seatedChair = null;
const playerVelocity = new THREE.Vector3();
const keys = {};
const colliders = [];
const interactables = [];
const doors = [];
const windowObjects = [];
const houseLamps = [];
const clock = new THREE.Clock();
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x354447);
scene.fog = new THREE.FogExp2(0x354447, 0.006); // readable night haze, not opaque darkness
const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, .1, 400);
// Medium and High smooth the edges in src/post.js; only Low, which draws straight to the screen, needs it here.
const renderer = new THREE.WebGLRenderer({antialias:(()=>{try{return localStorage.getItem('rg5.gfx')==='low';}catch{return false;}})(), powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
let usePost=true;
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
world.appendChild(renderer.domElement);

const mats = createMaterials();
const hemi = new THREE.HemisphereLight(0xd9e6e0,0x59614f,2.05); scene.add(hemi);
const ambientFill = new THREE.AmbientLight(0x9aada4,0.62); scene.add(ambientFill);
const moon = new THREE.DirectionalLight(0xd9e4dc,2.15); moon.position.set(-25,35,15); moon.castShadow=true; moon.shadow.mapSize.set(1024,1024);moon.shadow.bias=-.0004;moon.shadow.normalBias=.03; moon.shadow.camera.left=-46; moon.shadow.camera.right=46; moon.shadow.camera.top=46; moon.shadow.camera.bottom=-46; scene.add(moon);
const sky=createSky(scene),rain=createRain(scene),halos=createHalos(scene),ground=createGround(scene,mats),grass=createGrass(scene);
const post=createPost(renderer,scene,camera),fitPost=()=>post.setSize(innerWidth,innerHeight,renderer.getPixelRatio());fitPost();

function box(parent, x,y,z, sx,sy,sz, mat, opts={}) { const geo=new THREE.BoxGeometry(sx,sy,sz); if(mat.map)scaleBoxUV(geo,sx,sy,sz,opts.tile||1); const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=opts.cast!==false; m.receiveShadow=true; m.userData.ownedGeo=true; parent.add(m); return m; }
function cylinder(parent,x,y,z,r1,r2,h,mat,segments=12){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;m.userData.ownedGeo=true;parent.add(m);return m;}
let buildTag=null; // colliders/interactables created while building the village layout carry this tag
function addCircleCollider(x,z,r,height=1){const c={circle:true,tag:buildTag,x,z,r,height,bounds:new THREE.Box3(new THREE.Vector3(x-r,0,z-r),new THREE.Vector3(x+r,height,z+r))};colliders.push(c);return c;}
const scenePropBatch=createPropBatch(scene);
let layoutPropBatch=null;
// Fixed pool of 6 real PointLights shared across up to 23 street & house lamps (keeps WebGL fragment shaders fast).
const lampSources=[];
const lightPool=Array.from({length:6},()=>{const l=new THREE.PointLight(0xf0d5a2,0,17,1.65);scene.add(l);return l;});
let lastLightPoolAt=0;
function updateLightPool(force=false){
 const now=performance.now();if(!force&&now-lastLightPoolAt<120)return;lastLightPoolAt=now;
 const ref=started?player.position:camera.position,myH=started?houseAt(currentHouseCount,ref.x,ref.z):0;
 const streetFade=currentWeather==='BLACKOUT'?0:1-Math.max(0,(dayAmount-.65)/.35);
 for(const m of glowMaterials)m.emissiveIntensity=.12+.95*streetFade;
 const ranked=[];
 for(const s of lampSources){
  const eff=currentWeather==='BLACKOUT'?0:s.house?s.intensity:s.intensity*streetFade;
  if(eff<=.05)continue;
  const dx=s.x-ref.x,dz=s.z-ref.z,d2=dx*dx+dz*dz;
  if(d2>1156)continue; // > 34 m away
  ranked.push({s,eff,score:s.house&&s.house===myH?-1:d2});
 }
 ranked.sort((a,b)=>a.score-b.score);
 for(let i=0;i<lightPool.length;i++){
  const l=lightPool[i],pick=ranked[i];
  if(pick){l.position.set(pick.s.x,pick.s.y,pick.s.z);l.color.setHex(pick.s.color);l.intensity=pick.eff;l.distance=pick.s.distance;l.decay=pick.s.decay;}
  else l.intensity=0;
 }
}
function addLamp(x,z,parent=scene){
 cylinder(parent,x,.12,z,.2,.26,.24,mats.stone,10);
 cylinder(parent,x,2.2,z,.05,.07,4.2,mats.iron,10);
 box(parent,x,4.38,z,.34,.07,.34,mats.iron);
 box(parent,x,4.62,z,.26,.42,.26,mats.shade,{cast:false});
 const cap=new THREE.Mesh(new THREE.ConeGeometry(.28,.22,4),mats.iron);cap.position.set(x,4.95,z);cap.rotation.y=Math.PI/4;cap.castShadow=true;cap.userData.ownedGeo=true;parent.add(cap);
 lampSources.push({x,y:4.55,z,color:0xf0d5a2,intensity:42,distance:17,decay:1.65,house:0,userData:{baseIntensity:42}});
 addCircleCollider(x,z,.18,4);
}
const TREE_MODELS=['nature/tree_single_A','nature/tree_single_B','nature/trees_A_large','nature/trees_B_large','nature/trees_A_medium'];
function addTree(x,z,s=1,kind=null){const k=kind??Math.floor(Math.abs(Math.sin(x*12.9+z*78.2))*TREE_MODELS.length)%TREE_MODELS.length;const cluster=k>=2;scenePropBatch.add(TREE_MODELS[k],{x,z,ry:(x*7+z*3)%6.28,s:(cluster?6.5:6)*s});if(Math.abs(x)<42&&Math.abs(z)<42)addCircleCollider(x,z,(cluster?2.6:.45)*s,4);}

// Meeting table: round top, apron, pedestal and eight legs at a believable 0.78 m height.
const table = new THREE.Group(); scene.add(table);
cylinder(table,0,.74,0,TABLE_R,TABLE_R,.08,mats.wood,72);
cylinder(table,0,.64,0,TABLE_R-.28,TABLE_R-.28,.12,mats.darkWood,72);
{const rim=new THREE.Mesh(new THREE.TorusGeometry(TABLE_R,.045,8,72),mats.darkWood);rim.rotation.x=Math.PI/2;rim.position.y=.775;rim.castShadow=true;table.add(rim);}
cylinder(table,0,.33,0,.5,.62,.62,mats.darkWood,24);
cylinder(table,0,.06,0,1.35,1.5,.12,mats.darkWood,32);
for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;box(table,Math.sin(a)*2.75,.33,Math.cos(a)*2.75,.2,.66,.2,mats.darkWood);const r=box(table,Math.sin(a)*1.5,.6,Math.cos(a)*1.5,.12,.1,2.5,mats.darkWood);r.rotation.y=a;}
addCircleCollider(0,0,TABLE_R,.85).top=TABLE_TOP; // top: you can land on it
scenePropBatch.add('village/centrepiece',{y:.782,s:1});

// Face-down role cards dealt in front of every seated player during the role reveal.
const ROLE_COLORS={MAFIA:'#8e2b2b',DOCTOR:'#2f6b4f',DETECTIVE:'#2f4f7a',BODYGUARD:'#6b5a2f',JESTER:'#6b2f6b',CIVILIAN:'#4d4a42'};
function cardTexture(role){const c=document.createElement('canvas');c.width=256;c.height=360;const x=c.getContext('2d');x.fillStyle=role?ROLE_COLORS[role]||'#4d4a42':'#1d2422';x.fillRect(0,0,256,360);x.strokeStyle='#c4a66e';x.lineWidth=10;x.strokeRect(12,12,232,336);x.fillStyle='#e8dcc0';x.textAlign='center';x.textBaseline='middle';if(role){x.font='bold 30px monospace';x.fillText(role,128,180);x.font='16px monospace';x.fillText('MAFIA RG5',128,300);}else{x.font='bold 70px serif';x.fillText('RG5',128,180);}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
const cardBackMat=new THREE.MeshStandardMaterial({map:cardTexture(null),roughness:.8});
const candleAssets={
 saucer:new THREE.CylinderGeometry(.085,.07,.016,12),wax:new THREE.CylinderGeometry(.036,.04,.14,10),wick:new THREE.CylinderGeometry(.005,.005,.026,6),
 flame:new THREE.ConeGeometry(.024,.076,8),halo:new THREE.SphereGeometry(.055,8,8),smoke:new THREE.SphereGeometry(.045,8,8),
 brassMat:new THREE.MeshStandardMaterial({color:0xb88f46,roughness:.45,metalness:.55}),
 waxMat:new THREE.MeshStandardMaterial({color:0xf4ebd6,roughness:.78}),
 wickMat:new THREE.MeshBasicMaterial({color:0x1b1918}),
 flameMat:new THREE.MeshBasicMaterial({color:0xffd46a,fog:false}),
 haloMat:new THREE.MeshBasicMaterial({color:0xff9f38,transparent:true,opacity:.36,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}),
};
const chairSpots=[],chairEntries=[],tableCards=[];
let chairGroup=null,currentChairCount=0;
function buildChairs(n){
 const count=seatCountFor(n);if(count===currentChairCount&&chairGroup)return;currentChairCount=count;
 if(chairGroup){scene.remove(chairGroup);chairGroup.traverse(o=>{if(o.userData?.ownedMat)o.material?.dispose?.();});}
 for(let i=colliders.length-1;i>=0;i--)if(colliders[i].tag==='chairs')colliders.splice(i,1);
 for(let i=interactables.length-1;i>=0;i--)if(interactables[i].chairs)interactables.splice(i,1);
 chairSpots.length=0;chairEntries.length=0;tableCards.length=0;
 chairGroup=new THREE.Group();scene.add(chairGroup);
 const prevTag=buildTag;buildTag='chairs';
 for(let i=0;i<count;i++){
  const sp=seatSpot(i,count),a=sp.a,x=sp.x,z=sp.z;
  chairSpots.push({x,z,a});
  const wrap=new THREE.Group();wrap.position.set(x,0,z);wrap.rotation.y=a+Math.PI;chairGroup.add(wrap);
  const tiltGroup=new THREE.Group();wrap.add(tiltGroup);
  place(tiltGroup,i%2?'furniture/chair_B_wood':'furniture/chair_A_wood',{s:.77});
  const c={rotation:{y:a+Math.PI}};
  Object.assign(addCircleCollider(x,z,CHAIR_R,.95),{top:CHAIR_TOP,seat:i});
  interactables.push({chairs:true,kind:'chair',object:c,label:'Sit at the table',position:new THREE.Vector3(x,.2,z),chair:c,seatIndex:i});
  const card=new THREE.Mesh(new THREE.PlaneGeometry(.26,.36),cardBackMat);card.rotation.x=-Math.PI/2;card.rotation.z=a;card.position.set(Math.sin(a)*(TABLE_R-.55),.79,Math.cos(a)*(TABLE_R-.55));card.visible=false;chairGroup.add(card);tableCards.push(card);
  const cg=new THREE.Group();cg.position.set(Math.sin(a)*(TABLE_R-.24),TABLE_TOP,Math.cos(a)*(TABLE_R-.24));chairGroup.add(cg);
  const saucer=new THREE.Mesh(candleAssets.saucer,candleAssets.brassMat);saucer.position.y=.008;cg.add(saucer);
  const wax=new THREE.Mesh(candleAssets.wax,candleAssets.waxMat);wax.position.y=.085;wax.castShadow=true;cg.add(wax);
  const wick=new THREE.Mesh(candleAssets.wick,candleAssets.wickMat);wick.position.y=.165;cg.add(wick);
  const flame=new THREE.Mesh(candleAssets.flame,candleAssets.flameMat);flame.position.y=.205;cg.add(flame);
  const halo=new THREE.Mesh(candleAssets.halo,candleAssets.haloMat);halo.position.y=.205;cg.add(halo);
  const smokeMat=new THREE.MeshBasicMaterial({color:0xd2dae6,transparent:true,opacity:0,depthWrite:false});
  const smoke=new THREE.Mesh(candleAssets.smoke,smokeMat);smoke.position.y=.19;smoke.userData.ownedMat=true;cg.add(smoke);
  chairEntries.push({index:i,tiltGroup,flame,halo,smoke,snuffed:false,snuffedAt:0,tilt:0});
 }
 buildTag=prevTag;
 updateTableCards();
}
function updateTableSeats(dt){
 const st=latestGameState,ph=st?.phase||'LOBBY',inMatch=!['LOBBY','RESULTS'].includes(ph),now=performance.now();
 const deadSeats=new Set();
 if(inMatch&&activeRoom){
  for(const p of activeRoom.players){
   if(!Number.isInteger(p.homeSeat))continue;
   if((doomed&&doomed.id===p.id)||(lastWords&&lastWords.id===p.id&&now<lastWords.until))continue;
   const gs=st?.players?.find(x=>x.id===p.id);
   if(gs&&gs.alive===false)deadSeats.add(p.homeSeat);
  }
 }
 for(const c of chairEntries){
  const want=deadSeats.has(c.index);
  if(want&&!c.snuffed){c.snuffed=true;c.snuffedAt=now;}
  else if(!want&&c.snuffed){c.snuffed=false;c.smoke.material.opacity=0;}
  c.flame.visible=c.halo.visible=!c.snuffed;
  if(!c.snuffed){const f=1+Math.sin(now/95+c.index*2.1)*.13;c.flame.scale.set(1,f,1);c.halo.scale.setScalar(.92+f*.12);}
  else{const age=(now-c.snuffedAt)/2200;if(age<1){c.smoke.position.y=.19+age*.48;c.smoke.scale.setScalar(.8+age*1.8);c.smoke.material.opacity=(1-age)*.45;}else c.smoke.material.opacity=0;}
  c.tilt=damp(c.tilt,c.snuffed?-.32:0,7,dt);
  c.tiltGroup.rotation.x=c.tilt;c.tiltGroup.position.z=c.tilt*.42;
 }
}
function updateTableCards(){const show=latestGameState?.phase==='ROLE_CONFIRMATION';const used=new Set();if(show&&activeRoom){for(const p of activeRoom.players)if(p.sitting&&p.seatIndex!=null&&p.id!==selfId)used.add(p.seatIndex);}
 for(let i=0;i<tableCards.length;i++){const card=tableCards[i];const mine=show&&seatedIndex===i&&myRole;card.visible=show&&(used.has(i)||mine);card.material=mine?(card.userData.roleMat?.userData.role===myRole?card.userData.roleMat:(card.userData.roleMat=Object.assign(new THREE.MeshStandardMaterial({map:cardTexture(myRole),roughness:.8}),{userData:{role:myRole}}))):cardBackMat;}}
function seatWorld(i){const sp=seatSpot(i,currentChairCount||6);return new THREE.Vector3(sp.x,0,sp.z);}
function seatExit(i){const sp=seatSpot(i,currentChairCount||6);return new THREE.Vector3(sp.exit.x,0,sp.exit.z);}

// A physical village noticeboard carries the public death and match reports.
let noticeCtx=null, noticeTexture=null;
let noticeGroup=null,noticeItem=null;
function createNoticeboard(){const g=new THREE.Group();noticeGroup=g;scene.add(g);box(g,-.95,1.55,0,.16,3.1,.18,mats.darkWood);box(g,.95,1.55,0,.16,3.1,.18,mats.darkWood);box(g,0,2.55,0,2.15,1.65,.2,mats.darkWood);const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;noticeCtx=canvas.getContext('2d');noticeTexture=new THREE.CanvasTexture(canvas);const poster=new THREE.Mesh(new THREE.PlaneGeometry(1.92,1.42),new THREE.MeshBasicMaterial({map:noticeTexture,transparent:false}));poster.position.set(0,2.55,.112);g.add(poster);noticeItem={kind:'noticeboard',position:new THREE.Vector3()};interactables.push(noticeItem);updateDeathBoard('VILLAGE NOTICEBOARD','No reports have been posted.');}
function updateDeathBoard(title,detail){if(!noticeCtx||!noticeTexture)return;noticeCtx.fillStyle='#171c19';noticeCtx.fillRect(0,0,640,480);noticeCtx.strokeStyle='#b59b72';noticeCtx.lineWidth=8;noticeCtx.strokeRect(18,18,604,444);noticeCtx.fillStyle='#cbb58c';noticeCtx.font='bold 34px monospace';noticeCtx.textAlign='center';noticeCtx.fillText('MAFIA RG5',320,92);noticeCtx.strokeStyle='#6f624a';noticeCtx.lineWidth=2;noticeCtx.beginPath();noticeCtx.moveTo(70,122);noticeCtx.lineTo(570,122);noticeCtx.stroke();noticeCtx.fillStyle='#e6e0d4';noticeCtx.font='bold 28px monospace';noticeCtx.fillText(String(title||'VILLAGE REPORT').toUpperCase().slice(0,28),320,205);noticeCtx.fillStyle='#bdb5a3';noticeCtx.font='22px monospace';const words=String(detail||'').split(' ');let line='',y=270;for(const word of words){const next=line?`${line} ${word}`:word;if(noticeCtx.measureText(next).width>500){noticeCtx.fillText(line,320,y);line=word;y+=38;}else line=next;}if(line)noticeCtx.fillText(line,320,y);noticeCtx.fillStyle='#8e866f';noticeCtx.font='16px monospace';noticeCtx.fillText(`POSTED · ${new Date().toLocaleDateString()}`,320,420);noticeTexture.needsUpdate=true;}
createNoticeboard();

// Player houses arranged around the village, each with one obvious front door facing the path.
const HDOOR=HOUSE_DOOR;
let houseKit=null;
const houseInfos=[];
function addRotatedCollider(x,z,w,d,angle,height=3.8){
 // Keep the true oriented footprint for movement collision. The AABB is only
 // used by camera/audio ray tests; using it for movement used to seal diagonal doorways.
 const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
 const bw=w*c+d*s,bh=w*s+d*c;
 const bounds=new THREE.Box3(new THREE.Vector3(x-bw/2,0,z-bh/2),new THREE.Vector3(x+bw/2,height,z+bh/2));
 const collider={obb:true,tag:buildTag,x,z,halfW:w/2,halfD:d/2,angle,height,bounds};
 colliders.push(collider);return collider;
}
function addHouseCollider(hx,hz,localX,localZ,w,d,angle,height=3.8){const offset=new THREE.Vector3(localX,0,localZ).applyAxisAngle(new THREE.Vector3(0,1,0),angle);return addRotatedCollider(hx+offset.x,hz+offset.z,w,d,angle,height);}
function localHousePoint(x,z,localX,localZ,angle){const offset=new THREE.Vector3(localX,0,localZ).applyAxisAngle(new THREE.Vector3(0,1,0),angle);return new THREE.Vector3(x+offset.x,0,z+offset.z);}
function houseInfo(index){return houseInfos.find(h=>h.index===index)||houseInfos[0]||{x:0,z:HOUSE.ring,angle:Math.PI};}
function houseWorld(index,lx,lz){const h=houseInfo(index);return localHousePoint(h.x,h.z,lx,lz,h.angle);}
let paintedHome=null;
function refreshPlaques(){if(paintedHome===`${homeHouse}|${playerName}`)return;paintedHome=`${homeHouse}|${playerName}`;for(const h of houseInfos)h.paint?.();}
function houseYaw(index){return houseInfo(index).angle;}
function intersectCollider(ray,collider,target){
 if(collider.enabled===false)return null;
 if(collider.circle){
  const ox=ray.origin.x-collider.x,oz=ray.origin.z-collider.z,dx=ray.direction.x,dz=ray.direction.z,a=dx*dx+dz*dz;
  if(a<1e-8)return null;
  const b=2*(ox*dx+oz*dz),cc=ox*ox+oz*oz-collider.r*collider.r,disc=b*b-4*a*cc;if(disc<0)return null;
  const sq=Math.sqrt(disc);let t=(-b-sq)/(2*a);if(t<0)t=(-b+sq)/(2*a);if(t<0)return null;
  const y=ray.origin.y+ray.direction.y*t;if(y>collider.height||y<0)return null;
  return target.set(ray.origin.x+dx*t,y,ray.origin.z+dz*t);
 }
 if(!collider.obb)return ray.intersectBox(collider,target);
 const c=Math.cos(collider.angle),sn=Math.sin(collider.angle),dx=ray.origin.x-collider.x,dz=ray.origin.z-collider.z;
 const localOrigin=new THREE.Vector3(dx*c-dz*sn,ray.origin.y,dz*c+dx*sn);
 const localDirection=new THREE.Vector3(ray.direction.x*c-ray.direction.z*sn,ray.direction.y,ray.direction.z*c+ray.direction.x*sn).normalize();
 const localHit=new THREE.Vector3();const hit= new THREE.Ray(localOrigin,localDirection).intersectBox(new THREE.Box3(new THREE.Vector3(-collider.halfW,0,-collider.halfD),new THREE.Vector3(collider.halfW,collider.height||3.8,collider.halfD)),localHit);
 if(!hit)return null;target.set(collider.x+hit.x*c+hit.z*sn,hit.y,collider.z-hit.x*sn+hit.z*c);return target;
}
function createHouse(index,x,z,angle,parent=scene){
 const dz=HOUSE.D/2;
 const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=angle;g.userData.houseIndex=index;parent.add(g);
 houseInfos.push({index,x,z,angle});
 // ---- Shell: modular CC0 walls, roof, windows, shutters, door (see src/house.js) ---------
 let hinge,backWindows=[],glass=null;
 if(houseKit){({hinge,backWindows,glass}=buildHouseVisual(g,houseKit,index));}
 else{hinge=new THREE.Group();hinge.position.set(HDOOR.hingeX,0,HDOOR.z);g.add(hinge);}
 // Plaque beside the door: house number, or your own name on your own house (only you see that)
 {const cv=document.createElement('canvas');cv.width=256;cv.height=96;const cx=cv.getContext('2d'),tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=8;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(.8,.3),new THREE.MeshStandardMaterial({map:tx,roughness:.8}));sign.position.set(0,2.72,dz+.14);sign.userData.ownedGeo=true;g.add(sign);
  houseInfos[houseInfos.length-1].paint=()=>{const mine=index===homeHouse;cx.fillStyle=mine?'#4a3413':'#2c231a';cx.fillRect(0,0,256,96);cx.strokeStyle=mine?'#ffd98a':'#c4a66e';cx.lineWidth=6;cx.strokeRect(5,5,246,86);cx.fillStyle=mine?'#ffe9b8':'#e3cc9c';cx.textAlign='center';cx.textBaseline='middle';cx.font=`600 ${mine?38:54}px 'Lilita One', sans-serif`;cx.fillText(mine?playerName.toUpperCase().slice(0,12):String(index).padStart(2,'0'),128,50,226);tx.needsUpdate=true;sign.scale.setScalar(mine?1.45:1);};
  houseInfos[houseInfos.length-1].paint();}
 // ---- Bedroom (CC0 furniture, instanced across all houses) ----------------------------------
 const putLocal=(path,{x:lx=0,y:ly=0,z:lz=0,ry=0,s=0.77,shadow=true}={})=>{const wp=localHousePoint(x,z,lx,lz,angle);layoutPropBatch.add(path,{x:wp.x,y:ly,z:wp.z,ry:angle+ry,s,shadow});};
 putLocal('furniture/bed_single_A',{x:BED.x,z:BED.z,shadow:false});
 putLocal('furniture/table_small',{x:-.75,z:-2.25,s:.62,shadow:false});putLocal('furniture/lamp_table',{x:-.75,y:.48,z:-2.25,s:.55,shadow:false});
 putLocal('furniture/cabinet_medium_decorated',{x:1.55,z:-2.3,shadow:false});
 putLocal('furniture/table_small',{x:2.25,z:.1,shadow:false});putLocal('furniture/chair_A_wood',{x:1.5,z:.1,ry:Math.PI/2,shadow:false});putLocal('furniture/book_set',{x:2.25,y:.8,z:.1,ry:.3,s:.6,shadow:false});
 putLocal('furniture/rug_oval_A',{x:.3,z:.6,ry:Math.PI/2,s:.9,shadow:false});
 putLocal('furniture/lamp_standing',{x:-2.3,z:2.25,shadow:false});
 putLocal('furniture/shelf_A_small',{x:-2.62,y:1.6,z:-1.95,ry:Math.PI/2,shadow:false});
 // Outside clutter so houses don't look copy-pasted
 putLocal(`village/${styleOf(index).item}`,{x:index%2?2.55:-2.5,z:dz+.58,s:1});
 // ---- Interior light + switch (served from the shared PointLight pool) ---------------------
 const lampPos=localHousePoint(x,z,0,0,angle);const lamp={x:lampPos.x,y:2.45,z:lampPos.z,color:0xffc98a,intensity:14,distance:11,decay:1.6,house:index,userData:{baseIntensity:14}};lampSources.push(lamp);
 const lampObj={layout:true,kind:'lamp',house:index,light:lamp,open:true,position:localHousePoint(x,z,1.15,dz-.45,angle),label:'Light switch',glass};interactables.push(lampObj);houseLamps.push(lampObj);
 // ---- Back windows: shutters open/close (evidence) -----------------------------------------
 for(const bw of backWindows){const windowObj={layout:true,kind:'window',house:index,side:bw.localX,shOpen:bw.open,shClosed:bw.closed,open:false,position:localHousePoint(x,z,bw.localX,-2.25,angle)};interactables.push(windowObj);windowObjects.push(windowObj);}
 // ---- Door ---------------------------------------------------------------------------------
 const doorPos=localHousePoint(x,z,0,dz,angle);
 const doorObj={layout:true,kind:'door',object:hinge,door:hinge,open:false,house:index,label:`Open House ${String(index).padStart(2,'0')}`,position:doorPos,angle:0,target:0};
 doorObj.closedCollider=addHouseCollider(x,z,0,WALL.c,HDOOR.width+.04,.16,angle,HDOOR.height);
 doorObj.openCollider=addHouseCollider(x,z,HDOOR.hingeX-.07,HDOOR.z-HDOOR.width/2,.1,HDOOR.width,angle,HDOOR.height);doorObj.openCollider.enabled=false;
 interactables.push(doorObj);doors.push(doorObj);
 interactables.push({layout:true,kind:'bed',house:index,position:localHousePoint(x,z,BED.x+BED.w/2,BED.z,angle),label:'Lie down and sleep'});
 // ---- Collision: furniture + walls (doorway stays a real gap) -------------------------------
 for(const f of FURNITURE)addHouseCollider(x,z,f.x,f.z,f.w,f.d,angle,f.h).top=f.top;
 {const p=localHousePoint(x,z,1.5,.1,angle);addCircleCollider(p.x,p.z,.28,.95);}
 {const p=localHousePoint(x,z,-2.3,2.25,angle);addCircleCollider(p.x,p.z,.25,1.9);}
 const T=.36,wc=dz-.15;
 addHouseCollider(x,z,0,-wc,HOUSE.W,T,angle);
 for(const sd of [-1,1])addHouseCollider(x,z,sd*wc,0,T,HOUSE.D,angle);
 const sideSpan=(HOUSE.W-HDOOR.width)/2;
 for(const sd of [-1,1])addHouseCollider(x,z,sd*(HDOOR.width/2+sideSpan/2),wc,sideSpan,T,angle);
 {const p=localHousePoint(x,z,index%2?2.55:-2.5,dz+.58,angle);addCircleCollider(p.x,p.z,.42,.9).top=.68;}
 // Low stone porch step outside the front door (walkable & jumpable, never blocks the doorway)
 box(g,PORCH_STEP.x,PORCH_STEP.top/2,PORCH_STEP.z,PORCH_STEP.w,PORCH_STEP.top,PORCH_STEP.d,mats.cobble,{tile:.5});
 return g;
}
// Benches, flowers, barrels, woodpiles and carts between the houses (shared with server in shared/world.js).
function dressVillage(n,slots){
 for(const p of villageProps(n)){
  layoutPropBatch.add(`village/${p.name}`,{x:p.x,z:p.z,ry:p.ry,s:1});
  const c=p.collider;
  if(c){const col=c.r?addCircleCollider(c.x,c.z,c.r,c.h):addRotatedCollider(c.x,c.z,c.w,c.d,c.angle,c.h);if(c.top)col.top=c.top;}
 }
 for(let i=1;i<slots;i++){const a=(i+.5)*Math.PI*2/slots,p=[Math.sin(a)*11,Math.cos(a)*11];
  layoutPropBatch.add('village/basket',{x:p[0]+Math.cos(a)*.18,y:3.56,z:p[1]-Math.sin(a)*.18,ry:a,s:1});}
}
const houseRadius=HOUSE.ring;
// The village has exactly one house per player. Rebuilt whenever that number changes.
let layoutGroup=null,currentHouseCount=0;
function buildVillage(n){
 n=Math.max(1,Math.min(12,n|0));if(n===currentHouseCount)return;currentHouseCount=n;
 if(layoutPropBatch){layoutPropBatch.dispose();layoutPropBatch=null;}
 if(layoutGroup){scene.remove(layoutGroup);layoutGroup.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.geometry&&o.userData.ownedGeo)o.geometry.dispose();if(o.material?.map?.isCanvasTexture){o.material.map.dispose();o.material.dispose();}});}
 for(let i=colliders.length-1;i>=0;i--)if(colliders[i].tag==='layout')colliders.splice(i,1);
 for(let i=interactables.length-1;i>=0;i--)if(interactables[i].layout)interactables.splice(i,1);
 for(const l of houseLamps)l.glass?.dispose();doors.length=0;windowObjects.length=0;houseLamps.length=0;houseInfos.length=0;lampSources.length=0;
 layoutGroup=new THREE.Group();scene.add(layoutGroup);layoutPropBatch=createPropBatch(layoutGroup);buildTag='layout';
 for(let i=0;i<n;i++){const a=i*Math.PI*2/n;createHouse(i+1,Math.sin(a)*houseRadius,Math.cos(a)*houseRadius,a+Math.PI,layoutGroup);}
 // Street lamps and the noticeboard sit between paths, never on one.
 const slots=Math.max(n,4);
 for(let i=0;i<slots;i++){const a=(i+.5)*Math.PI*2/slots;if(i===0){const nx=Math.sin(a)*10.5,nz=Math.cos(a)*10.5;noticeGroup.position.set(nx,0,nz);noticeGroup.rotation.y=a+Math.PI;addRotatedCollider(nx,nz,2.2,.3,a+Math.PI);const f=localHousePoint(nx,nz,0,1.35,a+Math.PI);noticeItem.position.set(f.x,0,f.z);continue;}addLamp(Math.sin(a)*11,Math.cos(a)*11,layoutGroup);}
 {const w=wellSpot(n);place(layoutGroup,'props/well',{x:w.x,z:w.z,ry:.6,s:3.2});addCircleCollider(w.x,w.z,WELL_R,2).top=WELL_TOP;}
 dressVillage(n,slots);
 layoutPropBatch.build();
 buildTag=null;
 buildChairs(n);
 paintGround();grass.plant(n);halos.place(lampSources.filter(l=>!l.house));
 if(activeRoom){applyDoorStates(activeRoom.doors);applyWorldObjects(activeRoom);}
 updateLightPool(true);
}
// Things that stand on the ground darken it a little where they touch it.
function shineGround(){ground.shine(currentHouseCount,new Set(houseLamps.filter(l=>!l.open).map(l=>l.house)),lampSources.filter(l=>!l.house));}
function paintGround(){shineGround();ground.paint(currentHouseCount,colliders.filter(c=>c.circle&&c.r!==TABLE_R).map(c=>({x:c.x,z:c.z,r:c.r*1.5+.45})));}
buildVillage(6);
loadHouseKit().then(k=>{houseKit=k;const n=currentHouseCount||6;currentHouseCount=0;buildVillage(n);}).catch(e=>console.error('house kit failed',e));
function insideHouse(p){for(const h of houseInfos){const dx=p.x-h.x,dz=p.z-h.z,c=Math.cos(h.angle),s=Math.sin(h.angle);const lx=dx*c-dz*s,lz=dx*s+dz*c;if(Math.abs(lx)<HOUSE.W/2-.05&&Math.abs(lz)<HOUSE.D/2-.05)return true;}return false;}

// Forest perimeter, undergrowth and village lamps
const rand01=(()=>{let s=1234567;return()=> (s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;})();
for(let i=0;i<34;i++){const a=i/34*Math.PI*2+rand01()*.05;addTree(Math.sin(a)*40,Math.cos(a)*40,.9+rand01()*.35,2+(i%3));}
for(let i=0;i<26;i++){const a=(i+.5)/26*Math.PI*2;const r=33.5+rand01()*2.5;addTree(Math.sin(a)*r,Math.cos(a)*r,.85+rand01()*.4,i%2);}
for(let i=0;i<30;i++){const a=rand01()*Math.PI*2,r=46+rand01()*14;scenePropBatch.add(TREE_MODELS[2+(i%3)],{x:Math.sin(a)*r,z:Math.cos(a)*r,ry:rand01()*6,s:7+rand01()*2,shadow:false});}

{ // rocks keep the ground from reading as a flat plane
 const clearOf=(x,z)=>{const r=Math.hypot(x,z);if(r<30)return false;if(Math.hypot(x-Math.sin(7*Math.PI/8)*32.5,z-Math.cos(7*Math.PI/8)*32.5)<8)return false;return true;};
 let placed=0;while(placed<26){const a=rand01()*Math.PI*2,r=30+rand01()*7;const px=Math.sin(a)*r,pz=Math.cos(a)*r;if(!clearOf(px,pz))continue;const s=.5+rand01()*.7;
  {const rk=['nature/rock_single_A','nature/rock_single_B','nature/rock_single_C'][placed%3];scenePropBatch.add(rk,{x:px,z:pz,ry:rand01()*6,s:4.5*s});addCircleCollider(px,pz,.6*s,.5);}
  placed++;}
 scenePropBatch.build();paintGround();
}

// Characters are animated CC0 models (src/avatar.js); the local player and every remote player use them.
const localCharacter=createCharacter('Guest',0x394845);
const player=localCharacter.root;scene.add(player);
const head=localCharacter.head;
const lantern=new THREE.SpotLight(0xffe1ad,38,19,Math.PI/6,.38,1.25);lantern.position.set(0,1.45,.3);lantern.target.position.set(0,1.0,6);player.add(lantern,lantern.target);
const lanternGlow=new THREE.PointLight(0xffdca2,3.2,4);lanternGlow.position.set(0,1.5,.4);player.add(lanternGlow);
player.position.set(0,0,9);player.rotation.y=Math.PI;
let yaw=0,pitch=0,mouseSensitivity=(()=>{try{return Number(localStorage.getItem('rg5.sens'))||.0022;}catch{return .0022;}})();
function ensureAudio(){if(!audioEnabled)return null;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;if(!audioContext)audioContext=new AC();sfx.loadSounds(audioContext);if(audioContext.state==='suspended')audioContext.resume();return audioContext;}catch{return null;}}
function surfaceAt(x,z,y=0){const si=standInfo(currentHouseCount,x,z);if(si.surface&&(y>=si.top-.18||si.top<=PORCH_STEP.top))return si.surface;if(Math.hypot(x,z)<7)return 'STONE';for(const h of houseInfos){if(Math.hypot(x-h.x,z-h.z)<4.2)return 'WOOD';const a=h.angle-Math.PI,along=x*Math.sin(a)+z*Math.cos(a),lat=Math.abs(x*Math.cos(a)-z*Math.sin(a));if(lat<1.2&&along>6.5&&along<21)return 'GRAVEL';}return 'GRASS';}
function soundOccluded(from,to){const delta=to.clone().sub(from),distance=delta.length();if(distance<.1)return false;const ray=new THREE.Ray(from.clone(),delta.normalize()),hit=new THREE.Vector3();for(const collider of colliders){if(collider.top)continue;const point=intersectCollider(ray,collider,hit);if(point&&point.distanceTo(from)<distance-.7)return true;}return false;}
// Sight at night: same room, or no wall, closed door or tree in between. Beds and other low furniture never hide anyone.
function canSeeAtNight(at){const from=player.position,d=from.distanceTo(at);if(d>16)return false;const mine=houseAt(currentHouseCount,from.x,from.z);if(mine&&mine===houseAt(currentHouseCount,at.x,at.z))return true;
 const ray=new THREE.Ray(new THREE.Vector3(from.x,1,from.z),new THREE.Vector3(at.x-from.x,0,at.z-from.z).normalize()),hit=new THREE.Vector3();
 for(const c of colliders){if((c.height??3)<1.9)continue;const p=intersectCollider(ray,c,hit);if(p&&Math.hypot(p.x-from.x,p.z-from.z)<d-.3)return false;}return true;}
// Where this player hears from: the living at their body, the dead wherever they fly.
const ears=()=>isLocalAlive()?player.position:camera.position;
const earsInside=()=>{const e=ears();return e.y<WALL_H&&Boolean(houseAt(currentHouseCount,e.x,e.z));};
// Which side something is on, for whoever looks through the camera: -1 is left, 1 is right.
function sideOf(p){const from=ears(),dx=p.x-from.x,dz=p.z-from.z;return .8*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(1.5,Math.hypot(dx,dz));}
const nightVals={fog:new THREE.Color(0x26343a),hemi:1.35,amb:.38,moon:1.5,flash:0,dark:false};
const DAY={top:new THREE.Color(0x3f7cc4),bottom:new THREE.Color(0xc3dcea),fog:new THREE.Color(0xb4cbd6),sun:new THREE.Color(0xffe9c4),sky:new THREE.Color(0xc4dcff),earth:new THREE.Color(0x77704a)};
const NIGHT={top:new THREE.Color(0x0a1526),bottom:new THREE.Color(0x2e4258),moon:new THREE.Color(0xb4ccf2),sky:new THREE.Color(0xb6cbe6),earth:new THREE.Color(0x4a5550)},DUSK={light:new THREE.Color(0xffa468),fog:new THREE.Color(0x8a7168)};
const SUN_POS=new THREE.Vector3(36,42,24),MOON_POS=new THREE.Vector3(-25,35,15);
function dayTarget(){const ph=latestGameState?.phase;if(!ph||['LOBBY','ROLE_CONFIRMATION','MORNING','DISCUSSION','VOTING','ROUND_COMPLETE','RESULTS'].includes(ph))return 1;if(ph==='RETURN_HOME')return .25;return 0;}
const lastWordsSpot=new THREE.SpotLight(0xffe096,0,22,Math.PI/6,.48,1.15);lastWordsSpot.position.set(0,9.5,0);scene.add(lastWordsSpot,lastWordsSpot.target);
let lastWords=null,lwDim=0;
function updateDayNight(dt){
 dayAmount+=(dayTarget()-dayAmount)*(1-Math.exp(-dt*.7));
 const d=dayAmount*(nightVals.dark?.55:1),n=1-dayAmount,dim=1-lwDim;
 const dusk=duskAmount(d)*(nightVals.dark?.3:1),gloom=currentWeather==='CLEAR'?0:currentWeather==='STORM'?1:.7;
 skyTop.lerpColors(NIGHT.top,DAY.top,d);skyLow.lerpColors(NIGHT.bottom,DAY.bottom,d);sky.set(skyTop,skyLow,d,SUN_POS,gloom);
 scene.fog.color.lerpColors(nightVals.fog,DAY.fog,d).lerp(DUSK.fog,dusk*.35);scene.background.copy(scene.fog.color);
 hemi.intensity=(nightVals.hemi+(1.75-nightVals.hemi)*d)*dim;hemi.color.lerpColors(NIGHT.sky,DAY.sky,d);hemi.groundColor.lerpColors(NIGHT.earth,DAY.earth,d);
 ambientFill.intensity=(nightVals.amb+(.5-nightVals.amb)*d)*dim;
 moon.intensity=(nightVals.moon+(4.4-nightVals.moon)*d)*dim+nightVals.flash;moon.color.lerpColors(NIGHT.moon,DAY.sun,d).lerp(DUSK.light,dusk*.7);moon.position.lerpVectors(MOON_POS,SUN_POS,d);
 renderer.toneMappingExposure=1.25-.2*d;
 post.strength=.05+.13*n;
 const lampsOn=currentWeather==='BLACKOUT'?0:1;mats.shade.emissiveIntensity=lampsOn*1.2;halos.set(lampsOn*Math.min(1,n*1.6),currentWeather==='FOG'?1:['RAIN','STORM'].includes(currentWeather)?.5:0);
 ground.lit=lampsOn*n;ground.day=d*(1-gloom);post.night=n;
 // Lit rooms glow through their windows. From inside, the panes stay clear.
 const inside=houseAt(currentHouseCount,camera.position.x,camera.position.z);
 for(const l of houseLamps)if(l.glass)l.glass.emissiveIntensity=l.open&&l.house!==inside?lampsOn*n*1.5:0;
}
const skyTop=new THREE.Color(),skyLow=new THREE.Color();
function setWeather(weather){const nextWeather=weather||'CLEAR';if(nextWeather===currentWeather)return;currentWeather=nextWeather;nightVals.flash=0;stormFlashTimer=0;const dark=['BLACKOUT','STORM'].includes(currentWeather);scene.fog.density=currentWeather==='FOG'?.012:currentWeather==='RAIN'?.008:.006;nightVals.fog.set(currentWeather==='FOG'?0x55605f:0x26343a);nightVals.hemi=currentWeather==='BLACKOUT'?1:dark?.8:1.35;nightVals.amb=currentWeather==='BLACKOUT'?.22:dark?.36:.42;nightVals.moon=currentWeather==='BLACKOUT'?.35:dark?.85:1.5;nightVals.dark=dark;for(const s of lampSources){const lampObj=s.house?houseLamps.find(l=>l.light===s):null;s.intensity=currentWeather==='BLACKOUT'||(lampObj&&!lampObj.open)?0:s.userData.baseIntensity;}updateLightPool(true);}
function updateWeather(dt){if(currentWeather==='STORM'){stormFlashTimer+=dt;if(stormFlashTimer>12){thunder(audioEnabled?audioContext:null,{asleep:isSleeping,inside:earsInside()});nightVals.flash=ui.comfort.reduce?.4:4;stormFlashTimer=-.25;}else if(stormFlashTimer>0)nightVals.flash=0;}rain.update(dt,currentWeather,camera.position,houseAt(currentHouseCount,camera.position.x,camera.position.z)>0);if(!ui.comfort.reduce)blowWind(dt);}
function addEvidence(record){if(record)ui.addEvidence(record);}
const SEAT_SIGNS={WAVE:'👋',POINT:'👉',RAISE_HAND:'✋',SHRUG:'🤷',NO:'🙅',CLAP:'👏',LAUGH:'😂',DAB:'🙇'};
function showGesture(playerId,gesture){const remote=remotePlayers.get(playerId);if(remote){if(remote.mode==='sit'&&SEAT_SIGNS[gesture]){const base=remote.root.userData.playerName;remote.character.setName(`${SEAT_SIGNS[gesture]} ${base}`);clearTimeout(remote.signTimer);remote.signTimer=setTimeout(()=>remote.character.setName(remote.root.userData.playerName),3000);}remote.gesture=gesture;remote.gestureUntil=performance.now()+(SONG_NAMES.includes(gesture)?DANCE_MS:1900);}}
function showToast(message,ms=2300){toastEl.textContent=message;toastEl.classList.add('show');clearTimeout(showToast.t);showToast.t=setTimeout(()=>toastEl.classList.remove('show'),ms);}
// The role card and the vote need the cursor. At night everyone awake may walk: click the village to look around, Tab brings the cursor back.
function needsCursor(){return !gamePanel.classList.contains('hidden')&&(!document.querySelector('#confirmRoleBtn').classList.contains('hidden')&&latestGameState?.phase==='ROLE_CONFIRMATION'||gameTargetList.children.length>0&&latestGameState?.phase!=='NIGHT_ACTIONS'||latestGameState?.phase==='RESULTS'&&!nextRoundBtn.classList.contains('hidden'));}
function requestMouseLock(){if(ui.panelOpen()||needsCursor())return;try{const request=renderer.domElement.requestPointerLock?.();request?.catch?.(()=>{});}catch{/* Browser requires a fresh click; the HUD prompts the player to click the world. */}}
function setLocation(){const p=spec.on&&!isLocalAlive()?spec.pos:player.position;let name='Village';for(const h of houseInfos){if(Math.hypot(p.x-h.x,p.z-h.z)<5.8){name=`House ${String(h.index).padStart(2,'0')}${h.index===homeHouse?' (yours)':''}`;break;}}if(Math.hypot(p.x-noticeGroup.position.x,p.z-noticeGroup.position.z)<3)name='Noticeboard';document.querySelector('#locationName').textContent=name;}
function isLocalAlive(){if(!latestGameState||latestGameState.phase==='LOBBY')return true;return latestGameState.players?.find(p=>p.id===selfId)?.alive!==false;}
function isSeatOccupied(i){for(const r of remotePlayers.values()){if(r.mode==='sit'&&r.seatIndex===i&&!r.eliminated)return true;}return false;}
function trailsOn(){return Boolean((activeRoom?.game?.settings||latestGameState?.settings)?.footprints);}
function bedUsable(){const ph=latestGameState?.phase,walk=(activeRoom?.game?.settings||latestGameState?.settings)?.infiltration!==false;return ph==='RETURN_HOME'&&!isSleeping||(ph==='NIGHT_ACTIONS'&&!isSleeping&&((myRole==='DETECTIVE'&&walk)||(['MAFIA','DOCTOR','BODYGUARD'].includes(myRole)&&actionWasSubmitted)));}
// Distance from the player to the edge of the bed in a given house (house-local, so any side works).
function bedDistance(house){const h=houseInfo(house),dx=player.position.x-h.x,dz=player.position.z-h.z,c=Math.cos(h.angle),sn=Math.sin(h.angle);const lx=dx*c-dz*sn,lz=dx*sn+dz*c;return Math.hypot(Math.max(Math.abs(lx-BED.x)-BED.w/2,0),Math.max(Math.abs(lz-BED.z)-BED.d/2,0));}
function killTarget(){
 if(latestGameState?.phase!=='NIGHT_ACTIONS'||myRole!=='MAFIA'||isSleeping||cine||actionWasSubmitted)return null;
 for(const t of mafiaTargetHomes){if(!t.house||mafiaTeammateIds.includes(t.id)||t.id===selfId)continue;const p=latestGameState.players?.find(x=>x.id===t.id);if(!p?.alive||!insideHouse(player.position))continue;if(bedDistance(t.house)<1.1)return {kind:'kill',id:t.id,name:p.name,house:t.house};}
 return null;
}
function protectTarget(){
 if(latestGameState?.phase!=='NIGHT_ACTIONS'||!['DOCTOR','DETECTIVE','BODYGUARD'].includes(myRole)||isSleeping||cine||actionWasSubmitted||(activeRoom?.game?.settings||latestGameState?.settings)?.infiltration===false)return null;
 let best=null,bd=3.4;
 for(const t of mafiaTargetHomes){if(!t.house||t.id===selfId)continue;const p=latestGameState.players?.find(x=>x.id===t.id);if(!p?.alive)continue;const door=houseWorld(t.house,0,HOUSE.D/2),d=Math.hypot(player.position.x-door.x,player.position.z-door.z);if(d<bd){bd=d;best={kind:myRole==='DETECTIVE'?'investigate':'protect',id:t.id,name:p.name,house:t.house};}}
 return best;
}
function nearestInteractable(){
 let best=null,bestScore=Infinity;
 const victim=killTarget()||protectTarget();if(victim)return victim;
 const viewForward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
 const origin=new THREE.Vector3(player.position.x,1.35,player.position.z);
 for(const item of interactables){
  if(item.kind==='chair'&&(poseMode==='sit'||isSeatOccupied(item.seatIndex)||chairEntries[item.seatIndex]?.snuffed||['RETURN_HOME','NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(latestGameState?.phase)))continue;
  if(item.kind==='bed'){
   if(item.house!==homeHouse||!bedUsable())continue;
   const h=houseInfo(item.house),dx0=player.position.x-h.x,dz0=player.position.z-h.z,c=Math.cos(h.angle),sn=Math.sin(h.angle);
   const lx=dx0*c-dz0*sn,lz=dx0*sn+dz0*c; // world -> house local
   const qx=Math.max(Math.abs(lx-BED.x)-BED.w/2,0),qz=Math.max(Math.abs(lz-BED.z)-BED.d/2,0),dr=Math.hypot(qx,qz);
   if(dr<1.3){best=item;bestScore=-1;break;}
   continue;
  }
  if((item.kind==='window'||item.kind==='lamp')&&latestGameState?.phase==='NIGHT_ACTIONS'&&myRole==='MAFIA'&&!actionWasSubmitted&&item.kind==='window')continue;
  const pos=item.position??item.object.getWorldPosition(new THREE.Vector3());
  const dx=pos.x-player.position.x,dz=pos.z-player.position.z,d=Math.hypot(dx,dz);
  const maxDistance=item.kind==='noticeboard'?2.8:item.kind==='door'?3.25:item.kind==='bed'?2.0:item.kind==='chair'?2.3:1.7;
  if(d>maxDistance||(d<.05&&item.kind!=='door'))continue;const atDoor=item.kind==='door'&&d<1.15;
  const direction=new THREE.Vector3(dx,0,dz).normalize();
  // Require the player to face the object. This prevents E from selecting a door behind a wall.
  const facing=viewForward.dot(direction);
  if(!atDoor&&facing<(item.kind==='door'?.2:item.kind==='chair'?.3:item.kind==='noticeboard'?.1:.82))continue;
  const target=new THREE.Vector3(pos.x,1.1,pos.z),delta=target.clone().sub(origin),length=delta.length();
  const ray=new THREE.Ray(origin,delta.normalize());let occluded=false;
  if(!atDoor)for(const c of colliders){if(item.kind==='window'&&(c.height??3)<1.9)continue;if(c===item.openCollider||c===item.closedCollider)continue;const hit=intersectCollider(ray,c,new THREE.Vector3());if(hit&&hit.distanceTo(origin)<length-.28){occluded=true;break;}}
  if(occluded)continue;
  const score=d*(1.6-facing);
  if(score<bestScore){bestScore=score;best=item;}
 }
 return best;
}
let currentTarget=null;
const homeBeacon=new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,22,16,1,true),new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide}));homeBeacon.visible=false;scene.add(homeBeacon);
// ---- Local avatar state: pose mode, tweens (sit / stand / bed), death + spectator ----------
let poseMode='stand',tween=null,reachUntil=0,deathAt=null,spectate=0,localSpeed=0,camEye=1.6,camDist=6,camHeight=2.25,seatedIndex=null,preSitPos=null;
function makeTween(root,to,yawTo,dur){return{from:root.position.clone(),to:to.clone(),yawFrom:root.rotation.y,yawTo,t:0,dur};}
function stepTween(root,tw,dt){tw.t=Math.min(tw.dur,tw.t+dt);const k=tw.t/tw.dur,e=k*k*(3-2*k);root.position.lerpVectors(tw.from,tw.to,e);root.rotation.y=tw.yawFrom+wrapAngle(tw.yawTo-tw.yawFrom)*e;return tw.t>=tw.dur;}
function setShutters(w,open){if(w.shOpen)w.shOpen.visible=open;if(w.shClosed)w.shClosed.visible=!open;}
function setDoorOpen(d,open,quiet=false){d.open=open;d.speed=quiet?1.9:9;d.target=open?1.7:0;if(d.closedCollider)d.closedCollider.enabled=!open;if(d.openCollider)d.openCollider.enabled=open;d.label=`${open?'Close':'Open'} House ${String(d.house).padStart(2,'0')}`;}
function sitDown(t){
 if(isSeatOccupied(t.seatIndex)){showToast('That seat is taken.');return;}
 sfx.cloth(ensureAudio(),.25);preSitPos=player.position.clone();seatedIndex=t.seatIndex;poseMode='sit';seated=true;
 const faceYaw=t.chair.rotation.y;tween=makeTween(player,seatWorld(t.seatIndex),faceYaw,1.05);yaw=faceYaw-Math.PI;pitch=0;
 if(activeRoom)socket.emit('playerSeat',{sitting:true,seatIndex:t.seatIndex},res=>{if(res&&res.ok===false){showToast(res.message||'You cannot sit there.');poseMode='stand';seated=false;seatedIndex=null;tween=makeTween(player,preSitPos||player.position,player.rotation.y,.7);}});
 showToast('You take your seat at the table. Press E to stand.');
}
function standUp(){
 const exit=seatedIndex!==null?seatExit(seatedIndex):player.position.clone();
 poseMode='stand';seated=false;tween=makeTween(player,exit,player.rotation.y,.85);
 if(activeRoom)socket.emit('playerSeat',{sitting:false});
 seatedIndex=null;showToast('You stand up.');
}
function wakeUp(){
 const exit=homeHouse?houseWorld(homeHouse,BED.exit.x,BED.exit.z):player.position.clone();
 poseMode='stand';tween=makeTween(player,exit,houseYaw(homeHouse||1)+Math.PI*.5,.95);
}
// Tap E = fast and loud. Hold E = slow and silent.
let doorHold=null;const HOLD_MS=520;
function toggleDoor(t,quiet){t.localToggleAt=performance.now();reachUntil=performance.now()+650;setDoorOpen(t,!t.open,quiet);sfx.door(ensureAudio(),{open:t.open,quiet});if(activeRoom)socket.emit('doorState',{house:t.house,open:t.open,quiet});}
function pressInteract(){if(kickNow()||turnMusic())return;if(!tween&&!cine&&isLocalAlive()&&poseMode==='stand'&&currentTarget?.kind==='door'){doorHold={t:currentTarget,at:performance.now()};return;}interact();}
function kickNow(){if(!ballNear()||poseMode!=='stand'||tween||cine||!isLocalAlive())return false;shoot(yaw);reachUntil=0;return true;}
function turnMusic(){if(currentTarget||!gramophoneNear()||poseMode!=='stand'||tween||cine||!isLocalAlive())return false;turnGramophone();reachUntil=performance.now()+650;return true;}
function releaseInteract(){if(!doorHold)return;const h=doorHold;doorHold=null;if(currentTarget===h.t)toggleDoor(h.t,false);}
function updateDoorHold(){const key=document.querySelector('#interactKey');if(!doorHold){key.style.setProperty('--hold',0);return;}if(currentTarget!==doorHold.t){doorHold=null;return;}const k=Math.min(1,(performance.now()-doorHold.at)/HOLD_MS);key.style.setProperty('--hold',k<.2?0:k);if(k>=1){const t=doorHold.t;doorHold=null;toggleDoor(t,true);}}
function interact(){
 if(!isLocalAlive()){showToast('You are eliminated. Spectator mode is read-only.');return;}
 if(tween)return;
 if(poseMode==='sit'){if(latestGameState?.phase==='ROLE_CONFIRMATION'){showToast('Stay seated until everyone has seen their card.');return;}standUp();return;}
 if(!currentTarget||cine)return;
 reachUntil=performance.now()+650;
 const t=currentTarget;
 if(t.kind==='noticeboard'){sfx.page(ensureAudio());showToast(gameNotice.textContent||'Nothing has been posted yet.',5200);}
 else if(t.kind==='kill'||t.kind==='protect'||t.kind==='investigate'){if(t.kind==='kill')sfx.hit(ensureAudio());submitNightAction(t.id);}
 else if(t.kind==='door')toggleDoor(t,false);
 else if(t.kind==='window'){t.open=!t.open;setShutters(t,t.open);if(activeRoom)socket.emit('worldInteraction',{kind:'WINDOW',house:t.house,side:t.side,open:t.open});sfx.shutters(ensureAudio(),{open:t.open});}
 else if(t.kind==='lamp'){t.open=!t.open;sfx.lamp(ensureAudio());t.light.intensity=t.open&&currentWeather!=='BLACKOUT'?t.light.userData.baseIntensity:0;updateLightPool(true);if(activeRoom)socket.emit('worldInteraction',{kind:'LAMP',house:t.house,open:t.open});}
 else if(t.kind==='bed'){if(!activeRoom){showToast('Join a room before using the bed.');return;}socket.emit('sleepAtHome');}
 else if(t.kind==='chair')sitDown(t);
}

const cameraDesired = new THREE.Vector3();
const cameraRay = new THREE.Raycaster();
const focus=new THREE.Vector3(),camTarget=new THREE.Vector3(),rayDir=new THREE.Vector3(),hitTmp=new THREE.Vector3();let camSafe=4.2,camLift=.35,bobT=0;
function updateCamera(dt=1/60){
 if(window.__bw?.free)return;
 if(!started){ // behind the menus the camera circles the village
  const a=.7+(ui.comfort.reduce?0:performance.now()/60000*Math.PI*2/1.5);camera.position.set(Math.sin(a)*15,5.2,Math.cos(a)*15);camera.lookAt(0,1.6,0);camera.fov=60;camera.updateProjectionMatrix();return;
 }
 if(started&&!isLocalAlive()&&!cine&&deathAt!==null&&performance.now()-deathAt>2600){spectatorCamera(dt);return;}spec.on=false;
 const sleepingView=poseMode==='sleep'&&(isSleeping||cine);
 let eyeTarget=poseMode==='sit'?1.2:crouched?1.25:1.62;if(poseMode==='dead')eyeTarget=.5;
 camEye=damp(camEye,eyeTarget,8,dt);
 spectate=damp(spectate,isLocalAlive()?0:1,1.4,dt);
 if(sleepingView){
  const eye=player.localToWorld(new THREE.Vector3(0,.98,-.82));
  camera.position.lerp(eye,1-Math.exp(-dt*10));camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=cine?.kind==='death'?pitch:Math.max(pitch,.15);camera.rotation.z=0;return;
 }
 focus.set(damp(focus.x,player.position.x,firstPerson?40:20,dt),damp(focus.y,player.position.y+camEye,14,dt),damp(focus.z,player.position.z,firstPerson?40:20,dt));
 if(focus.distanceTo(player.position)>6)focus.set(player.position.x,player.position.y+camEye,player.position.z);
 camera.rotation.order='YXZ';
 if(firstPerson){
  bobT+=dt*localSpeed*1.9;const bob=poseMode==='stand'?Math.min(1,localSpeed/4)*.028:0; // subtle head bob
  camera.position.set(focus.x+Math.cos(yaw)*Math.sin(bobT)*bob*.6,focus.y+.1+Math.abs(Math.cos(bobT))*bob,focus.z-Math.sin(yaw)*Math.sin(bobT)*bob*.6);
  camera.rotation.set(pitch,yaw,0);
 }else{
  const inside=insideHouse(player.position);camDist=damp(camDist,inside?2.3:4.2,5,dt);
  const elev=Math.max(-.35,Math.min(1.15,.22-pitch*.9)),cp=Math.cos(elev);let side=inside?.45:.85;camLift=damp(camLift,poseMode==='sit'?.75:inside?.1:.35,6,dt); // look past your own hat, not into it
  // Next to a wall the shoulder shift must not end up on its other side.
  rayDir.set(Math.cos(yaw),0,-Math.sin(yaw));cameraRay.set(focus,rayDir);for(const c of colliders){if(c.circle||(c.height??3)<1.4)continue;if(c.x!==undefined&&(c.x-focus.x)**2+(c.z-focus.z)**2>110)continue;const hit=intersectCollider(cameraRay.ray,c,hitTmp);if(hit)side=Math.min(side,Math.max(0,focus.distanceTo(hit)-.25));}
  camTarget.set(focus.x+Math.cos(yaw)*side,focus.y-.08+camLift,focus.z-Math.sin(yaw)*side);
  rayDir.set(Math.sin(yaw)*cp,Math.sin(elev),Math.cos(yaw)*cp);cameraRay.set(camTarget,rayDir);
  let safe=camDist;
  for(const c of colliders){if(c.circle&&c.r<.7)continue;if(c.x!==undefined&&(c.x-camTarget.x)**2+(c.z-camTarget.z)**2>110)continue;const hit=intersectCollider(cameraRay.ray,c,hitTmp);if(hit)safe=Math.min(safe,Math.max(.1,camTarget.distanceTo(hit)-.3));}
  camSafe=safe<camSafe?damp(camSafe,safe,26,dt):damp(camSafe,safe,5,dt); // quick in, gentle out
  if(camSafe>safe+.6)camSafe=safe; // never lag behind a wall that is suddenly close
  camera.position.copy(camTarget).addScaledVector(rayDir,camSafe);camera.position.y=Math.max(camera.position.y,.35);camera.lookAt(camTarget);
 }
 const fov=ui.comfort.fov+(localSpeed>5&&!ui.comfort.reduce?6:0);if(Math.abs(camera.fov-fov)>.05){camera.fov=damp(camera.fov,fov,6,dt);camera.updateProjectionMatrix();}
}
// Spectators fly freely instead of being stuck where they died.
const spec={on:false,pos:new THREE.Vector3(0,7,13)};
function spectatorCamera(dt){
 if(!spec.on){spec.on=true;spec.pos.set(0,7,13);yaw=0;pitch=-.45;}
 const v=new THREE.Vector3((keys.KeyD?1:0)-(keys.KeyA?1:0),(keys.Space?1:0)-(keys.KeyC?1:0),(keys.KeyS?1:0)-(keys.KeyW?1:0));
 if(v.lengthSq()){v.normalize().applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ')).multiplyScalar(dt*((keys.ShiftLeft||keys.ShiftRight)?17:9));spec.pos.add(v);}
 spec.pos.y=Math.max(.8,Math.min(26,spec.pos.y));const r=Math.hypot(spec.pos.x,spec.pos.z);if(r>42){spec.pos.x*=42/r;spec.pos.z*=42/r;}
 camera.rotation.order='YXZ';camera.position.lerp(spec.pos,1-Math.exp(-dt*12));camera.rotation.set(pitch,yaw,0);
}
// Distance from a point to a collider's edge (negative inside it).
function edgeDistance(b,x,z){
 const dx=x-b.x,dz=z-b.z;if(b.circle)return Math.hypot(dx,dz)-b.r;
 const c=Math.cos(b.angle),sn=Math.sin(b.angle),ax=Math.abs(dx*c-dz*sn)-b.halfW,az=Math.abs(dx*sn+dz*c)-b.halfD;
 return ax<=0&&az<=0?Math.max(ax,az):Math.hypot(Math.max(ax,0),Math.max(az,0));
}
// True unless a step jumps across the middle of a thin wall or door.
function sameSide(b,p,q){
 if(b.circle)return true;const c=Math.cos(b.angle),sn=Math.sin(b.angle),thinX=b.halfW<b.halfD,side=v=>{const dx=v.x-b.x,dz=v.z-b.z;return (thinX?dx*c-dz*sn:dx*sn+dz*c)>=0;};
 return side(p)===side(q);
}
function blocked(next,from=player.position){
 const radius=.38;
 for(const b of colliders){
  if(b.enabled===false||(!b.circle&&!b.obb)||(b.top&&myHop.y>=b.top-.1&&!(b.seat!==undefined&&isSeatOccupied(b.seat))))continue;const to=edgeDistance(b,next.x,next.z);if(to>=radius)continue;
  const now=edgeDistance(b,from.x,from.z);if(now<radius&&to>=now-1e-4&&sameSide(b,from,next))continue; // already touching it, e.g. a door that just swung here: you can always step away, on your own side
  return true;
 }
 return Math.abs(next.x)>43||Math.abs(next.z)>43;
}
const staminaFill=document.querySelector('#staminaFill');
// You can jump onto the table, the free chairs around it and the beds, and nothing else. Heights are never sent: the server only tells who is up on
// something (raised), and everyone works out how high from where they are (standHeight).
const JUMP_SPEED=5.4,GRAVITY=15.5,JUMP_REST=150,HEADROOM=1.05; // about 94 cm high and 0.7 s long; the rest lets others see each jump on its own; indoors the ceiling stops you
const hop=()=>({on:false,leapt:false,y:0,v:0,landedAt:0,dropFrom:0});
function leap(h){h.on=h.leapt=true;h.v=JUMP_SPEED;h.dropFrom=h.y+1;}
/** Moves a jump or a fall on. True in the frame in which the feet touch something after a jump or real drop. */
function stepHop(h,dt,at,up=true){
 const floor=up?standHeight(currentHouseCount,at.x,at.z):0;
 if(!h.on){if(h.y<=floor+.02&&onTrampoline(at)){leap(h);h.v=7;spring(at);return false;}if(h.y<=floor+.02){h.y=damp(h.y,floor,18,dt);return false;}h.on=true;h.v=0;h.dropFrom=h.y;} // walked off the edge
 h.y+=h.v*dt-GRAVITY*dt*dt/2;h.v-=GRAVITY*dt;if(h.y>HEADROOM&&insideHouse(at)){h.y=HEADROOM;h.v=Math.min(h.v,0);}
 if(h.v>0||h.y>floor)return false;if(onTrampoline(at)){h.y=floor;h.v=at===player.position&&keys.Space?11.5:Math.max(7.5,Math.min(9.5,-h.v*.96));h.leapt=true;h.dropFrom=h.y+1;spring(at);return false;}const loud=h.leapt||h.dropFrom-floor>.25;endHop(h,floor);h.landedAt=performance.now();return loud;
}
function endHop(h,y){h.on=h.leapt=false;h.y=y;h.v=0;h.dropFrom=y;}
const myHop=hop();
function jump(){if(!started||paused||cine||tween||poseMode!=='stand'||isSleeping||crouched||!isLocalAlive())return;if(myHop.on||performance.now()-myHop.landedAt<JUMP_REST)return;leap(myHop);sfx.cloth(ensureAudio(),.2);}
function move(dt){
 if(tween)endHop(myHop,player.position.y);
 else if(!started||cine||poseMode!=='stand'||isSleeping||!isLocalAlive())endHop(myHop,['sit','sleep'].includes(poseMode)||isSleeping?0:standHeight(currentHouseCount,player.position.x,player.position.z)); // sat down, fell asleep or died, perhaps in the air
 else if(stepHop(myHop,dt,player.position))sfx.landing(ensureAudio(),{surface:surfaceAt(player.position.x,player.position.z,myHop.y)});
 if(!tween)player.position.y=myHop.y;
 if(tween){if(stepTween(player,tween,dt))tween=null;playerVelocity.set(0,0,0);localSpeed=0;return;}
 if(!started||paused||cine||poseMode==='sit'||poseMode==='dead'||isSleeping||!isLocalAlive()){playerVelocity.set(0,0,0);localSpeed=0;return;}
 if(poseMode==='sleep'){playerVelocity.set(0,0,0);localSpeed=0;if(keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD)wakeUp();return;}
 const before=player.position.clone();
 const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
 const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
 let dir=new THREE.Vector3();
 if(keys.KeyW)dir.add(forward);if(keys.KeyS)dir.sub(forward);if(keys.KeyD)dir.add(right);if(keys.KeyA)dir.sub(right);
 const moving=dir.lengthSq()>0;if(moving)dir.normalize();
 const sprint=(keys.ShiftLeft||keys.ShiftRight)&&!winded&&moving&&!crouched;
 const speed=crouched?1.8:sprint?6.8:4.0;
 if(sprint)stamina=Math.max(0,stamina-dt*20);else stamina=Math.min(100,stamina+dt*16);
 if(stamina<=0)winded=true;else if(stamina>25)winded=false; // out of breath: catch it before running again
 const desired=dir.multiplyScalar(speed);const blend=1-Math.exp(-dt*(moving?12:15));
 playerVelocity.x+=(desired.x-playerVelocity.x)*blend;playerVelocity.z+=(desired.z-playerVelocity.z)*blend;
 const step=playerVelocity.clone().multiplyScalar(dt);
 const nx=player.position.clone();nx.x+=step.x;if(!blocked(nx))player.position.x=nx.x;else playerVelocity.x=0;
 const nz=player.position.clone();nz.z+=step.z;if(!blocked(nz))player.position.z=nz.z;else playerVelocity.z=0;
 const movingNow=playerVelocity.lengthSq()>.045;
 // Body faces the direction of travel in third person, and the camera heading in first person.
 if(movingNow){const desiredYaw=firstPerson?yaw+Math.PI:Math.atan2(playerVelocity.x,playerVelocity.z);const turn=1-Math.exp(-dt*(sprint?9:12));player.rotation.y+=wrapAngle(desiredYaw-player.rotation.y)*turn;}
 else if(firstPerson){player.rotation.y+=wrapAngle(yaw+Math.PI-player.rotation.y)*(1-Math.exp(-dt*10));}
 localSpeed=Math.hypot(player.position.x-before.x,player.position.z-before.z)/Math.max(dt,1e-4);
 staminaFill.style.width=`${stamina}%`;document.body.classList.toggle('tired',stamina<99);
 const now=performance.now();
 if(activeRoom&&socket.connected&&resumed&&now-lastNetworkSend>65){
  // Standing still sends one update a second instead of fifteen: free hosting counts every message.
  const facing=Math.round(player.rotation.y*100)/100,pose=[player.position.x.toFixed(2),player.position.z.toFixed(2),yaw.toFixed(2),facing,movingNow,Boolean(sprint),crouched,myHop.leapt].join();
  if(pose!==lastPoseSent||now-lastNetworkSend>1000){socket.volatile.emit('playerMove',{position:{x:player.position.x,y:0,z:player.position.z},yaw,facing,moving:movingNow,sprinting:Boolean(sprint),crouched,jumping:myHop.leapt});lastNetworkSend=now;lastPoseSent=pose;}
 }
}

function updateRemote(r,dt){
 if(r.tween)endHop(r.hop,r.root.position.y);
 else if(r.mode!=='stand')endHop(r.hop,r.mode==='dead'&&r.raised?standHeight(currentHouseCount,r.root.position.x,r.root.position.z):0);
 else if(stepHop(r.hop,dt,r.root.position,r.raised)&&r.root.visible)sfx.landing(ensureAudio(),{distance:ears().distanceTo(r.root.position),surface:surfaceAt(r.root.position.x,r.root.position.z,r.hop.y),occluded:soundOccluded(ears(),r.root.position),pan:sideOf(r.root.position)});
 if(r.tween){if(stepTween(r.root,r.tween,dt))r.tween=null;r.speed+=(0-r.speed)*(1-Math.exp(-dt*9));}
 else{
  const p=r.root.position,dx=r.targetPosition.x-p.x,dz=r.targetPosition.z-p.z,dist=Math.hypot(dx,dz);
  let raw=0;
  if(dist>6){p.set(r.targetPosition.x,0,r.targetPosition.z);}
  else{const k=1-Math.exp(-dt*12);p.x+=dx*k;p.z+=dz*k;raw=Math.hypot(dx*k,dz*k)/Math.max(dt,1e-3);if(raw<.25)raw=0;}
  r.speed+=(raw-r.speed)*(1-Math.exp(-dt*9));
  r.root.rotation.y+=wrapAngle(r.targetYaw-r.root.rotation.y)*(1-Math.exp(-dt*10));p.y=r.hop.y;
 }
 const look=r.mode==='stand'?wrapAngle(r.lookYaw-r.root.rotation.y):0;
 r.character.update(dt,{speed:r.speed,crouched:r.crouched,air:r.hop.on,mode:r.mode,lookYaw:look,gesture:r.gesture&&performance.now()<r.gestureUntil?r.gesture:null,talk:voice.mouthOf(r.id)});
 if(r.eliminated&&!r.gone&&r.mode!=='sleep'&&performance.now()-(r.deathAt||0)>3200){r.gone=true;}
}

// What the dead see during the Mafia turn: one blurred, pixelated figure moving live through the village and inside other houses,
// fading into mist near its own home so nobody ever sees whose house it left.
const shadow={pos:new THREE.Vector3(0,0,8),target:new THREE.Vector3(0,0,8),shown:false,alpha:0,strike:0,redraw:0,sprite:null,ctx:null,tex:null};
function shadowOn(){const st=latestGameState;return Boolean(st&&!isLocalAlive()&&myRole&&(st.settings||{}).infiltration!==false&&st.phase==='NIGHT_ACTIONS'&&(st.nightTurn==='MAFIA'||shadow.shown));}
socket.on('shadow',d=>{if(!d)return;
 if(d.hide){shadow.shown=false;return;}
 if(!Number.isFinite(d.x)||!Number.isFinite(d.z))return;
 if(!shadow.shown&&shadow.alpha<.05)shadow.pos.set(d.x,0,d.z);
 shadow.shown=true;shadow.target.set(d.x,0,d.z);
 if(d.act)shadow.strike=performance.now()+1500;
});
function drawShadow(strike){ // 14 x 24 blocks, redrawn with noise so no outfit, hat or build can be recognised
 const x=shadow.ctx;x.clearRect(0,0,14,24);
 for(let r=0;r<24;r++){const half=r<7?2.6+Math.sin(r/6*Math.PI)*1.2:r<17?4.4+(r-7)*.08:3.6;for(let c=0;c<14;c++){const edge=Math.abs(c-6.5)-half+(Math.random()-.5)*1.5;if(edge>0||(r>18&&Math.abs(c-6.5)<.6))continue;const v=60+Math.random()*120;x.fillStyle=strike?`rgba(${v+70},${v*.25},${v*.22},.95)`:`rgba(${v},${v*.96},${v*1.04},.9)`;x.fillRect(c,r,1,1);}}
 shadow.tex.needsUpdate=true;
}
function updateShadow(dt){
 const on=shadowOn(),want=on&&shadow.shown;
 if(!on){shadow.shown=false;}
 if(!want&&shadow.alpha<.01){if(shadow.sprite)shadow.sprite.visible=false;shadow.strike=0;return;}
 if(!shadow.sprite){const c=document.createElement('canvas');c.width=14;c.height=24;shadow.ctx=c.getContext('2d');shadow.tex=new THREE.CanvasTexture(c);shadow.tex.magFilter=shadow.tex.minFilter=THREE.NearestFilter;shadow.tex.generateMipmaps=false;shadow.tex.colorSpace=THREE.SRGBColorSpace;
  shadow.sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:shadow.tex,transparent:true,depthTest:false,depthWrite:false,fog:false}));shadow.sprite.center.set(.5,0);shadow.sprite.scale.set(1.2,2.05,1);shadow.sprite.renderOrder=20;scene.add(shadow.sprite);}
 shadow.sprite.visible=true;shadow.alpha=damp(shadow.alpha,want?.92:0,want?5:3.5,dt);
 const dx=shadow.target.x-shadow.pos.x,dz=shadow.target.z-shadow.pos.z,d=Math.hypot(dx,dz);
 if(d>12)shadow.pos.copy(shadow.target);
 else if(d>.02){const k=1-Math.exp(-dt*10);shadow.pos.x+=dx*k;shadow.pos.z+=dz*k;}
 const now=performance.now(),strike=now<shadow.strike;if(now>shadow.redraw){shadow.redraw=now+110;drawShadow(strike);}
 shadow.sprite.material.opacity=shadow.alpha;shadow.sprite.position.set(shadow.pos.x,strike?Math.sin(now/45)*.05:0,shadow.pos.z);
}
const lastWordsBanner=document.querySelector('#lastWordsBanner'),lastWordsName=document.querySelector('#lastWordsName'),lastWordsTimer=document.querySelector('#lastWordsTimer');
function finishLastWords(){
 const lw=lastWords;lastWords=null;lastWordsBanner.classList.add('hidden');
 if(!lw||doomed?.id===lw.id)return;
 if(lw.id===selfId){if(!isLocalAlive()&&deathAt===null)dieHere();}
 else{const r=remotePlayers.get(lw.id);if(r)markRemoteEliminated(r,true);}
}
function updateLastWords(dt){
 const now=performance.now(),active=Boolean(lastWords&&latestGameState?.phase==='ROUND_COMPLETE'&&now<lastWords.until);
 if(lastWords&&!active)finishLastWords();
 lwDim=damp(lwDim,active&&!ui.comfort.reduce?.38:0,6,dt);
 lastWordsSpot.intensity=damp(lastWordsSpot.intensity,active?65:0,8,dt);
 if(!active){lastWordsBanner.classList.add('hidden');return;}
 const p=lastWords.pos;lastWordsSpot.position.set(p.x,9.5,p.z);lastWordsSpot.target.position.set(p.x,1,p.z);lastWordsSpot.target.updateMatrixWorld();
 lastWordsBanner.classList.remove('hidden');
 if(lastWordsName.textContent!==lastWords.name)lastWordsName.textContent=lastWords.name;
 const sec=`${Math.max(1,Math.ceil((lastWords.until-now)/1000))}s`;
 if(lastWordsTimer.textContent!==sec)lastWordsTimer.textContent=sec;
}

let lastLocationUpdate=0;
// ================= HUD, narrator, emotes, host dock =================
initFx();
const pbTitle=document.querySelector('#pbTitle'),pbSub=document.querySelector('#pbSub'),pbTimer=document.querySelector('#pbTimer'),homeMarker=document.querySelector('#homeMarker'),homeMarkerDist=document.querySelector('#homeMarkerDist'),homeMarkerLabel=document.querySelector('#homeMarker span'),wheelEl=document.querySelector('#emoteWheel'),ewLabel=document.querySelector('#ewLabel');
let clockSkew=0,skewFrom=0,narrState={phase:null,turn:null},emoteFp=false;

let boardShown=false; // the dream leaderboard opens by itself once after a death
const deadBadge=document.querySelector('#deadBadge'),deadHint=document.querySelector('#deadHint');
const ROLE_SAY={MAFIA:'Mafia',DOCTOR:'Doctor',DETECTIVE:'Detective',BODYGUARD:'Bodyguard'};
function narratePhase(st){
 const {phase:pp,turn:pt}=narrState,ph=st.phase,called=ph==='NIGHT_ACTIONS'&&st.calledRole||null;if(pp===ph&&pt===called)return;narrState={phase:ph,turn:called};
 if(pp===ph){if(pt)narrate(`${ROLE_SAY[pt]}, go back to sleep.`);if(called)narrate(`${ROLE_SAY[called]}, wake up.`);return;}
 if(called)narrate(`${ROLE_SAY[called]}, wake up.`);
 const ac=started?ensureAudio():null;if(ph==='RETURN_HOME')sfx.dusk(ac);else if(ph==='MORNING')sfx.dawn(ac);else if(ph==='VOTING')sfx.voteOpens(ac);else if(ph==='ROLE_CONFIRMATION')sfx.page(ac);
 if(ph==='RETURN_HOME')narrate('Everyone, go to sleep.');
 if(ph==='MORNING')narrate('Everyone, wake up.');
}
function updateBanner(st){
 if(Number.isFinite(st.now)&&st.now!==skewFrom){skewFrom=st.now;clockSkew=st.now-Date.now();} // only a fresh message may set the clock
 const n=st.round||'',dead=!isLocalAlive(),mine=st.nightTurn===myRole&&!isSleeping,walk=(activeRoom?.game?.settings||st.settings)?.infiltration!==false;
 const myNightSub=myRole==='MAFIA'?(actionWasSubmitted?'Get back to your bed. Mind the doors.':'Find your victim'):myRole==='DETECTIVE'&&walk?(actionWasSubmitted?(trailsOn()?'Follow the glowing trails':'Look around')+'. Return to bed (E) when done.':'Choose who to investigate'):(myRole==='DOCTOR'||myRole==='BODYGUARD')&&walk?(actionWasSubmitted?'Walk back to your bed (E).':'Visit a porch to protect (E)'):'It is your turn';
 const T={LOBBY:['Lobby',`Room ${activeRoom?.code||''}, ${activeRoom?.players?.length||1} players`],ROLE_CONFIRMATION:['Your role','Keep it secret'],RETURN_HOME:['Evening','Go home and get into bed'],NIGHT_ACTIONS:[`Night ${n}`,dead?(shadowOn()?'Something is moving in the village':'Everyone is asleep'):mine?myNightSub:'Everyone is asleep'],MORNING:['Morning',poseMode==='sit'?'Waiting for the others':'Look for clues, then sit at the table'],DISCUSSION:['Discussion','Talk: who is the Mafia?'],VOTING:['Vote',actionWasSubmitted?'Vote sent. Waiting for the others.':'Pick who to vote out'],ROUND_COMPLETE:matchDecided?['Last vote','The match is decided']:['Vote result','The next night starts soon'],RESULTS:[st.winner==='MAFIA'?'The Mafia wins':st.winner==='JESTER'?'The Jester wins':'The village wins','Good game']}[st.phase]||['Village',''];
 pbTitle.textContent=T[0];pbSub.textContent=dead&&st.phase!=='RESULTS'?`${{RETURN_HOME:'The living go home',MORNING:'The living gather at the table',VOTING:'The living are voting'}[st.phase]||T[1]} · spectating`:T[1];
}
function setRoleChip(){const c=document.querySelector('#roleChip');c.classList.toggle('hidden',!myRole);c.style.setProperty('--role',ui.ROLE_COLOR[myRole]||'#8fa3c9');document.querySelector('#roleChipIcon').textContent=ui.ROLE_ICON[myRole]||'';document.querySelector('#roleChipName').textContent=ui.roleName(myRole);const mates=mafiaTeammateIds.map(id=>activeRoom?.players?.find(p=>p.id===id)?.name).filter(Boolean);document.querySelector('#roleChipMates').textContent=mates.length?`with ${mates.join(', ')}`:'';}
const projV=new THREE.Vector3(),songs=new Map();
function updateDances(){
 if(!started||poseMode!=='stand'&&SONG_NAMES.includes(localGesture))localGesture=null; // sat down, went home or left: the dance is over
 let near=null;const consider=(id,g,d)=>{if(d<20&&(!near||d<near.d))near={id,g,d};},now=performance.now();{const s=songNear();if(s)consider('gramophone',s.name,s.d);}
 if(localGesture&&SONG_NAMES.includes(localGesture)&&now<localGestureUntil){if(localSpeed>.5)localGesture=null;else consider('me',localGesture,0);}
 for(const [id,r] of remotePlayers)if(r.gesture&&SONG_NAMES.includes(r.gesture)&&now<r.gestureUntil&&r.root.visible){if(r.speed>.5||r.mode!=='stand')r.gesture=null;else consider(id,r.gesture,ears().distanceTo(r.root.position));}
 // Only the nearest dance is audible, so songs never clash.
 for(const [id,s] of songs)if(!near||id!==near.id||s.name!==near.g){s.h.stop();songs.delete(id);}
 if(near&&audioEnabled&&started){const s=songs.get(near.id),v=Math.pow(1-near.d/20,1.6);if(s)s.h.setVolume(v);else songs.set(near.id,{name:near.g,h:playSong(ensureAudio(),near.g,v)});}
 if(emoteFp&&!(localGesture&&now<localGestureUntil)){emoteFp=false;firstPerson=true;}
}
function updateHud(){
 const st=latestGameState;
 if(st?.deadline&&!['LOBBY','RESULTS'].includes(st.phase)){const left=Math.max(0,Math.ceil((st.deadline-Date.now()-clockSkew)/1000)),txt=`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;if(pbTimer.textContent!==txt){pbTimer.textContent=txt;if(st.phase==='VOTING'&&left>0&&left<=5&&!actionWasSubmitted&&isLocalAlive())sfx.tick(ensureAudio());}pbTimer.classList.remove('hidden');pbTimer.classList.toggle('urgent',left<=10);gamePanel.classList.toggle('hurry',left<=10&&gameTargetList.children.length>0);}else{pbTimer.classList.add('hidden');gamePanel.classList.remove('hurry');}
 const toTable=st?.phase==='MORNING'&&poseMode==='stand'&&Math.hypot(player.position.x,player.position.z)>6.5;
 const show=started&&!cine&&!isSleeping&&isLocalAlive()&&(toTable||(homeHouse&&bedUsable()&&bedDistance(homeHouse)>7.5));
 updateHuntLabels();const hunt=updatePrey(),mark=show||(hunt&&hunt.d>5&&!cine);homeMarker.classList.toggle('hidden',!mark);updateHouseLabels(!mark||toTable?null:hunt?hunt.house:homeHouse);
 if(mark){const h=toTable?{x:0,z:0}:hunt?hunt.h:houseInfo(homeHouse),d=Math.hypot(h.x-player.position.x,h.z-player.position.z),lab=toTable?'Table':hunt?`${hunt.name}'s house`:'Your house';if(homeMarkerLabel.textContent!==lab)homeMarkerLabel.textContent=lab;projV.set(h.x,toTable?2:5.2,h.z).project(camera);let x=projV.x,y=projV.y;if(projV.z>1){x=x>0?-1:1;y=-.2;}const side=x<-.88?-1:x>.88?1:0;x=Math.max(-.88,Math.min(.88,x));y=Math.max(-.7,Math.min(.5,y));homeMarker.style.left=`${(x+1)/2*100}%`;homeMarker.style.top=`${(1-y)/2*100}%`;const t=`${side<0?'◀ ':''}${Math.round(d)} m${side>0?' ▶':''}`;if(homeMarkerDist.textContent!==t)homeMarkerDist.textContent=t;}
 updateDances();
}
// Emote wheel: hold B, move the mouse, release.
const SIGN_RING=[['WAVE','👋','Wave'],['CHEER','🎉','Cheer'],['CLAP','👏','Clap'],['POINT','👉','Point'],['RAISE_HAND','✋','Hand up'],['SHRUG','🤷','Shrug'],['NO','🙅','No'],['LAUGH','😂','Laugh']],DANCE_RING=[['FLOSS','🕺','Floss'],['SHAABI','🥁','Shaabi'],['WIGGLE','💃','Wiggle'],['HYPE','🙌','Hype'],['ROBOT','🤖','Robot'],['DISCO','✨','Disco'],['TWIST','🌀','Twist'],['BACKFLIP','🤸','Backflip'],['KEEPUP','⚽','Keepy-uppy'],['DAB','🙇','Dab']],EMOTES=[...SIGN_RING,...DANCE_RING],RING_EDGE=138; // hand signs inside, dances outside
let wheelOpen=false,wheelSel=-1;const wheelAim={x:0,y:0};
[[SIGN_RING,21],[DANCE_RING,40.5]].forEach(([ring,far])=>ring.forEach(([,ic,name],i)=>{const a=i/ring.length*Math.PI*2,el=document.createElement('div');el.className='ew-item';el.style.left=`${50+Math.sin(a)*far}%`;el.style.top=`${50-Math.cos(a)*far}%`;el.innerHTML=`<div><span>${ic}</span>${name}</div>`;wheelEl.appendChild(el);}));
function canEmote(){return started&&activeRoom&&!paused&&!cine&&!isSleeping&&isLocalAlive()&&!['NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(latestGameState?.phase);}
function openWheel(){if(!canEmote())return;fetchSongs(ensureAudio());wheelOpen=true;document.body.classList.add('wheel');wheelSel=-1;wheelAim.x=wheelAim.y=0;wheelEl.classList.remove('hidden');ewLabel.textContent='Emotes';for(const el of wheelEl.querySelectorAll('.ew-item'))el.classList.remove('sel');}
function aimWheel(e){if(document.pointerLockElement){wheelAim.x+=e.movementX*1.3;wheelAim.y+=e.movementY*1.3;const l=Math.hypot(wheelAim.x,wheelAim.y);if(l>200){wheelAim.x*=200/l;wheelAim.y*=200/l;}}else{wheelAim.x=e.clientX-innerWidth/2;wheelAim.y=e.clientY-innerHeight/2;}
 const far=Math.hypot(wheelAim.x,wheelAim.y);if(far<28)return;const a=(Math.atan2(wheelAim.x,-wheelAim.y)+Math.PI*2)%(Math.PI*2),out=far>RING_EDGE,ring=out?DANCE_RING:SIGN_RING,i=Math.round(a/(Math.PI*2)*ring.length)%ring.length+(out?SIGN_RING.length:0);if(i!==wheelSel){wheelSel=i;wheelEl.querySelectorAll('.ew-item').forEach((el,k)=>el.classList.toggle('sel',k===i));ewLabel.textContent=EMOTES[i][2];}}
function closeWheel(send){if(!wheelOpen)return;wheelOpen=false;document.body.classList.remove('wheel');wheelEl.classList.add('hidden');if(send&&wheelSel>=0&&poseMode==='sit'&&!SEAT_SIGNS[EMOTES[wheelSel][0]]){showToast('Stand up first (E) for this one. Hand signs work in your chair.');return;}if(send&&wheelSel>=0&&canEmote())socket.emit('playerGesture',{gesture:EMOTES[wheelSel][0]});}
// Host controls follow the host into the village (menu / Esc) and back to the lobby panel.
const lobbySpot=document.createComment('host settings'),botSpot=document.createComment('bots');document.querySelector('#hostSettings').before(lobbySpot);document.querySelector('#botControls').before(botSpot);
function dockHostControls(inWorld){const bots=document.querySelector('#botControls'),set=document.querySelector('#hostSettings'),dock=document.querySelector('#hostDock'),ph=latestGameState?.phase||'LOBBY',lobby=ph==='LOBBY';
 if(inWorld&&started){if(bots.parentElement.id!=='hdSlot')document.querySelector('#hdSlot').append(bots,set);}else{botSpot.after(bots);lobbySpot.after(set);}
 dock.classList.toggle('hidden',!isRoomHost||['NIGHT_ACTIONS','NIGHT_RESOLUTION','RESULTS'].includes(ph));const n=activeRoom?.players?.length||0,min=activeRoom?.minPlayers||5,b=document.querySelector('#hdStart');b.style.display=lobby?'':'none';b.disabled=n<min;b.textContent=n<min?`Need ${min-n} more`:'Start game';
 document.querySelector('#hdSkip').textContent=ph==='ROUND_COMPLETE'?'Next night':'Skip timer';document.querySelector('#hdSkip').style.display=lobby||['NIGHT_ACTIONS','NIGHT_RESOLUTION','RESULTS'].includes(ph)?'none':'';
 document.querySelector('#menuLobbyBtn').classList.toggle('hidden',!lobby);document.querySelector('#menuEndBtn').classList.toggle('hidden',lobby||!isRoomHost);}
document.querySelector('#hdStart').addEventListener('click',()=>{socket.emit('startMatch');if(paused)pause();});
document.querySelector('#hdSkip').addEventListener('click',()=>{socket.emit('hostSkip');if(paused)pause();});
{const v=document.querySelector('#voiceToggle');v.checked=voiceEnabled();v.addEventListener('change',()=>setVoice(v.checked));}

const interactSub=document.querySelector('#interactSub');let frameNo=0;renderer.shadowMap.autoUpdate=false;
// Computers that cannot keep up get a lighter picture by themselves: first without edge smoothing, then with fewer pixels,
// less grass and calmer shadows. The next start begins one step below the last one, so a slow computer settles quickly and a passing hiccup is forgotten.
let easier=(()=>{try{return Math.max(0,Math.min(3,Number(localStorage.getItem('rg5.easier'))||0)-1);}catch{return 0;}})(),paceTime=0,paceFrames=0,paceLast=0,slowSpells=0;
const pixelRatioFor=q=>Math.min(devicePixelRatio,q==='low'?1:q==='medium'?1.25:1.5)*[1,1,.8,.65][easier];
function applyPicture(){renderer.setPixelRatio(pixelRatioFor(document.querySelector('#graphicsQuality').value));renderer.setSize(innerWidth,innerHeight);post.smoothing=easier?0:4;grass.share=document.querySelector('#graphicsQuality').value==='low'?.35:[1,1,.6,.35][easier];fitPost();}
function keepPace(now){const gap=now-paceLast;paceLast=now;if(easier>2||gap>400||document.hidden){paceTime=paceFrames=0;return;}paceTime+=gap;paceFrames++;if(paceTime<3000)return;
 slowSpells=paceFrames/paceTime*1000<42?slowSpells+1:0;paceTime=paceFrames=0;if(slowSpells>1){slowSpells=0;easier++;try{localStorage.setItem('rg5.easier',easier);}catch{/* private mode */}applyPicture();}}
function animate(){requestAnimationFrame(animate);keepPace(performance.now());const dt=Math.min(clock.getDelta(),.04);stepDoomed();move(dt);
 for(const d of doors){if(Math.abs(d.target-d.angle)>.0005){d.angle+=(d.target-d.angle)*(1-Math.exp(-dt*(d.speed||6.5)));if(Math.abs(d.target-d.angle)<.002)d.angle=d.target;d.object.rotation.y=d.angle;}}
 const gestureActive=localGesture&&performance.now()<localGestureUntil;if(!gestureActive)localGesture=null;
 const nowMs=performance.now();
 // Pressed against a wall the camera sits at the head, so the body is hidden there.
 localCharacter.head.visible=(!firstPerson&&(camSafe>1.7||poseMode!=='stand'))||(deathAt!==null&&!cine);localCharacter.label.visible=false;localCharacter.update(dt,{speed:localSpeed,crouched,air:myHop.on,mode:poseMode,lookYaw:poseMode==='stand'?wrapAngle(yaw+Math.PI-player.rotation.y):0,gesture:gestureActive?localGesture:null,reach:nowMs<reachUntil?1:0,talk:voice.mouthOf(selfId)});
 if(localCharacter.footfalls!==lastLocalStep){lastLocalStep=localCharacter.footfalls;if(localSpeed>.6)sfx.footstep(ensureAudio(),{sprinting:localSpeed>4.8,crouched,surface:surfaceAt(player.position.x,player.position.z,myHop.y)});} // heard when the foot lands
 if(deathAt!==null&&nowMs-deathAt>3200&&poseMode!=='sleep')player.visible=false;
 {const show=homeHouse&&!isSleeping&&isLocalAlive()&&bedUsable();homeBeacon.visible=!!show;if(show){const h=houseInfo(homeHouse);homeBeacon.position.set(h.x,11,h.z);homeBeacon.material.opacity=.12+Math.sin(nowMs/300)*.05;}}
 lantern.visible=lanternOn&&poseMode==='stand';lanternGlow.visible=lantern.visible;
 {const k=houseAt(currentHouseCount,player.position.x,player.position.z)?.16:1;const dim=1-dayAmount*.88;lantern.intensity=damp(lantern.intensity,38*k*dim,5,dt);lanternGlow.intensity=damp(lanternGlow.intensity,3.2*(k<1?.45:1)*dim,5,dt);}updateLastWords(dt);updateTableSeats(dt);updateWeather(dt);updateDayNight(dt);updateLightPool();if(performance.now()-lastLocationUpdate>250){if(audioContext)updateAmbience(audioContext,{night:dayAmount<.5,weather:currentWeather,inside:started&&earsInside(),asleep:isSleeping,on:audioEnabled&&started});setLocation();lastLocationUpdate=performance.now();}
 for(const r of remotePlayers.values()){
  updateRemote(r,dt);
  const isMoving=r.speed>.6;
  const nightHidden=latestGameState?.phase==='NIGHT_ACTIONS'&&isLocalAlive()&&!canSeeAtNight(r.root.position);
  r.root.visible=r.positionKnown&&(!r.eliminated||!r.gone)&&!nightHidden;
  {const d=camera.position.distanceTo(r.root.position),night=['NIGHT_ACTIONS','RETURN_HOME'].includes(latestGameState?.phase);r.character.label.visible=d>1.6&&d<(night?4.5:22)&&r.mode!=='sleep';}
  const landed=r.character.footfalls!==r.lastStep;r.lastStep=r.character.footfalls;if(isMoving&&landed){sfx.footstep(ensureAudio(),{distance:ears().distanceTo(r.root.position),sprinting:r.speed>5,crouched:r.crouched,surface:surfaceAt(r.root.position.x,r.root.position.z,r.hop.y),occluded:soundOccluded(ears(),r.root.position),pan:sideOf(r.root.position)});}
 }
 updateShadow(dt);
 {const dead=started&&Boolean(myRole)&&!isLocalAlive()&&deathAt!==null&&!cine&&!['LOBBY','RESULTS'].includes(latestGameState?.phase||'LOBBY');deadBadge.classList.toggle('hidden',!dead);document.body.classList.toggle('is-dead',dead);if(!dead)boardShown=false;else if(!boardShown&&!matchDecided&&!paused&&!ui.panelOpen()&&!boardEmpty()&&deathAt!==null&&performance.now()-deathAt>5000){boardShown=true;openBoard();}if(dead){const t=shadowOn()?'Someone is hunting. You cannot tell who.':'Press G to bet on who the Mafia is.';if(deadHint.textContent!==t)deadHint.textContent=t;}}
 funFrame(dt,playerVelocity,started&&!paused&&!cine&&!tween&&poseMode==='stand'&&isLocalAlive());partyFrame(dt);tomatoFrame(dt);updateCamera(dt);ghostFrame(dt,spec.on?camera:null,yaw);
 updateHud(dt);
 const blind=started&&isSleeping&&isLocalAlive()&&!cine;sleepVeil.classList.toggle('hidden',!blind);if(blind){let txt=latestGameState?.phase==='RETURN_HOME'?'Waiting for the village to fall asleep…':latestGameState?.phase==='NIGHT_ACTIONS'?latestGameState.calledRole?ROLE_TURN_TEXT[latestGameState.calledRole]:latestGameState.quietNight?'The first night is calm. The Mafia stays asleep.':'Eyes closed… you might hear someone right outside.':'Eyes closed…';const heard=performance.now()<heardUntil?heardText:'',left=pbTimer.classList.contains('hidden')?'':pbTimer.textContent;if(sleepVeilText.textContent!==txt)sleepVeilText.textContent=txt;if(sleepHeard.textContent!==heard)sleepHeard.textContent=heard;if(sleepTimer.textContent!==left)sleepTimer.textContent=left;}
 dreamFrame(dt,blind&&latestGameState?.phase==='NIGHT_ACTIONS',paused||ui.panelOpen()?null:keys);
 if(started&&!paused&&!cine&&poseMode!=='sit'&&!isSleeping&&!tween&&isLocalAlive()){currentTarget=nearestInteractable();if(currentTarget){interactSub.textContent=currentTarget.kind==='door'?'Tap: fast and loud. Hold: slow and silent.':'';interactionText.textContent=currentTarget.kind==='kill'?`Kill ${currentTarget.name}`:currentTarget.kind==='investigate'?`Investigate ${currentTarget.name}`:currentTarget.kind==='protect'?`${myRole==='BODYGUARD'?'Guard':'Protect'} ${currentTarget.name}`:currentTarget.kind==='noticeboard'?'Read the noticeboard':currentTarget.kind==='door'?`${currentTarget.open?'Close':'Open'} House ${String(currentTarget.house).padStart(2,'0')}`:currentTarget.kind==='window'?`${currentTarget.open?'Close':'Open'} Window`:currentTarget.kind==='lamp'?`${currentTarget.open?'Switch off':'Switch on'} Light`:currentTarget.kind==='bed'?(latestGameState?.phase==='NIGHT_ACTIONS'?(myRole==='DETECTIVE'&&!actionWasSubmitted?'Sleep without checking anyone':'Get back into bed'):'Lie down and sleep'):'Sit at the table';interaction.classList.remove('hidden');}else interaction.classList.add('hidden');if(poseMode==='stand'&&ballNear()){interactionText.textContent='Kick the ball';interactSub.textContent='Look where it should go.';interaction.classList.remove('hidden');}else if(poseMode==='stand'&&!currentTarget&&gramophoneNear()){interactionText.textContent=gramophoneText();interactSub.textContent='Everybody hears it.';interaction.classList.remove('hidden');}}else{currentTarget=null;const rise=started&&!paused&&!cine&&poseMode==='sit'&&!tween&&isLocalAlive()&&['LOBBY','MORNING'].includes(latestGameState?.phase);if(rise){interactionText.textContent='Stand up';interactSub.textContent='';}interaction.classList.toggle('hidden',!rise);}updateDoorHold();if(dreamNow())return; /* the eyes are shut: draw only the dream */if(frameNo++%(easier>1?4:2)===0)renderer.shadowMap.needsUpdate=true;if(usePost)post.render();else renderer.render(scene,camera);afterDrawing(renderer.domElement);}

function renderGameState(state){
 if(!state)return; const key=phaseKey(state); if(key!==lastPhaseKey){if(state.phase==='ROLE_CONFIRMATION'){localGesture=null;for(const r of remotePlayers.values())r.gesture=null;}lastPhaseKey=key;actionWasSubmitted=false;choice=undefined;frameChoice=undefined;mafiaKillPicks.clear();if(state.phase!=='NIGHT_ACTIONS')mafiaFramedTonight=false;} latestGameState=state;
 if(state.phase==='RETURN_HOME'||state.phase==='LOBBY'){clearDetectiveTrails();for(const r of remotePlayers.values())if(r.eliminated)r.gone=true;if(deathAt!==null&&poseMode==='sleep'&&!cine){poseMode='dead';player.visible=false;}}
 if(state.phase!=='NIGHT_ACTIONS')clearDetectiveTrails();
 narratePhase(state);updateBanner(state);
 if(state.phase==='LOBBY'){ui.hideResults();myRole=null;doctorSelfUsed=false;mafiaFrameEnabled=false;mafiaFramesLeft=0;mafiaFramedTonight=false;frameChoice=undefined;mafiaKillPicks.clear();privateRoleCard.classList.add('hidden');homeHouse=null;if(isSleeping){setLocalSleeping(false);openEyes();}if(poseMode==='sleep')poseMode='stand';refreshPlaques();document.querySelector('#roleChip').classList.add('hidden');}
 const phase=state.phase||'LOBBY';const localState=state.players?.find(p=>p.id===selfId);const aliveNow=localState?.alive!==false;const lwNow=lastWords&&performance.now()<lastWords.until;if(phase!=='ROUND_COMPLETE'){doomed=null;document.body.classList.remove('vote-fall');}if(!aliveNow&&deathAt===null){if(doomed?.id!==selfId&&!(lwNow&&lastWords.id===selfId))dieHere();}else if(aliveNow&&deathAt!==null){deathAt=null;clearDeath();cine=null;isSleeping=false;openEyes();firstPerson=previousCameraMode;if(poseMode!=='sit')poseMode='stand';player.visible=true;}for(const [id,r] of remotePlayers){const statePlayer=state.players?.find(p=>p.id===id);if((doomed?.id===id||(lwNow&&lastWords.id===id))&&statePlayer?.alive===false)continue;markRemoteEliminated(r,statePlayer?.alive===false);}
 document.body.dataset.phase=phase;if(phase!=='LOBBY'&&latestGameState?.phase!=='LOBBY'){const l=document.querySelector('#hostLog');l.innerHTML='';l.classList.add('hidden');}
 startMatchWorldBtn.classList.toggle('hidden',!(isRoomHost&&phase==='LOBBY'));
 startMatchWorldBtn.disabled=(activeRoom?.players?.filter(p=>p.connected!==false).length||0)<(activeRoom?.minPlayers||5);
 gamePhaseLabel.textContent='';gamePhaseTitle.textContent=({ROLE_CONFIRMATION:'Your role',NIGHT_ACTIONS:'Your turn',VOTING:'Who is the Mafia?',ROUND_COMPLETE:'Vote result',RESULTS:'Game over'}[phase]||'Waiting to start');
 roundLabel.textContent=state.round?`Round ${state.round}`:'';if(!['VOTING','ROUND_COMPLETE'].includes(phase))lastVote=null;ui.drawVoteOutcome(phase==='ROUND_COMPLETE'?lastVote:null,activeRoom?.players,selfId);
 startMatchBtn.style.display=isRoomHost&&phase==='LOBBY'?'inline-block':'none';
 nextRoundBtn.classList.toggle('hidden',!(isRoomHost&&['ROUND_COMPLETE','RESULTS'].includes(phase)));document.querySelector('#hostSkipBtn').classList.toggle('hidden',!(isRoomHost&&['ROLE_CONFIRMATION','RETURN_HOME','DISCUSSION','VOTING','MORNING'].includes(phase)));nextRoundBtn.textContent=phase==='RESULTS'?'Back to lobby':matchDecided?'Show results':'Next night';
 gameTargetList.innerHTML='';clearHuntLabels();
 const me=state.players?.find(p=>p.id===selfId);const alive=(state.players||[]).filter(p=>p.alive&&p.id!==selfId&&!(myRole==='MAFIA'&&mafiaTeammateIds.includes(p.id)));
 if(phase==='LOBBY')gameActionHint.textContent=`Start when everyone is here. You need ${activeRoom?.minPlayers||5} players. Add bots from the menu (Esc).`;
 else if(phase==='ROLE_CONFIRMATION')gameActionHint.textContent='';
 else if(phase==='RETURN_HOME'){gameActionHint.textContent=me?.sleeping?'You are asleep. Waiting for the rest of the village.':'Go to your house and press E at your bed.';} else if(phase==='NIGHT_ACTIONS'){
  if(!me?.alive)gameActionHint.textContent='You are eliminated. You may observe the match.';
  else if(state.nightTurn!==myRole||isSleeping)gameActionHint.textContent=state.quietNight?'You are asleep. Nobody wakes to kill or check on the first night.':'Eyes closed… you might hear someone right outside.';
  else if(['MAFIA','DOCTOR','DETECTIVE','BODYGUARD'].includes(myRole)&&!actionWasSubmitted){
   const walk=(activeRoom?.game?.settings||activeRoom?.settings||state.settings)?.infiltration!==false;
   {
    gameActionHint.textContent=myRole==='MAFIA'?(!walk?'Choose your victim.':'The names over the houses show who lives there. Press a number and follow the marker, then press E at the bed.'):myRole==='DOCTOR'?(!walk?'Choose who to protect.':'The names over the houses show who lives there. Press a number and follow the marker, then press E at the front porch. Or stay in bed to protect yourself (once per match).'):myRole==='BODYGUARD'?(!walk?'Choose who to guard.':'The names over the houses show who lives there. Press a number and follow the marker, then press E at the front porch.'):walk?'The names over the houses show who lives there. Press a number and follow the marker, then press E at the front porch to investigate.':'Choose who to investigate.';
    const hunting=isHunting();
    alive.forEach((p)=>{
     if(!hunting){const b=addChoice(p.id,p.name),known=myRole==='DETECTIVE'&&ui.checkOf(p.id);if(known){const bad=known.result==='MAFIA',s=document.createElement('small');s.className=`checked ${bad?'bad':'good'}`;s.textContent=`Night ${known.round}: ${bad?'Mafia':'not Mafia'}`;b.querySelector('span').append(s);}return;}
     const b=addGameTarget(p.name,()=>{selectPrey(p.id);requestMouseLock();},p.id);b.dataset.prey=p.id;addHuntLabel(p.id,p.name,b);b.classList.toggle('sel',prey===p.id);
     const known=myRole==='DETECTIVE'&&ui.checkOf(p.id);if(known){const bad=known.result==='MAFIA',s=document.createElement('small');s.className=`checked ${bad?'bad':'good'}`;s.textContent=`Night ${known.round}: ${bad?'Mafia':'not Mafia'}`;b.lastChild.append(s);}
    });
    if(myRole==='DOCTOR'){const label=doctorSelfUsed?'Myself (used)':state.quietNight?(walk?'Myself (free tonight, stay in bed)':'Myself (free tonight)'):(walk?'Myself (1 left, stay in bed)':'Myself (1 left)');const b=addChoice(selfId,label);if(doctorSelfUsed){b.disabled=true;b.classList.add('used');delete b.dataset.choice;}}
   }
  }
  else gameActionHint.textContent=(activeRoom?.game?.settings||state.settings)?.infiltration!==false&&['MAFIA','DOCTOR','BODYGUARD'].includes(myRole)?'Done. Walk back home and get into bed (E). Close the doors you opened!':myRole==='DETECTIVE'&&(activeRoom?.game?.settings||state.settings)?.infiltration!==false?(trailsOn()?'Follow the glowing trails':'Look around')+' outside, or go back to bed (E).':'Done. You will fall asleep again in a moment.';
 } else if(phase==='MORNING')gameActionHint.textContent='Walk to the table and take a seat.';
 else if(phase==='DISCUSSION')gameActionHint.textContent='Talk it over.';
 else if(phase==='VOTING'){
  if(!me?.alive)gameActionHint.textContent='You are eliminated and cannot vote.';
  else if(!actionWasSubmitted){gameActionHint.textContent='Pick a player, then confirm. You cannot change your vote.';alive.forEach(p=>addChoice(p.id,p.name));addChoice(null,'Skip the vote').classList.add('wide');}
  else gameActionHint.textContent='Your vote is locked. Waiting for the other players.';
 } else if(phase==='ROUND_COMPLETE')gameActionHint.textContent=matchDecided?'The match is decided. Results are coming.':'The next night begins by itself in a moment. The host can start it now.';
 else if(phase==='RESULTS')gameActionHint.textContent=`The ${state.winner==='JESTER'?'Jester wins':state.winner==='MAFIA'?'Mafia wins':'village wins'}.`;
 {const confirmed=document.querySelector('#confirmRoleBtn').classList.contains('hidden'),turn=phase==='NIGHT_ACTIONS'&&state.nightTurn===myRole&&!isSleeping&&me?.alive&&!actionWasSubmitted;
  const frameOpen=drawMafiaFrame(state,alive);
  privateRoleCard.classList.toggle('hidden',phase!=='ROLE_CONFIRMATION'||!myRole);
  const need=(phase==='ROLE_CONFIRMATION'&&!confirmed)||turn||frameOpen||(phase==='VOTING'&&me?.alive&&!actionWasSubmitted)||phase==='RESULTS'||(phase==='ROUND_COMPLETE'&&(lastVote||isRoomHost))||(isRoomHost&&phase==='LOBBY');drawChoice();
  gamePanel.classList.toggle('hidden',!started||!need);if(document.pointerLockElement&&needsCursor())document.exitPointerLock();}
 drawReady();updateTableCards();ui.setView({state,role:myRole});ui.drawRoster(activeRoom,state,selfId);voice.sync(activeRoom,state,selfId);syncGhosts(activeRoom,state,selfId);if(phase!=='LOBBY')ui.endTutorial();if(!['LOBBY','RESULTS'].includes(phase))closeReplay();if(phase==='LOBBY')ui.hideResults();
}
const ROLE_TURN_TEXT={MAFIA:'The Mafia is awake…',DOCTOR:'The Doctor is awake…',DETECTIVE:'The Detective is awake…',BODYGUARD:'The Bodyguard is awake…'};
// Each name shows its number key and its face. `id` is the player, or null for "skip".
function addGameTarget(label,onClick,id=null){const b=document.createElement('button'),i=gameTargetList.children.length,k=document.createElement('kbd'),t=document.createElement('span'),p=id&&activeRoom?.players?.find(x=>x.id===id);b.type='button';b.className='game-target';k.textContent=i<9?String(i+1):i===9?'0':'-';t.textContent=label+(p?.connected===false?' (away)':'');if(p)b.append(k,ui.portrait(p),t);else b.append(t);b.addEventListener('click',onClick);gameTargetList.appendChild(b);return b;}
// Votes and night choices cannot be taken back, so they take two steps: pick a name, then confirm it.
// The pick is undefined while nothing is chosen, and null for a skipped vote.
let choice,lastVote=null;
const confirmChoiceBtn=document.querySelector('#confirmChoiceBtn');
function addChoice(id,label){const b=addGameTarget(label,()=>{choice=id;drawChoice();},id);b.dataset.choice=id??'skip';return b;}
function clearTargets(){gameTargetList.innerHTML='';drawChoice();}
function drawChoice(){
 const all=[...gameTargetList.children].filter(b=>b.dataset.choice),on=all.find(b=>choice!==undefined&&b.dataset.choice===(choice??'skip'));if(!on)choice=undefined; // the picked player may have left
 for(const b of all){b.classList.toggle('sel',b===on);b.setAttribute('aria-pressed',b===on);}
 const name=choice===selfId?'myself':latestGameState?.players?.find(p=>p.id===choice)?.name,verb=latestGameState?.phase==='VOTING'?'Vote out':{MAFIA:'Kill',DOCTOR:'Protect',DETECTIVE:'Investigate',BODYGUARD:'Guard'}[myRole];
 confirmChoiceBtn.classList.toggle('hidden',!all.length);confirmChoiceBtn.disabled=!on;confirmChoiceBtn.textContent=!on?'Pick a player first':choice===null?'Confirm: skip the vote':`${verb} ${name}`;
}
function confirmChoice(){if(choice===undefined||actionWasSubmitted||!gameTargetList.children.length)return;if(latestGameState?.phase==='VOTING')submitVote(choice);else if(latestGameState?.phase==='NIGHT_ACTIONS')submitNightAction(choice);}
confirmChoiceBtn.addEventListener('click',confirmChoice);
// Number keys pick, Enter confirms. Returns true when the key was used.
function choiceKeys(e){
 if(gamePanel.classList.contains('hidden')||paused||isSleeping||ui.panelOpen())return false;
 if(/^(Digit[0-9]|Minus)$/.test(e.code)){const b=gameTargetList.children[e.code==='Minus'?10:(Number(e.code[5])||10)-1];if(b?.dataset.prey)selectPrey(b.dataset.prey);else if(b?.dataset.choice){choice=b.dataset.choice==='skip'?null:b.dataset.choice;drawChoice();}return gameTargetList.children.length>0;}
 if(/^(Numpad)?Enter$/.test(e.code)&&choice!==undefined&&!e.repeat){e.preventDefault();confirmChoice();return true;}
 return false;
}
// The vote starts early when every living person at the table is ready.
const readyVoteBtn=document.querySelector('#readyVoteBtn');
function drawReady(){
 const st=latestGameState,on=started&&st?.phase==='DISCUSSION'&&isLocalAlive();readyVoteBtn.classList.toggle('hidden',!on);if(!on)return;
 const ready=st.readyToVote||[],mine=ready.includes(selfId),people=st.players.filter(p=>p.alive&&p.connected!==false&&!activeRoom?.players?.find(x=>x.id===p.id)?.isBot).length;
 readyVoteBtn.innerHTML='<kbd>Enter</kbd> ';readyVoteBtn.append(`${mine?'Ready ✓':'Ready to vote'} (${ready.length} of ${people})`);readyVoteBtn.classList.toggle('on',mine);readyVoteBtn.setAttribute('aria-pressed',mine);
}
function toggleReady(){socket.emit('readyToVote',!latestGameState?.readyToVote?.includes(selfId));}
readyVoteBtn.addEventListener('click',toggleReady);
function readyKey(e){if(!/^(Numpad)?Enter$/.test(e.code)||e.repeat||paused||ui.panelOpen()||readyVoteBtn.classList.contains('hidden'))return false;e.preventDefault();toggleReady();return true;}
// The Mafia picks a name first: that player's house glows (only on this screen) and a marker leads there.
let prey=null;
function isHunting(){return ['MAFIA','DOCTOR','DETECTIVE','BODYGUARD'].includes(myRole)&&latestGameState?.phase==='NIGHT_ACTIONS'&&latestGameState.nightTurn===myRole&&!isSleeping&&!actionWasSubmitted&&isLocalAlive()&&(activeRoom?.game?.settings||latestGameState?.settings||{}).infiltration!==false;}
function selectPrey(id){prey=prey===id?null:id;for(const b of gameTargetList.children)b.classList.toggle('sel',b.dataset.prey===prey);}
const preyGlow=new THREE.Group();preyGlow.visible=false;scene.add(preyGlow);
{const cv=document.createElement('canvas');cv.width=4;cv.height=128;const cx=cv.getContext('2d'),gr=cx.createLinearGradient(0,0,0,128);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(255,255,255,1)');cx.fillStyle=gr;cx.fillRect(0,0,4,128);
 const mat=o=>new THREE.MeshBasicMaterial({color:0xffb45a,transparent:true,depthWrite:false,fog:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,...o});
 const wall=new THREE.Mesh(new THREE.CylinderGeometry(5.3,5.3,11,48,1,true),mat({map:new THREE.CanvasTexture(cv),opacity:.55}));wall.position.y=5.5;
 const ring=new THREE.Mesh(new THREE.RingGeometry(5,5.45,64),mat({opacity:.9}));ring.rotation.x=-Math.PI/2;ring.position.y=.06;preyGlow.add(wall,ring);}
// A name sign that keeps its size on screen and shows through walls. `key` is the small tile in front of the name.
function nameSprite(name,key,{size=.055,tile='#ffd23f',ink='#1d2233',order=20}={}){
 const cv=document.createElement('canvas'),cx=cv.getContext('2d'),font='800 44px "Nunito", sans-serif';cx.font=font;cv.width=Math.ceil(cx.measureText(name).width)+118;cv.height=80;
 cx.fillStyle='rgba(29,34,51,.92)';cx.beginPath();cx.roundRect(2,2,cv.width-4,76,20);cx.fill();cx.strokeStyle='#454f70';cx.lineWidth=3;cx.stroke();
 cx.fillStyle=tile;cx.beginPath();cx.roundRect(12,12,56,56,13);cx.fill();cx.font=font;cx.textBaseline='middle';cx.textAlign='center';cx.fillStyle=ink;if(String(key).length>1)cx.font='800 36px "Nunito", sans-serif';cx.fillText(String(key),40,42);cx.font=font;cx.textAlign='left';cx.fillStyle='#fff';cx.fillText(name,86,42);
 const map=new THREE.CanvasTexture(cv);map.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthTest:false,depthWrite:false,fog:false,toneMapped:false,sizeAttenuation:false}));
 sprite.scale.set(size*cv.width/cv.height,size,1);sprite.renderOrder=order;sprite.visible=false;scene.add(sprite);return sprite;
}
function clearNameSprites(list){for(const l of list){scene.remove(l.sprite);l.sprite.material.map.dispose();l.sprite.material.dispose();}list.length=0;}
// Every house shows its owner's name and its number to everyone, all match long.
const houseLabels=[];let houseLabelKey='';
function syncHouseLabels(){
 const owners=(activeRoom?.players||[]).filter(p=>p.house),key=JSON.stringify(owners.map(p=>[p.id,p.house,p.name]));if(key===houseLabelKey)return;houseLabelKey=key;clearNameSprites(houseLabels);
 for(const p of owners)houseLabels.push({id:p.id,house:p.house,sprite:nameSprite(p.name,String(p.house).padStart(2,'0'),{size:.052,tile:p.id===selfId?'#ffd98a':'#454f70',ink:p.id===selfId?'#1d2233':'#fff',order:19})});
}
// `marked` is the house the on-screen marker already names. A target's own sign, with its key, replaces the plain one.
function updateHouseLabels(marked){
 const on=started&&!cine&&!isSleeping&&Boolean(latestGameState)&&latestGameState.phase!=='LOBBY';
 for(const l of houseLabels){const h=houseInfo(l.house);l.sprite.position.set(h.x,5.2,h.z);l.sprite.visible=on&&l.house!==marked&&!huntLabels.some(x=>x.house===l.house&&x.sprite.visible);l.sprite.material.opacity=latestGameState?.players?.find(p=>p.id===l.id)?.alive===false?.5:1;}
}
// On a night walk, each possible target's sign carries the same number key as the list. Only the player whose turn it is sees the keys.
const huntLabels=[];
function clearHuntLabels(){clearNameSprites(huntLabels);}
function addHuntLabel(id,name,button){
 const house=mafiaTargetHomes.find(x=>x.id===id)?.house;if(!house)return;
 const sprite=nameSprite(name,button.querySelector('kbd').textContent),dist=document.createElement('small');button.lastChild.append(dist);huntLabels.push({id,house,sprite,dist});
}
function updateHuntLabels(){const on=isHunting()&&!cine;for(const l of huntLabels){const h=houseInfo(l.house),d=Math.hypot(h.x-player.position.x,h.z-player.position.z);l.sprite.position.set(h.x,5.2,h.z);l.sprite.visible=on&&l.id!==prey&&d>4.6;const t=`${Math.round(d)} m`;if(l.dist.textContent!==t)l.dist.textContent=t;}}
function preyHouse(){if(!prey||!isHunting())return null;const t=mafiaTargetHomes.find(x=>x.id===prey);return t?.house&&latestGameState.players?.find(p=>p.id===prey)?.alive?t:null;}
function updatePrey(){const t=preyHouse();if(!t){preyGlow.visible=false;if(latestGameState?.phase!=='NIGHT_ACTIONS')prey=null;return null;}
 const h=houseInfo(t.house),d=Math.hypot(h.x-player.position.x,h.z-player.position.z);preyGlow.position.set(h.x,0,h.z);preyGlow.visible=d>4.6;preyGlow.children[0].material.opacity=.26+Math.sin(performance.now()/420)*.07;return {h,d,name:t.name,house:t.house};}
function submitNightAction(targetId){if(myRole==='DOCTOR'&&targetId===selfId&&!latestGameState?.quietNight)doctorSelfUsed=true;if(myRole==='MAFIA'&&targetId)mafiaKillPicks.add(targetId);socket.emit('submitNightAction',{targetId});actionWasSubmitted=true;renderGameState(latestGameState);requestMouseLock();}
function drawMafiaFrame(state,alive){
 const can=Boolean(state?.phase==='NIGHT_ACTIONS'&&state.nightTurn==='MAFIA'&&myRole==='MAFIA'&&!isSleeping&&isLocalAlive()&&mafiaFrameEnabled&&mafiaFramesLeft>0&&!mafiaFramedTonight);
 mafiaFrameBox.classList.toggle('hidden',!can);
 if(!can){mafiaFrameList.innerHTML='';confirmFrameBtn.classList.add('hidden');return false;}
 const walk=(activeRoom?.game?.settings||state?.settings)?.infiltration!==false;
 mafiaFrameTitle.textContent=`Frame a player (${mafiaFramesLeft} left)`;
 mafiaFrameHint.textContent=walk?'Press Tab to use the mouse · Detective sees them as Mafia tonight':'Optional: Detective sees them as Mafia tonight';
 mafiaFrameList.innerHTML='';
 const pool=alive.filter(p=>!mafiaKillPicks.has(p.id));
 if(!pool.some(p=>p.id===frameChoice))frameChoice=undefined;
 for(const p of pool){
  const b=document.createElement('button');b.type='button';b.className='game-target';b.classList.toggle('sel',frameChoice===p.id);
  const t=document.createElement('span');t.textContent=p.name;
  const full=activeRoom?.players?.find(x=>x.id===p.id);
  if(full)b.append(ui.portrait(full),t);else b.append(t);
  b.addEventListener('click',()=>{frameChoice=frameChoice===p.id?undefined:p.id;drawMafiaFrame(latestGameState,alive);});
  mafiaFrameList.append(b);
 }
 const picked=pool.find(p=>p.id===frameChoice);
 confirmFrameBtn.classList.toggle('hidden',!picked);
 if(picked)confirmFrameBtn.textContent=`Confirm frame: ${picked.name}`;
 return true;
}
confirmFrameBtn.addEventListener('click',()=>{if(!frameChoice||!mafiaFrameEnabled||mafiaFramesLeft<=0||mafiaFramedTonight)return;socket.emit('submitMafiaFrame',{targetId:frameChoice});frameChoice=undefined;requestMouseLock();});
function submitVote(targetId){sfx.voteCast(ensureAudio());socket.emit('submitVote',{targetId});actionWasSubmitted=true;renderGameState(latestGameState);requestMouseLock();}
function setLocalSleeping(on){
 if(on&&!isSleeping){previousCameraMode=firstPerson;firstPerson=true;yaw=houseYaw(homeHouse||1)-Math.PI;pitch=.25;crouched=false;for(const k in keys)keys[k]=false;}
 if(!on&&isSleeping)firstPerson=previousCameraMode;
 if(on&&!isSleeping){cine=null;closeEyes(1500);sfx.cloth(ensureAudio());clearDetectiveTrails();}
 isSleeping=on;
}
let cine=null; // while set, a cinematic owns the camera and input is locked
const pause_=ms=>new Promise(r=>setTimeout(r,ms));
async function wakeCinematic(lookAround){
 if(cine){cine.look||=lookAround;return;}
 const me=cine={kind:'wake',look:lookAround};document.body.classList.add('cine');
 const back=firstPerson;firstPerson=true;poseMode='sleep';pitch=.95;
 await pause_(lookAround||latestGameState?.phase==='NIGHT_ACTIONS'?1100:500);if(cine!==me)return endCine();
 const eyes=blinkAwake();const t0=performance.now();
 while(performance.now()-t0<1750){if(cine!==me)return endCine();pitch+=(.5-pitch)*.02;await pause_(16);}
 wakeUp();
 while(tween){if(cine!==me)return endCine();pitch+=(0-pitch)*.07;await pause_(16);}
 await eyes;if(cine!==me)return endCine();
 if(me.look&&!ui.comfort.reduce){const base=yaw,t1=performance.now();for(;;){const k=(performance.now()-t1)/1500;if(k>=1||cine!==me)break;yaw=base+Math.sin(k*Math.PI*2)*.75*(1-k*.35);await pause_(16);}if(cine===me)yaw=base;}
 if(cine===me){cine=null;firstPerson=back;}endCine();
}
function endCine(){if(!cine)document.body.classList.remove('cine');}
async function killedCinematic(){
 const me=cine={kind:'death'};document.body.classList.add('cine');firstPerson=true;poseMode='sleep';
 const h=homeHouse||1,o=houseWorld(h,BED.x,BED.z),w=houseWorld(h,BED.x-2,BED.z+.3);yaw=Math.atan2(-(w.x-o.x),-(w.z-o.z));pitch=.02; // facing the wall
 stopSpeech();
 await deathCinematic({ac:ensureAudio(),step:d=>sfx.footstep(ensureAudio(),{distance:d,surface:'WOOD'}),roll:on=>document.body.classList.toggle('death-roll',on)});
 if(cine!==me)return;cine=null;isSleeping=false;deathAt??=performance.now()-3000;endCine();
 showToast('You are a ghost now. The village finds out at dawn. Fly with W A S D, Space and C. Press G to bet.',7000);
}
function setPrivateRole(data){myRole=data.role;doctorSelfUsed=Boolean(data.doctorSelfUsed);mafiaFrameEnabled=Boolean(data.frameEnabled);mafiaFramesLeft=Number(data.framesLeft)||0;recordLocalRole(data.matchId,data.role);mafiaTeammateIds=data.teammateIds||[];mafiaTargetHomes=data.targetHomes||[];homeHouse=data.homeHouse||homeHouse;myBedPosition=data.bedPosition||myBedPosition;actionWasSubmitted=false;if(activeRoom?.players?.some(p=>p.id===selfId&&p.sleeping))setLocalSleeping(true);privateRoleName.textContent=ui.roleName(data.role);privateRoleExtra.textContent=[data.role==='MAFIA'&&data.teammates?.length?`Mafia teammates: ${data.teammates.join(', ')}`:'',homeHouse?`Your home: House ${String(homeHouse).padStart(2,'0')}`:''].filter(Boolean).join(' · ');document.querySelector('#confirmRoleBtn').classList.toggle('hidden',!data.canConfirm);privateRoleCard.classList.remove('hidden');gamePanel.classList.remove('hidden');ui.fillRoleCard(data.role,latestGameState?.settings||activeRoom?.game?.settings);setRoleChip();refreshPlaques();if(data.canConfirm&&document.pointerLockElement)document.exitPointerLock();gameActionHint.textContent=data.canConfirm?'Your role is private. Confirm when you are ready.':'Your private role has been restored.';if(!started)enter();}

// An invite link (?room=CODE) fills in the code, so a friend only types a name.
let invite=(new URLSearchParams(location.search).get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);if(invite.length!==6)invite='';
function menuHint(){return invite?`You are invited to room ${invite}. Type your name and join.`:'';}
function setInvite(code){invite=code;menu.classList.toggle('invited',Boolean(code));joinRoomBtn.classList.toggle('primary-btn',Boolean(code));joinRoomBtn.classList.toggle('secondary-btn',!code);createRoomBtn.classList.toggle('primary-btn',!code);createRoomBtn.classList.toggle('secondary-btn',Boolean(code));}
function dropInvite(){if(!invite)return;setInvite('');const u=new URL(location.href);u.searchParams.delete('room');history.replaceState(null,'',u);}
if(invite)roomCodeInput.value=invite;setInvite(invite);if(server.waiting)connectionHint.textContent=server.waiting;
try{usernameInput.value=localStorage.getItem('rg5.name')||'';}catch{/* private mode */}
function setNetworkStatus(online){networkDot.classList.toggle('offline',!online);networkDot.classList.toggle('online',online);networkStatus.textContent=online?server.label||'Online':'Offline';createRoomBtn.disabled=joinRoomBtn.disabled=!online&&!server.app;connectionHint.textContent=online?menuHint():server.offline;}
function setLocalName(name){playerName=(name||'Guest').trim().slice(0,18)||'Guest';localCharacter.setName(playerName);}
function dieHere(){deathAt=performance.now();if(poseMode==='sleep'||isSleeping||cine)return;poseMode='dead';tween=null;seated=false;} // killed in bed: the body stays there
// Whoever is voted out dies in front of everyone, once there was time to read who voted for whom. The result moves aside just before, and nobody's view is turned for them.
const READ_VOTES=3200,ASIDE=700;let doomed=null; // {id, at}
function stepDoomed(){
 if(!doomed)return;const now=performance.now(),r=remotePlayers.get(doomed.id);if(now<doomed.at-ASIDE)return;
 if(!document.body.classList.contains('vote-fall')){ // the board makes room on the side where the victim is not
  let right=false;if(r){const at=r.root.position.clone().applyMatrix4(camera.matrixWorldInverse);right=at.x<0;}
  document.body.classList.toggle('fall-right',right);document.body.classList.add('vote-fall');
 }
 if(now<doomed.at)return;const id=doomed.id;doomed=null;
 if(id===selfId){if(!isLocalAlive()&&deathAt===null)dieHere();}else if(r)markRemoteEliminated(r,true);
 sfx.landing(ensureAudio(),{distance:r?ears().distanceTo(r.root.position):0,surface:'STONE'});
}
function markRemoteEliminated(r,flag){
 if(flag&&doomed&&remotePlayers.get(doomed.id)===r)return;
 if(flag&&!r.eliminated){r.eliminated=true;r.deathAt=performance.now();r.gone=false;r.tween=null;if(r.mode==='sleep'){r.tween=null;}else{r.mode='dead';r.seatIndex=null;}}
 else if(!flag&&r.eliminated){r.eliminated=false;r.gone=false;r.mode='stand';}
}
function disposeRemote(r){if(!r)return;scene.remove(r.root);r.character?.dispose?.();}
function addRemotePlayer(data){
 if(!data||data.id===selfId)return;
 if(data.spectator){const old=remotePlayers.get(data.id);if(old){disposeRemote(old);remotePlayers.delete(data.id);}return;}
 let r=remotePlayers.get(data.id);const isNew=!r||(!r.placed&&Boolean(data.position));
 if(!r){const character=createCharacter(data.name||'Guest',null,ui.characterOf(data));scene.add(character.root);r={id:data.id,character,root:character.root,targetPosition:new THREE.Vector3(),targetYaw:0,lookYaw:0,mode:'stand',speed:0,crouched:false,sprinting:false,jumping:false,raised:false,hop:hop(),positionKnown:false,lastMovementAt:0,seatIndex:null,tween:null,eliminated:false,gone:false};remotePlayers.set(data.id,r);}
 r.character.setModel(ui.characterOf(data));
 r.character.setCrown(Boolean(data.wearingCrown));
 const name=(data.name||'Guest')+(data.connected===false?' (away)':'');if(r.root.userData.playerName!==name){r.root.userData.playerName=name;r.character.setName(name);}
 if(data.position){
  r.positionKnown=true;r.placed=true;
  const want=data.sleeping||data.body?'sleep':data.sitting?'sit':'stand';
  if(isNew||(!r.tween&&want!==r.mode&&(!r.eliminated||data.body))){
   r.mode=want;r.seatIndex=data.sitting&&data.seatIndex!=null?data.seatIndex:null;
   let px=data.position.x,pz=data.position.z;if(want==='sit'&&r.seatIndex!==null){const sp=seatWorld(r.seatIndex);px=sp.x;pz=sp.z;}
   r.root.position.set(px,0,pz);r.targetPosition.set(px,0,pz);
   r.targetYaw=(data.yaw||0)+Math.PI;r.lookYaw=r.targetYaw;r.root.rotation.y=r.targetYaw;
  }else if(!r.tween&&r.mode==='stand'&&performance.now()-r.lastMovementAt>500){r.targetPosition.set(data.position.x,0,data.position.z);}
 }else r.positionKnown=false;
 if(data.sitting&&data.seatIndex!=null)r.seatIndex=data.seatIndex;
 if(!(lastWords&&lastWords.id===data.id&&performance.now()<lastWords.until&&data.alive===false))markRemoteEliminated(r,data.alive===false);if(data.body)r.gone=false;else if(isNew&&data.alive===false)r.gone=true; // someone who died earlier does not fall down again
 r.connected=data.connected!==false;
}
function applyDoorStates(doorStates={}){const now=performance.now();for(const d of doors){if(now-(d.localToggleAt||0)<1200)continue;if(latestGameState?.phase==='NIGHT_ACTIONS'&&!(d.house in doorStates))continue; /* out of sight at night: unknown, not shut */const open=Boolean(doorStates[d.house]);if(open!==d.open)setDoorOpen(d,open);}}
function applyWorldObjects(room){for(const w of windowObjects){const open=Boolean(room.windows?.[`${w.house}:${w.side}`]);w.open=open;setShutters(w,open);}for(const l of houseLamps){const on=room.lamps?.[String(l.house)]!==false;l.open=on;l.light.intensity=on&&currentWeather!=='BLACKOUT'?l.light.userData.baseIntensity:0;}updateLightPool(true);shineGround();}
function applyRoomSettings(settings){const map={settingRoleReveal:'roleReveal',settingInfiltration:'infiltration',settingFootprints:'footprints',settingWeather:'weather',settingVoice:'voice',settingDoctorRepeat:'doctorRepeat',settingMafiaFrame:'mafiaFrame',settingJester:'jester',settingCallRoles:'callRoles',settingLastWords:'lastWords',settingLetters:'letters',settingTomatoes:'tomatoes',settingSecretVotes:'secretVotes'};for(const [id,key] of Object.entries(map)){const el=document.getElementById(id);if(el)el.checked=['lastWords','tomatoes'].includes(key)?settings[key]!==false:Boolean(settings[key]);}document.querySelector('#settingBodyguard').checked=settings.rolePreset==='expanded';document.querySelector('#settingMafia').value=String(settings.mafiaCount||0);document.querySelector('#settingMafiaFrameCount').value=String(settings.mafiaFrameCount===1?1:2);for(const [id,key] of [['settingNight','nightSeconds'],['settingReturn','returnSeconds'],['settingDiscussion','discussionSeconds'],['settingGather','gatherSeconds'],['settingVoting','votingSeconds']]){const el=document.getElementById(id);if(el)el.value=String(settings[key]||45);}}
function saveRoomSettings(){if(!isRoomHost)return;socket.emit('updateSettings',{roleReveal:document.querySelector('#settingRoleReveal').checked,infiltration:document.querySelector('#settingInfiltration').checked,footprints:document.querySelector('#settingFootprints').checked,weather:document.querySelector('#settingWeather').checked,voice:document.querySelector('#settingVoice').checked,doctorRepeat:document.querySelector('#settingDoctorRepeat').checked,mafiaFrame:document.querySelector('#settingMafiaFrame').checked,mafiaFrameCount:Number(document.querySelector('#settingMafiaFrameCount').value),jester:document.querySelector('#settingJester').checked,callRoles:document.querySelector('#settingCallRoles').checked,lastWords:document.querySelector('#settingLastWords').checked,letters:document.querySelector('#settingLetters').checked,tomatoes:document.querySelector('#settingTomatoes').checked,secretVotes:document.querySelector('#settingSecretVotes').checked,rolePreset:document.querySelector('#settingBodyguard').checked?'expanded':'classic',mafiaCount:Number(document.querySelector('#settingMafia').value),nightSeconds:Number(document.querySelector('#settingNight').value),returnSeconds:Number(document.querySelector('#settingReturn').value),gatherSeconds:Number(document.querySelector('#settingGather').value),discussionSeconds:Number(document.querySelector('#settingDiscussion').value),votingSeconds:Number(document.querySelector('#settingVoting').value)});}
let restoreState=true;
function applyLocalServerState(p){
 if(tween||!p.position||poseMode==='dead')return;
 const sp=new THREE.Vector3(p.position.x,0,p.position.z);
 if(restoreState){
  restoreState=false;
  if(!p.sleeping){if(cine){cine=null;endCine();}if(isSleeping)setLocalSleeping(false);openEyes();poseMode='stand';seated=false;seatedIndex=null;} // the night may have ended while we were away
  if(p.sitting&&p.seatIndex!=null){poseMode='sit';seated=true;seatedIndex=p.seatIndex;const w=seatWorld(p.seatIndex);player.position.copy(w);player.rotation.y=(p.yaw||0)+Math.PI;}
  else if(p.sleeping){poseMode='sleep';player.position.copy(sp);player.rotation.y=(p.yaw||0)+Math.PI;}
  else{player.position.copy(sp);}
  return;
 }
 if(poseMode==='stand'&&Math.hypot(sp.x-player.position.x,sp.z-player.position.z)>2.4&&!p.sleeping&&!p.sitting)player.position.copy(sp);
}
function syncRoom(room){activeRoom=room;server.onRoom?.(room.code,room);syncHouseLabels();queueMicrotask(()=>{if(started){dockHostControls(true);if(latestGameState)updateBanner(latestGameState);}});if(room.houseCount)buildVillage(room.houseCount);if(room.game?.weather)setWeather(room.game.weather);roomCodeDisplay.textContent=room.code;document.querySelector('#playerCount').textContent=`${room.count} / ${room.maxPlayers}`;document.querySelector('#hostLabel').textContent=room.hostId===selfId?'You are the host':'Host: '+(room.players.find(p=>p.id===room.hostId)?.name||'?');isRoomHost=room.hostId===selfId;document.querySelector('#hostSettings').classList.toggle('hidden',!isRoomHost||room.game?.phase!=='LOBBY');document.querySelector('#botControls').classList.toggle('hidden',!isRoomHost||room.game?.phase!=='LOBBY');if(room.game?.settings)applyRoomSettings(room.game.settings);document.body.classList.toggle('no-tomatoes',room.game?.settings?.tomatoes===false);startMatchBtn.style.display=isRoomHost&&room.game?.phase==='LOBBY'?'inline-block':'none';const minP=room.minPlayers||5;startMatchBtn.disabled=room.players.filter(p=>p.connected!==false).length<minP;const short=minP-room.players.filter(p=>p.connected!==false).length;startMatchBtn.textContent=short>0?`Need ${short} more`:'Start game';startMatchBtn.classList.toggle('primary-btn',short<=0);startMatchBtn.classList.toggle('secondary-btn',short>0);{const fill=document.querySelector('#fillBotsBtn');fill.classList.toggle('hidden',short<=0);fill.textContent=`Fill to ${minP} with bots`;}const liveIds=new Set();for(const p of room.players){if(p.id===selfId){applyLocalServerState(p);if(p.sleeping&&!isSleeping&&latestGameState?.phase!=='LOBBY')setLocalSleeping(true);continue;}liveIds.add(p.id);addRemotePlayer(p);}for(const [id,r] of remotePlayers){if(!liveIds.has(id)){disposeRemote(r);remotePlayers.delete(id);}}
 ui.setView({room,selfId});if(!started)ui.drawLobby(room,selfId);{const me=room.players.find(p=>p.id===selfId);if(me){localCharacter.setModel(ui.characterOf(me));localCharacter.setCrown(Boolean(me.wearingCrown));}if(me?.spectator&&!isSleeping){poseMode='dead';player.visible=false;}}
 applyDoorStates(room.doors);applyWorldObjects(room);updateTableCards();if(room.game)renderGameState(room.game);}
function createOrJoin(kind){setLocalName(usernameInput.value);try{localStorage.setItem('rg5.name',usernameInput.value.trim());}catch{/* private mode */}if(server.reroute?.(kind,roomCodeInput.value,socket.connected,text=>connectionHint.textContent=text))return;const payload={name:playerName,maxPlayers:12,resumeToken,character:ui.myCharacter(),roleHistory:loadRoleHistory()};if(kind==='join')payload.code=roomCodeInput.value.trim().toUpperCase();if(kind==='join'&&payload.code.length!==6){connectionHint.textContent='Enter the complete 6-character room code.';return;}createRoomBtn.disabled=true;joinRoomBtn.disabled=true;socket.timeout(7000).emit(kind==='create'?'createRoom':'joinRoom',payload,(err,result)=>{createRoomBtn.disabled=!socket.connected;joinRoomBtn.disabled=!socket.connected;if(err){connectionHint.textContent='The server did not respond. Please try again.';return;}if(!result?.ok){if(kind==='join'&&/^Room code not found/.test(result?.error)&&server.elsewhere?.(payload.code,text=>connectionHint.textContent=text))return;if(result?.pending)resumed=true;connectionHint.textContent=result?.error||'Could not connect to this room.';return;}resumed=true;leftOffline=false;dropInvite();selfId=result.selfId;ui.clearJournal();syncRoom(result.room);syncRecords();if(result.spectator){menu.classList.add('hidden');enter();showToast('A match is running. You are watching until it ends.',6000);}else{menu.classList.add('hidden');lobbyPanel.classList.remove('hidden');}connectionHint.textContent='';});}
function enter(){ui.closeCloset();socket.emit('askBall');if(!activeRoom){showToast('Create or join a room first.');return;}menu.classList.add('hidden');lobbyPanel.classList.add('hidden');hud.classList.remove('hidden');started=true;if(activeRoom.game?.phase&&activeRoom.game.phase!=='LOBBY')gamePanel.classList.remove('hidden');loading.style.opacity='0';setTimeout(()=>loading.classList.add('hidden'),650);document.body.classList.add('in-game');dockHostControls(true);if(latestGameState&&!myRole)renderGameState(latestGameState);showToast('Press H to see the controls',4200);requestMouseLock();if((latestGameState?.phase||'LOBBY')==='LOBBY')ui.tutorial(false);}
// Coming back after a lost connection. A slow answer is retried; only a clear "no such room" sends the player to the menu.
let resumed=false,resumeTry=0;
function resume(){const mine=++resumeTry;restoreState=true;tween=null;socket.timeout(6000).emit('resumeSession',{resumeToken},(err,result)=>{if(mine!==resumeTry||!socket.connected)return;if(err){if(activeRoom)setTimeout(()=>{if(mine===resumeTry&&socket.connected)resume();},1500);return;}resumed=true;if(leftOffline){leftOffline=false;if(result?.ok)socket.emit('leaveRoom');return;}if(result?.ok){selfId=result.selfId;ui.clearJournal();if(result.room.players?.find(p=>p.id===selfId)?.spectator){myRole=null;mafiaTeammateIds=[];document.querySelector('#roleChip').classList.add('hidden');}syncRoom(result.room);if(!started){menu.classList.add('hidden');lobbyPanel.classList.remove('hidden');}showToast('You are back in the game.');}else if(activeRoom){leaveRoom(false);connectionHint.textContent='That room no longer exists. Create or join another one.';showToast('Your room has closed.');}else if(server.auto){const kind=server.auto;server.auto=null;createOrJoin(kind);}});}
socket.on('connect',()=>{setNetworkStatus(true);resume();syncRecords();loadRecords();});socket.on('replaced',()=>{socket.disconnect();showToast('The game was opened in another tab. Close this one, or refresh it to play here.',60000);});
socket.on('seatGranted',()=>{connectionHint.textContent='You have your seat back.';resume();});
socket.on('seatDenied',()=>{connectionHint.textContent='The players did not recognise you. Join with a different name to watch.';});
socket.on('seatRequest',d=>ui.askSeat(d,ok=>socket.emit('answerSeat',{id:d.id,ok})));
socket.on('seatClosed',d=>ui.closeSeat(d.id));
socket.on('disconnect',()=>{resumed=false;setNetworkStatus(false);showToast('Connection lost. Reconnecting…');});socket.on('connect_error',()=>setNetworkStatus(false));socket.on('roomUpdated',syncRoom);
socket.on('playerMoved',data=>{const r=remotePlayers.get(data.id);if(!r||!data.position)return;r.positionKnown=true;r.lastMovementAt=performance.now();
 const tx=data.position.x,tz=data.position.z;
 if(r.mode==='sleep'){r.mode='stand';r.tween=makeTween(r.root,new THREE.Vector3(tx,0,tz),r.root.rotation.y,.9);}
 r.targetPosition.set(tx,0,tz);r.lookYaw=(data.yaw||0)+Math.PI;r.targetYaw=Number.isFinite(data.facing)?data.facing:r.lookYaw;r.moving=Boolean(data.moving);r.crouched=Boolean(data.crouched);r.sprinting=Boolean(data.sprinting);
 if(data.jumping&&!r.jumping&&r.mode==='stand'&&!r.tween)leap(r.hop);r.jumping=Boolean(data.jumping);r.raised=Boolean(data.raised);});
socket.on('doorState',data=>{const door=doors.find(d=>d.house===data.house);if(!door)return;const dd=ears().distanceTo(door.position);if(!isSleeping&&dd<(data.quiet?3:16)&&['NIGHT_ACTIONS','LOBBY','MORNING','DISCUSSION','RETURN_HOME','ROUND_COMPLETE'].includes(latestGameState?.phase||'LOBBY'))sfx.door(ensureAudio(),{open:Boolean(data.open),quiet:Boolean(data.quiet),gain:.9*(1-dd/20),pan:sideOf(door.position)});setDoorOpen(door,Boolean(data.open),Boolean(data.quiet));door.localToggleAt=0;});
socket.on('worldObjectState',data=>{if(data.kind==='WINDOW'){const w=windowObjects.find(x=>x.house===data.house&&x.side===data.side);if(w){w.open=data.open;setShutters(w,data.open);}}else if(data.kind==='LAMP'){const l=houseLamps.find(x=>x.house===data.house);if(l){l.open=data.open;l.light.intensity=data.open&&currentWeather!=='BLACKOUT'?l.light.userData.baseIntensity:0;updateLightPool(true);shineGround();}}});
socket.on('playerReconnected',data=>showToast(`${data.name} reconnected.`));
socket.on('playerSleep',data=>{
 const sleeping=Boolean(data.sleeping),pos=new THREE.Vector3(data.position.x,0,data.position.z),faceYaw=Number.isFinite(data.yaw)?data.yaw+Math.PI:null;
 if(data.id===selfId){
  if(sleeping){poseMode='sleep';seated=false;seatedIndex=null;tween=makeTween(player,pos,faceYaw??player.rotation.y,1.1);}
  else if(data.eliminated||cine?.kind==='death'||!isLocalAlive()){if(cine?.kind!=='death'&&isSleeping){setLocalSleeping(false);openEyes();}return;} // killed while reconnecting: still open the eyes
  setLocalSleeping(sleeping);
  if(!sleeping&&poseMode==='sleep')wakeCinematic(false);else if(!sleeping)openEyes();
 }else{
  const r=remotePlayers.get(data.id);if(!r)return;r.positionKnown=true;
  if(sleeping){r.mode='sleep';r.seatIndex=null;if(r.root.position.distanceTo(pos)>5)r.root.position.copy(pos);r.tween=makeTween(r.root,pos,faceYaw??r.root.rotation.y,1.1);r.targetPosition.copy(pos);r.targetYaw=faceYaw??r.targetYaw;}
  else if(data.eliminated||r.eliminated){if(data.eliminated&&!r.placed){r.placed=true;r.mode='sleep';r.root.position.copy(pos);r.targetPosition.copy(pos);r.root.rotation.y=r.targetYaw=faceYaw??0;}return;} // the body stays in bed for everyone to find
  else if(r.mode==='sleep'){r.mode='stand';r.tween=makeTween(r.root,pos,r.root.rotation.y,.95);r.targetPosition.copy(pos);}
 }
});
socket.on('playerSeated',data=>{
 const pos=new THREE.Vector3(data.position.x,0,data.position.z);
 if(data.id===selfId){
  if(data.sitting){if(isSleeping)setLocalSleeping(false);if(cine){cine=null;firstPerson=previousCameraMode;openEyes();endCine();}if(latestGameState)queueMicrotask(()=>updateBanner(latestGameState));if(poseMode!=='sit'||seatedIndex!==data.seatIndex){poseMode='sit';seated=true;seatedIndex=data.seatIndex;const face=(data.yaw||0)+Math.PI,seat=seatWorld(data.seatIndex);if(player.position.distanceTo(seat)>5){player.position.copy(seat);player.rotation.y=face;}tween=makeTween(player,seat,face,.5);yaw=data.yaw||0;pitch=-.35;}}
  else if(poseMode==='sit'&&!(lastWords&&lastWords.id===selfId&&performance.now()<lastWords.until)){poseMode='stand';seated=false;seatedIndex=null;tween=makeTween(player,pos,player.rotation.y,.85);}
  return;}
 const r=remotePlayers.get(data.id);if(!r)return;r.positionKnown=true;
 const face=(data.yaw||0)+Math.PI;
 if(data.sitting){r.mode='sit';r.seatIndex=Number.isInteger(data.seatIndex)?data.seatIndex:null;if(r.root.position.distanceTo(pos)>5)r.root.position.copy(pos);r.tween=makeTween(r.root,pos,face,1.05);r.targetYaw=face;}
 else if(!(lastWords&&lastWords.id===data.id&&performance.now()<lastWords.until)){r.mode='stand';r.seatIndex=null;r.tween=makeTween(r.root,pos,r.root.rotation.y,.85);}
 r.targetPosition.copy(pos);
});
socket.on('youWereKilled',killedCinematic);
socket.on('privateWake',data=>{
 if(!data.resumed)actionWasSubmitted=false;doctorSelfUsed=Boolean(data.doctorSelfUsed);if(data.role==='MAFIA'){mafiaFrameEnabled=Boolean(data.frameEnabled);mafiaFramesLeft=Number(data.framesLeft)||0;mafiaFramedTonight=Boolean(data.framedTonight);frameChoice=undefined;if(!data.resumed)mafiaKillPicks.clear();}setLocalSleeping(false);if(data.resumed){poseMode='stand';tween=null;openEyes();}else wakeCinematic(data.role==='MAFIA');
 const walk=(activeRoom?.game?.settings||latestGameState?.settings)?.infiltration!==false;
 if(!walk&&document.pointerLockElement)document.exitPointerLock();
 if(latestGameState)renderGameState({...latestGameState,nightTurn:data.role});
});
socket.on('nightTurn',data=>{if(latestGameState)renderGameState({...latestGameState,deadline:data?.deadline??latestGameState.deadline,nightTurn:isSleeping?null:(data?.role??latestGameState.nightTurn)});});
socket.on('positionCorrection',data=>{if(!data?.position||tween||poseMode==='sit')return;if(Math.hypot(data.position.x-player.position.x,data.position.z-player.position.z)>(data.force?.7:1.5)){player.position.set(data.position.x,0,data.position.z);playerVelocity.set(0,0,0);}});
socket.on('playerJoined',data=>started&&showToast(`${data.name} joined the room.`));
let lastPhaseKey='';
function phaseKey(st){return `${st?.phase}|${st?.round}|${st?.nightTurn||''}`;}
socket.on('gameState',state=>renderGameState(state));
socket.on('privateRole',setPrivateRole);
socket.on('privateInvestigation',data=>{actionWasSubmitted=true;clearTargets();gameNotice.textContent=`${data.targetName} is ${data.result==='MAFIA'?'Mafia':'not Mafia'}. Only you know this.`;announce(`${data.targetName} is ${data.result==='MAFIA'?'Mafia':'not Mafia'}.`,{speak:false});});
socket.on('actionSubmitted',d=>{gameActionHint.textContent=d?.message||'Action submitted. Waiting for the other players.';clearTargets();if(d?.message)showToast(d.message);});
socket.on('hostAnnouncement',()=>{});
socket.on('notice',d=>{if(d?.message)showToast(d.message,3200);});
socket.on('actionState',d=>{actionWasSubmitted=Boolean(d.submitted);if(d.confirmed)document.querySelector('#confirmRoleBtn').classList.add('hidden');if(latestGameState)renderGameState(latestGameState);});
socket.on('nightView',v=>{for(const p of v?.players||[])if(p.id!==selfId)addRemotePlayer(p);applyDoorStates(v?.doors);});
socket.on('outOfSight',d=>{const r=remotePlayers.get(d?.id);if(r)r.positionKnown=false;});
socket.on('mafiaPick',d=>{if(d?.targetId)mafiaKillPicks.add(d.targetId);showToast(`${d.from} chose ${d.targetName}.`,6000);if(latestGameState)renderGameState(latestGameState);});
socket.on('mafiaFrameSet',d=>{mafiaFramesLeft=Number(d.framesLeft)||0;mafiaFramedTonight=true;frameChoice=undefined;showToast(`${d.targetName} is framed for the Detective tonight (${mafiaFramesLeft} left).`,5000);if(latestGameState)renderGameState(latestGameState);});
socket.on('mafiaFrameRefunded',d=>{mafiaFramesLeft=Number(d.framesLeft)||0;mafiaFramedTonight=false;frameChoice=undefined;showToast(`Your target was killed — frame refunded (${mafiaFramesLeft} left).`,5000);if(latestGameState)renderGameState(latestGameState);});
socket.on('history',h=>ui.setHistory(h));
socket.on('chatMessage',m=>{if(m?.fromId!==selfId)sfx.chatPing(ensureAudio());ui.addChatMessage(m);});
socket.on('chatHistory',h=>ui.setChatHistory(h));
socket.on('journalExpired',()=>ui.expireEvidence());
socket.on('actionRejected',data=>{actionWasSubmitted=Boolean(data?.submitted);if(latestGameState)renderGameState(latestGameState);showToast(data?.message||'Action rejected.');});
socket.on('privateHome',data=>{homeHouse=data.house;myBedPosition=data.bed;refreshPlaques();});
let heardText='',heardUntil=0;
socket.on('nightSound',d=>{
 const pan={left:-.85,right:.85}[d.side]||0,from={left:' To your left.',right:' To your right.',behind:' Behind you.',ahead:' Beyond the wall in front of you.'}[d.side]||'';
 if(d.kind==='DOOR'){sfx.doorFromBed(ensureAudio(),{distance:d.distance||4,pan});heardText='A door creaks right outside!';}
 else{sfx.stepFromBed(ensureAudio(),{distance:d.distance||4,running:d.kind==='RUN',pan});heardText=d.kind==='RUN'?'Someone is running right outside!':'Footsteps… right outside your wall.';}
 heardText+=from;heardUntil=performance.now()+3500;});
initDreams(socket,ensureAudio);socket.on('dream',offerDream);initReplay(socket,()=>{if(started&&!paused&&!ui.panelOpen())requestMouseLock();});initBoard(()=>selfId,()=>{if(started&&!paused)requestMouseLock();});socket.on('dreamBoard',setBoard);socket.on('matchDreams',d=>ui.drawMatchDreams(d,selfId));
socket.on('privateEvidence',d=>{addEvidence(d);});
socket.on('weatherChanged',data=>{setWeather(data.weather);showToast(`Weather: ${String(data.weather).toLowerCase()}`);});
socket.on('environmentEvent',data=>{showToast(data.message||data.type);});
socket.on('sleepTimeout',()=>showToast('The night begins. Late players were moved into sleep.'));
socket.on('playerGesture',data=>{if(data.gesture){const r=remotePlayers.get(data.id);if(data.id===selfId||r?.root.visible)sfx.gesture(ensureAudio(),data.gesture,data.id===selfId?{}:{distance:ears().distanceTo(r.root.position),pan:sideOf(r.root.position)});}if(data.id===selfId){localGesture=data.gesture;localGestureUntil=performance.now()+(SONG_NAMES.includes(data.gesture)?DANCE_MS:1900);if(SONG_NAMES.includes(data.gesture)&&firstPerson){firstPerson=false;emoteFp=true;}}else showGesture(data.id,data.gesture);});
socket.on('hostInventory',data=>{if(!isRoomHost||!data?.event)return;const log=document.querySelector('#hostLog');log.classList.remove('hidden');const line=document.createElement('div');line.textContent=`${new Date(data.event.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})} · ${data.event.type} · ${data.event.actorName}${data.event.targetName?' → '+data.event.targetName:''}`;log.prepend(line);while(log.children.length>8)log.lastChild.remove();});
socket.on('settingsUpdated',data=>{if(data&&started)showToast('Rules saved');});
const printGeo=new THREE.PlaneGeometry(.13,.3);
const detectiveTrailGroup=new THREE.Group();scene.add(detectiveTrailGroup);
const trailMat=new THREE.MeshBasicMaterial({color:0x7ce8ff,transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending,fog:false});
function clearDetectiveTrails(){detectiveTrailGroup.clear();}
socket.on('detectiveTrails',d=>{clearDetectiveTrails();let k=0;for(const f of d?.footprints||[]){const m=new THREE.Mesh(printGeo,trailMat);m.rotation.x=-Math.PI/2;m.rotation.z=f.yaw||0;const side=(k++%2?.11:-.11);m.position.set(f.x+Math.cos(f.yaw||0)*side,.05,f.z-Math.sin(f.yaw||0)*side);detectiveTrailGroup.add(m);}if((d?.footprints||[]).length)showToast('Glowing trails are visible outside. Return to bed (E) when done.',4500);else showToast('Nobody ran tonight, so there are no trails. Return to bed (E) when done.',4500);});
socket.on('morningResult',data=>{const line=data.nobodyDied?'Nobody died last night.':`${data.eliminated.name} was found dead.`;gameNotice.textContent=line;updateDeathBoard(data.nobodyDied?'NO DEATH REPORTED':'FOUND AT DAWN',line);setTimeout(()=>announce(line),900);readLetter(data.letter,3200);});
// Results must be readable even with subtitles switched off.
function announce(text,options){narrate(text,options);if(ui.comfort.subs==='off')showToast(text,6000);}
let matchDecided=false;
socket.on('voteResult',data=>{sfx.voteEnds(ensureAudio(),Boolean(data.eliminated));lastVote=data;matchDecided=Boolean(data.final);const waitMs=data.eliminated?Math.max(READ_VOTES,data.lastWordsMs||0):0;doomed=data.eliminated?{id:data.eliminated.id,at:performance.now()+waitMs}:null;if(data.eliminated&&data.lastWordsMs>0){const seatIdx=data.eliminated.seatIndex,pos=Number.isInteger(seatIdx)?seatWorld(seatIdx):data.eliminated.id===selfId?player.position.clone():remotePlayers.get(data.eliminated.id)?.root.position.clone()||new THREE.Vector3();lastWords={id:data.eliminated.id,name:data.eliminated.name,seatIndex:seatIdx,until:doomed.at,pos};}else lastWords=null;gameNotice.textContent=data.eliminated?`${data.eliminated.name} was voted out.`:'Nobody was voted out.';updateDeathBoard(data.eliminated?'VOTED OUT':'NO ELIMINATION',data.eliminated?`${data.eliminated.name} was eliminated by the village vote.`:'The vote ended in a tie or was skipped.');readLetter(data.letter,waitMs+1300);announce(data.eliminated?`${data.eliminated.name} was voted out.`:'Nobody was voted out.',{speak:false});});
socket.on('matchResults',data=>{if(boardOpen())closeBoard();toastEl.classList.remove('show');fireworks(20000);sfx.matchEnds(ensureAudio(),data.winner);gameNotice.textContent='';ui.toggleJournal(false);ui.showResults(data,{selfId,isHost:isRoomHost});updateDeathBoard('MATCH COMPLETE',`${data.winner} wins. ${data.roleReveal?'Roles revealed in the match report.':'Role reveal was disabled by the host.'}`);narrate(data.winner==='MAFIA'?'The Mafia wins.':data.winner==='JESTER'?'The Jester fooled you all.':'The village wins.',{speak:false});});
document.querySelector('#fillBotsBtn').addEventListener('click',()=>{const n=(activeRoom?.minPlayers||5)-(activeRoom?.players?.filter(p=>p.connected!==false).length||0);for(let i=0;i<n;i++)socket.emit('addBot');});document.querySelector('#addBotBtn').addEventListener('click',()=>socket.emit('addBot'));document.querySelector('#hostSkipBtn').addEventListener('click',()=>socket.emit('hostSkip'));document.querySelector('#removeBotBtn').addEventListener('click',()=>socket.emit('removeBot'));
startMatchBtn.addEventListener('click',()=>{socket.emit('startMatch');showToast('Starting the match…');});
startMatchWorldBtn.addEventListener('click',()=>{socket.emit('startMatch');showToast('Starting the match…');});
document.querySelector('#confirmRoleBtn').addEventListener('click',()=>{socket.emit('confirmRole');document.querySelector('#confirmRoleBtn').classList.add('hidden');gamePanel.classList.add('hidden');requestMouseLock();privateRoleCard.classList.add('hidden');gameActionHint.textContent='Waiting for all players to confirm their roles.';if([...(latestGameState?.players||[])].length>1)showToast('Waiting for everyone to read their card…',3500);});
nextRoundBtn.addEventListener('click',()=>socket.emit('nextRound'));
for(const id of ['settingVoice','settingRoleReveal','settingInfiltration','settingFootprints','settingWeather','settingDoctorRepeat','settingMafiaFrame','settingMafiaFrameCount','settingJester','settingCallRoles','settingLastWords','settingLetters','settingTomatoes','settingSecretVotes','settingMafia','settingBodyguard','settingNight','settingReturn','settingDiscussion','settingGather','settingVoting'])document.getElementById(id).addEventListener('change',saveRoomSettings);
document.querySelector('#rulesPresets')?.addEventListener('click',e=>{const key=e.target.closest('button')?.dataset.preset,p=key&&ui.RULE_PRESETS[key];if(!p||!isRoomHost)return;applyRoomSettings({...p,voice:document.querySelector('#settingVoice').checked,letters:document.querySelector('#settingLetters').checked,tomatoes:document.querySelector('#settingTomatoes').checked,secretVotes:document.querySelector('#settingSecretVotes').checked});saveRoomSettings();});
createRoomBtn.addEventListener('click',()=>createOrJoin('create'));
joinRoomBtn.addEventListener('click',()=>createOrJoin('join'));
roomCodeInput.addEventListener('input',()=>{if(server.app)return;roomCodeInput.value=roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);});
document.querySelector('#enterWorldBtn').addEventListener('click',enter);
function copyText(text,label){const done=()=>showToast(`${label} copied`),byHand=()=>{ // the clipboard API is missing on a plain http link (same Wi-Fi)
  const t=document.createElement('textarea');t.value=text;t.style.cssText='position:fixed;opacity:0';document.body.append(t);t.select();let ok=false;try{ok=document.execCommand('copy');}catch{/* not supported */}t.remove();if(ok)done();else showToast(`${label}: ${text}`,9000);};
 if(navigator.clipboard)navigator.clipboard.writeText(text).then(done).catch(byHand);else byHand();}
document.querySelector('#copyCodeBtn').addEventListener('click',()=>{if(activeRoom)copyText(activeRoom.code,'Room code');});
document.querySelector('#copyLinkBtn').addEventListener('click',()=>{if(activeRoom)copyText(`${server.link}?room=${activeRoom.code}`,'Invite link');});
document.querySelector('#copyLinkBtn').classList.toggle('hidden',!server.link);
function toggleJournal(){const on=ui.toggleJournal();sfx.page(ensureAudio());if(on){if(document.pointerLockElement)document.exitPointerLock();}else if(!paused)requestMouseLock();}
function toggleChat(){const on=ui.toggleChat();if(on){if(document.pointerLockElement)document.exitPointerLock();}else if(started&&!paused)requestMouseLock();}
document.querySelector('#lobbyChatBtn')?.addEventListener('click',()=>toggleChat());
initGhosts(socket,{scene,send:(event,data)=>socket.emit(event,data),makeLabel:name=>nameSprite(name,'👻',{size:.04,tile:'#5d79b8',ink:'#fff',order:18}),dropLabel:sprite=>clearNameSprites([{sprite}]),closed:()=>{if(started&&!paused)requestMouseLock();}});
const armOut=id=>{if(id===selfId){localGesture='POINT';localGestureUntil=performance.now()+650;}else{const r=remotePlayers.get(id);if(r){r.gesture='POINT';r.gestureUntil=performance.now()+650;}}};
initFun(socket,{scene,camera,player,people:remotePlayers,audio:ensureAudio,ears,side:sideOf,toast:showToast,me:()=>selfId,name:()=>playerName,houses:()=>currentHouseCount||6,phase:()=>latestGameState?.phase||'LOBBY',settings:()=>activeRoom?.game?.settings,inRoom:()=>Boolean(activeRoom),started:()=>started,cheer:()=>fireworks(5000),alive:isLocalAlive,pose:()=>poseMode,
 resume:()=>{if(started&&!paused)requestMouseLock();}});
initTomatoes(socket,{scene,camera,player,people:remotePlayers,audio:ensureAudio,ears,side:sideOf,toast:showToast,me:()=>selfId,houses:()=>currentHouseCount||6,phase:()=>latestGameState?.phase||'LOBBY',settings:()=>activeRoom?.game?.settings,inRoom:()=>Boolean(activeRoom),alive:isLocalAlive,pose:()=>poseMode,firstPerson:()=>firstPerson,reduce:()=>ui.comfort.reduce,thrown:armOut});
initRecords(socket,{name:()=>usernameInput.value,pick:(name,look)=>{usernameInput.value=name;if(look)ui.wear(look);},resume:()=>{if(started&&!paused)requestMouseLock();},changed:()=>{if(activeRoom&&!started)ui.drawLobby(activeRoom,selfId);}});
usernameInput.addEventListener('input',markName);
initParty(socket,{people:remotePlayers,me:()=>selfId,gesture:id=>{if(id===selfId)return localGesture&&performance.now()<localGestureUntil&&localSpeed<.3?{name:localGesture,ch:localCharacter,root:player}:null;const r=remotePlayers.get(id);return r?.gesture&&performance.now()<r.gestureUntil&&r.root.visible&&r.speed<.3?{name:r.gesture,ch:r.character,root:r.root}:null;},scene,camera,audio:ensureAudio,ears,side:sideOf,toast:showToast,phase:()=>latestGameState?.phase||'LOBBY',started:()=>started,reduce:()=>ui.comfort.reduce,rootOf:id=>id===selfId?player:remotePlayers.get(id)?.root});
const panelClosed=()=>{if(started&&!paused&&latestGameState?.phase!=='VOTING')requestMouseLock();};
voice.initVoice({closed:panelClosed,distance:id=>{const r=remotePlayers.get(id);return r?.positionKnown?ears().distanceTo(r.root.position):0;},send:(event,data)=>socket.emit(event,data),toast:showToast,online:()=>socket.connected},socket);
ui.initUi({chat:text=>socket.emit('chatMessage',{text}),character:m=>{if(activeRoom)socket.emit('setCharacter',m);},crown:on=>{if(activeRoom)socket.emit('setCrown',on);},toLobby:()=>socket.emit('nextRound'),ready:()=>socket.emit('setReady',!activeRoom?.players?.find(p=>p.id===selfId)?.ready),closed:panelClosed});
for(const id of ['graphicsQuality','shadowsToggle'])queueMicrotask(()=>document.getElementById(id).dispatchEvent(new Event('change')));
let leftOffline=false; // left while the connection was down: tell the server once it is back
function leaveRoom(tell=true){server.onLeave?.();if(socket.connected)resumeTry++;localGesture=null;forgetFun();clearTomatoes();loadRecords();stopParty();doomed=null;lastWords=null;lastWordsBanner.classList.add('hidden');localCharacter.setCrown(false);closeReplay();forgetDreams();setBoard([]);ui.closeCloset();ui.hideResults();ui.toggleJournal(false);ui.clearJournal();ui.toggleChat(false);ui.clearChat();ui.clearSeats();connectionHint.textContent=menuHint();gameNotice.textContent='';document.querySelector('#hostLog').innerHTML='';document.querySelector('#hostLog').classList.add('hidden');updateDeathBoard('VILLAGE NOTICE','No news yet.');matchDecided=false;if(tell)(socket.connected?socket.emit('leaveRoom'):leftOffline=true);voice.leave();paused=false;document.querySelector('#pausePanel').classList.add('hidden');clearNarration();if(document.pointerLockElement)document.exitPointerLock();activeRoom=null;myRole=null;doctorSelfUsed=false;mafiaFrameEnabled=false;mafiaFramesLeft=0;mafiaFramedTonight=false;frameChoice=undefined;mafiaKillPicks.clear();latestGameState=null;homeHouse=null;lastPhaseKey='';narrState={phase:null,turn:null};started=false;document.body.classList.remove('in-game','cine');cine=null;clearDeath();if(isSleeping)setLocalSleeping(false);openEyes();hud.classList.add('hidden');poseMode='stand';tween=null;seated=false;seatedIndex=null;deathAt=null;player.visible=true;firstPerson=previousCameraMode;privateRoleCard.classList.add('hidden');gamePanel.classList.add('hidden');for(const r of remotePlayers.values())disposeRemote(r);remotePlayers.clear();lobbyPanel.classList.add('hidden');menu.classList.remove('hidden');isRoomHost=false;dockHostControls(false);document.querySelector('#roleChip').classList.add('hidden');showToast('You left the room.');}
document.querySelector('#leaveRoomBtn').addEventListener('click',()=>leaveRoom());
// Show the lobby screen again without leaving the room.
function showLobbyScreen(){socket.emit('leaveSide');freshRecords();paused=false;started=false;document.querySelector('#pausePanel').classList.add('hidden');document.body.classList.remove('in-game','show-help','show-notes');hud.classList.add('hidden');gamePanel.classList.add('hidden');menu.classList.add('hidden');dockHostControls(false);lobbyPanel.classList.remove('hidden');if(activeRoom)ui.drawLobby(activeRoom,selfId);if(document.pointerLockElement)document.exitPointerLock();}
// The server puts people somewhere else: back in the lobby, or on their feet again after a match.
socket.on('playersPlaced',list=>{for(const p of list||[]){if(!p?.position)continue;if(p.id!==selfId){const o=remotePlayers.get(p.id);if(!o)continue;markRemoteEliminated(o,false);Object.assign(o,{mode:'stand',seatIndex:null,tween:null,positionKnown:true,placed:true});o.root.position.set(p.position.x,0,p.position.z);o.targetPosition.copy(o.root.position);o.targetYaw=o.lookYaw=o.root.rotation.y=(p.yaw||0)+Math.PI;continue;}
 if(latestGameState?.phase!=='RESULTS')continue; // the lobby has its own message
 cine=null;endCine();clearDeath();openEyes();isSleeping=false;tween=null;seated=false;seatedIndex=null;deathAt=null;poseMode='stand';player.visible=true;player.position.set(p.position.x,0,p.position.z);yaw=p.yaw||0;pitch=0;player.rotation.y=yaw+Math.PI;playerVelocity.set(0,0,0);showToast('You are up again! Close the results to dance, play football or throw tomatoes.',6000);}});
socket.on('returnedToLobby',d=>{resetLetter();hideLetter();stopParty();clearTomatoes();loadRecords();lastWords=null;lastWordsBanner.classList.add('hidden');forgetDreams();cine=null;endCine();clearDeath();clearNarration();openEyes();isSleeping=false;tween=null;seated=false;seatedIndex=null;poseMode='stand';deathAt=null;player.visible=true;firstPerson=false;localGesture=null;actionWasSubmitted=false;player.position.set(d.position.x,0,d.position.z);yaw=d.yaw||0;pitch=0;player.rotation.y=yaw+Math.PI;playerVelocity.set(0,0,0);gameNotice.textContent='';ui.clearJournal();ui.clearChat();ui.hideResults();showLobbyScreen();});
// Buttons that end something ask for a second click.
function confirmClick(btn,ask,run){let armed=0;const label=btn.textContent;btn.addEventListener('click',()=>{if(performance.now()<armed){armed=0;btn.textContent=label;run();return;}armed=performance.now()+3500;btn.textContent=ask;setTimeout(()=>{if(performance.now()>=armed){btn.textContent=label;}},3600);});}
document.querySelector('#menuLobbyBtn').addEventListener('click',showLobbyScreen);
confirmClick(document.querySelector('#menuEndBtn'),'Sure? Click again',()=>socket.emit('endMatch'));
confirmClick(document.querySelector('#menuLeaveBtn'),'Sure? Click again',()=>leaveRoom());
document.querySelector('#resumeBtn').addEventListener('click',()=>{paused=false;document.querySelector('#pausePanel').classList.add('hidden');requestMouseLock();});
document.querySelector('#pauseBtn').addEventListener('click',pause);
// The browser keeps the first Esc for itself to free the mouse, so losing the mouse that way opens the menu too.
let ownUnlock=false,pausedAt=0;{const free=document.exitPointerLock?.bind(document);document.exitPointerLock=()=>{if(document.pointerLockElement)ownUnlock=true;free?.();};}
function pause(){if(!started)return;paused=!paused;pausedAt=performance.now();if(paused)dockHostControls(true);document.querySelector('#pausePanel').classList.toggle('hidden',!paused);if(paused&&document.pointerLockElement)document.exitPointerLock();else if(!paused)requestMouseLock();}
renderer.domElement.addEventListener('click',()=>{if(started&&!paused&&!document.pointerLockElement)requestMouseLock();});
window.addEventListener('keydown',e=>{if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)&&e.code!=='Escape')return;if(['Tab','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ControlLeft','ControlRight','AltLeft','AltRight'].includes(e.code)&&started&&!paused&&!ui.panelOpen())e.preventDefault();if(e.repeat&&['KeyE','KeyV','KeyF','Escape'].includes(e.code))return;if(!paused&&!ui.panelOpen()&&dreamKey(e))return;keys[e.code]=true;if(e.code==='Escape'){if(wheelOpen){closeWheel(false);return;}if(photoShown()||letterShown()){hidePhoto();hideLetter();pausedAt=performance.now();return;}if(voice.closePanel()||ui.closeTop()){pausedAt=performance.now();return;}if(document.body.classList.contains('show-help')){document.body.classList.remove('show-help');return;}if(started&&(!paused||performance.now()-pausedAt>400))pause();}if(e.code==='KeyE'&&started&&!paused&&!isSleeping)pressInteract();if(started&&e.code==='KeyH'&&!e.repeat)document.body.classList.toggle('show-help');if(started&&e.code==='KeyN'&&!e.repeat){toggleJournal();}if(started&&e.code==='KeyT'&&!paused&&!isSleeping&&!e.repeat){e.preventDefault();toggleChat();}if(started&&e.code==='KeyL'&&!paused&&!e.repeat&&isGhost(latestGameState,selfId)){boardShown=true;if(boardOpen())closeBoard();else if(!ui.panelOpen())openBoard();}if(started&&e.code==='KeyG'&&!paused&&!e.repeat&&isGhost(latestGameState,selfId)){if(!toggleGhostPanel())requestMouseLock();}if(e.code==='KeyB'&&!e.repeat)openWheel();if(e.code==='KeyJ'&&!e.repeat&&started&&activeRoom&&!paused&&!ui.panelOpen())socket.emit('changeSide');if(e.code==='KeyX'&&!e.repeat&&started&&!paused&&!cine&&!isSleeping&&!ui.panelOpen())throwAt();if(e.code==='KeyV'&&started&&!isSleeping){firstPerson=!firstPerson;head.visible=!firstPerson;showToast(firstPerson?'First person':'Third person');}if(e.code==='KeyC'&&!isSleeping){crouched=true;}if(e.code==='Space'&&!e.repeat&&!ui.panelOpen())jump();if(e.code==='KeyF'&&started&&!isSleeping){lanternOn=!lanternOn;lantern.visible=lanternOn;lanternGlow.visible=lanternOn;showToast(`Lantern ${lanternOn?'on':'off'}`);}if(e.code==='Tab'&&started&&!paused&&!ui.panelOpen()){e.preventDefault();if(document.pointerLockElement)document.exitPointerLock();else if(!paused)requestMouseLock();}if(started&&(readyKey(e)||choiceKeys(e)))return;if(started&&activeRoom&&isLocalAlive()&&!isSleeping&&['Digit5','Digit6','Digit7','Digit8'].includes(e.code)&&!e.repeat)socket.emit('react',{i:Number(e.code[5])-5});if(started&&activeRoom&&!paused&&!ui.panelOpen()&&e.code==='KeyP'&&!e.repeat)askPhoto();if(started&&activeRoom&&isLocalAlive()&&!isSleeping&&['Digit1','Digit2','Digit3','Digit4'].includes(e.code)){const gesture=({'Digit1':'WAVE','Digit2':'POINT','Digit3':'RAISE_HAND','Digit4':'SHRUG'})[e.code];socket.emit('playerGesture',{gesture});}});
window.addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='KeyE')releaseInteract();if(e.code==='KeyB')closeWheel(true);if(e.code==='KeyC'){crouched=false;}});
window.addEventListener('blur',()=>{for(const k in keys)keys[k]=false;crouched=false;doorHold=null;closeWheel(false);});
window.addEventListener('mousemove',e=>{if(wheelOpen){aimWheel(e);return;}if(document.pointerLockElement===renderer.domElement&&!paused&&!isSleeping&&!cine){yaw-=e.movementX*mouseSensitivity;pitch=Math.max(-1.25,Math.min(1.1,pitch-e.movementY*mouseSensitivity));}});
// The browser grants the mouse lock late; if a panel opened meanwhile, give the cursor back.
document.addEventListener('pointerlockchange',()=>{const own=ownUnlock;ownUnlock=false;if(!document.pointerLockElement&&started&&!paused&&document.hasFocus()&&!own&&!ui.panelOpen()&&!needsCursor())pause();if(document.pointerLockElement&&(paused||ui.panelOpen()||needsCursor()))document.exitPointerLock();});
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);fitPost();});
document.querySelector('#graphicsQuality').addEventListener('change',e=>{const q=e.target.value;usePost=q!=='low';renderer.shadowMap.enabled=q!=='low'&&document.querySelector('#shadowsToggle').checked;const sm=q==='high'?2048:1024;if(moon.shadow.mapSize.x!==sm){moon.shadow.mapSize.set(sm,sm);moon.shadow.map?.dispose();moon.shadow.map=null;renderer.shadowMap.needsUpdate=true;}if(e.isTrusted){easier=0;try{localStorage.removeItem('rg5.easier');}catch{/* private mode */}}applyPicture();if(e.isTrusted)showToast(`Graphics: ${q}`);});
document.querySelector('#sensitivity').value=String(mouseSensitivity*1000);document.querySelector('#sensitivity').addEventListener('input',e=>{mouseSensitivity=Number(e.target.value)/1000;try{localStorage.setItem('rg5.sens',String(mouseSensitivity));}catch{}});
document.querySelector('#shadowsToggle').addEventListener('change',e=>{renderer.shadowMap.enabled=e.target.checked&&document.querySelector('#graphicsQuality').value!=='low';});
document.querySelector('#soundBtn').addEventListener('click',()=>{audioEnabled=!audioEnabled;voice.setSound(audioEnabled);if(audioEnabled)ensureAudio();else audioContext?.suspend?.();document.querySelector('#soundBtn').textContent=audioEnabled?'🔊':'🔇';showToast(`Sound ${audioEnabled?'on':'off'}`);});
sfx.fetchSounds();document.addEventListener('pointerdown',()=>ensureAudio(),{passive:true,capture:true});
// Buttons click, except at night: people in the same room would hear who is awake.
document.addEventListener('click',e=>{if(e.target.closest?.('button')&&latestGameState?.phase!=='NIGHT_ACTIONS')sfx.click(ensureAudio());});
window.addEventListener('beforeunload',()=>{ /* disconnect grace period preserves the room for a quick reconnect */ });

// Start screen camera composition
camera.position.set(30,13,32);camera.lookAt(0,0,0);
animate();
// Do not let the loading veil trap the player on the title screen.
requestAnimationFrame(()=>{loading.style.opacity='0';window.setTimeout(()=>loading.classList.add('hidden'),650);});

// QA hook (only with ?qa in the URL): lets automated visual tests place the camera/player deterministically.
if(new URLSearchParams(location.search).has('qa')){
window.__bwBuild=n=>buildVillage(n);
 window.__bw={songs,THREE,scene,camera,player,localCharacter,doors,interactables,colliders,remotePlayers,
  renderer,post,grass,setEasier(v){easier=v;applyPicture();},createCharacter,
  /** Jumps straight to the light of a phase and weather, for pictures and speed checks. */
  look(phase,weather='CLEAR'){latestGameState={phase,players:[]};setWeather(weather);dayAmount=dayTarget();},
  get yaw(){return yaw;},set yaw(v){yaw=v;},get pitch(){return pitch;},set pitch(v){pitch=v;},
  start(){menu.classList.add('hidden');hud.classList.remove('hidden');loading.classList.add('hidden');started=true;},
  setFirstPerson(v){firstPerson=v;},buildVillage,keys,sitDown,standUp,interact,setDoorOpen,seatWorld,houseWorld,blocked,seatExit,isSeatOccupied,
  get poseMode(){return poseMode;},set poseMode(v){poseMode=v;},get tween(){return tween;},get target(){return currentTarget;},
  get speed(){return localSpeed;},get dream(){return dreamNow();},paintDream,get dbg(){return {lgs:latestGameState&&{phase:latestGameState.phase,nightTurn:latestGameState.nightTurn},myRole,submitted:actionWasSubmitted,started,paused,isSleeping,alive:isLocalAlive(),stamina,crouched};},setPose(p){poseMode=p;},freeCam(on){this.free=on;}};
}

// Menu comfort: Enter joins.
roomCodeInput.addEventListener('keydown',e=>{if(e.key==='Enter'&&!joinRoomBtn.disabled)createOrJoin('join');});
usernameInput.addEventListener('keydown',e=>{if(e.key==='Enter'&&!joinRoomBtn.disabled&&roomCodeInput.value.trim().length>=6)createOrJoin('join');});

