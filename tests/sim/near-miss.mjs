import assert from 'node:assert/strict';
import './globals.mjs';
const {G,cars,rush} = await import('../../state.js');
const {spawnFigure,removeFigure,updateFigures,walkTo} = await import('../../people.js');
const {stepRivalCar} = await import('../../rival.js');
const {newNav} = await import('../../rivalnav.js');
const {buildPlan} = await import('../../autodrive.js');
const THREE = await import('three');
G.colliders = [];
for (const fps of [20,60,120]) for (const sign of [-1,1]) {
  const dt=1/fps;
  cars.clear();
  const player=G.activeCar={x:0,z:sign*3.25,yaw:0,vx:0,vz:0,bodyOffsets:[-1.1,0,1.1]};
  cars.add(player);
  const plan=buildPlan({x:0,z:0},[{x:0,z:sign*10,rev:sign<0}]);
  plan.v=7;
  const driver={x:0,z:0,yaw:0,root:new THREE.Group(),rivalDrive:{
    kind:'park',nav:{...newNav(),ghostT:1.4,cool:1},plan,age:0,speed:7,goal:{x:0,z:sign*10}
  }};
  cars.add(driver);
  for(let i=0;i<fps*.4;i++){
    stepRivalCar(driver,dt);
    assert.ok(Math.abs(driver.z-player.z)>=3.2,'no contact even at speed during recovery');
  }
  assert.equal(driver.speed,0);
  player.x=8;
  for(let i=0;i<fps*.45;i++)stepRivalCar(driver,dt);
  assert.ok(driver.z*sign>.1,'resumes once clear');
  cars.delete(driver);
  for (const role of ['guest','rival']) {
    const f=spawnFigure(role,0,0);
    if(role==='rival')rush.rival={fig:f,x:0,z:0};
    f.popIn=.15;
    Object.assign(player,{x:0,z:-sign*3,vz:-sign*5});
    updateFigures(dt);
    assert.ok(!f.fright,'moving away');
    player.vz=0;
    updateFigures(dt);
    assert.ok(!f.fright,'stationary');
    player.vz=sign*5;
    if(role==='guest')walkTo(f,[[3,0]],3);
    for(let i=0;i<fps*.22;i++)updateFigures(dt);
    assert.ok(f.fright && f.upper.rotation.x<0 && f.armR.rotation.x<-1);
    assert.ok(Math.abs(f.root.position.x)>.6 && f.root.position.z*sign>0);
    if(role==='rival')assert.equal(rush.rival.x,f.root.position.x);
    player.vz=0;
    for(let i=0;i<fps*2;i++)updateFigures(dt);
    assert.ok(!f.fright);
    if(role==='guest')assert.equal(f.path,null);
    removeFigure(f);
  }
}
console.log('Recovery braking, reverse, near misses, pose and route resumption passed at 20/60/120 Hz');
