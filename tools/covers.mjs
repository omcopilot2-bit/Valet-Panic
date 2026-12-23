// Render the two promo compositions from the game's own 3D assets.
import {launchTest} from '../tests/browser-fixture.mjs';
import fs from 'node:fs';
const {browser,url,close}=await launchTest();
try {
 for (const variant of ['A','B']) {
  const p=await browser.newPage();
  await p.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=f=>f.name==='render'?0:raf(f)});
  await p.goto(url+'/?debug');
  await p.waitForFunction(()=>window.__valet && document.querySelector('#startRush:enabled'));
  await p.evaluate(async variant=>{
    const T=__valet.THREE;
    const {scene,renderer}=await import('/core.js');
    const {spawnFigure}=await import('/people.js');
    const {makeDailyCar,placeCar,resetLot}=await import('/cars.js');
    const {groundRing}=await import('/rings.js');
    resetLot();
    const overhead=variant==='B';
    const car=makeDailyCar({model:2,paint:8},0);
    car.tag.visible=false;
    placeCar(car,overhead?-0.55:0,overhead?4:3,overhead?2.35:-.78);
    car.root.scale.setScalar(overhead?1.25:1.34);
    const ring=groundRing(0xffb600,overhead?1.99:2.55);
    ring.position.set(overhead?3.05:0,.12,overhead?1.12:3);
    scene.add(ring);
    for (let sign of [-1,1]){
      const f=spawnFigure(sign===1?'rival':'valet',sign*(overhead?3.5:2.35),overhead?5.25:4.35,-sign*1.13);
      f.root.scale.setScalar(overhead?1.95:2.02);
      f.upper.rotation.x=.29; f.armL.rotation.x=-1.32; f.armR.rotation.x=.93;
      f.legR.rotation.x=-.6; f.legL.rotation.x=.96;
      for(const leg of [f.legL,f.legR]) leg.children.forEach(m=>m.visible=true);
      f.root.traverse(o=>{if(o.isMesh)o.castShadow=true});
    }
    scene.add(new T.HemisphereLight(0xfff4d3,0x90aeff,1.4));
    const key=new T.DirectionalLight(0xffefbe,2.6);
    key.position.set(-3,4,4); scene.add(key);
    renderer.toneMappingExposure=1.52;
    document.body.innerHTML='<main><div><b>VALET</b><em>PANIC!</em></div></main>';
    const main=document.querySelector('main');
    main.prepend(renderer.domElement);
    const style=document.createElement('style');
    style.textContent=`body main{position:fixed;inset:0;overflow:hidden}main canvas{position:absolute!important;inset:0!important;filter:saturate(1.48) contrast(1.09)}
      main:after{content:"";position:absolute;inset:0;background:linear-gradient(#041428d9,transparent 49%),radial-gradient(ellipse,transparent 52%,#02152966)}
      main div{position:absolute;z-index:2;top:8%;width:100%;text-align:center;transform:rotate(-5deg);font:700 min(14vw,18vh)/.82 Fredoka,sans-serif;letter-spacing:-.04em;color:#fff8db;-webkit-text-stroke:.075em #081d32;paint-order:stroke fill;text-shadow:0 .064em #10213d,0 .086em .06em #04172a}
      main em{color:#ffc035;font-style:normal;margin-left:.15em} @media(max-aspect-ratio:1/1){main div{font-size:20vw;top:6%}main em{display:block;margin:0;color:#ffbc28}}`;
    if(overhead)style.textContent += '@media(min-aspect-ratio:11/10){main div{width:74%;top:9%}}main:after{background:linear-gradient(#041428d9,transparent 40%,transparent 77%,#04142899)}';
    document.head.append(style);
    await document.fonts.ready;
    window.shot=(w,h)=>{
      const aspect=w/h;
      renderer.setPixelRatio(1);
      renderer.setSize(w,h);
      let camera;
      if(overhead){
        const width=aspect>1?14.2:10.9, height=width/aspect;
        camera=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,150);
        const z=aspect>1?1.99:aspect===1?1.0:-.15;
        camera.position.set(0,25,z+19);camera.lookAt(0,0,z);
      }else{
        camera=new T.PerspectiveCamera(2*Math.atan(.61/aspect)*180/Math.PI,aspect,.1,150);
        camera.position.set(0,3.6,11.45);camera.lookAt(0,aspect>1?1.27:aspect===1?1.95:2.35,3);
      }
      renderer.render(scene,camera);
    };
  },variant);
  fs.mkdirSync('release/'+variant,{recursive:true});
  for(const [name,width,height] of [['landscape',1920,1080],['square',800,800],['portrait',800,1200]]){
    await p.setViewportSize({width,height});
    await p.waitForTimeout(100);
    await p.evaluate(([w,h])=>shot(w,h),[width,height]);
    await p.screenshot({path:'release/'+variant+'/'+name+'.jpg',quality:96});
  }
  await p.close();
 }
}finally{await close()}
