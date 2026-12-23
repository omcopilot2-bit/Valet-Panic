import assert from 'node:assert/strict';
import { launchTest } from './browser-fixture.mjs';
import { writeFile } from 'node:fs/promises';
const {browser,close,url}=await launchTest();
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error' && m.text().includes('Shader'))errors.push(m.text())});
  await page.goto(url+'/?debug');
  await page.waitForFunction(()=>window.__valet?.diagnostics().some(e=>e.event==='vehicles_settled'));
  const {rows,image}=await page.evaluate(async()=>{
    const {prepareFleet,makeSecretCar,disposeCar}=await import('/cars.js');
    const {fleet}=await import('/fleet.js');
    const T=__valet.THREE;
    await prepareFleet(1,Infinity);
    const scene=new T.Scene();
    scene.background=new T.Color(0x173240);
    scene.add(new T.HemisphereLight(0xfffdfa,0xc2e7ff,2.1));
    const light=new T.DirectionalLight(0xfff3da,2.2);
    light.position.set(4,8,5);
    scene.add(light);
    const renderer=new T.WebGLRenderer({antialias:true});
    renderer.setSize(320,200);
    const sheet=document.createElement('canvas');
    sheet.width=960;sheet.height=600;
    const ctx=sheet.getContext('2d');
    ctx.fillStyle='#173240';ctx.fillRect(0,0,960,600);
    const camera=new T.OrthographicCamera(-2.96,2.96,1.656,-1.656,.1,50);
    camera.position.set(7,5,4);camera.lookAt(0,.9,0);
    const rows=fleet.map((spec,i)=>{
      const car=makeSecretCar(spec);
      const size=new T.Box3().setFromObject(car.body).getSize(new T.Vector3());
      car.tag.visible=false;
      scene.add(car.root);
      renderer.render(scene,camera);
      const x=i===6?320:i%3*320,y=Math.floor(i/3)*200;
      ctx.drawImage(renderer.domElement,x,y);
      ctx.fillStyle='#ffd77d';ctx.font='bold 15px sans-serif';
      ctx.fillText(spec.name,x+12,y+23);
      scene.remove(car.root);disposeCar(car);
      return [car.file,car.file===spec.file,+size.x.toFixed(2),+size.z.toFixed(2),spec.length];
    });
    renderer.dispose();
    return {rows,image:sheet.toDataURL()};
  });
  console.log(rows);
  if(process.env.SNAPS)await writeFile(process.env.SNAPS+'/fleet.png',Buffer.from(image.split(',')[1],'base64'));
  assert.equal(new Set(rows.map(row=>row[0])).size,7);
  for(const [file,loaded,width,length,expected] of rows){
    assert.ok(loaded && width>1 && width<2.3 && length===expected,file);
  }
  assert.deepEqual(errors,[]);
}finally{await close()}
