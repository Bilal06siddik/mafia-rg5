// Live multiplayer smoke test: run `node server.js` first, then `node tests/mp_smoke.mjs`.
import { io } from 'socket.io-client';
const URL = process.env.URL || 'http://127.0.0.1:3001';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = []; const check = (name, ok, extra='') => { results.push(ok); console.log(`${ok?'PASS':'FAIL'}  ${name} ${extra}`); };
function client(name){
  const s = io(URL, { transports:['websocket'] }); const c = { s, name, pos:{x:0,z:9}, yaw:0, events:[], room:null };
  s.on('roomUpdated', r => c.room = r);
  for (const e of ['playerSeated','doorState','playerMoved','playerSleep']) s.on(e, d => c.events.push([e,d]));
  c.emit = (ev,p) => new Promise(res => s.timeout(3000).emit(ev,p,(err,r)=>res(err?{ok:false,err:String(err)}:r)));
  c.walkTo = async (x,z,yaw) => { // legal-speed walk: <= 0.35 m per 100 ms
    c.yaw = yaw;
    while (Math.hypot(x-c.pos.x, z-c.pos.z) > .02) {
      const dx=x-c.pos.x, dz=z-c.pos.z, d=Math.hypot(dx,dz), st=Math.min(.3,d);
      c.pos={x:c.pos.x+dx/d*st, z:c.pos.z+dz/d*st};
      s.emit('playerMove',{position:{x:c.pos.x,y:0,z:c.pos.z},yaw:c.yaw,facing:c.yaw+Math.PI,moving:true,sprinting:false,crouched:false});
      await wait(100);
    }
  };
  return c;
}
const A = client('Alice'), B = client('Bob');
await new Promise(r => A.s.on('connect', r)); await new Promise(r => B.s.on('connect', r));
const created = await A.emit('createRoom', { name:'Alice', maxPlayers:12, resumeToken:'a-'+Math.random() });
check('room created', created?.ok); const code = created.room.code;
const joined = await B.emit('joinRoom', { name:'Bob', code, resumeToken:'b-'+Math.random() });
check('second client joined', joined?.ok); B.pos = { x: joined.room.players.find(p=>p.name==='Bob').position.x, z: joined.room.players.find(p=>p.name==='Bob').position.z };
A.pos = { x: created.room.players[0].position.x, z: created.room.players[0].position.z };
await A.walkTo(0, 5.8, 0); await B.walkTo(2.2, 5.8, 0);
const a0 = await A.emit('playerSeat', { sitting:true, seatIndex:0 });
check('A sits in seat 0', a0?.ok === true);
const b0 = await B.emit('playerSeat', { sitting:true, seatIndex:0 });
check('B rejected from occupied seat 0', b0?.ok === false, b0?.message||'');
const b1 = await B.emit('playerSeat', { sitting:true, seatIndex:1 });
check('B sits in seat 1', b1?.ok === true);
await wait(300);
const seen = B.room?.players.find(p=>p.name==='Alice');
check('B sees A sitting with seatIndex 0', seen?.sitting === true && seen?.seatIndex === 0, JSON.stringify({sitting:seen?.sitting,seat:seen?.seatIndex}));
check('B received playerSeated event for A', B.events.some(([e,d])=>e==='playerSeated'&&d.sitting&&d.seatIndex===0));
const far = await B.emit('playerSeat', { sitting:true, seatIndex:7 });
check('already-seated player cannot take a second seat', far?.ok === false);
await A.emit('playerSeat', { sitting:false }); await wait(300);
const aStand = B.events.filter(([e,d])=>e==='playerSeated'&&!d.sitting).pop()?.[1];
check('A stand-up broadcast with exit position clear of the chair', !!aStand && Math.hypot(aStand.position.x-0, aStand.position.z-3.9) > .8, JSON.stringify(aStand?.position));
const b0b = await B.emit('playerSeat', { sitting:false }); await wait(200);
const a0again = await A.emit('playerSeat', { sitting:true, seatIndex:0 });
check('seat is free again after stand-up', a0again?.ok === true);
await A.emit('playerSeat', { sitting:false });
// Doors: house 1 (door at world 0,21.25) and house 2 (door at 0,-21.25): a two-player room has two houses.
A.pos = { x: aStand.position.x, z: aStand.position.z };
await A.walkTo(0, 17.8, Math.PI);
B.events.length = 0; A.s.emit('doorState', { house:1, open:true }); await wait(400);
check('house 1 door toggle accepted near the door and synced to B', B.events.some(([e,d])=>e==='doorState'&&d.house===1&&d.open===true));
B.events.length = 0; A.s.emit('doorState', { house:2, open:true }); await wait(400);
check('house 2 door rejected from far away', !B.events.some(([e,d])=>e==='doorState'&&d.house===2));
A.s.emit('doorState', { house:1, open:false }); await wait(200);
await A.walkTo(10, 0, 0); await A.walkTo(0, -17.8, 0); // facing -z: forward=(-sin yaw,-cos yaw)=(0,-1)
B.events.length = 0; A.s.emit('doorState', { house:2, open:true }); await wait(400);
check('house 2 door accepted when standing at it (was broken in v0.9)', B.events.some(([e,d])=>e==='doorState'&&d.house===2&&d.open===true));
// Look away from the door: closing it behind you is allowed
B.events.length = 0; A.yaw = Math.PI; A.s.emit('playerMove',{position:{x:A.pos.x,y:0,z:A.pos.z},yaw:A.yaw,facing:0,moving:false,sprinting:false,crouched:false}); await wait(120);
A.s.emit('doorState', { house:2, open:false }); await wait(400);
check('a door can be closed behind you (server does not require facing it)', B.events.some(([e,d])=>e==='doorState'&&d.house===2&&d.open===false));
// Movement relay carries facing + crouched
B.events.length = 0; await A.walkTo(A.pos.x-.3, A.pos.z, 0); 
const mv = B.events.find(([e])=>e==='playerMoved')?.[1];
check('remote movement includes facing and crouched fields', mv && 'facing' in mv && 'crouched' in mv);
// A jump is relayed, and the server keeps everyone on the ground plan
B.events.length = 0; A.s.emit('playerMove',{position:{x:A.pos.x,y:0,z:A.pos.z},yaw:A.yaw,facing:0,moving:false,sprinting:false,crouched:false,jumping:true}); await wait(120);
A.s.emit('playerMove',{position:{x:A.pos.x,y:0,z:A.pos.z},yaw:A.yaw,facing:0,moving:false,sprinting:false,crouched:false,jumping:false}); await wait(120);
check('others see a jump begin and end', B.events.filter(([e])=>e==='playerMoved').map(([,d])=>d.jumping).join()==='true,false');
console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
A.s.close(); B.s.close(); process.exit(results.every(Boolean)?0:1);
