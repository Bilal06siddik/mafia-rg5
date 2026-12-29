import { HOUSE, WORLD_LIMIT, houseAt, houseOrigin as originOf, seatCountFor, seatSpot, toWorld, toLocal, canWalk, standHeight, gramophoneSpot } from '../shared/world.js';
import { DREAM_KINDS, believable } from '../shared/dreams.js';
import { TICKS, addStep } from '../shared/replay.js';
import { ALL_LOOKS, validLook } from '../shared/wardrobe.js';
import { BET_PHASES, GHOST_TOP } from '../shared/ghosts.js';
import { scoreBets, buildRoles, assignRoles, sanitizeRoleHistory, pushRoleHistory, adjacentHouses, resolveNight as resolveNightActions, winnerOf, tallyVotes, nightChoiceError, teamOf, visibleTo, shuffle, turnFloor, soundSide } from './rules.js';
import { scoreMatch, bestPlayers } from './points.js';
import { silliest } from './awards.js';
import { DANCES, DANCE_MS, MOVES, REACTIONS, SIGNS, SIGN_MS } from '../shared/emotes.js';
import { createFun, TOMATOES } from './fun.js';
import { createRecords } from './records.js';
import { newBrain, sawPlayerAtHouse, sawOpenDoor, sawVotes, sawNightDeath, chooseVote, chooseNight } from './botbrain.js';

// The whole match: rooms, phases, timers and bots. `io` is the Socket.IO server from
// server.js, which also calls tick() every 100 ms.
export function createGame(io, env = {}) {
const rooms = new Map();
const socketRoom = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 12;
const RECONNECT_GRACE_MS = Number(env.NODE_ENV === 'test' && env.TEST_GRACE) || 120000;
const HOST_GRACE_MS = 8000;
const SPAWNS = [
  { x: 0, z: 9 }, { x: 2.2, z: 9 }, { x: -2.2, z: 9 },
  { x: 0, z: 11.2 }, { x: 2.2, z: 11.2 }, { x: -2.2, z: 11.2 },
  { x: 4.2, z: 7.8 }, { x: -4.2, z: 7.8 }, { x: 4.2, z: 11.5 },
  { x: -4.2, z: 11.5 }, { x: 0, z: 6.5 }, { x: 0, z: 13.5 }
] ;

const DEFAULT_SETTINGS = { gatherSeconds:40, roleReveal: true, doctorRepeat: false, infiltration: true, evidence: true, footprints: false, weather: true, nightSeconds: 45, returnSeconds: 50, discussionSeconds: 90, votingSeconds: 30, rolePreset: 'expanded', mafiaCount: 0, jester: false, voice: true, callRoles: true, lastWords: true, letters: false, tomatoes: true, secretVotes: false };
const WEATHER_TYPES = ['CLEAR','RAIN','FOG','WIND','STORM','BLACKOUT','SNOW'];
const HOUSE_RING = HOUSE.ring, HOUSE_DEPTH = HOUSE.D;
const TEST = env.NODE_ENV === 'test';          // automated tests only: short timers and fixed roles
const pause = (ms) => (TEST ? ms * (Number(env.TEST_PAUSE) || .06) : ms);
const MIN_PLAYERS = Math.max(2, Number(env.MIN_PLAYERS) || 5);
// The Mafia sleeps through the first night only in small games, or when one kill would win it before the first vote. Tests of night kills start with them awake.
const QUIET_FIRST_NIGHT = !TEST || Boolean(env.TEST_QUIET);
const NIGHT_ROLES = ['MAFIA','DOCTOR','DETECTIVE','BODYGUARD'];
// One house per player: the ring is split evenly by the number of houses in this room.
function houseCountOf(room){ return room?.game && room.game.phase!=='LOBBY' && room.game.houseCount ? room.game.houseCount : Math.max(1, room?.players?.size||1); }
const fun = createFun(io, houseCountOf, { clear: (room, a, b) => canWalk(houseCountOf(room), () => false, a, b).ok, seen: relayMove, scored: (room, p) => book.addGoal(p.name) }), book = createRecords(env.RECORDS);
function houseOrigin(hc,index) { return originOf(index,hc); }
// Same transform as the client: world = origin + R_y(angle) * (lx, lz), angle = a + PI.
function houseLocal(hc,index,lx,lz) { return toWorld(index,hc,lx,lz); }
function nearGramophone(room,pl){const g=gramophoneSpot(houseCountOf(room));return !pl.sitting&&Math.hypot(pl.position.x-g.x,pl.position.z-g.z)<3.6;}
function houseYaw(hc,index) { return (index-1)*Math.PI*2/hc; } // camera-yaw convention (client adds PI for facing)
function houseBed(hc,index) { return houseLocal(hc,index,-2.0,-1.5); }
function houseBedExit(hc,index) { return houseLocal(hc,index,-.9,-1.0); }
function houseDoorPos(hc,index) { return houseLocal(hc,index,0,HOUSE_DEPTH/2); }
function nearestHouse(hc,x,z){ const inside=houseAt(hc,x,z); if(inside)return inside; let best=0,bd=9.5; for(let i=1;i<=hc;i++){const h=houseOrigin(hc,i),d=Math.hypot(h.x-x,h.z-z);if(d<bd){bd=d;best=i;}} return best; }

function seatCountOf(room){ return seatCountFor(houseCountOf(room)); }
function seatOf(room,seatIndex){ const c=seatCountOf(room); return Number.isInteger(seatIndex)&&seatIndex>=0&&seatIndex<c?seatSpot(seatIndex,c):null; }
function seatPlayer(room,id,seatIndex){ const pl=room.players.get(id),spot=seatOf(room,seatIndex); if(!pl||!spot)return; pl.sitting=true; pl.seatIndex=seatIndex; pl.sleeping=false; pl.awake=false; pl.position={x:spot.x,y:0,z:spot.z}; pl.yaw=spot.yaw; io.to(room.code).emit('playerSeated',{id,sitting:true,seatIndex,position:pl.position,yaw:pl.yaw}); }
function putToBed(room,id,closeDoor=false){ const pl=room.players.get(id); if(!pl?.house)return; const hc=houseCountOf(room); if(closeDoor)setDoor(room,pl.house,false); const bed=houseBed(hc,pl.house); pl.position={x:bed.x,y:0,z:bed.z}; pl.sleeping=true; pl.awake=false; pl.sitting=false; pl.seatIndex=null; pl.route=[]; pl.plan=null; pl.yaw=houseYaw(hc,pl.house); const g=room.game; g.sleeping.add(id); tapeStep(room,pl,true); const msg={id,sleeping:true,position:pl.position,yaw:pl.yaw};
  if(g.phase!=='NIGHT_ACTIONS')io.to(room.code).emit('playerSleep',msg); else for(const v of roleIds(room,g.roles.get(id)))io.to(v).emit('playerSleep',msg); }
// The night replay: where everyone walked and what they did. It tells every role, so it only leaves the server after the match, and only with role reveal on.
function tapeTime(night){return Math.round((Date.now()-night.from)*TICKS/1000);}
function tapeMark(room,mark){const n=room.game.tape?.at(-1);if(n)n.marks.push({t:tapeTime(n),...mark});}
function tapeStep(room,pl,jump=false){const g=room.game,n=g?.phase==='NIGHT_ACTIONS'&&g.tape?.at(-1);if(n&&n.homes[pl.id]&&(jump||pl.awake))addStep(n.paths[pl.id]||=[],tapeTime(n),pl.position.x,pl.position.z,jump);}
// Tonight's victim (pendingVictim) stays in g.alive until the night is resolved, so nothing the living see changes. For everything else they are dead already.
/** After a match everybody who died gets up again (`g.risen`), so they can dance, play football and throw tomatoes with the others. */
function isUp(g,id){return !g||g.phase==='LOBBY'||g.alive.has(id)||g.phase==='RESULTS'&&Boolean(g.risen?.has(id));}
function lives(g,id){return g.alive.has(id)&&g.pendingVictim!==id;}
function roleIds(room,role){ const g=room.game; return [...g.roles.entries()].filter(([id,r])=>r===role&&lives(g,id)).map(([id])=>id); }
function facingTarget(player,pos,minDot=-.15) { const dx=pos.x-player.position.x,dz=pos.z-player.position.z,d=Math.hypot(dx,dz); if(d<.05)return true; const fx=-Math.sin(player.yaw||0),fz=-Math.cos(player.yaw||0); return (fx*dx+fz*dz)/d>=minDot; }
function releaseSeat(room,id) { const pl=room.players.get(id); if(!pl||!pl.sitting)return; const spot=seatOf(room,pl.seatIndex); pl.sitting=false; if(spot)pl.position={x:spot.exit.x,y:0,z:spot.exit.z}; const idx=pl.seatIndex; pl.seatIndex=null; io.to(room.code).emit('playerSeated',{id,sitting:false,seatIndex:idx,position:pl.position,yaw:pl.yaw}); }
function nearHouseInterior(room,player,index,radius=5.2) { const b=houseBed(houseCountOf(room),index); return Math.hypot(player.position.x-b.x,player.position.z-b.z)<=radius; }
function nearHousePorch(room,player,index,radius=3.8) { const hc=houseCountOf(room),d=houseDoorPos(hc,index); return houseAt(hc,player.position.x,player.position.z)===index||Math.hypot(player.position.x-d.x,player.position.z-d.z)<=radius; }
function pushEvent(room,event) { const g=room.game; if(!g) return; const item={id:`ev-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,at:Date.now(),...event}; g.events.push(item); if(g.events.length>160)g.events.splice(0,g.events.length-160); const host=room.hostId;if(host&&g.phase==='LOBBY'&&['DOOR','WINDOW','LAMP','ELIMINATION','VOTE_ELIMINATION'].includes(item.type))io.to(host).emit('hostInventory',{event:{id:item.id,type:item.type,at:item.at,actorName:room.players.get(item.actorId)?.name||'Environment',targetName:room.players.get(item.targetId)?.name||null,house:item.house||null}}); return item; }
// Match log. Every entry has a visibility (see visibleTo); it is also replay-ready: time, round and phase are kept.
function logEvent(room,type,vis,data={},extra={}){const g=room.game;(g.log=g.log||[]).push({t:Date.now()-(g.startedAt||Date.now()),round:g.round,phase:g.phase,type,vis,...extra,data});if(g.log.length>600)g.log.shift();}
function hasActed(g,id){if(!g?.actions?.mafia)return false;return g.actions.mafia.has(id)||['doctor','detective','bodyguard'].some(k=>g.actions[k]?.playerId===id);}
// ---- evidence journal ----------------------------------------------------------------------
const pad=n=>String(n).padStart(2,'0');
function placeOf(room,x,z){const hc=houseCountOf(room),inside=houseAt(hc,x,z);if(inside)return `Inside house ${pad(inside)}`;let best=0,bd=8;for(let i=1;i<=hc;i++){const h=houseOrigin(hc,i),d=Math.hypot(h.x-x,h.z-z);if(d<bd){bd=d;best=i;}}if(best)return `Outside house ${pad(best)}`;return Math.hypot(x,z)<10?'Village square':'On the paths';}
function addJournal(room,p,entry){if(p.isBot)return null;const g=room.game,rec={id:`j${Date.now().toString(36)}${Math.random().toString(36).slice(2,6)}`,at:Date.now(),round:g.round,available:true,inspected:false,shared:false,...entry};p.evidence.unshift(rec);p.evidence.splice(60);io.to(p.id).emit('privateEvidence',rec);return rec;}
function trailsOn(g){return g.settings.infiltration&&g.settings.footprints;} // off unless the host turns it on; only the Detective ever sees them
function knownHistory(g){const h=g.history||[];return g.phase==='NIGHT_RESOLUTION'?h.slice(0,-1):h;} // tonight's result is not told before dawn
function updateJournal(p,rec){io.to(p.id).emit('privateEvidence',rec);}
function addTrace(room,t){const g=room.game;(g.traces=g.traces||[]).push({id:`t${g.traces?.length||0}-${g.round}`,round:g.round,...t});}
function sendEvidence(room, event, radius, clue) { for(const p of room.players.values()){ if(!p.connected || !lives(room.game,p.id)) continue; const d=Math.hypot(p.position.x-event.x,p.position.z-event.z); if(d<=radius && p.id!==event.actorId && !p.isBot){ p.clueAt=p.clueAt||{}; const k=`${event.actorId}:${event.type}`; if(Date.now()-(p.clueAt[k]||0)<9000)continue; p.clueAt[k]=Date.now(); addJournal(room,p,{kind:event.type,source:'heard',clue,place:d<5?placeOf(room,p.position.x,p.position.z):'Somewhere nearby',confidence:d<5?'CLOSE':'DISTANT'}); } } }


// ---- dreams --------------------------------------------------------------------------------
// Every sleeper may dream, whatever their role, so talking about dreams gives no role away.
// A run pauses when its dreamer is woken and goes on later, also on another night: pl.runs keeps { score, count } and how long it was really dreamt.
function newDreams(room){const g=room.game;for(const id of g.alive){const pl=room.players.get(id);if(!pl||pl.isBot)continue;
  let kinds=shuffle([...DREAM_KINDS]);if(kinds[0]===pl.dream?.kinds[0])kinds=[...kinds.slice(1),kinds[0]]; // never the same one two nights in a row
  pl.dream={round:g.round,kinds};sendDream(room,pl);}}
function sendDream(room,pl){const records={};for(const {name,best} of room.dreamers?.values()||[])for(const [k,score] of Object.entries(best))if(score>(records[k]?.score||0))records[k]={name,score};
  io.to(pl.id).emit('dream',{kinds:pl.dream.kinds,round:pl.dream.round,match:room.game.startedAt,records});}
function dreaming(room,pl){const g=room?.game;return g?.phase==='NIGHT_ACTIONS'&&lives(g,pl?.id)&&pl.sleeping&&pl.dream?.round===g.round;}
function stopDreaming(pl){for(const run of pl.runs?.values()||[])if(run.at){run.ms+=Date.now()-run.at;run.at=0;}}
function reportDream(room,pl,p){
  const g=room?.game,run=pl?.runs?.get(p.kind); const late=g?.phase==='RESULTS'; if(!run||g.phase==='LOBBY'||late&&Date.now()-g.endedAt>5000)return {counted:false}; // the last points of a dream that the end of the match cut off
  if(!believable(p.kind,run,p,(run.ms+(run.at?Date.now()-run.at:0))*(TEST?100:1)))return {counted:false};
  run.score=p.score;run.count=p.count; const key=pl.dreamKey??=pl.resumeToken||pl.id,mine=(g.dreamt??=new Map()).get(key)||{id:pl.id,name:pl.name,best:{}}; mine.best[p.kind]=Math.max(mine.best[p.kind]||0,run.score); g.dreamt.set(key,mine);
  if(late){publishDreams(room);const old=g.results.dreams.find(x=>x.id===mine.id);if(old)Object.assign(old.best,mine.best);else g.results.dreams.push({id:mine.id,name:mine.name,best:mine.best});io.to(room.code).emit('matchDreams',g.results.dreams);}
  if(!late&&!['NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(g.phase))showDead(room); // the points of a run that dawn cut off
  if(p.over)pl.runs.delete(p.kind); return {counted:true};
}
// The scores of a match reach the living only when it is over. Shown earlier, they would tell who slept through whose turn.
function boardOf(room){return [...room.dreamers?.values()||[]].map(({id,name,best})=>({id,name,best}));}
// The dead see this match's scores too, as they were at the last dawn, so not even a ghost learns who is asleep right now. Their own are always up to date.
function ghostBoard(room,id){const g=room.game,all=new Map([...room.dreamers||[]].map(([key,p])=>[key,{...p,best:{...p.best}}]));
  for(const [key,p] of [...g.dreamSeen||[],...[...g.dreamt||[]].filter(([,p])=>p.id===id)]){const to=all.get(key)||{best:{}};Object.assign(to,{id:p.id,name:p.name});for(const [k,score] of Object.entries(p.best))to.best[k]=Math.max(to.best[k]||0,score);all.set(key,to);}
  return [...all.values()].map(({id,name,best})=>({id,name,best}));}
function showDead(room){const g=room.game;g.dreamSeen=structuredClone(g.dreamt||new Map());for(const p of room.players.values())if(!p.isBot&&p.connected&&isGhost(room,p.id))io.to(p.id).emit('dreamBoard',ghostBoard(room,p.id));}
function publishDreams(room){const g=room.game,now=[...g.dreamt||[]];g.dreamt=new Map();g.dreamSeen=null;room.dreamers??=new Map();
  for(const [key,{id,name,best}] of now){const all=room.dreamers.get(key)||{best:{}};Object.assign(all,{id,name});for(const [k,score] of Object.entries(best))all.best[k]=Math.max(all.best[k]||0,score);room.dreamers.set(key,all);book.addDreams(name,best);}
  if(now.length)io.to(room.code).emit('dreamBoard',boardOf(room)); return now.map(([,{id,name,best}])=>({id,name,best}));}

// ---- ghosts --------------------------------------------------------------------------------
// The dead fly, talk and bet among themselves. Whatever they do goes only to toGhosts() or back to the ghost: never to room.code, which the living hear.
// A player killed tonight becomes a ghost at once, but only they and the other ghosts know. The living learn of it at dawn.
// The browser's version of this rule is in shared/ghosts.js.
function isGhost(room,id){const g=room.game,p=room.players.get(id);return Boolean(p&&!p.spectator&&!['LOBBY','RESULTS'].includes(g.phase)&&g.roster?.some(r=>r.id===id)&&!lives(g,id));}
function toGhosts(room,event,msg,from=null){for(const p of room.players.values())if(p.id!==from&&!p.isBot&&p.connected&&isGhost(room,p.id))io.to(p.id).emit(event,msg);}
function sendGhost(room,id){
  const g=room.game,pl=room.players.get(id);if(!pl||pl.isBot||!isGhost(room,id))return;const target=g.bets.get(id)?.get(g.round);
  io.to(id).emit('ghostState',{round:g.round,bet:target||null,ghosts:[...room.players.values()].filter(p=>p.id!==id&&p.ghost&&p.connected&&isGhost(room,p.id)).map(p=>({id:p.id,...p.ghost}))});
  io.to(id).emit('chatHistory',chatFor(room,id)); io.to(id).emit('dreamBoard',ghostBoard(room,id));
}
function chatFor(room,id){const table=room.chat||[];return isGhost(room,id)?[...table,...room.ghostChat||[]].sort((a,b)=>a.at-b.at).slice(-50):table;}

// ---- shared movement side effects (humans and bots) ----------------------------------------
function nightSound(room,actor,kind,radius){ // sleepers hear things; they see nothing
  if(room.game?.phase!=='NIGHT_ACTIONS')return;
  const hc=houseCountOf(room),actorHouse=nearestHouse(hc,actor.position.x,actor.position.z);
  for(const p of room.players.values()){ if(p.id===actor.id||!p.connected||p.isBot||!p.sleeping||!lives(room.game,p.id))continue;
    const d=Math.hypot(p.position.x-actor.position.x,p.position.z-actor.position.z); if(d>radius)continue; const ear=soundSide(p.position,houseYaw(hc,p.house)-Math.PI,actor.position); // the sleeper faces the back wall, as in setLocalSleeping
    io.to(p.id).emit('nightSound',{kind,distance:d<6?4:d<14?10:24,side:ear}); // three steps and four sides only, never the exact place
    if(!room.game.settings.evidence||!p.house||!actorHouse)continue; // adjacent-house role-free journal clue
    if(kind!=='DOOR')continue; // steps are heard but never written down
    const nb=adjacentHouses(p.house,hc); // left and right seen from the front door; in bed you face the other way, so they swap
    const side=actorHouse===p.house?'right outside your house':actorHouse===nb.left?`near the neighbor on your right (House ${pad(nb.left)})`:actorHouse===nb.right?`near the neighbor on your left (House ${pad(nb.right)})`:null;
    if(!side)continue;
    const g=room.game,key=`${g.round}:${actorHouse}:${kind}`,near=d<6?2:d<14?1:0,had=p.heard?.[key]; if(had&&had.near>=near)continue;
    const clue=`A door creaked ${side} during the night.`;
    if(had){had.near=near;had.rec.clue=clue;updateJournal(p,had.rec);}else (p.heard=p.heard||{})[key]={near,rec:addJournal(room,p,{kind:'DOOR',source:'heard',clue,place:'From your bed',confidence:near===2?'CLOSE':'DISTANT'})}; }
}
// Players who died this match may watch the Mafia turn as one blurred, nameless shadow while it moves across the village and inside other houses.
// Nothing about it can point to a person: no id, no name, no head count, and it stays hidden near its own house so nobody sees whose house it left.
const SHADOW_VEIL = 8.5;
function tellDead(room,msg){const g=room.game;for(const r of g.roster){const p=room.players.get(r.id);if(p&&!p.isBot&&p.connected&&!p.spectator&&!lives(g,r.id))io.to(p.id).emit('shadow',msg);}}
function trackShadow(room,id,at,act=false){
  const g=room.game; if(g?.phase!=='NIGHT_ACTIONS'||g.turnRole!=='MAFIA'||!g.settings.infiltration||g.roles.get(id)!=='MAFIA'||!g.alive.has(id))return;
  const hc=houseCountOf(room), ownHouse=room.players.get(id)?.house||0, own=ownHouse?houseOrigin(hc,ownHouse):null;
  const sh=g.shadow||={lead:null,house:0,shown:false,at:0}; let house=houseAt(hc,at.x,at.z); if(house===ownHouse)house=0;
  const away=!own||Math.hypot(at.x-own.x,at.z-own.z)>SHADOW_VEIL;
  const visible=house>0||(away&&houseAt(hc,at.x,at.z)!==ownHouse);
  if(!g.alive.has(sh.lead))sh.lead=null; if(sh.lead===null&&visible)sh.lead=id; if(sh.lead!==id)return; // always the same one, so nobody can count them
  const now=Date.now(); if(!act&&visible===sh.shown&&house===sh.house&&(!visible||now-sh.at<120))return;
  sh.shown=visible; sh.house=house; sh.at=now;
  const msg=visible?{house,x:Math.round(at.x*10)/10,z:Math.round(at.z*10)/10,...(act?{act:true}:{})}:{house:0,hide:true};
  // One random delay for the whole turn, so the moment it appears does not tell how long the walk was.
  sh.delay??=TEST?0:Math.random()*8000; if(sh.delay)setTimeout(()=>{if(g.shadow===sh&&['NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(g.phase))tellDead(room,msg);},sh.delay);else tellDead(room,msg);
}
function shuffled(list){const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function relayMove(room,id,movement){
  trackShadow(room,id,movement.position);
  const at=movement.position; if(room.game?.phase!=='NIGHT_ACTIONS'){io.to(room.code).except(id).volatile.emit('playerMoved',movement);return;}
  for(const other of room.players.values()){if(other.id===id||!other.connected||!other.awake||other.isBot)continue;const near=Math.hypot(other.position.x-at.x,other.position.z-at.z)<=16,sees=other.sees||=new Set();
    if(near){sees.add(id);io.to(other.id).volatile.emit('playerMoved',movement);}else if(sees.delete(id))io.to(other.id).emit('outOfSight',{id});}
}
function moveSideEffects(room, player, payload, now){
  const id=player.id, g=room.game, night=g?.phase==='NIGHT_ACTIONS'; tapeStep(room,player);
  const landed=player.jumping&&!payload.jumping; player.jumping=Boolean(payload.jumping); // coming down is heard like a running step, also on the spot
  if(landed&&now-(player.lastLandingAt||0)>400){ player.lastLandingAt=now; nightSound(room,player,'RUN',34*(['RAIN','STORM','WIND'].includes(g?.weather)?0.55:1)); }
  if(payload.moving && now-(player.lastFootstepAt||0)>(payload.sprinting?340:payload.crouched?850:560)){
    player.lastFootstepAt=now;
    const ev=pushEvent(room,{type:'FOOTSTEP',actorId:id,x:player.position.x,z:player.position.z,sprinting:Boolean(payload.sprinting),crouched:Boolean(payload.crouched)});
    const weatherMask=['RAIN','STORM','WIND'].includes(g?.weather)?0.55:1;
    const radius=(payload.crouched?4:payload.sprinting?34:24)*weatherMask;
    nightSound(room,player,payload.sprinting?'RUN':'STEP',radius);
  }
  // With the option on, running at night leaves a trail that only the Detective sees, that same night.
  if(night&&trailsOn(g)&&payload.moving&&payload.sprinting&&!payload.crouched&&now-(player.lastFootprintAt||0)>700){
    player.lastFootprintAt=now; g.nightPrints=g.nightPrints||[]; if(g.nightPrints.length<160)g.nightPrints.push({x:Math.round(player.position.x*100)/100,z:Math.round(player.position.z*100)/100,yaw:player.facing??player.yaw??0});
  }
  const movement={id,position:player.position,yaw:player.yaw,facing:player.facing,moving:Boolean(payload.moving),sprinting:Boolean(payload.sprinting),crouched:Boolean(payload.crouched),jumping:player.jumping,raised:Boolean(player.raised)};
  relayMove(room,id,movement);
}
function canSeeDoor(room,v,house){const g=room.game;if(!['NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(g.phase))return true;if(!v.awake||v.isBot)return false;if(g.roles.get(v.id)==='MAFIA'||v.house===house)return true;const hc=houseCountOf(room),d=houseLocal(hc,house,0,HOUSE_DEPTH/2);return Math.hypot(v.position.x-d.x,v.position.z-d.z)<16;}
function setDoor(room,house,open,actor=null,quiet=false){
  if(Boolean(room.doors[house])===open)return; room.doors[house]=open; (room.doorAt=room.doorAt||{})[house]=Date.now(); const night=room.game?.phase==='NIGHT_ACTIONS'; if(night)tapeMark(room,{k:'DOOR',h:house,open});
  if(!night)io.to(room.code).except(actor?.id||'').emit('doorState',{house,open,quiet:Boolean(quiet)});
  else for(const v of room.players.values())if(v.id!==actor?.id&&canSeeDoor(room,v,house))io.to(v.id).emit('doorState',{house,open,quiet:Boolean(quiet)});
  if(!night)room.game?.dawnDoors?.delete(house); // touched since dawn: no longer a clue
  if(actor){const ev=pushEvent(room,{type:'DOOR',actorId:actor.id,x:actor.position.x,z:actor.position.z,house,open,quiet:Boolean(quiet)});
    if(!quiet)nightSound(room,actor,'DOOR',36);
    if(room.game?.settings?.evidence&&room.game.phase==='NIGHT_ACTIONS')sendEvidence(room,ev,quiet?3:15,quiet?'A door moved very softly, right next to you.':open?'A door was flung open with a loud creak.':'A door banged shut somewhere nearby.');}
}

function makeCode() {
  let code;
  do {
    code = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}
function uniqueName(room, name) { const used = new Set([...room.players.values()].map((p) => p.name.toLowerCase())); if (!used.has(name.toLowerCase())) return name; for (let i = 2; ; i++) { const n = `${name.slice(0, 15)} ${i}`; if (!used.has(n.toLowerCase())) return n; } }
function safeName(value) {
  const name = String(value ?? 'Guest').normalize('NFKC').replace(/[<>\p{C}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18);
  return name || 'Guest';
}
function safeChat(value) {
  return String(value ?? '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 180);
}
/** Alive, as far as this viewer may know: only ghosts see that tonight's victim is dead. */
function seemsAlive(room,id,viewerId){const g=room.game;return viewerId&&isGhost(room,viewerId)?lives(g,id):g.alive.has(id)||g.pendingVictim===id;}
function publicGameState(room, viewerId=null) {
  const game = room.game;
  if (!game) return { phase: 'LOBBY', round: 0, players: [] };
  return {
    phase: game.phase, now: Date.now(),
    round: game.round,
    winner: game.winner || null,
    // With "Narrator calls each role" on, everybody hears whose turn it is. Dead roles are called too, so a call never says who is left.
    calledRole: game.settings?.callRoles && game.phase === 'NIGHT_ACTIONS' ? game.turnRole || null : null,
    deadline: game.deadline || null, nightTurn: null, quietNight: Boolean(game.quiet) && game.phase === 'NIGHT_ACTIONS', minPlayers: MIN_PLAYERS, weather: game.weather || 'CLEAR', settings: game.settings || { ...DEFAULT_SETTINGS },
    lastWords: game.phase === 'ROUND_COMPLETE' && game.lastWords ? game.lastWords : null,
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, alive: game.phase==='LOBBY' || game.phase==='RESULTS' && game.risen?.has(p.id) ? true : seemsAlive(room,p.id,viewerId), sleeping: game.phase==='NIGHT_ACTIONS' ? game.alive.has(p.id)&&seemsAlive(room,p.id,viewerId) : Boolean(p.sleeping), connected: p.connected, spectator: Boolean(p.spectator) })),
    readyToVote: game.phase==='DISCUSSION' ? [...(game.readyToVote||[])] : []
  };
}
function gameStateFor(room, viewerId=null) {
  const st = publicGameState(room, viewerId), g = room.game;
  if (g?.phase === 'NIGHT_ACTIONS' && viewerId && g.turnRole) {
    const v = room.players.get(viewerId);
    if (v?.awake && g.roles.get(viewerId) === g.turnRole) st.nightTurn = g.turnRole;
  }
  return st;
}
function maskedFor(room,p,viewerId){
  // At night a player who is awake on their turn is reported as still asleep in bed to everyone who is not awake with them.
  const g=room.game; if(g?.phase!=='NIGHT_ACTIONS'||!p.awake||p.id===viewerId)return null;
  const viewer=room.players.get(viewerId); if(viewer?.awake&&g.roles.get(viewer.id)===g.roles.get(p.id))return null;
  if(!p.house)return null; const bed=houseBed(houseCountOf(room),p.house); return {x:bed.x,y:0,z:bed.z};
}
// At night, windows and lamps look as they did at dusk, except in the house an awake player is standing in.
function roomObjects(room,viewerId,kind){
  const g=room.game; if(g?.phase!=='NIGHT_ACTIONS')return {...room[kind]}; const out={...(kind==='windows'?g.nightWindows:g.nightLamps)},v=room.players.get(viewerId); if(!v?.awake)return out;
  const hc=houseCountOf(room),h=houseAt(hc,v.position.x,v.position.z); if(h)for(const [k,val] of Object.entries(room[kind]))if(k===String(h)||k.startsWith(h+':'))out[k]=val; if(v.touched?.round===g.round)Object.assign(out,v.touched[kind]); return out; // and what they changed themselves
}
function publicRoom(room, viewerId=null) {
  const hc=houseCountOf(room), g=room.game, night=g?.phase==='NIGHT_ACTIONS';
  return {
    houseCount: hc, minPlayers: MIN_PLAYERS,
    game: gameStateFor(room, viewerId),
    code: room.code,
    hostId: room.hostId,
    maxPlayers: room.maxPlayers,
    doors: Object.fromEntries(Object.entries(room.doors).filter(([h])=>canSeeDoor(room,room.players.get(viewerId)||{},Number(h)))),
    windows:roomObjects(room,viewerId,'windows'), lamps:roomObjects(room,viewerId,'lamps'), left: g?.left||[],
    players: [...room.players.values()].map(p => { const mask=maskedFor(room,p,viewerId),at=mask||p.position,me=room.players.get(viewerId),mvp=Boolean(room.mvpIds?.has(p.id)); return ({
      id: p.id, name: p.name, house: p.house || null, homeSeat: Number.isInteger(p.homeSeat) ? p.homeSeat : null, position: night && viewerId && p.id!==viewerId && lives(g,viewerId) && Math.hypot(at.x-(me?.position.x||0),at.z-(me?.position.z||0))>16 ? null : { ...at }, yaw: mask ? houseYaw(hc,p.house) : p.yaw, character: p.character || null, spectator: Boolean(p.spectator),
      mvp, wearingCrown: mvp && p.showCrown !== false && ['LOBBY','RESULTS'].includes(g?.phase || 'LOBBY'),
      isBot: Boolean(p.isBot), voice: g?.settings?.voice && p.voice ? (isGhost(room,p.id) && viewerId && !isGhost(room,viewerId) ? { key: p.voice.key, mic: g.pendingVictim===p.id ? g.victimMic : 'none' } : p.voice) : null, /* a ghost cannot signal the living by muting, and tonight's victim shows no change */ ready: p.ready, connected: p.connected, sitting: p.sitting, seatIndex: p.sitting ? p.seatIndex : null, sleeping: mask ? true : Boolean(p.sleeping)&&(!g?.alive||g.phase==='LOBBY'||g.pendingVictim!==p.id||seemsAlive(room,p.id,viewerId)), gesture: p.gesture || null, body: g?.pendingVictim===p.id ? !seemsAlive(room,p.id,viewerId) : g?.bodyInBed===p.id&&!p.spectator, alive: !room.game?.alive || room.game.phase==='LOBBY' ? true : seemsAlive(room,p.id,viewerId)
    }); }),
    count: room.players.size
  };
}
function emitRoom(room) { makeRoom(room); for(const viewer of room.players.values())if(viewer.connected)io.to(viewer.id).emit('roomUpdated',publicRoom(room,viewer.id)); }
// The village gets one house per player, so in the lobby houses move when somebody joins or leaves. Whoever would end up inside one goes to the square.
function makeRoom(room){
  const n=houseCountOf(room); if(room.game?.phase!=='LOBBY'||room.laidOut===n)return; room.laidOut=n; let k=0;
  for(const p of room.players.values()){ if(p.sitting){releaseSeat(room,p.id);continue;} if(p.sleeping)continue; let hit=false; for(let i=1;i<=n&&!hit;i++){const l=toLocal(i,n,p.position.x,p.position.z);hit=Math.abs(l.x)<4.7&&Math.abs(l.z)<4.9;}
    if(!hit)continue; const a=.4+k++*.5; p.position={x:Math.sin(a)*8.4,y:0,z:Math.cos(a)*8.4}; p.lastPositionAt=Date.now(); if(!p.isBot)io.to(p.id).emit('positionCorrection',{position:p.position,force:true}); io.to(room.code).except(p.id).emit('playerMoved',{id:p.id,position:p.position,yaw:p.yaw||0,moving:false}); }
}
function findPlayerByToken(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  for (const room of rooms.values()) {
    for (const player of room.players.values()) {
      if (player.resumeToken === token || player.spareTokens?.includes(token)) return { room, player };
    }
  }
  return null;
}

// Two tabs of one browser share a key. Letting both take a seat would mix the seats up later.
const ELSEWHERE='You are already playing in another tab. Use that tab, or leave the room there first.';
function openElsewhere(socket,payload){const had=findPlayerByToken(payload.resumeToken);return Boolean(had?.player.connected&&had.player.id!==socket.data.pid);}

const BOT_NAMES=['Mido','Hamada','Zizo','Shika','Bondok','Tito','Koki','Sasa','Bebo','Fofa','Lolo','Toty'];
function humanCount(room){let n=0;for(const p of room.players.values())if(!p.isBot)n++;return n;}
// Bots take the looks fewest others are using.
function rareCharacter(room){const n=c=>[...room.players.values()].filter(p=>p.character===c).length;return shuffle([...ALL_LOOKS]).sort((a,b)=>n(a)-n(b))[0];}
function addBot(room){
  if(room.players.size>=room.maxPlayers)return null; const used=new Set([...room.players.values()].map(p=>p.name));
  const name='Bot '+(BOT_NAMES.find(n=>!used.has('Bot '+n))||String(room.players.size)); const id=`bot-${Math.random().toString(36).slice(2,9)}`;
  const spawn=SPAWNS[room.players.size%SPAWNS.length];
  const bot={id,isBot:true,resumeToken:'',name,position:{...spawn,y:0},yaw:0,ready:true,connected:true,sitting:false,showCrown:true,lastMoveAt:0,lastPositionAt:Date.now(),lastFootstepAt:0,evidence:[],house:null,homeSeat:null,awake:false,gesture:null,disconnectTimer:null,route:[],wait:0,plan:null,brain:newBrain(),character:rareCharacter(room)};
  room.players.set(id,bot); return bot;
}
function houseWay(hc,index){ // waypoints from the plaza ring to the bed (and reverse) for one house
  return { ring:houseLocal(hc,index,0,HOUSE_RING-8), porch:houseLocal(hc,index,0,HOUSE_DEPTH/2+1.2), door:houseLocal(hc,index,0,HOUSE_DEPTH/2), inside:houseLocal(hc,index,0,HOUSE_DEPTH/2-1), bed:houseBedExit(hc,index) };
}
function ringArc(from,to){ // walk around the plaza on radius 8, never through the table
  const a0=Math.atan2(from.x,from.z),a1=Math.atan2(to.x,to.z);let d=a1-a0;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;
  const steps=Math.max(1,Math.ceil(Math.abs(d)/(Math.PI/8)));const pts=[];for(let i=1;i<=steps;i++){const a=a0+d*i/steps;pts.push({x:Math.sin(a)*8,z:Math.cos(a)*8});}return pts;
}
function botRouteHome(room,bot){ const hc=houseCountOf(room),w=houseWay(hc,bot.house); const start={x:bot.position.x,z:bot.position.z};
  const r0=Math.hypot(start.x,start.z)<9?[{x:start.x*8/Math.max(.1,Math.hypot(start.x,start.z)),z:start.z*8/Math.max(.1,Math.hypot(start.x,start.z))}]:[];
  return [...r0,...ringArc(r0[0]||start,w.ring),w.ring,w.porch,{door:bot.house},w.door,w.inside,w.bed]; }
function botRouteToSeat(room,bot,seat){ const hc=houseCountOf(room),w=houseWay(hc,bot.house),spot=seatOf(room,seat)||seatSpot(0,hc),r=Math.hypot(spot.x,spot.z),at=k=>({x:spot.x*k/r,z:spot.z*k/r}),wasOpen=Boolean(room.doors[bot.house]);
  return [w.inside,{door:bot.house},w.door,w.porch,...(wasOpen?[]:[{close:bot.house}]),w.ring,...ringArc(w.ring,at(8)),at(8),at(r+.75)]; }
function botRouteTo(room,fromHouse,toHouse){ const hc=houseCountOf(room),a=houseWay(hc,fromHouse),b=houseWay(hc,toHouse);
  return [a.inside,{door:fromHouse},a.door,a.porch,a.ring,...ringArc(a.ring,b.ring),b.ring,b.porch,{door:toHouse},b.door,b.inside,b.bed]; }
function botRouteToPorch(room,fromHouse,toHouse){ const hc=houseCountOf(room),a=houseWay(hc,fromHouse),b=houseWay(hc,toHouse);
  return [a.inside,{door:fromHouse},a.door,a.porch,a.ring,...ringArc(a.ring,b.ring),b.ring,b.porch]; }
function botRouteFromPorch(room,fromPorchHouse,toHouse){ const hc=houseCountOf(room),a=houseWay(hc,fromPorchHouse),b=houseWay(hc,toHouse);
  return [a.ring,...ringArc(a.ring,b.ring),b.ring,b.porch,{door:toHouse},b.door,b.inside,b.bed]; }
function botThink(room,bot,dt){
  const g=room.game, ph=g.phase, now=Date.now(); if(!g.alive.has(bot.id)&&ph!=='LOBBY')return;
  if(bot.wait>now)return;
  if(ph==='ROLE_CONFIRMATION'&&!g.confirmations.has(bot.id)){if(!bot.plan){bot.plan='confirm';bot.wait=now+1500+Math.random()*3500;return;}bot.plan=null;g.confirmations.add(bot.id);if([...g.alive].every(id=>g.confirmations.has(id))){stopGameTimer(g);beginNight(room);}else emitGame(room);return;}
  if(ph==='RETURN_HOME'&&!bot.sleeping){if(!bot.route.length&&bot.plan!=='home'){bot.plan='home';bot.wait=now+500+Math.random()*2500;bot.route=botRouteHome(room,bot);return;}
    if(!bot.route.length){bot.plan=null;pushEvent(room,{type:'SLEEP',actorId:bot.id,x:bot.position.x,z:bot.position.z});putToBed(room,bot.id,true);emitGame(room);if([...g.alive].every(id=>g.sleeping.has(id)))beginNightActions(room,false);return;}}
  if(ph==='MORNING'&&!bot.sitting){
    if(bot.plan!=='gather'){bot.plan='gather';bot.route=[];bot.wait=now+3000+Math.random()*4000;bot.seat=null;return;}
    if(bot.seat===null){bot.seat=freeSeat(room,bot);bot.route=botRouteToSeat(room,bot,bot.seat);return;}
    if(!bot.route.length){bot.plan=null;seatPlayer(room,bot.id,freeSeat(room,bot));emitRoom(room);checkGathered(room);}
    return; }
  if(ph==='NIGHT_ACTIONS'&&bot.awake&&g.turnRole===g.roles.get(bot.id)){
    const role=g.roles.get(bot.id),walk=g.settings.infiltration;
    if(role==='DETECTIVE'&&walk){
      if(!bot.plan){if(!hasActed(g,bot.id)){const pick=chooseNight(bot.brain,{me:bot.id,role,alive:g.alive});if(pick)submitNight(room,bot,pick);}bot.plan='patrol';bot.wait=now+1000+Math.random()*1500;const hc=houseCountOf(room),other=((bot.house||1)%hc)+1;bot.route=botRouteToPorch(room,bot.house,other);bot.goal=other;return;}
      if(bot.route.length)return;
      if(bot.plan==='patrol'){bot.plan='return';const back=botRouteFromPorch(room,bot.goal||bot.house,bot.house);if(Math.random()<.7)back.splice(back.length-1,0,{close:bot.house});bot.route=back;return;}
      goToBed(room,bot); return;
    }
    const done=role==='MAFIA'?g.actions.mafia.has(bot.id):g.actions[role.toLowerCase()]?.playerId===bot.id;
    if(done){ if(!walk||!['MAFIA','DOCTOR','BODYGUARD'].includes(role))return;
      if(bot.plan!=='return'){bot.plan='return';const targetId=role==='MAFIA'?g.actions.mafia.get(bot.id):g.actions[role.toLowerCase()]?.targetId;const from=bot.atHouse||room.players.get(targetId)?.house;const back=from&&from!==bot.house?(role==='MAFIA'?botRouteTo(room,from,bot.house):botRouteFromPorch(room,from,bot.house)):[]; // the target may have left
        // Careful but not perfect: each door is closed about 60% of the time.
        bot.route=back; if(back.length){ if(role==='MAFIA'&&Math.random()<.6)bot.route.splice(4,0,{close:from}); if(Math.random()<.6)bot.route.splice(bot.route.length-1,0,{close:bot.house}); }
        return;}
      if(!bot.route.length)goToBed(room,bot); return; }
    if(!bot.plan){ const mates=role==='MAFIA'?roleIds(room,'MAFIA').filter(x=>x!==bot.id):[];
      bot.target=chooseNight(bot.brain,{me:bot.id,role,alive:g.alive,mates,matePick:mates.map(m=>g.actions.mafia.get(m)).find(Boolean)||null,lastProtected:g.lastProtected,doctorRepeat:g.settings.doctorRepeat});
      if(!bot.target)return;
      bot.plan='act'; bot.wait=now+1500+Math.random()*2500;
      if(walk&&role==='MAFIA'){const v=room.players.get(bot.target);if(v?.house){bot.route=botRouteTo(room,bot.atHouse||bot.house,v.house);bot.goal=v.house;}}
      else if(walk&&(role==='DOCTOR'||role==='BODYGUARD')&&bot.target!==bot.id){const v=room.players.get(bot.target);if(v?.house){bot.route=botRouteToPorch(room,bot.atHouse||bot.house,v.house);bot.goal=v.house;}}
      return; }
    if(bot.route.length)return;
    if(bot.goal)bot.atHouse=bot.goal; // where the walk ended
    if(!g.alive.has(bot.target)){bot.plan=null;return;} // the target left: choose again from here
    submitNight(room,bot,bot.target); return; }
  if(ph==='VOTING'&&!g.votes.has(bot.id)){ if(!bot.plan){bot.plan='vote';bot.wait=now+3000+Math.random()*(g.settings.votingSeconds*500);return;}
    bot.plan=null; const role=g.roles.get(bot.id),mates=role==='MAFIA'?roleIds(room,'MAFIA').filter(x=>x!==bot.id):[];
    g.votes.set(bot.id,chooseVote(bot.brain,{me:bot.id,role,alive:g.alive,mates})); if([...g.alive].every(id=>g.votes.has(id)))resolveVotes(room); return; }
}
// What bots can see while walking around: who is at which house, and doors left open since dawn. Nothing else.
function botsObserve(room){const g=room.game;if(!['RETURN_HOME','MORNING'].includes(g.phase))return;const hc=houseCountOf(room);
  for(const b of room.players.values()){if(!b.isBot||!g.alive.has(b.id)||b.sleeping)continue;
    for(const p of room.players.values()){if(p===b||!g.alive.has(p.id)||Math.hypot(p.position.x-b.position.x,p.position.z-b.position.z)>18)continue;const h=houseAt(hc,p.position.x,p.position.z);if(h&&h!==b.house)sawPlayerAtHouse(b.brain,h,p.id);}
    if(g.phase==='MORNING')for(const h of g.dawnDoors||[]){if(h===b.house)continue;const d=houseLocal(hc,h,0,HOUSE_DEPTH/2);if(Math.hypot(d.x-b.position.x,d.z-b.position.z)<18&&!houseAt(hc,b.position.x,b.position.z))sawOpenDoor(b.brain,h,g.round);}}
}
function botWalk(room,bot,dt){
  if(!bot.route.length||bot.sitting||(bot.sleeping&&!bot.awake))return;
  const step=bot.route[0];
  if(step.door){setDoor(room,step.door,true,bot,Math.random()<.5);bot.route.shift();bot.wait=Date.now()+350;return;}
  if(step.close){setDoor(room,step.close,false,bot);bot.route.shift();bot.wait=Date.now()+350;return;}
  const dx=step.x-bot.position.x,dz=step.z-bot.position.z,d=Math.hypot(dx,dz),speed=(room.game?.phase==='NIGHT_ACTIONS'?Math.min(5.8,Math.max(3.2,3.2*52/room.game.settings.nightSeconds)):3.2)*dt;
  if(d<=speed){bot.position={x:step.x,y:0,z:step.z};bot.route.shift();}
  else{bot.position={x:bot.position.x+dx/d*speed,y:0,z:bot.position.z+dz/d*speed};}
  bot.facing=Math.atan2(dx,dz); bot.yaw=bot.facing-Math.PI; const now=Date.now();
  moveSideEffects(room,bot,{moving:true,sprinting:false,crouched:false},now);
  if(!bot.route.length)relayMove(room,bot.id,{id:bot.id,position:bot.position,yaw:bot.yaw,facing:bot.facing,moving:false});
}
const BOT_EMOTES=['WAVE','CHEER',...DANCES,...MOVES],BOT_DANCE_MS=8000;
function botEmote(room,bot){
  const g=room.game,now=Date.now(); if(bot.sitting||bot.gesture||bot.playing||now<(bot.nextEmote||0))return;
  if(!bot.nextEmote){bot.nextEmote=now+4000+Math.random()*20000;return;}
  const won=g.phase==='RESULTS'&&g.alive.has(bot.id)&&(g.winner===g.roles.get(bot.id)||teamOf(g.roles.get(bot.id))===g.winner);
  if(g.phase!=='LOBBY'&&!won)return;
  const pool=won?BOT_EMOTES.slice(2):BOT_EMOTES,gesture=room.song&&Math.random()<.85?room.song:pool[Math.floor(Math.random()*pool.length)],dance=BOT_EMOTES.indexOf(gesture)>1;
  bot.gesture=gesture;bot.nextEmote=now+(won?7000:room.song?9000:18000)+Math.random()*(won?3000:25000);
  io.to(room.code).emit('playerGesture',{id:bot.id,gesture});
  setTimeout(()=>{if(bot.gesture===gesture){bot.gesture=null;io.to(room.code).emit('playerGesture',{id:bot.id,gesture:null});}},dance?BOT_DANCE_MS:SIGN_MS);
}
let lastBotTick=Date.now();
function tick(){const now=Date.now(),dt=Math.min(.25,(now-lastBotTick)/1000);lastBotTick=now;
  for(const room of rooms.values()){const g=room.game;if(!g)continue;if(now-(room.seenAt||0)>400){room.seenAt=now;botsObserve(room);}fun.tick(room,dt);for(const p of room.players.values()){if(!p.isBot)continue;try{botEmote(room,p);if(g.phase!=='LOBBY'){botThink(room,p,dt);if(Date.now()>=p.wait)botWalk(room,p,dt);}}catch(e){console.error('bot error',e);}}}
}

function passHost(room){ const gone=!room.players.has(room.hostId),next=[...room.players.values()].find(p=>!p.isBot&&p.connected&&p.id!==room.hostId)||(gone&&[...room.players.values()].find(p=>!p.isBot)); if(!next)return; room.hostId=next.id; io.to(room.code).emit('notice',{message:`${next.name} is now the host.`}); if(!next.connected)watchHost(room,next); emitRoom(room); }
function watchHost(room,player){clearTimeout(player.hostTimer);player.hostTimer=setTimeout(()=>{if(!player.connected&&room.hostId===player.id)passHost(room);},HOST_GRACE_MS);}
function holdSeat(room, player) { clearTimeout(player.disconnectTimer); player.disconnectTimer = setTimeout(() => { if (room.players.get(player.id) === player && !player.connected) { socketRoom.delete(player.id); removePlayer(room, player); } }, RECONNECT_GRACE_MS); }
function removePlayer(room, player) {
  if (!room || !player) return;
  if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
  const removedId=player.id;
  if(room.game?.phase && room.game.phase!=='LOBBY' && room.game.phase!=='RESULTS'){const g=room.game,was=g.alive.delete(removedId);g.confirmations.delete(removedId);g.readyToVote?.delete(removedId);g.sleeping?.delete(removedId);const r=g.roster?.find(x=>x.id===removedId);if(r){r.left=true;r.quit=was&&g.pendingVictim!==removedId;}if(player.letter)(g.lastLetters||=new Map()).set(removedId,{name:player.name,letter:player.letter});if(was){(g.left=g.left||[]).push(player.name);logEvent(room,'LEFT','PUBLIC',{name:player.name});}}
  // Votes for someone who left are handed back, so those players can choose again.
  if(room.game?.phase==='VOTING')for(const [voter,target] of [...room.game.votes])if(target===removedId){room.game.votes.delete(voter);const v=room.players.get(voter);if(v?.isBot)v.plan=null;else if(v){io.to(voter).emit('actionState',{submitted:false,confirmed:true});io.to(voter).emit('notice',{message:`${player.name} left. Vote again.`});}}
  if(room.game?.phase==='VOTING')room.game.votes.delete(removedId);
  room.players.delete(removedId); io.to(room.code).emit('notice',{message:`${player.name} left the game.`});
  if (humanCount(room) === 0) {
    stopGameTimer(room.game);
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === removedId) passHost(room);
  emitRoom(room);
  if(room.game?.phase && !['LOBBY','RESULTS','NIGHT_RESOLUTION'].includes(room.game.phase)){const winner=room.game.pendingWinner||room.game.pendingVictim?null:winnerFor(room);if(winner)finishGame(room,winner);else if(room.game.phase==='ROLE_CONFIRMATION'&&[...room.game.alive].every(id=>room.game.confirmations.has(id)))beginNight(room);else if(room.game.phase==='RETURN_HOME'&&[...room.game.alive].every(id=>room.game.sleeping.has(id)))beginNightActions(room,false);else if(room.game.phase==='NIGHT_ACTIONS'&&room.game.turnRole&&turnDone(room))endTurn(room,800);else if(room.game.phase==='MORNING')checkGathered(room);else if(room.game.phase==='DISCUSSION')checkReadyToVote(room);else if(room.game.phase==='VOTING'&&[...room.game.alive].every(id=>room.game.votes.has(id)))resolveVotes(room);}
}
function leaveCurrent(socket) {
  const pid = socket.data.pid, code = socketRoom.get(pid); if (!code) return;
  const room = rooms.get(code); socketRoom.delete(pid); socket.leave(code);
  if (room) removePlayer(room, room.players.get(pid));
}
function validPosition(p) {
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)
    && Math.abs(p.x) <= WORLD_LIMIT && Math.abs(p.z) <= WORLD_LIMIT
    && p.y >= 0 && p.y <= 2;
}
function createPlayer(socket, payload, room) {
  const spawn = SPAWNS[room.players.size % SPAWNS.length];
  return {
    id: socket.data.pid, socketId: socket.id, spectator: Boolean(room.game && room.game.phase !== 'LOBBY'), character: validLook(payload.character) || book.find(safeName(payload.name))?.look || null,
    resumeToken: String(payload.resumeToken ?? '').slice(0, 100),
    name: uniqueName(room, safeName(payload.name)),
    position: { ...spawn, y: 0 }, yaw: 0, ready: false, connected: true, sitting: false, showCrown: true,
    lastMoveAt: 0, lastPositionAt: Date.now(), lastFootstepAt: 0, evidence: [], house: null, homeSeat:null, awake:false, gesture: null, disconnectTimer: null
  };
}

function stopGameTimer(game) { if (game.timer) clearTimeout(game.timer); game.timer = null; }
function emitGame(room) { for(const viewer of room.players.values())if(viewer.connected)io.to(viewer.id).emit('gameState', gameStateFor(room, viewer.id)); emitRoom(room); }
const historyKey = (pl) => pl?.resumeToken || pl?.id;
function seedRoleHistory(room, player, incoming) {
  const key = historyKey(player);
  if (!key) return;
  const clean = sanitizeRoleHistory(incoming);
  if (clean.length && !room.roleHistory.has(key)) room.roleHistory.set(key, clean);
}
function sendRole(room, playerId) {
  const role = room.game.roles.get(playerId);
  const teammateEntries = role === 'MAFIA' ? [...room.game.roles.entries()].filter(([id, r]) => r === 'MAFIA' && id !== playerId) : []; const teammates=teammateEntries.map(([id])=>room.players.get(id)?.name).filter(Boolean); const teammateIds=teammateEntries.map(([id])=>id); const targetHomes=['MAFIA','DOCTOR','BODYGUARD'].includes(role)?[...room.game.alive].filter(id=>id!==playerId).map(id=>{const p=room.players.get(id);return p?{id,name:p.name,house:p.house}:null;}).filter(Boolean):[];
  const player=room.players.get(playerId); const bed=player?.house?houseBed(houseCountOf(room),player.house):null;
  io.to(playerId).emit('privateRole', { role, matchId: room.game.matchId || null, teammates, teammateIds, targetHomes, round: room.game.round, homeHouse:player?.house||null, bedPosition:bed, canConfirm: room.game.phase==='ROLE_CONFIRMATION' });
}
function winnerFor(room) { return winnerOf(room.game.roles,room.game.alive); }
function beginNight(room) {
  const game=room.game; stopGameTimer(game); const hc=houseCountOf(room); if(winnerFor(room))return finishGame(room,winnerFor(room));
  game.round+=1; game.bodyInBed=null; game.lastWords=null; game.phase='RETURN_HOME'; game.traces=[]; game.nightPrints=[]; for(const p of room.players.values()){let ch=false;for(const e of p.evidence)if(e.available&&e.source!=='result'){e.available=false;ch=true;}if(ch)io.to(p.id).emit('journalExpired',{});} game.sleeping=new Set(); game.turnRole=null; game.actions={mafia:new Map(),doctor:null,detective:null,bodyguard:null}; game.votes.clear();
  for(const pl of room.players.values()){pl.awake=false;}
  for(let h=1;h<=hc;h++)setDoor(room,h,false);
  for(const id of game.alive){releaseSeat(room,id);const pl=room.players.get(id); if(pl)io.to(id).emit('privateHome',{house:pl.house,bed:houseBed(hc,pl.house),round:game.round});}
  game.deadline=Date.now()+game.settings.returnSeconds*1000; io.to(room.code).emit('hostAnnouncement',{phase:'RETURN_HOME',message:'The village bell rings. Go to your house and lie down in your bed (E).'}); emitGame(room);
  game.timer=setTimeout(()=>beginNightActions(room,true),game.settings.returnSeconds*1000);
}
function beginNightActions(room,forceSleep=false) {
  const g=room.game; if(!g||g.phase!=='RETURN_HOME')return; stopGameTimer(g);
  let forced=false; for(const id of g.alive){if(!g.sleeping.has(id)){putToBed(room,id,true);forced=true;}}
  for(const h of Object.keys(room.doors))if(room.doors[h])setDoor(room,Number(h),false); // every door is shut when the night begins, so an open one at dawn means something
  g.nightPrints=[]; g.traces=[]; g.dawnDoors=new Set();
  if(forced||forceSleep)io.to(room.code).emit('sleepTimeout',{forced:true});
  g.phase='NIGHT_ACTIONS'; g.weather=g.settings.weather?WEATHER_TYPES[Math.floor(Math.random()*WEATHER_TYPES.length)]:'CLEAR';
  g.actions={mafia:new Map(),doctor:null,detective:null,bodyguard:null};
  g.verdict=null; g.pendingVictim=null; g.tape.push({round:g.round,houses:houseCountOf(room),weather:g.weather,from:Date.now(),homes:Object.fromEntries([...g.alive].map(id=>[id,room.players.get(id)?.house||0])),paths:{},marks:[]});
  // Every role that was dealt this match gets a turn. Whoever protects goes before the Mafia, so a kill is certain the moment it happens and the victim
  // can be told at once. The Detective wakes strictly last so they see all trails from tonight.
  // Dead roles still get a short fake turn so nobody can tell who is gone.
  const dealt=new Set(g.roster.map(r=>r.role)); g.nightWindows={...room.windows}; g.nightLamps={...room.lamps}; for(const p of room.players.values())p.heard={};
  const total=g.roster.length,mafias=g.roster.filter(r=>r.role==='MAFIA').length,quiet=QUIET_FIRST_NIGHT&&g.round===1&&(total<6||mafias*2>=total-1),guards=NIGHT_ROLES.filter(r=>dealt.has(r)&&!['MAFIA','DETECTIVE'].includes(r)); g.quiet=quiet;
  g.nightOrder=[...shuffle(guards),...(dealt.has('MAFIA')&&!quiet?['MAFIA']:[]),...(dealt.has('DETECTIVE')?['DETECTIVE']:[])];
  g.turnIndex=-1; g.turnRole=null; newDreams(room);
  io.to(room.code).emit('hostAnnouncement',{phase:'NIGHT_ACTIONS',message:g.quiet?'The village is asleep. The Mafia rests tonight.':'The village is asleep. The night has begun.'}); io.to(room.code).emit('weatherChanged',{weather:g.weather,round:g.round});
  if(g.settings.weather&&g.weather==='BLACKOUT'){g.blackoutUntil=Date.now()+18000;io.to(room.code).emit('environmentEvent',{type:'BLACKOUT',message:'A village-wide power failure cuts the lamps.'});}
  nextNightTurn(room);
}
function nextNightTurn(room){
  const g=room.game; if(!g||g.phase!=='NIGHT_ACTIONS')return; stopGameTimer(g);
  if(g.turnRole==='MAFIA')strike(room); // somebody ran out of time
  // Whoever was awake goes back to bed before the next role wakes up.
  for(const pl of room.players.values()){if(pl.awake&&g.alive.has(pl.id))putToBed(room,pl.id);pl.awake=false;}
  // A breath between turns, without revealing which role is next.
  g.turnRole=null;g.deadline=null;emitGame(room);
  g.timer=setTimeout(()=>startNightTurn(room),pause(g.turnIndex<0?3200:2900));
}
function startNightTurn(room){
  const g=room.game; if(!g||g.phase!=='NIGHT_ACTIONS')return; stopGameTimer(g); const hc=houseCountOf(room);
  g.turnIndex+=1;
  if(g.turnIndex>=g.nightOrder.length){g.turnRole=null;return resolveNight(room);}
  const role=g.nightOrder[g.turnIndex]; g.turnRole=role; g.shadow=null; const ids=roleIds(room,role);
  // The public countdown is always the same length, so it never tells whether anyone still holds this role.
  const floor=turnFloor(role,ids.length>0,g.settings.nightSeconds,g.settings.infiltration),seconds=ids.length?g.settings.nightSeconds:TEST?Math.min(g.settings.nightSeconds,1):floor;
  g.turnFloorAt=Date.now()+(TEST&&!env.TEST_FLOOR?0:floor*1000);
  g.deadline=Date.now()+g.settings.nightSeconds*1000;
  for(const id of ids){const pl=room.players.get(id);pl.awake=true;stopDreaming(pl);pl.viewAt=null;pl.sees=new Set(ids);pl.atHouse=null;pl.goal=null;pl.sleeping=false;pl.plan=null;pl.route=[];pl.wait=0;const ex=houseBedExit(hc,pl.house);pl.position={x:ex.x,y:0,z:ex.z};pl.lastPositionAt=Date.now();tapeStep(room,pl,true);}
  if(ids.length)tapeMark(room,{k:'TURN',role,ids});
  for(const id of ids){const pl=room.players.get(id);for(const viewer of ids)io.to(viewer).emit('playerSleep',{id,sleeping:false,position:pl.position,yaw:pl.yaw});io.to(id).emit('privateWake',{role,deadline:g.deadline,teammateIds:ids.filter(x=>x!==id)});if(role==='DETECTIVE'&&trailsOn(g))io.to(id).emit('detectiveTrails',{footprints:shuffled(g.nightPrints||[])});}
  io.to(room.code).emit('nightTurn',{role:null,deadline:g.deadline});
  emitGame(room);
  g.timer=setTimeout(()=>nextNightTurn(room),seconds*1000);
}
function submitNight(room,actor,targetId){
  const g=room.game, id=actor.id, reject=m=>{if(!actor.isBot)io.to(id).emit('actionRejected',{message:m,submitted:hasActed(g,id)});else actor.plan=null;};
  if(!g||g.phase!=='NIGHT_ACTIONS'||!g.alive.has(id))return; const hc=houseCountOf(room);
  const role=g.roles.get(id), err=nightChoiceError({role,turnRole:g.turnRole,actorId:id,targetId,alive:g.alive,roles:g.roles,already:hasActed(g,id),doctorRepeat:g.settings.doctorRepeat,lastProtected:g.lastProtected});
  if(err)return reject(err); if(!actor.awake)return reject('Stay asleep.');
  let walkBack=false;
  if(role==='MAFIA'){
    const victim=room.players.get(targetId);
    if(!g.sleeping.has(targetId))return reject('That player has not gone to sleep yet.');
    if(g.settings.infiltration&&(!victim?.house||houseAt(hc,actor.position.x,actor.position.z)!==victim.house||!nearHouseInterior(room,actor,victim.house,2.6)))return reject('Get inside their house and stand next to the bed first.');
    const ev=pushEvent(room,{type:'INFILTRATION',actorId:id,targetId,x:actor.position.x,z:actor.position.z});
    if(g.settings.evidence)sendEvidence(room,ev,12,'A faint movement or shadow was noticed near a house.');
    g.actions.mafia.set(id,targetId); trackShadow(room,id,actor.position,true); if(g.settings.infiltration)addTrace(room,{kind:'INFILTRATION',x:victim.position.x,z:victim.position.z,house:victim.house,clue:'The furniture beside the bed was pushed aside. Someone stood here.'});
    for(const mate of roleIds(room,'MAFIA'))if(mate!==id)io.to(mate).emit('mafiaPick',{from:actor.name,targetId,targetName:victim.name});
    walkBack=Boolean(g.settings.infiltration);
  } else if(role==='DOCTOR'){
    if(g.settings.infiltration&&targetId!==id){const target=room.players.get(targetId);if(!target?.house||!nearHousePorch(room,actor,target.house))return reject('Walk to their front porch first.');walkBack=true;}
    g.actions.doctor={playerId:id,targetId};
  } else if(role==='BODYGUARD'){
    if(g.settings.infiltration){const target=room.players.get(targetId);if(!target?.house||!nearHousePorch(room,actor,target.house))return reject('Walk to their front porch first.');walkBack=true;}
    g.actions.bodyguard={playerId:id,targetId};
  } else {
    walkBack=Boolean(g.settings.infiltration); // still awake: may look around outside
    const result=g.roles.get(targetId)==='MAFIA'?'MAFIA':'NOT_MAFIA',name=room.players.get(targetId)?.name||'Player'; g.actions.detective={playerId:id,targetId}; g.stats.investigations.push({round:g.round,target:name,result});
    if(actor.isBot)actor.brain.known.set(targetId,result); else{ io.to(id).emit('privateInvestigation',{targetId,targetName:name,result}); addJournal(room,actor,{kind:'INVESTIGATION',source:'result',targetId,result,inspected:true,clue:`${name} is ${result==='MAFIA'?'MAFIA':'not Mafia'}.`,place:'Your investigation',confidence:'CERTAIN'}); }
  }
  tapeMark(room,{k:'PICK',role,id,to:targetId,...(role==='DETECTIVE'?{mafia:g.roles.get(targetId)==='MAFIA'}:{})});
  logEvent(room,'NIGHT_ACTION','ROLE',{by:actor.name,target:room.players.get(targetId)?.name},{role});
  io.to(id).emit('actionSubmitted',{phase:'NIGHT_ACTIONS',message:!walkBack?null:role==='DETECTIVE'?`${room.players.get(targetId)?.name} is ${g.roles.get(targetId)==='MAFIA'?'Mafia':'not Mafia'}. ${trailsOn(g)?'Follow the glowing trails':'Look around'} outside, or go back to bed (E).`:'Done. Walk back home and lie down in your bed (E). Close the doors behind you or someone may notice.'});
  if(!walkBack)putToBed(room,id,false); // chosen from bed or self-protect: no walk home
  if(role==='MAFIA'&&roleIds(room,'MAFIA').every(x=>g.actions.mafia.has(x)))strike(room);
  if(turnDone(room))endTurn(room,1500);
}
// The Mafia has chosen and everyone who protects went before, so tonight's result is final (server/rules.js). The victim becomes a ghost now.
// Nothing here may reach the living: not even an extra message, and a saved player is told nothing either.
function strike(room){
  const g=room.game; if(g.verdict)return; g.verdict=resolveNightActions({actions:g.actions,alive:g.alive,roles:g.roles}); const id=g.verdict.killed,victim=room.players.get(id); if(g.verdict.target)tapeMark(room,id?{k:'KILL',to:id}:{k:'SAVED',to:g.verdict.target,by:g.verdict.savedBy}); if(!id)return;
  g.pendingVictim=id; g.struckAt=Date.now(); g.victimMic=victim?.voice?.mic||'none'; if(victim)stopDreaming(victim); io.to(id).emit('youWereKilled',{});
  for(const p of room.players.values())if(p.connected&&!p.isBot&&isGhost(room,p.id)){io.to(p.id).emit('gameState',gameStateFor(room,p.id));io.to(p.id).emit('roomUpdated',publicRoom(room,p.id));}
  sendGhost(room,id);
}
// Everyone has acted. The turn still lasts its minimum length (turnFloor in rules.js).
function endTurn(room,ms){const g=room.game;stopGameTimer(g);g.timer=setTimeout(()=>nextNightTurn(room),Math.max(pause(ms),g.turnFloorAt-Date.now()));}
function goToBed(room,pl){
  const g=room.game, id=pl.id, reject=m=>{if(!pl.isBot)io.to(id).emit('actionRejected',{message:m,submitted:hasActed(g,id)});};
  if(!g||!g.alive.has(id)||!pl.house)return reject('You have no bed to go to.'); const hc=houseCountOf(room);
  if(houseAt(hc,pl.position.x,pl.position.z)!==pl.house||!nearHouseInterior(room,pl,pl.house,3.6))return reject('Go into your own house and stand next to your bed.');
  if(g.phase==='RETURN_HOME'){ if(g.sleeping.has(id))return; pushEvent(room,{type:'SLEEP',actorId:id,x:pl.position.x,z:pl.position.z}); putToBed(room,id,true); if(!pl.isBot)io.to(id).emit('actionSubmitted',{phase:'RETURN_HOME'}); emitGame(room); if([...g.alive].every(x=>g.sleeping.has(x)))beginNightActions(room,false); return; }
  if(g.phase==='NIGHT_ACTIONS'&&pl.awake){
    const role=g.roles.get(id);
    if(role==='DETECTIVE'&&g.settings.infiltration){ putToBed(room,id,false); if(turnDone(room))endTurn(room,800); return; }
    if(['MAFIA','DOCTOR','BODYGUARD'].includes(role)){
      if(!hasActed(g,id))return reject('Choose your target first.');
      putToBed(room,id,false); if(turnDone(room))endTurn(room,800); return;
    }
  }
  reject('It is not time to sleep.');
}
function turnDone(room){
  const g=room.game,role=g.turnRole; if(!role)return false; const ids=roleIds(room,role); if(!ids.length)return false;
  if(g.settings.infiltration){
    if(role==='DETECTIVE')return ids.every(id=>!room.players.get(id).awake);
    if(role==='MAFIA')return ids.every(id=>g.actions.mafia.has(id)&&!room.players.get(id).awake);
    const key=role.toLowerCase(); return ids.every(id=>g.actions[key]?.playerId===id&&!room.players.get(id).awake);
  }
  if(role==='MAFIA')return ids.every(id=>g.actions.mafia.has(id));
  const key=role.toLowerCase(); return Boolean(g.actions[key]&&ids.includes(g.actions[key].playerId));
}
function resolveNight(room) {
  const g=room.game; if(g.phase!=='NIGHT_ACTIONS')return; stopGameTimer(g); g.phase='NIGHT_RESOLUTION'; g.turnRole=null;
  strike(room); const res=g.verdict,eliminatedId=res.killed,nameOf=id=>g.roster.find(r=>r.id===id)?.name||null;
  g.lastProtected=g.actions.doctor?.targetId||null; // every night counts, the calm first one too
  g.bodyInBed=eliminatedId; // the body stays in bed until the next dusk
  if(eliminatedId){g.alive.delete(eliminatedId);releaseSeat(room,eliminatedId);g.stats.kills.push({round:g.round,name:nameOf(eliminatedId)});const r=g.roster.find(x=>x.id===eliminatedId);if(r)r.died=`Killed on night ${g.round}`;}
  if(res.savedBy.includes('DOCTOR'))g.stats.doctorSaves++; if(res.savedBy.includes('BODYGUARD'))g.stats.guardSaves++;
  logEvent(room,'NIGHT_RESOLVED','SERVER',{target:nameOf(res.target),killed:nameOf(eliminatedId),savedBy:res.savedBy});
  g.dawnDoors=new Set(Object.entries(room.doors).filter(([,o])=>o).map(([h])=>Number(h)));
  g.history.push({round:g.round,night:{died:nameOf(eliminatedId)},meeting:null,vote:null,letters:[letterOf(room,eliminatedId)].filter(Boolean)}); g.plays.push({night:{actions:g.actions,...res}}); // plays: for the points after the match, never sent before
  if(eliminatedId){const victim=room.players.get(eliminatedId);pushEvent(room,{type:'ELIMINATION',actorId:null,targetId:eliminatedId,x:victim?.position.x||0,z:victim?.position.z||0,public:true});}
  if(eliminatedId){ for(const p of room.players.values())if(p.isBot)sawNightDeath(p.brain,p.id,eliminatedId); g.timer=setTimeout(()=>dawn(room,eliminatedId),pause(Math.max(1500,8200-(Date.now()-g.struckAt)))); } // the victim sees their last moments to the end
  else dawn(room,null);
}
function dawn(room,eliminatedId){
  const g=room.game; g.pendingVictim=null; if(g.phase!=='NIGHT_RESOLUTION')return; const hc=houseCountOf(room); for(const pl of room.players.values())stopDreaming(pl); // the browser keeps dreaming until dawn
  const winner=winnerFor(room),diedName=g.roster.find(r=>r.id===eliminatedId)?.name||null;
  const announce=()=>{logEvent(room,'DAWN','PUBLIC',{died:diedName}); io.to(room.code).emit('history',g.history); io.to(room.code).emit('morningResult',{eliminated:eliminatedId?{id:eliminatedId,name:diedName}:null,nobodyDied:!eliminatedId,letter:letterOf(room,eliminatedId)});};
  if(winner){announce();finishGame(room,winner);return;} // the last death is announced too
  g.phase='MORNING'; g.deadline=Date.now()+g.settings.gatherSeconds*1000; for(const p of room.players.values())p.lastPositionAt=Date.now(); io.to(room.code).emit('hostAnnouncement',{phase:'MORNING',message:'Dawn breaks over the village. The village gathers to learn what happened.'});
  for(const pl of room.players.values()){pl.awake=false;if(pl.sleeping){pl.sleeping=false;if(pl.house&&pl.id!==eliminatedId){const ex=houseBedExit(hc,pl.house);pl.position={x:ex.x,y:0,z:ex.z};}io.to(room.code).emit('playerSleep',{id:pl.id,sleeping:false,position:pl.position,yaw:pl.yaw,eliminated:pl.id===eliminatedId});}} emitGame(room);
  // Open doors are never announced: players have to notice them on their way to the table.
  announce(); showDead(room);
  g.timer=setTimeout(()=>beginDiscussion(room),g.settings.gatherSeconds*1000);
}
function freeSeat(room,pl){const c=seatCountOf(room),taken=i=>[...room.players.values()].some(o=>o!==pl&&o.sitting&&o.seatIndex===i);if(Number.isInteger(pl.homeSeat)&&pl.homeSeat<c&&!taken(pl.homeSeat))return pl.homeSeat;for(let i=0;i<c;i++)if(!taken(i))return i;return 0;}
// The meeting starts as soon as every living player has taken a seat.
function checkGathered(room){const g=room.game;if(g?.phase!=='MORNING'||g.gathered||![...g.alive].every(id=>room.players.get(id)?.sitting))return;g.gathered=true;stopGameTimer(g);g.timer=setTimeout(()=>{g.gathered=false;beginDiscussion(room);},1200);}
function beginDiscussion(room){const g=room.game;if(g.phase!=='MORNING')return;stopGameTimer(g);g.phase='DISCUSSION';g.gathered=false;g.readyToVote=new Set();g.meetingAt=Date.now();for(const id of g.alive){const pl=room.players.get(id);if(!pl)continue;if(pl.isBot){pl.route=[];pl.plan=null;}if(!pl.sitting)seatPlayer(room,id,freeSeat(room,pl));}const seconds=talkers(room,true).length?g.settings.discussionSeconds:Math.min(15,g.settings.discussionSeconds);g.deadline=Date.now()+seconds*1000; // bots have nothing to say
  io.to(room.code).emit('hostAnnouncement',{phase:'DISCUSSION',message:'Everyone is back at the table. Discuss before the vote.'});emitGame(room);g.timer=setTimeout(()=>beginVoting(room),seconds*1000);}
// The vote opens early once every living person at the table is ready. Bots and people who lost connection do not hold it up.
function talkers(room,away=false){return [...room.game.alive].filter(id=>{const p=room.players.get(id);return p&&!p.isBot&&(away||p.connected);});}
function checkReadyToVote(room){const g=room.game;if(g?.phase!=='DISCUSSION')return;const here=talkers(room);if(here.length&&here.every(id=>g.readyToVote.has(id)))beginVoting(room);}
function beginVoting(room){const g=room.game;if(g.phase!=='DISCUSSION')return;stopGameTimer(g);{const h=g.history.at(-1),here=[...g.alive].map(id=>room.players.get(id)).filter(Boolean);if(h)h.meeting={number:g.history.filter(x=>x.meeting).length+1,present:here.filter(p=>p.connected).map(p=>p.name),absent:here.filter(p=>!p.connected).map(p=>p.name),seconds:Math.round((Date.now()-g.meetingAt)/1000)};}g.phase='VOTING';g.votes.clear();g.deadline=Date.now()+g.settings.votingSeconds*1000;io.to(room.code).emit('hostAnnouncement',{phase:'VOTING',message:'Voting is now open. Choose carefully.'});emitGame(room);g.timer=setTimeout(()=>resolveVotes(room),g.settings.votingSeconds*1000);}
function resolveVotes(room){
  const g=room.game;if(g.phase!=='VOTING')return;stopGameTimer(g);
  const res=tallyVotes(g.votes,g.alive),nameOf=id=>g.roster.find(r=>r.id===id)?.name||null,out=res.out;
  const vote={votes:[...g.votes].filter(([v])=>g.alive.has(v)).map(([v,t])=>({voter:nameOf(v),target:t?nameOf(t):null})),missing:res.missing.map(nameOf),disconnected:res.missing.filter(id=>!room.players.get(id)?.connected).map(nameOf),totals:[...res.totals].map(([id,n])=>({name:nameOf(id),n})).sort((a,b)=>b.n-a.n),skipped:res.skipped,tie:res.tie,out:nameOf(out)}; const cast=vote.votes.length; if(g.settings.secretVotes)Object.assign(vote,{votes:[],secret:true}); // only how many, never who
  const h=g.history.at(-1),letter=letterOf(room,out);if(h){h.vote=vote;if(letter)(h.letters||=[]).push(letter);} Object.assign(g.plays.at(-1),{votes:new Map(g.votes),out}); g.stats.votes+=cast-res.skipped; g.stats.skips+=res.skipped;
  if(!vote.secret)for(const p of room.players.values())if(p.isBot)sawVotes(p.brain,p.id,new Map(g.votes));
  logEvent(room,'VOTE','PUBLIC',vote);
  const outSeat=out?room.players.get(out)?.seatIndex??room.players.get(out)?.homeSeat??null:null;
  if(out){g.alive.delete(out);releaseSeat(room,out);const r=g.roster.find(x=>x.id===out);if(r)r.died=`Voted out in round ${g.round}`;pushEvent(room,{type:'VOTE_ELIMINATION',actorId:null,targetId:out,public:true});}
  // Only a real vote can make the Jester win.
  const winner=out&&g.roles.get(out)==='JESTER'?'JESTER':winnerFor(room);
  const lwMs=out&&g.settings.lastWords!==false?(TEST?(Number(env.TEST_LAST_WORDS)||0):5000):0;
  g.lastWords=lwMs?{id:out,name:nameOf(out),seatIndex:outSeat,until:Date.now()+lwMs}:null;
  const hold=(winner?6000:9000)+lwMs;
  io.to(room.code).emit('history',g.history);
  io.to(room.code).emit('voteResult',{eliminated:out?{id:out,name:nameOf(out),seatIndex:outSeat}:null,final:Boolean(winner),lastWordsMs:lwMs,letter,...vote});
  g.phase='ROUND_COMPLETE';g.deadline=Date.now()+hold;g.pendingWinner=winner;emitGame(room);if(out)sendGhost(room,out);
  g.timer=setTimeout(()=>afterVote(room),pause(hold));
}
function afterVote(room){const g=room.game;if(g.phase!=='ROUND_COMPLETE')return;g.lastWords=null;const w=g.pendingWinner;g.pendingWinner=null;if(w)finishGame(room,w);else beginNight(room);}
function finishGame(room,winner){const g=room.game;g.pendingVictim=null;g.lastWords=null;stopGameTimer(g);const hc=houseCountOf(room);g.turnRole=null;for(const pl of room.players.values()){pl.awake=false;if(pl.sleeping){pl.sleeping=false;if(pl.house){const ex=houseBedExit(hc,pl.house);pl.position={x:ex.x,y:0,z:ex.z};}io.to(room.code).emit('playerSleep',{id:pl.id,sleeping:false,position:pl.position,yaw:pl.yaw,eliminated:!g.alive.has(pl.id)});}}for(const id of [...room.players.keys()])releaseSeat(room,id);g.phase='RESULTS';g.winner=winner;g.pendingWinner=null;g.deadline=null;io.to(room.code).emit('hostAnnouncement',{phase:'RESULTS',message:`The match is over. ${winner} wins.`});g.endedAt=Date.now();g.results={...buildResults(room,winner),dreams:publishDreams(room)};room.mvpIds=new Set(g.results.best||[]);book.addMatch(g.results);const syncedBooks=book.exportBooks();if(Object.keys(syncedBooks).length)io.to(room.code).emit('recordBooks',syncedBooks);emitGame(room);io.to(room.code).emit('matchResults',g.results);for(const p of room.players.values())if(!p.isBot)fun.greet(room,p.id);const ended=g.endedAt;setTimeout(()=>{if(rooms.get(room.code)===room&&g.phase==='RESULTS'&&g.endedAt===ended)raiseDead(room);},RISE_MS).unref();}
const RISE_MS=4000; // the winner is on the screen first
function raiseDead(room){const g=room.game,all=[...room.players.values()],dead=all.filter(p=>!p.spectator&&!g.alive.has(p.id));if(!dead.length)return;g.bodyInBed=null;g.risen=new Set(dead.map(p=>p.id));for(const p of dead){const a=(all.indexOf(p)+.5)*Math.PI*2/all.length;Object.assign(p,{position:{x:Math.sin(a)*6.3,y:0,z:Math.cos(a)*6.3},yaw:a,sleeping:false,awake:false,lastPositionAt:Date.now()});}emitGame(room);emitRoom(room);tellPlaces(room,dead);}
function tellPlaces(room,list){io.to(room.code).emit('playersPlaced',list.map(p=>({id:p.id,position:p.position,yaw:p.yaw})));}
// A last letter is read out only once its writer is dead. Until then nobody but the writer gets it.
function letterOf(room,id){const g=room.game,p=id&&(room.players.get(id)||g.lastLetters?.get(id));return g.settings.letters&&p?.letter?{name:p.name,text:p.letter}:null;}
function buildResults(room,winner){
  const g=room.game,open=g.settings.roleReveal,jester=g.roster.find(r=>r.role==='JESTER');
  logEvent(room,'MATCH_END','PUBLIC',{winner});
  const players=g.roster.map(r=>({id:r.id,name:r.name,bot:r.isBot,character:r.character,alive:g.alive.has(r.id),left:Boolean(r.left),quit:Boolean(r.quit),fate:g.alive.has(r.id)?'Survived':r.died||(r.left?'Left the game':'Eliminated'),...(open||(winner==='JESTER'&&r===jester)?{role:r.role,team:teamOf(r.role),won:teamOf(r.role)===winner}:{})}));
  const scores=open?scoreMatch({rounds:g.plays,roles:g.roles,winner,bets:g.bets}):[],points=new Map(scores.map(s=>[s.id,s]));
  for(const p of players)if(points.has(p.id)){p.points=points.get(p.id).total;p.earned=points.get(p.id).lines;}
  return {winner,roleReveal:open,seconds:Math.round((Date.now()-g.startedAt)/1000),rounds:g.round,players,roles:open?players.map(({id,name,role,alive})=>({id,name,role,alive})):[],votes:g.stats.votes,skips:g.stats.skips,kills:g.stats.kills,
    jester:winner==='JESTER'?jester?.name:null,
    // Details that would point to roles are only sent when roles are revealed.
    ...(open?{replay:g.tape.map(n=>n.round),awards:silliest({rounds:g.plays,roles:g.roles,tape:g.tape,alive:g.alive}),best:bestPlayers(scores,{roles:g.roles,winner,alive:g.alive,left:new Set(g.roster.filter(r=>r.left).map(r=>r.id))}),bets:scoreBets(g.bets,g.roles).map(b=>({...b,name:g.roster.find(r=>r.id===b.id)?.name||'Player'})),doctorSaves:g.stats.doctorSaves,guardSaves:g.stats.guardSaves,investigations:g.stats.investigations,story:g.log.filter(e=>['NIGHT_RESOLVED','VOTE','LEFT'].includes(e.type)).map(e=>e.type==='NIGHT_RESOLVED'?{round:e.round,kind:'night',...e.data}:e.type==='VOTE'?{round:e.round,kind:'vote',out:e.data.out,tie:e.data.tie}:{round:e.round,kind:'left',name:e.data.name})}:{})};
}
function returnToLobby(room){const g=room.game;publishDreams(room);g.pendingVictim=null;g.bodyInBed=null;g.lastWords=null;stopGameTimer(g);room.chat=[];room.ghostChat=[];g.bets=new Map();for(const pl of room.players.values()){pl.ghost=null;if(pl.sitting)releaseSeat(room,pl.id);pl.sleeping=false;pl.awake=false;pl.house=null;pl.touched=null;pl.homeSeat=null;pl.evidence=[];pl.letter='';pl.gesture=null;pl.spectator=false;pl.ready=Boolean(pl.isBot);if(pl.isBot){pl.brain=newBrain();pl.route=[];pl.plan=null;pl.wait=0;}}[...room.players.values()].forEach((pl,i)=>{const a=i*Math.PI*2/room.players.size;pl.position={x:Math.sin(a)*6.3,y:0,z:Math.cos(a)*6.3};pl.yaw=a;pl.lastPositionAt=Date.now();});room.doors={};room.windows={};room.lamps={};g.gathered=false;g.weather='CLEAR';g.events=[];g.nightPrints=[];g.traces=[];g.history=[];g.tape=[];g.log=[];g.roster=[];g.left=[];g.results=null;g.pendingWinner=null;g.dawnDoors=null;g.phase='LOBBY';g.round=0;g.roles=new Map();g.alive=new Set();g.confirmations.clear();g.sleeping=new Set();g.votes.clear();g.winner=null;g.deadline=null;g.turnRole=null;g.houseCount=null;g.risen=null;emitGame(room);tellPlaces(room,[...room.players.values()]);for(const pl of room.players.values())if(!pl.isBot){io.to(pl.id).emit('returnedToLobby',{position:pl.position,yaw:pl.yaw});fun.greet(room,pl.id);}}

io.on('connection', socket => {
  socket.data.pid = socket.id;
  // Nothing a browser sends may crash the server: null payloads and bad callbacks are normalised, errors stay inside the handler.
  const listen = socket.on.bind(socket);
  socket.on = (event, handler) => listen(event, (...args) => {
    if (args[0] === null) args[0] = undefined; if (args.length > 1 && typeof args[1] !== 'function') args[1] = undefined;
    try { return handler(...args.slice(0, 2)); } catch (e) { console.warn(`ignored bad "${event}" message: ${e.message}`); }
  });
  // Flood guard: normal play stays far below this.
  // Movement has its own allowance, so a burst of moves after a lag spike can never swallow a vote, a kill or a reconnect.
  const quota = (size, perMs) => { let left = size, last = Date.now(); return () => { const now = Date.now(); left = Math.min(size, left + (now - last) * perMs); last = now; if (left < 1) return false; left -= 1; return true; }; };
  const moves = quota(120, .06), voice = quota(400, .05), others = quota(60, .02); // starting a voice chat with 11 others takes many small messages at once
  socket.use(([event], next) => { if (TEST && event === 'testSync') next(); else if (event === 'playerMove' || event === 'ghostMove' ? moves() : event === 'voiceSignal' ? voice() : others()) next(); });
  socket.emit('serverReady', { online: true, rooms: rooms.size });

  socket.on('resumeSession', (payload = {}, ack = () => {}) => {
    const found = findPlayerByToken(payload.resumeToken);
    if (!found) return ack({ ok: false, error: 'No active session to resume.' });
    const { room, player } = found;
    if (socketRoom.has(socket.data.pid) && socket.data.pid !== player.id) leaveCurrent(socket);
    clearTimeout(player.disconnectTimer); clearTimeout(player.hostTimer);
    const old = player.socketId !== socket.id && io.sockets.sockets.get(player.socketId);
    if (old) { old.data.replaced = true; old.emit('replaced'); setTimeout(() => old.disconnect(true), 50); old.leave(room.code); old.leave(player.id); }
    const back = !player.connected, boss = room.players.get(room.hostId);
    if (boss !== player && !boss?.connected && Date.now() - (boss?.awaySince || 0) > HOST_GRACE_MS) room.hostId = player.id; // never leave the room with an absent host, but give them a moment to return
    socket.data.pid = player.id; player.socketId = socket.id; player.connected = true; player.voice = null; player.disconnectTimer = null; player.lastMoveAt = 0; player.lastPositionAt = Date.now();
    socketRoom.set(player.id, room.code); socket.join([room.code, player.id]);
    ack({ ok: true, selfId: player.id, room: publicRoom(room, player.id) });
    const g = room.game, hc = houseCountOf(room);
    for (const [id, c] of room.claims || []) if (c.judges.has(player.id) && !c.yes.has(player.id)) io.to(player.id).emit('seatRequest', { id, name: room.players.get(c.away)?.name || 'Player', need: c.need });
    if (g.roles.has(player.id) && !player.spectator && g.phase !== 'LOBBY') sendRole(room, player.id);
    for (const clue of [...player.evidence].reverse()) io.to(player.id).emit('privateEvidence', clue);
    if (g.phase === 'RETURN_HOME' && g.alive.has(player.id)) io.to(player.id).emit('privateHome', { house: player.house, bed: houseBed(hc, player.house), round: g.round });
    if (g.phase === 'NIGHT_ACTIONS' && player.awake) {
      io.to(player.id).emit('privateWake', { resumed: true, role: g.turnRole, deadline: g.deadline, teammateIds: roleIds(room, g.turnRole).filter(x => x !== player.id) });
      if (g.turnRole === 'DETECTIVE' && trailsOn(g)) io.to(player.id).emit('detectiveTrails', { footprints: shuffled(g.nightPrints || []) });
    }
    if (dreaming(room, player)) sendDream(room, player);
    // Choices already made stay made.
    io.to(player.id).emit('actionState', { submitted: g.phase === 'VOTING' ? g.votes.has(player.id) : g.phase === 'NIGHT_ACTIONS' ? hasActed(g, player.id) : false, confirmed: g.confirmations.has(player.id) });
    io.to(player.id).emit('history', knownHistory(g));
    io.to(player.id).emit('chatHistory', room.chat || []);
    io.to(player.id).emit('dreamBoard', boardOf(room));
    sendGhost(room, player.id); fun.greet(room, player.id);
    io.to(player.id).emit('myLetter', { text: player.letter || '' });
    if (g.phase === 'RESULTS' && g.results) io.to(player.id).emit('matchResults', g.results);
    emitRoom(room);
    if (back) socket.to(room.code).emit('playerReconnected', { id: player.id, name: player.name });
  });

  socket.on('createRoom', (payload = {}, ack = () => {}) => {
    safeName(payload.name); if (openElsewhere(socket, payload)) return ack({ ok: false, error: ELSEWHERE }); leaveCurrent(socket); // a bad name fails here, before the old room is left
    const maxPlayers = Math.max(2, Math.min(MAX_PLAYERS, Number(payload.maxPlayers) || MAX_PLAYERS));
    const code = makeCode();
    const room = { code, hostId: socket.data.pid, maxPlayers, players: new Map(), doors: {}, windows:{}, lamps:{}, chat: [], roleHistory: new Map(), game: { phase: 'LOBBY', round: 0, roles: new Map(), alive: new Set(), confirmations: new Set(), sleeping:new Set(), actions: { mafia: new Map(), doctor: null, detective: null }, votes: new Map(), timer: null, settings:{...DEFAULT_SETTINGS}, events:[], weather:'CLEAR' }, createdAt: Date.now() };
    const player = createPlayer(socket, payload, room);
    seedRoleHistory(room, player, payload.roleHistory);
    room.players.set(socket.data.pid, player);
    rooms.set(code, room);
    socketRoom.set(socket.data.pid, code);
    socket.join([code, socket.data.pid]);
    ack({ ok: true, selfId: socket.data.pid, room: publicRoom(room, socket.data.pid), isHost: true });
    emitRoom(room);
  });

  socket.on('joinRoom', (payload = {}, ack = () => {}) => {
    const code = String(payload.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const room = rooms.get(code);
    if (!room) return ack({ ok: false, error: 'Room code not found. Check the 6-character code.' });
    if (socketRoom.get(socket.data.pid) === code) return ack({ ok: true, selfId: socket.data.pid, room: publicRoom(room, socket.data.pid), isHost: room.hostId === socket.data.pid });
    // Same name as someone who lost the connection mid-match: probably them, on a new link. The host confirms.
    const wanted = safeName(payload.name).toLowerCase(), away = room.game.phase !== 'LOBBY' && [...room.players.values()].find((p) => !p.isBot && !p.connected && p.name.toLowerCase() === wanted);
    if (away && typeof payload.resumeToken === 'string' && payload.resumeToken.length >= 20) {
      // The old key keeps working: if the real owner comes back by themselves, they take the seat back at once.
      const grant = () => { away.spareTokens = [...(away.spareTokens || []), away.resumeToken].slice(-4); away.resumeToken = payload.resumeToken; socket.emit('seatGranted'); io.to(room.code).except(away.id).emit('notice', { message: `${away.name} is back through a new link.` }); };
      const judges = [...room.players.values()].filter((p) => !p.isBot && p.connected && p !== away && !p.spectator);
      if (!judges.length) { ack({ ok: false, pending: true, error: 'Taking your seat back…' }); return grant(); }
      const claims = room.claims ||= new Map(), now = Date.now(); for (const [k, c] of claims) if (now - c.at > 60000) claims.delete(k);
      const same = [...claims].find(([, c]) => c.away === away.id);
      if (same && same[0] !== socket.id && io.sockets.sockets.get(same[0]) || now - (away.askedAt || 0) < 5000) return ack({ ok: false, error: 'The players were just asked about this seat. Try again in a moment.' });
      if (same) claims.delete(same[0]); away.askedAt = now; holdSeat(room, away); // the seat must not expire while the others decide
      // Two different players must agree, so nobody can let their own second window into another seat.
      claims.set(socket.id, { away: away.id, at: now, need: Math.min(2, judges.length), judges: new Set(judges.map((p) => p.id)), yes: new Set(), grant, deny: () => socket.emit('seatDenied') });
      for (const j of judges) io.to(j.id).emit('seatRequest', { id: socket.id, name: away.name, need: Math.min(2, judges.length) });
      return ack({ ok: false, pending: true, error: 'Waiting for the other players to confirm it is you…' });
    }
    if (openElsewhere(socket, payload)) return ack({ ok: false, error: ELSEWHERE });
    if (room.players.size >= room.maxPlayers) return ack({ ok: false, error: 'This room is full.' });
    leaveCurrent(socket);
    const player = createPlayer(socket, payload, room);
    seedRoleHistory(room, player, payload.roleHistory);
    room.players.set(socket.data.pid, player);
    const boss = room.players.get(room.hostId); if (!boss?.connected && Date.now() - (boss?.awaySince || 0) > HOST_GRACE_MS) room.hostId = player.id; // the host is long gone
    socketRoom.set(socket.data.pid, code);
    socket.join([code, socket.data.pid]);
    ack({ ok: true, selfId: socket.data.pid, spectator: player.spectator, room: publicRoom(room, socket.data.pid), isHost: room.hostId === socket.data.pid });
    socket.emit('chatHistory', room.chat || []); socket.emit('dreamBoard', boardOf(room));
    if (player.spectator) { socket.emit('history', knownHistory(room.game)); if (room.game.results) socket.emit('matchResults', room.game.results); }
    emitRoom(room);
    socket.to(code).emit('playerJoined', { id: socket.data.pid, name: player.name });
  });

  socket.on('playerMove', (payload = {}) => {
    const code = socketRoom.get(socket.data.pid);
    const room = rooms.get(code);
    const player = room?.players.get(socket.data.pid);
    if (!player || !player.connected || player.sitting || !validPosition(payload.position) || room.game?.pendingVictim===socket.data.pid || !isUp(room.game,socket.data.pid)) return;
    const ph=room.game?.phase;
    if (player.sleeping || (ph==='NIGHT_ACTIONS' && !player.awake) || ph==='NIGHT_RESOLUTION') { socket.emit('positionCorrection',{position:player.position,sleeping:Boolean(player.sleeping)}); return; }
    const now = Date.now();
    // Speed limit as a time budget: a lag spike followed by a burst of updates is fine, moving faster than possible is not.
    const distance = Math.hypot(payload.position.x - player.position.x, payload.position.z - player.position.z), maxSpeed = payload.crouched ? 1.9 : payload.sprinting ? 7 : 4.2;
    player.moveTime = Math.min(1.5, (player.moveTime ?? 1) + Math.max(0, now - player.lastPositionAt) / 1000);
    if (!env.QA_NO_SPEEDCHECK && (distance > 4 || distance / maxSpeed > player.moveTime + .6)) { player.lastPositionAt = now; socket.emit('positionCorrection',{position:player.position}); return; }
    player.moveTime = Math.max(-.6, player.moveTime - distance / maxSpeed);
    const hc = houseCountOf(room);
    // Walls, closed doors, furniture and the table are checked with the same geometry the browser uses.
    const raised = Boolean(player.raised || player.jumping || payload.jumping); // it lasts for as long as they stay on top
    const walk = env.QA_NO_SPEEDCHECK ? { ok: true } : canWalk(hc, (h) => room.doors[h] || now - (room.doorAt?.[h] || 0) < 700, player.position, payload.position, raised);
    if (!walk.ok) { player.lastPositionAt = now; socket.emit('positionCorrection', { position: player.position, force: true }); return; }
    player.creep = (player.creep || 0) + distance; payload.moving = Boolean(payload.moving) || player.creep > .04; if (payload.moving) player.creep = 0; if (payload.crouched) payload.sprinting = false;
    player.position = { x: payload.position.x, y: 0, z: payload.position.z }; player.raised = raised && standHeight(hc, player.position.x, player.position.z) > 0;
    player.yaw = Number.isFinite(payload.yaw) ? payload.yaw : 0; player.facing = Number.isFinite(payload.facing) ? Math.max(-12.6, Math.min(12.6, payload.facing)) : null; player.crouched = Boolean(payload.crouched); player.moving=Boolean(payload.moving); player.sprinting=Boolean(payload.sprinting);
    player.lastMoveAt = now;
    player.lastPositionAt = now;
    moveSideEffects(room, player, payload, now);
    // Someone awake at night only knows who is near them, so refresh that view as they walk.
    if (ph === 'NIGHT_ACTIONS' && (!player.viewAt || Math.hypot(player.viewAt.x - player.position.x, player.viewAt.z - player.position.z) > 2.5)) {
      player.viewAt = { ...player.position }; const view = publicRoom(room, player.id); socket.emit('nightView', { players: view.players, doors: view.doors });
    }
  });

  socket.on('doorState', (payload = {}) => {
    const code = socketRoom.get(socket.data.pid);
    const room = rooms.get(code);
    const player = room?.players.get(socket.data.pid);
    if (!room || !player || player.sleeping || !isUp(room.game,socket.data.pid) || !Number.isInteger(payload.house) || payload.house < 1 || payload.house > houseCountOf(room) || typeof payload.open !== 'boolean') return;
    const door = houseLocal(houseCountOf(room), payload.house, 0, HOUSE_DEPTH / 2);
    if (Math.hypot(player.position.x - door.x, player.position.z - door.z) > 4.2) { if (canSeeDoor(room, player, payload.house)) socket.emit('doorState',{house:payload.house,open:Boolean(room.doors[payload.house])}); return; }
    setDoor(room, payload.house, payload.open, player, payload.quiet===true);
  });

  socket.on('worldInteraction',(payload={})=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code),pl=room?.players.get(socket.data.pid);if(!room||!pl||pl.sleeping||!isUp(room.game,socket.data.pid)||!Number.isInteger(payload.house)||payload.house<1||payload.house>houseCountOf(room)||typeof payload.open!=='boolean')return;const hc=houseCountOf(room);
    let pos;if(houseAt(hc,pl.position.x,pl.position.z)!==payload.house)return;if(payload.kind==='WINDOW'&&[-2,2].includes(payload.side)){pos=houseLocal(hc,payload.house,payload.side,-2.5);}else if(payload.kind==='LAMP'){pos=houseLocal(hc,payload.house,0,0);}else return;
    if(Math.hypot(pl.position.x-pos.x,pl.position.z-pos.z)>5.2)return;
    const key=payload.kind==='WINDOW'?`${payload.house}:${payload.side}`:String(payload.house);if(payload.kind==='WINDOW')room.windows[key]=payload.open;else room.lamps[key]=payload.open;
    if(room.game?.phase!=='NIGHT_ACTIONS')socket.to(code).emit('worldObjectState',{kind:payload.kind,house:payload.house,side:payload.side,open:payload.open});
    else{for(const o of room.players.values())if(o!==pl&&o.awake&&!o.isBot&&houseAt(hc,o.position.x,o.position.z)===payload.house)io.to(o.id).emit('worldObjectState',{kind:payload.kind,house:payload.house,side:payload.side,open:payload.open});}
    if(room.game?.phase==='NIGHT_ACTIONS'){if(pl.touched?.round!==room.game.round)pl.touched={round:room.game.round,windows:{},lamps:{}};pl.touched[payload.kind==='WINDOW'?'windows':'lamps'][key]=payload.open;}
    if(room.game?.phase==='NIGHT_ACTIONS')addTrace(room,{kind:payload.kind,x:pos.x,z:pos.z,house:payload.house,clue:payload.kind==='WINDOW'?'The window latch was moved during the night.':'The lamp switch was touched during the night.'});
    const ev=pushEvent(room,{type:payload.kind,actorId:socket.data.pid,x:pl.position.x,z:pl.position.z,house:payload.house,open:payload.open});if(room.game?.phase==='NIGHT_ACTIONS'&&room.game.settings.evidence)sendEvidence(room,ev,13,payload.kind==='WINDOW'?(payload.open?'A window was opened somewhere nearby.':'A window was shut nearby.'):(payload.open?'A lamp flickered on inside a house.':'A light was switched off inside a house.'));
  });

  socket.on('playerSeat', (payload = {}, ack = () => {}) => {
    const code = socketRoom.get(socket.data.pid);
    const room = rooms.get(code);
    const player = room?.players.get(socket.data.pid);
    const reply = (ok, message) => { try { ack({ ok, message }); } catch {} };
    if (!player || !player.connected || !isUp(room.game,socket.data.pid) || ['RETURN_HOME','NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(room.game?.phase) || typeof payload.sitting !== 'boolean') return reply(false, 'You cannot sit right now.');
    if (!payload.sitting) {
      if (!player.sitting) return reply(false);
      if (room.game?.phase==='ROLE_CONFIRMATION') return reply(false, 'Stay seated until everyone has seen their card.');
      releaseSeat(room, socket.data.pid);
      emitRoom(room);
      return reply(true);
    }
    const seat = seatOf(room, payload.seatIndex);
    if (!seat || player.sitting || player.sleeping || room.game?.phase==='ROLE_CONFIRMATION') return reply(false, 'You cannot sit there.');
    for (const other of room.players.values()) { if (other.id !== socket.data.pid && other.sitting && other.seatIndex === payload.seatIndex) return reply(false, 'That seat is taken.'); }
    if (Math.hypot(player.position.x - seat.x, player.position.z - seat.z) > 2.8 || !facingTarget(player, seat, -.2)) return reply(false, 'Move closer to the chair and face it.');
    player.position = { x: seat.x, y: 0, z: seat.z };
    player.yaw = seat.yaw;
    player.sitting = true;
    player.seatIndex = payload.seatIndex;
    io.to(code).emit('playerSeated', { id: socket.data.pid, sitting: true, seatIndex: payload.seatIndex, position: player.position, yaw: player.yaw });
    emitRoom(room);
    reply(true);
    checkGathered(room);
  });

  socket.on('startMatch', () => {
    const code=socketRoom.get(socket.data.pid), room=rooms.get(code), g=room?.game;
    if(!room||!g||room.hostId!==socket.data.pid||g.phase!=='LOBBY')return;
    const ids=[...room.players.values()].filter(p=>p.connected).map(p=>p.id); if(ids.length<MIN_PLAYERS){socket.emit('actionRejected',{message:`At least ${MIN_PLAYERS} connected players are required.`});return;}
    const away=[...room.players.values()].filter(p=>!p.connected).map(p=>p.name);
    if(away.length&&Date.now()-(room.startAsk||0)>12000){room.startAsk=Date.now();socket.emit('notice',{message:`${away.join(', ')} lost connection. Press Start again to play without them.`});return;}
    const roleList=TEST&&env.TEST_ROLES?env.TEST_ROLES.split(','):buildRoles(ids.length,g.settings.rolePreset,Math.random,g.settings.mafiaCount,g.settings.jester); // fresh random deal every match
    room.roleHistory||=new Map();
    const historyForDeal=new Map(ids.map((id)=>[id,room.roleHistory.get(historyKey(room.players.get(id)))||[]]));
    g.roles=TEST&&env.TEST_ROLES?new Map(ids.map((id,i)=>[id,roleList[i]])):assignRoles(ids,roleList,historyForDeal,Math.random);
    if(!(TEST&&env.TEST_ROLES)){for(const id of ids){const key=historyKey(room.players.get(id));room.roleHistory.set(key,pushRoleHistory(room.roleHistory.get(key),g.roles.get(id)));}}
    g.alive=new Set(ids);g.confirmations.clear();g.sleeping=new Set();g.events=[];g.phase='ROLE_CONFIRMATION';g.round=0;g.winner=null;g.turnRole=null;g.actions={mafia:new Map(),doctor:null,detective:null,bodyguard:null};g.votes.clear();
    g.houseCount=ids.length;
    g.startedAt=Date.now();g.matchId=`${room.code}:${g.startedAt}`;g.dreamt=new Map();g.history=[];g.plays=[];g.tape=[];g.log=[];g.left=[];g.traces=[];g.results=null;g.pendingWinner=null;g.lastWords=null;g.lastProtected=null;g.bets=new Map();room.ghostChat=[];for(const p of room.players.values())p.ghost=null;g.lastLetters=null;g.risen=null;g.stats={kills:[],doctorSaves:0,guardSaves:0,investigations:[],votes:0,skips:0};
    g.roster=ids.map(id=>{const p=room.players.get(id);p.spectator=false;if(p.isBot)p.brain=newBrain();return {id,name:p.name,role:g.roles.get(id),isBot:Boolean(p.isBot),character:p.character||null};});
    logEvent(room,'MATCH_START','PUBLIC',{players:ids.length});for(const r of g.roster)logEvent(room,'ROLE','PLAYER',{role:r.role},{to:r.id});
    // Players who are not connected at start are not part of this match.
    for(const p of room.players.values()){if(!g.alive.has(p.id)){p.house=null;p.spectator=true;if(p.sitting)releaseSeat(room,p.id);}}
    const houseOrder=shuffle(ids.map((_,i)=>i+1)); const seatOrder=shuffle([...ids]);
    ids.forEach((id,i)=>{const pl=room.players.get(id);pl.house=houseOrder[i];pl.evidence=[];pl.letter='';pl.tomatoRound=null;pl.dream=null;pl.runs=new Map();pl.sleeping=false;pl.awake=false;if(pl.sitting)releaseSeat(room,id);});
    seatOrder.forEach((id,i)=>{const pl=room.players.get(id);pl.homeSeat=i;seatPlayer(room,id,pl.homeSeat);});
    for(const id of ids){sendRole(room,id);io.to(id).emit('myLetter',{text:''});}
    g.deadline=Date.now()+30000;emitGame(room);
    g.timer=setTimeout(()=>beginNight(room),30000);
  });
  socket.on('confirmRole',()=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code),g=room?.game;
    if(!g||g.phase!=='ROLE_CONFIRMATION'||!g.roles.has(socket.data.pid)||!g.alive.has(socket.data.pid))return;
    g.confirmations.add(socket.data.pid);
    const all=[...g.alive].every(id=>g.confirmations.has(id));
    if(all){stopGameTimer(g);beginNight(room);}else emitGame(room);
  });
  socket.on('sleepAtHome',()=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code),pl=room?.players.get(socket.data.pid); if(room&&pl)goToBed(room,pl);
  });
  socket.on('dreamStart',(payload={})=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid),{kind}=payload; if(!dreaming(room,pl)||!DREAM_KINDS.includes(kind)||!pl.runs)return; stopDreaming(pl);
    let run=payload.resume===true&&pl.runs.get(kind); if(!run)pl.runs.set(kind,run={score:0,count:0,ms:0});
    run.at=Date.now();
  });
  // The browser runs the dream and reports the score every few seconds. The server checks that it adds up with the time spent dreaming.
  // One night at a time, because a whole match can be too much for one message between browsers.
  socket.on('nightReplay',(payload={},ack=()=>{})=>{const g=rooms.get(socketRoom.get(socket.data.pid))?.game;if(typeof ack==='function')ack(g?.phase==='RESULTS'&&g.results?.replay&&g.tape.find(n=>n.round===payload?.round)||null);});
  socket.on('dreamScore',(payload={},ack=()=>{})=>{const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid);ack(reportDream(room,pl,payload));if(payload.pause&&pl)stopDreaming(pl);});
  socket.on('readyToVote',(ready)=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),g=room?.game,id=socket.data.pid; if(g?.phase!=='DISCUSSION'||!g.alive.has(id)||typeof ready!=='boolean'||g.readyToVote.has(id)===ready)return;
    if(ready)g.readyToVote.add(id);else g.readyToVote.delete(id); emitGame(room); checkReadyToVote(room);
  });
  socket.on('playerGesture',(payload={})=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code),pl=room?.players.get(socket.data.pid); const allowed=[...SIGNS,...DANCES,...MOVES];
    if(!room||!pl||['NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(room.game?.phase)||!allowed.includes(payload.gesture)||!isUp(room.game,socket.data.pid)||pl.sleeping||Date.now()-(pl.lastGestureAt||0)<900)return; pl.lastGestureAt=Date.now(); pl.gesture=payload.gesture; io.to(code).emit('playerGesture',{id:socket.data.pid,gesture:pl.gesture,name:pl.name});
    clearTimeout(pl.gestureTimer);pl.gestureTimer=setTimeout(()=>{const current=room.players.get(socket.data.pid);if(current?.gesture===payload.gesture){current.gesture=null;io.to(code).emit('playerGesture',{id:socket.data.pid,gesture:null});}},SIGNS.includes(payload.gesture)?SIGN_MS:DANCE_MS);
  });
  socket.on('updateSettings',(payload={})=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code),g=room?.game; if(!room||!g||room.hostId!==socket.data.pid||g.phase!=='LOBBY')return;
    const s=g.settings; if([0,1,2,3,4,5].includes(payload.mafiaCount))s.mafiaCount=payload.mafiaCount; if(typeof payload.jester==='boolean')s.jester=payload.jester; if(typeof payload.callRoles==='boolean')s.callRoles=payload.callRoles; if(typeof payload.lastWords==='boolean')s.lastWords=payload.lastWords; if(typeof payload.letters==='boolean')s.letters=payload.letters; if(typeof payload.tomatoes==='boolean')s.tomatoes=payload.tomatoes; if(typeof payload.secretVotes==='boolean')s.secretVotes=payload.secretVotes; if(typeof payload.doctorRepeat==='boolean')s.doctorRepeat=payload.doctorRepeat; if(typeof payload.roleReveal==='boolean')s.roleReveal=payload.roleReveal; if(typeof payload.infiltration==='boolean')s.infiltration=payload.infiltration; if(typeof payload.evidence==='boolean')s.evidence=payload.evidence; if(typeof payload.footprints==='boolean')s.footprints=payload.footprints; if(typeof payload.weather==='boolean')s.weather=payload.weather; if(typeof payload.voice==='boolean'){s.voice=payload.voice;if(!s.voice)for(const p of room.players.values())p.voice=null;} if(['classic','expanded'].includes(payload.rolePreset))s.rolePreset=payload.rolePreset;
    for(const k of ['gatherSeconds','nightSeconds','returnSeconds','discussionSeconds','votingSeconds'])if(Number.isInteger(payload[k]))s[k]=Math.max(TEST?1:k==='nightSeconds'?30:15,Math.min(120,payload[k]));
    emitGame(room); socket.emit('settingsUpdated',s);
  });
  socket.on('inspectNearbyEvidence',()=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid),g=room?.game,no=m=>socket.emit('notice',{message:m});
    if(!pl||g.phase==='LOBBY'||!g.alive.has(pl.id)||pl.sleeping||Date.now()-(pl.inspectAt||0)<600)return; pl.inspectAt=Date.now();
    if(!g.settings.evidence)return no('The host turned evidence off.'); const hc=houseCountOf(room);
    if(!['MORNING','DISCUSSION','VOTING','ROUND_COMPLETE'].includes(g.phase))return no('Look for traces in the morning.');
    const {x,z}=pl.position,here=houseAt(hc,x,z),found=[];
    for(const h of g.dawnDoors||[]){const d=houseLocal(hc,h,0,HOUSE_DEPTH/2),r=Math.hypot(d.x-x,d.z-z);if(r<3&&room.doors[h])found.push({r,key:`door${h}`,kind:'DOOR',place:`Door of house ${pad(h)}`,clue:'This door was already open at dawn. Someone did not close it.'});}
    for(const t of g.traces||[]){const r=Math.hypot(t.x-x,t.z-z);if(r<3&&houseAt(hc,t.x,t.z)===here)found.push({r,key:t.id,kind:t.kind,place:`Inside house ${pad(t.house)}`,clue:t.clue});}
    const fresh=found.filter(f=>!pl.evidence.some(e=>e.key===f.key&&e.round===g.round)).sort((a,b)=>a.r-b.r).slice(0,4);
    if(!found.length)for(let h=1;h<=hc;h++){const d=houseLocal(hc,h,0,HOUSE_DEPTH/2);if(room.doors[h]&&!g.dawnDoors?.has(h)&&Math.hypot(d.x-x,d.z-z)<3)return no('This door was opened after sunrise.');}
    if(!fresh.length)return no(found.length?'You already noted everything here.':'Nothing unusual here.');
    for(const {r:_r,...entry} of fresh)addJournal(room,pl,{...entry,source:'inspected',inspected:true,confidence:'CLOSE'});
    no(fresh.length>1?`${fresh.length} clues added to your journal (N).`:'Added to your journal (N).');
  });
  // Groundwork for replays: returns only what this player was allowed to know at the time.
  socket.on('matchLog',(ack)=>{const room=rooms.get(socketRoom.get(socket.data.pid)),g=room?.game;if(typeof ack==='function')ack(g?.log?g.log.filter(e=>visibleTo(e,socket.data.pid,g.roles.get(socket.data.pid))).map(({t,round,phase,type,data})=>({t,round,phase,type,data})):[]);});
  socket.on('shareEvidence',(payload={})=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid),g=room?.game;
    if(!pl||!g.alive.has(pl.id)||!['MORNING','DISCUSSION','VOTING'].includes(g.phase))return;
    const e=pl.evidence.find(x=>x.id===payload.id); if(!e||e.shared||['result','shared'].includes(e.source))return; e.shared=true; updateJournal(pl,e);
    for(const p of room.players.values()){if(p===pl)continue;if(p.isBot){if(e.available!==false&&e.key?.startsWith('door'))sawOpenDoor(p.brain,Number(e.key.slice(4)),g.round);continue;}addJournal(room,p,{kind:e.kind,place:e.place,clue:e.clue,confidence:e.confidence,round:e.round,available:e.available!==false,source:'shared',sharedBy:pl.name,shared:true});}
    logEvent(room,'EVIDENCE_SHARED','PUBLIC',{by:pl.name,clue:e.clue,place:e.place}); io.to(room.code).emit('notice',{message:`${pl.name} shared a clue with everyone.`});
  });
  const here=()=>{const room=rooms.get(socketRoom.get(socket.data.pid));return {room,pl:room?.players.get(socket.data.pid)};};
  socket.on('kickBall',(payload)=>{const {room,pl}=here();if(pl)fun.kickBall(room,pl,payload);});
  socket.on('throwTomato',(payload={},ack)=>{const {room,pl}=here(),done=pl&&fun.throwTomato(room,pl,payload);if(typeof ack==='function')ack(done||{no:true,most:TOMATOES});});
  // Letters are written by day. At night a letter could name the Mafia the moment they walk in.
  socket.on('writeLetter',(payload={},ack)=>{const {room,pl}=here(),g=room?.game;const ok=Boolean(pl&&g.settings.letters&&g.alive.has(pl.id)&&!pl.sleeping&&['ROLE_CONFIRMATION','RETURN_HOME','MORNING','DISCUSSION','VOTING'].includes(g.phase));if(ok)pl.letter=safeChat(payload?.text);if(typeof ack==='function')ack({ok,text:pl?.letter||''});});
  socket.on('getRecords',(ack)=>{if(typeof ack==='function')ack(book.list().slice(0,60));}); // also for the title screen: who has played here before
  socket.on('syncRecords',(payload={})=>{const changed=book.mergeBooks(payload?.books),exported=book.exportBooks(),code=socketRoom.get(socket.data.pid);if(changed&&code)io.to(code).emit('recordBooks',exported);else if(Object.keys(exported).length)socket.emit('recordBooks',exported);});
  socket.on('changeSide',()=>{const {room,pl}=here();if(pl)fun.changeSide(room,pl);});
  socket.on('leaveSide',()=>{const {room,pl}=here();if(pl)fun.leaveSide(room,pl);});
  socket.on('nextSong',()=>{const {room,pl}=here();if(pl&&nearGramophone(room,pl))fun.nextSong(room,pl);});
  socket.on('react',(payload)=>{const {room,pl}=here(),g=room?.game,now=Date.now(); if(!pl||!Number.isInteger(payload?.i)||!REACTIONS[payload.i]||pl.sleeping||now-(pl.reactAt||0)<500||['RETURN_HOME','NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(g.phase)||g.phase!=='LOBBY'&&g.phase!=='RESULTS'&&!g.alive.has(pl.id))return; pl.reactAt=now; io.to(room.code).emit('reaction',{id:pl.id,i:payload.i});});
  socket.on('photo',()=>{const {room,pl}=here(),now=Date.now(); if(!pl||!['LOBBY','RESULTS'].includes(room.game.phase)||now-(room.photoAt||0)<9000)return; room.photoAt=now; io.to(room.code).emit('photo',{by:pl.name});});
  socket.on('askBall',()=>{const {room,pl}=here();if(pl)fun.greet(room,pl.id);});
  socket.on('chatMessage',(payload={})=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code),pl=room?.players.get(socket.data.pid),g=room?.game;
    if(!room||!pl||!g)return;
    const inLastWords=g.phase==='ROUND_COMPLETE'&&g.lastWords?.id===pl.id&&Date.now()<g.lastWords.until;
    const ghost=!inLastWords&&isGhost(room,pl.id); if(pl.sleeping&&!ghost)return; // tonight's victim still lies in bed for the living
    if(!ghost&&['RETURN_HOME','NIGHT_ACTIONS','NIGHT_RESOLUTION'].includes(g.phase))return;
    if(!ghost&&!inLastWords&&g.phase!=='LOBBY'&&g.phase!=='RESULTS'&&!g.alive.has(pl.id))return;
    const now=Date.now(); if(now-(pl.lastChatAt||0)<700)return;
    const text=safeChat(payload.text); if(!text)return;
    pl.lastChatAt=now;
    const msg={id:`c${now.toString(36)}${Math.random().toString(36).slice(2,5)}`,from:pl.name,fromId:pl.id,text,at:now};
    if(ghost){msg.ghost=true;room.ghostChat.push(msg);if(room.ghostChat.length>50)room.ghostChat.shift();toGhosts(room,'chatMessage',msg);return;}
    (room.chat=room.chat||[]).push(msg); if(room.chat.length>50)room.chat.shift();
    io.to(code).emit('chatMessage',msg);
  });
  socket.on('ghostMove',(payload={})=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid),{x,y,z,yaw}=payload; if(!pl||![x,y,z,yaw].every(Number.isFinite)||Math.abs(x)>WORLD_LIMIT||Math.abs(z)>WORLD_LIMIT||y<0||y>GHOST_TOP||!isGhost(room,pl.id))return;
    pl.ghost={x,y,z,yaw}; toGhosts(room,'ghostMoved',{id:pl.id,...pl.ghost},pl.id);
  });
  // One bet a round. It may change until that round's vote is over, and nobody else sees it before the results.
  socket.on('ghostBet',(payload={})=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid),g=room?.game; if(!pl||!g.settings.roleReveal||!BET_PHASES.includes(g.phase)||!lives(g,payload.targetId)||!isGhost(room,pl.id))return;
    if(!g.bets.has(pl.id))g.bets.set(pl.id,new Map()); g.bets.get(pl.id).set(g.round,payload.targetId); socket.emit('ghostBet',{round:g.round,bet:payload.targetId});
  });
  socket.on('setCrown',(on)=>{const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid);if(!pl||typeof on!=='boolean'||pl.showCrown===on)return;pl.showCrown=on;emitRoom(room);});
  // Voice chat runs directly between the players (src/voice.js). The server says who takes part and passes on what two of them need to connect.
  socket.on('voiceState',(payload={})=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid); if(!pl||!room.game.settings.voice||typeof payload.key!=='string'||!/^[\w-]{8,64}$/.test(payload.key)||!['none','muted','on'].includes(payload.mic))return;
    if(pl.voice?.key===payload.key&&pl.voice.mic===payload.mic)return; pl.voice={key:payload.key,mic:payload.mic}; emitRoom(room);
  });
  socket.on('voiceSignal',(payload={})=>{
    const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid),to=room?.players.get(payload.to); if(!pl?.voice||!to?.voice||to===pl||typeof payload.data!=='string'||payload.data.length>20000)return;
    io.to(to.id).emit('voiceSignal',{from:pl.id,data:payload.data});
  });
  socket.on('setCharacter',(look)=>{const name=validLook(look);const room=rooms.get(socketRoom.get(socket.data.pid)),pl=room?.players.get(socket.data.pid);if(!pl||room.game.phase!=='LOBBY'||!name||pl.character===name)return;pl.character=name;book.addLook(pl.name,name);emitRoom(room);});

  socket.on('submitNightAction',(payload={})=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code); if(!room?.game)return; const me=room.players.get(socket.data.pid); if(me)submitNight(room,me,payload.targetId);
  });
  socket.on('submitVote',(payload={})=>{
    const code=socketRoom.get(socket.data.pid),room=rooms.get(code),g=room?.game;
    if(!g||g.phase!=='VOTING'||!g.alive.has(socket.data.pid))return;
    const targetId=payload.targetId===null?null:payload.targetId;
    if(targetId!==null&&(!g.alive.has(targetId)||targetId===socket.data.pid))return;
    if(g.votes.has(socket.data.pid))return;
    if(targetId!==null&&typeof targetId!=='string')return;
    g.votes.set(socket.data.pid,targetId);io.to(socket.data.pid).emit('actionSubmitted',{phase:'VOTING'});
    if([...g.alive].every(id=>g.votes.has(id)))resolveVotes(room);
  });
  socket.on('nextRound',()=>{const code=socketRoom.get(socket.data.pid),room=rooms.get(code),g=room?.game;if(!room||!g||room.hostId!==socket.data.pid)return;if(g.phase==='ROUND_COMPLETE')afterVote(room);else if(g.phase==='RESULTS')returnToLobby(room);});

  socket.on('endMatch',()=>{const room=rooms.get(socketRoom.get(socket.data.pid));const g=room?.game;if(!room||room.hostId!==socket.data.pid||!g||g.phase==='LOBBY')return;returnToLobby(room);});
  socket.on('answerSeat', (payload = {}) => {
    const pid = socket.data.pid, room = rooms.get(socketRoom.get(pid)), claim = room?.claims?.get(payload.id); if (!claim?.judges.has(pid)) return;
    const p = room.players.get(claim.away), close = () => { room.claims.delete(payload.id); for (const j of claim.judges) io.to(j).emit('seatClosed', { id: payload.id }); };
    if (p?.connected || !p || payload.ok !== true) { close(); return claim.deny(); }
    claim.yes.add(pid); if (claim.yes.size >= claim.need) { close(); claim.grant(); }
  });
  socket.on('hostSkip',()=>{const room=rooms.get(socketRoom.get(socket.data.pid));const g=room?.game;if(!room||room.hostId!==socket.data.pid||!g)return;
    // The host can cut a timer short; outcomes are still decided by the normal rules.
    if(g.phase==='ROLE_CONFIRMATION'){stopGameTimer(g);beginNight(room);}else if(g.phase==='RETURN_HOME')beginNightActions(room,true);else if(g.phase==='MORNING')beginDiscussion(room);else if(g.phase==='DISCUSSION')beginVoting(room);else if(g.phase==='ROUND_COMPLETE')afterVote(room);else if(g.phase==='VOTING'){const here=[...g.alive].filter(id=>{const p=room.players.get(id);return p&&!p.isBot&&p.connected;});
      if(here.filter(id=>g.votes.has(id)).length*2<here.length||(g.alive.has(room.hostId)&&here.length>1&&here.every(id=>id===room.hostId||!g.votes.has(id))))return socket.emit('notice',{message:'Wait until more players have voted.'});resolveVotes(room);}});
  if(TEST)socket.on('testSync',ack=>ack()); // the tests ask whether everything sent before has been handled
  // The tests do not sit out a turn or a vote once everyone in it has done what the test wants. The same thing happens as when the time runs out.
  if(TEST)socket.on('testTimeUp',role=>{const room=rooms.get(socketRoom.get(socket.data.pid)),g=room?.game;if(g?.phase==='VOTING')resolveVotes(room);else if(g?.phase==='NIGHT_ACTIONS'&&role&&g.turnRole===role)nextNightTurn(room);});
  socket.on('addBot',()=>{const room=rooms.get(socketRoom.get(socket.data.pid));if(!room||room.hostId!==socket.data.pid||room.game?.phase!=='LOBBY')return;const bot=addBot(room);if(!bot){socket.emit('actionRejected',{message:'The room is full.'});return;}emitRoom(room);io.to(room.code).emit('playerJoined',{id:bot.id,name:bot.name});});
  socket.on('removeBot',()=>{const room=rooms.get(socketRoom.get(socket.data.pid));if(!room||room.hostId!==socket.data.pid||room.game?.phase!=='LOBBY')return;const bot=[...room.players.values()].reverse().find(p=>p.isBot);if(bot)removePlayer(room,bot);});
  socket.on('setReady', (ready) => {
    const code = socketRoom.get(socket.data.pid);
    const room = rooms.get(code);
    const player = room?.players.get(socket.data.pid);
    if (!player || room.game.phase !== 'LOBBY') return;
    player.ready = Boolean(ready);
    emitRoom(room);
  });

  socket.on('leaveRoom', () => leaveCurrent(socket));
  socket.on('disconnect', () => {
    if (socket.data.replaced) return;
    const pid = socket.data.pid, room = rooms.get(socketRoom.get(pid)), player = room?.players.get(pid);
    if (!room || !player || player.socketId !== socket.id) return;
    player.connected = false; player.voice = null; player.moving = false; player.awaySince = Date.now();
    // Submitted choices stay valid. A missing choice counts as skipped when its timer ends.
    holdSeat(room, player);
    if (room.hostId === pid) watchHost(room, player);
    emitRoom(room); checkReadyToVote(room);
  });
});

return { rooms, tick };
}
