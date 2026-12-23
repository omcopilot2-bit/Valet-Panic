// Small visual helpers for model parts that are not animated by the source GLBs.
export function setCarFrontSteer(car, angle) {
  if (!car.frontWheels) return;
  const lock = Math.max(-0.48, Math.min(0.48, angle));
  for (const wheel of car.frontWheels) wheel.node.rotation.y = wheel.baseY + lock;
}

// Linear sky and edge colors, shared by vehicles and uniform highlights.
// Changing scene only updates uniforms, never recompiles a program.
export const skyLight = {value:[.42,.74,1]};
export const edgeLight = {value:[1,.65,.28]};
const beacon = {value:0};
export function dressLighting(sky, edge) {
  skyLight.value=sky;
  edgeLight.value=edge;
}
export function tickBeacon(time, reduced) {
  beacon.value=reduced ? 0 : Math.sin(time*7);
}

const liveries = {
  'race.glb': `
    if(paint && abs(p.x)<.115 && abs(p.x)>.023) diffuseColor.rgb=vec3(1.,.91,.64);
    if(paint && p.z<-.96) diffuseColor.rgb=vec3(.035,.043,.072);`,
  'race-future.glb': `
    if(paint && abs(abs(p.x)-.24)<.055) diffuseColor.rgb=vec3(.10,1.,.95);
    if(paint && abs(p.x)<.15) diffuseColor.rgb=vec3(.02,.06,.15);`,
  'tractor.glb': `
    if(paint && p.z>.48 && mod(p.z+abs(p.x)*.56,.31)<.115) diffuseColor.rgb=vec3(.045,.035,.018);
    if(p.y>1.515) diffuseColor.rgb=vec3(.98,.59,.045);`,
  'truck.glb': `
    if(paint && p.y>.83 && p.z<0.) diffuseColor.rgb=vec3(.035,.066,.083);
    if(paint && p.y>.62 && p.y<.69) diffuseColor.rgb=vec3(.95,.81,.52);
    if(paint && p.z>.69 && abs(p.x)<.26) diffuseColor.rgb*=.53;`,
  'firetruck.glb': `
    if(paint && p.y>.67 && p.y<.79) diffuseColor.rgb=vec3(1.,.87,.56);
    if(p.y>1.49 && vMapUv.y>.75 && abs(vMapUv.x-.46875)<.01){
      vec3 lamp=p.x<0. ? vec3(.035,.25,1.) : vec3(1.,.026,.012);
      diffuseColor.rgb=lamp;
      totalEmissiveRadiance+=lamp*(.26+min(valetLampPower,1.)*(.78+sign(p.x)*beaconPhase*.68));
    }`,
  'taxi.glb': `
    if(paint && abs(p.x)>.46 && p.y>.55 && p.y<.77)
      diffuseColor.rgb=vec3(mod(floor(p.z*8.)+floor((p.y-.55)*9.),2.)>.5 ? .96 : .019);`,
  'sedan-sports.glb': `
    if(paint && abs(p.x-.25)<.085) diffuseColor.rgb*=.28;`,
  'hatchback-sports.glb': `
    if(paint && p.y>1.02) diffuseColor.rgb=vec3(.026,.046,.082);`,
};

// The bundled road cars paint their lenses into the bottom row of the
// colormap atlas. Mask the original vertices, leaving trim and paint alone.
// One uniform per car, no lens geometry, extra materials or light passes.
export function bindCarLamps(car) {
  const power = { value: 0 };
  car.lampPower = power;
  car.body.traverse(mesh => {
    const material = mesh.material;
    if (!mesh.isMesh || !material?.isMeshStandardMaterial || !material.map ||
        material.name !== 'colormap' || !mesh.geometry.attributes.uv || /^wheel/i.test(mesh.name)) return;
    // Paint the kit's existing panels, retaining the original atlas for lamps and wheels.
    const livery = liveries[car.file] ?? (car.file==='limousine.glb' ? `
      if(abs(vMapUv.x-.84375)<.01 && vMapUv.y<.5){
        diffuseColor.rgb=vec3(.024,.034,.063);
        if(p.y>1.298 && abs(p.x)<.35 && abs(p.z+.19)<.69){
          diffuseColor.rgb=(abs(p.x)>.325 || abs(p.z+.19)>.662) ? vec3(.95,.60,.18) : vec3(.065,.15,.22);
        }
        if(abs(p.x)>.53 && p.y>.73 && p.y<.76) diffuseColor.rgb=vec3(.98,.61,.16);
      }
      if(abs(vMapUv.x-.09375)<.01 && vMapUv.y>.75){
        diffuseColor.rgb=vec3(.074,.14,.20);
        if(abs(p.x)>.445 && abs(abs(p.z)-.44)<.036) diffuseColor.rgb=vec3(.012,.02,.035);
      }
    ` : car.file==='delivery.glb' ? `
      if(abs(vMapUv.x-.46875)<.01 && vMapUv.y<.5 && p.y>.72){
        diffuseColor.rgb=vec3(.98,.30,.49);
        if(p.y>1.48 || (p.y>.84 && p.y<.94)) diffuseColor.rgb=vec3(1.,.89,.68);
        if(p.y>1.32 && p.y<1.48 && mod(p.z+.8,.32)<.16) diffuseColor.rgb=vec3(.29,.92,.82);
      }
    ` : '');
    material.customProgramCacheKey=()=>livery || 'valet-lamp';
    material.onBeforeCompile = shader => {
      shader.uniforms.valetLampPower = power;
      shader.uniforms.skyTint=skyLight;
      shader.uniforms.edgeTint=edgeLight;
      shader.uniforms.beaconPhase=beacon;
      shader.vertexShader='varying vec3 panelPos;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panelPos=position;');
      shader.fragmentShader=`
        varying vec3 panelPos;
        uniform vec3 skyTint,edgeTint;
        uniform float beaconPhase;
      `+shader.fragmentShader.replace('#include <map_fragment>', `
        diffuseColor.rgb=vec3(1.);
        #include <map_fragment>
        vec3 p=panelPos;
        bool paint=vMapUv.y<.5;
        bool glass=vMapUv.y>.75 && abs(vMapUv.x-.09375)<.01;

        if(paint){
          diffuseColor.rgb=diffuse*mix(.70,1.14,smoothstep(.27,1.25,p.y));
        }else if(glass){
          diffuseColor.rgb=vec3(.013,.035,.067);
        }else if(vMapUv.y<.75 && abs(vMapUv.x-.71875)<.01){
          diffuseColor.rgb=vec3(.42,.49,.55);
        }
        ${livery}
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor=glass ? .23 : (paint ? .38 : .76);
      `).replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        if(glass || paint){
          vec3 eye=normalize(vViewPosition);
          float edge=1.-abs(dot(normal,eye));
          float band=dot(p,vec3(.44,.82,.22))+normal.x*.14;
          float shine=1.-smoothstep(.032,.084,abs(fract(band)-.49));
          vec3 sky=skyTint*(.06+.10*normal.y+.28*shine+.15*clamp(p.y-.8,0.,.6));
          totalEmissiveRadiance+=max(sky,vec3(0.))*(glass ? 1. : .065)
            +edgeTint*(edge*edge*.20);
        }
      `);
      shader.vertexShader = 'varying vec2 valetLens;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        valetLens = vec2(0.0);
        if (uv.y > 0.75) {
          if (position.z > 0.85 && abs(uv.x - 0.21875) < 0.01) valetLens.x = 1.0;
          if (position.z < -0.85 && abs(uv.x - 0.34375) < 0.01) valetLens.y = 1.0;
        }`);
      shader.fragmentShader = 'varying vec2 valetLens;\nuniform float valetLampPower;\n' +
        shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          // 0 parked, 1 running, 2 braking. Keep the red lenses red in reverse.
          float running = min(1.0, valetLampPower);
          float braking = max(0.0, valetLampPower - 1.0);
          diffuseColor.rgb *= 1.0 - 0.8 * (valetLens.x + valetLens.y);
          totalEmissiveRadiance += valetLens.x * vec3(1.0, 0.81, 0.46) * (0.16 + 1.4 * running);
          totalEmissiveRadiance += valetLens.y * vec3(1.0, 0.009, 0.003) * (0.08 + 0.15 * running + 2.3 * braking);
        `);
    };
  });
}

export function updateCarLamps(car, playerCar) {
  if (!car.lampPower) return;
  const running = car === playerCar || car.rivalDrive || car.arriving || car.leaving;
  if (!running) car.braking = false;
  car.lampPower.value = !running ? 0 : car.braking ? 2 : 1;
}
