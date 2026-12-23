// Venues: every shift is set in a different place. A venue restyles the lighting, sky, lot surface and backdrop.
// Most venues share the same playfield; the pilot shifts override bay positions and headings in config.js.
// Tall pieces (towers, mountains) only show on tall / portrait screens,
// because the camera looks down at the lot; the low strip behind the top row, the lot surface and the lighting carry the look everywhere.
import * as THREE from 'three';
import { nightInlay } from './night-inlay.js';
import { districtSurface } from './district-surfaces.js';
import { mergeGeometries } from './assets/utils/BufferGeometryUtils.js';
import { CONE_ALLEY_ROAD, DOOR, reduceMotion } from './config.js';
import { camera, loader, renderer, scene } from './core.js';
import { addTextTexture, mat, rig, shell, surf } from './world.js';

/* ---------- theme table ---------- */
// lights = [hotel, warm, cool] point lights as [color, intensity]; asphalt.tex is a procedural surface (see lotTexture).
const VENUES = {
  1: { name: 'Nocturne Hotel', shell: true, bg: '#11293a', fog: ['#11293a', 0.011], exposure: 1.45, hemi: [0xb8dcf0, 0x30444e, 2.0], moon: [0xb2d5db, 2.4, [-12, 22, 12]],
    lights: [[0xeab96d, 38], [0xf3cb7a, 15], [0x57a5b1, 12]], ground: 0x0f2431, asphalt: { color: 0xffffff, rough: 0.63, metal: 0.13, tex: 'nocturne' } },
  2: { name: 'Seaside Resort', shell: false, bg: '#8fd6f2', fog: ['#bfe9f7', 0.005], exposure: 1.05, hemi: [0xffffff, 0xd9c79a, 2.3], moon: [0xfff0d0, 3.0, [-10, 24, 10]],
    lights: [[0xffffff, 0], [0xffffff, 0], [0xffffff, 0]], ground: 0xe3cf9c, asphalt: { color: 0xffffff, rough: 0.8, metal: 0, tex: 'paver' } },
  3: { name: 'Neon Strip Casino', shell: false, bg: '#21172f', fog: ['#21172f', 0.005], exposure: 1.28, hemi: [0xd4c4ff, 0x393246, 2.15], moon: [0xc8b8ff, 2.2, [-12, 22, 12]],
    lights: [[0xff3da8, 26], [0x38e8ff, 15], [0xa060ff, 12]], ground: 0x211c2b, asphalt: { color: 0xffffff, rough: 0.72, metal: 0.08, tex: 'casino' } },
  4: { name: 'Building Site', shell: false, bg: '#e9a86a', fog: ['#d9a066', 0.009], exposure: 1.15, hemi: [0xffe3b8, 0x6a5030, 2.1], moon: [0xffc27a, 2.8, [14, 14, 10]],
    lights: [[0xffb060, 10], [0xffffff, 0], [0xffffff, 0]], ground: 0x696b68, asphalt: { color: 0xe7e2d7, rough: 0.98, metal: 0, tex: 'concrete' } },
  5: { name: 'Grand Opera House', shell: false, bg: '#2a4258', fog: ['#2a4258', 0.008], exposure: 1.5, hemi: [0xb4cadc, 0x3c5262, 2.3], moon: [0xc0d4e8, 2.6, [-12, 22, 12]],
    lights: [[0xffc27a, 34], [0xffd9a0, 18], [0x5aa0c0, 10]], ground: 0x23384a, asphalt: { color: 0xffffff, rough: 0.48, metal: 0.24, tex: 'wet' } },
  6: { name: 'Airport Terminal', shell: false, bg: '#a9c4d6', fog: ['#b6cddb', 0.007], exposure: 1.1, hemi: [0xeef6ff, 0x7d8790, 2.4], moon: [0xffffff, 2.4, [-10, 24, 12]],
    lights: [[0xffffff, 0], [0xffffff, 0], [0xffffff, 0]], ground: 0x6d767d, asphalt: { color: 0xffffff, rough: 0.7, metal: 0, tex: 'concrete' } },
  7: { name: 'Old Town Square', shell: false, bg: '#748398', fog: ['#9aa3a6', 0.007], exposure: 1.3, hemi: [0xffe5c4, 0x5b5146, 2.15], moon: [0xffe1b6, 2.3, [-12, 20, 12]],
    lights: [[0xffc477, 24], [0xffd392, 16], [0xffa66b, 9]], ground: 0x9b8973, asphalt: { color: 0xffffff, rough: 0.94, metal: 0, tex: 'limestone' } },
  8: { name: 'Red Carpet Gala', shell: false, bg: '#311b22', fog: ['#49343b', 0.007], exposure: 1.35, hemi: [0xffe8d0, 0x514249, 2.15], moon: [0xffe8c0, 2.3, [-12, 22, 12]],
    lights: [[0xffc978, 34], [0xff8a82, 13], [0xffdca0, 14]], ground: 0x4e3e42, asphalt: { color: 0xffffff, rough: 0.47, metal: 0.12, tex: null } },
  9: { name: 'Alpine Lodge', shell: false, bg: '#3a5666', fog: ['#4a6676', 0.009], exposure: 1.5, hemi: [0xb4d0dc, 0x40584c, 2.3], moon: [0xc0d8e4, 2.6, [-12, 22, 12]],
    lights: [[0xffa860, 28], [0xffc080, 14], [0x4a7a8a, 10]], ground: 0xd4e1eb, asphalt: { color: 0xffffff, rough: 0.43, metal: 0, tex: null } },
  10: { name: 'Skyline Rooftop', shell: true, bg: '#14224a', fog: ['#14224a', 0.007], exposure: 1.5, hemi: [0xbcd0ff, 0x34407a, 2.2], moon: [0xd0dcff, 2.6, [-12, 22, 12]],
    lights: [[0xeab96d, 40], [0xff9ad0, 16], [0x6aa8ff, 14]], ground: 0x1e2c60, asphalt: { color: 0xffffff, rough: 0.72, metal: 0, tex: null } },
};

export const venueName = (id) => (VENUES[id] || VENUES[1]).name;

/* ---------- state and helpers ---------- */
let root = null, cache = new Map(), tick = null, built = 0, textureGeneration = 0, lotTex = null, groundTex = null, lotNormalTex = null, lotRoughnessTex = null, groundNormalTex = null, groundRoughnessTex = null, gTex = null, T = 0;
const commercialCache = new Map();

const pick = (a) => a[(Math.random() * a.length) | 0];

function reset() {
  if (root) {
    scene.remove(root);
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach((m) => {
        if (m.map) m.map.dispose();
        if (m.alphaMap && m.alphaMap !== m.map) m.alphaMap.dispose();
        m.dispose();
      });
    });
    root = null;
  }
  cache = new Map();
  tick = null;
}

// Cached materials (disposed with the venue).
const M = (color, rough = 0.7, metal = 0, ex) => {
  const k = `${color}|${rough}|${metal}|${ex ? JSON.stringify(ex) : ''}`;
  let m = cache.get(k);
  if (!m) { m = mat(color, rough, metal, ex); cache.set(k, m); }
  return m;
};
const E = (color, i = 1.4) => M(color, 0.4, 0, { emissive: color, emissiveIntensity: i });

const put = (o, x, y, z) => { o.position.set(x, y, z); root.add(o); return o; };

// Venue art is static apart from explicitly marked animated props. Merge compatible
// primitives by material and vertex attributes; this also folds long rows of trim,
// bollards and architectural detail into a small number of draws.
function batchStaticMeshes(group) {
  group.updateMatrixWorld(true);
  const batches = new Map();
  group.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    for (let parent = o; parent && parent !== group; parent = parent.parent) {
      if (parent.userData.staticBatchExclude) return;
    }
    const type = o.geometry?.type;
    if (!['BoxGeometry', 'CylinderGeometry', 'SphereGeometry', 'ConeGeometry', 'PlaneGeometry', 'TorusGeometry', 'RingGeometry', 'CircleGeometry', 'IcosahedronGeometry', 'ShapeGeometry'].includes(type)) return;
    const sourceMaterial = o.material;
    const bakeColor = !!sourceMaterial.color && !sourceMaterial.vertexColors && !o.geometry.attributes.color;
    const materialKey = bakeColor
      ? [sourceMaterial.type, sourceMaterial.map?.uuid, sourceMaterial.alphaMap?.uuid,
        sourceMaterial.normalMap?.uuid, sourceMaterial.roughnessMap?.uuid, sourceMaterial.metalnessMap?.uuid,
        sourceMaterial.emissiveMap?.uuid, sourceMaterial.emissive?.getHexString(), sourceMaterial.emissiveIntensity,
        sourceMaterial.roughness, sourceMaterial.metalness, sourceMaterial.transparent, sourceMaterial.opacity,
        sourceMaterial.depthWrite, sourceMaterial.side, sourceMaterial.blending, sourceMaterial.toneMapped].join('|')
      : sourceMaterial.uuid;
    // Normalize standard attributes below so compatible primitive shapes share
    // one static batch instead of fragmenting by geometry attribute layout.
    // Non-indexed snowbank facets must be merged separately from indexed props.
    const key = `${materialKey}|${!!o.geometry.index}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}|${bakeColor ? 1 : 0}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = { material: sourceMaterial, bakeColor, castShadow: o.castShadow, receiveShadow: o.receiveShadow, sources: [], geometries: [] };
      batches.set(key, batch);
    }
    const geometry = o.geometry.clone();
    geometry.clearGroups();
    geometry.applyMatrix4(o.matrixWorld);
    if (!geometry.getAttribute('uv')) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    if (batch.bakeColor) {
      const color = sourceMaterial.color;
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < geometry.attributes.position.count; i++) {
        colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    batch.sources.push(o);
    batch.geometries.push(geometry);
  });

  for (const batch of batches.values()) {
    if (batch.geometries.length < 2) {
      batch.geometries.forEach((geometry) => geometry.dispose());
      continue;
    }
    const geometry = mergeGeometries(batch.geometries, false);
    batch.geometries.forEach((source) => source.dispose());
    if (!geometry) continue;
    for (const source of batch.sources) {
      source.parent.remove(source);
      source.geometry.dispose();
    }
    const material = batch.bakeColor ? batch.material.clone() : batch.material;
    if (batch.bakeColor) {
      material.color.set(0xffffff);
      material.vertexColors = true;
      material.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'venue-static-mesh-batch';
    mesh.userData.drawCategory = 'venue';
    mesh.castShadow = batch.castShadow;
    mesh.receiveShadow = batch.receiveShadow;
    mesh.raycast = () => {};
    group.add(mesh);
  }
}

// Static glow sprites otherwise cost one transparent draw per lamp. Old Town has
// a long string of them, so instance those sprites by opacity while preserving tint.
function batchStaticGlows(group) {
  group.updateMatrixWorld(true);
  const batches = new Map();
  group.traverse((o) => {
    if (!o.isSprite || !o.material?.map) return;
    const opacityKey = Math.round(o.material.opacity * 100);
    let batch = batches.get(opacityKey);
    if (!batch) {
      batch = { opacity: o.material.opacity, sources: [] };
      batches.set(opacityKey, batch);
    }
    batch.sources.push(o);
  });

  const plane = new THREE.PlaneGeometry(1, 1);
  for (const batch of batches.values()) {
    if (batch.sources.length < 2) continue;
    const material = new THREE.MeshBasicMaterial({
      map: batch.sources[0].material.map,
      transparent: true,
      opacity: batch.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const instances = new THREE.InstancedMesh(plane, material, batch.sources.length);
    instances.name = 'old-town-static-glow-batch';
    instances.raycast = () => {};
    const transform = new THREE.Object3D();
    batch.sources.forEach((sprite, index) => {
      transform.position.copy(sprite.position);
      transform.quaternion.copy(camera.quaternion);
      transform.scale.copy(sprite.scale);
      transform.updateMatrix();
      instances.setMatrixAt(index, transform.matrix);
      instances.setColorAt(index, sprite.material.color);
      sprite.parent.remove(sprite);
      sprite.material.dispose();
    });
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    instances.computeBoundingSphere();
    group.add(instances);
  }
}

function box(x, y, z, w, h, d, mt, shadow = true) {
  const o = put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt), x, y, z);
  o.castShadow = shadow; o.receiveShadow = true;
  return o;
}
function cyl(x, y, z, rt, rb, h, mt, seg = 14) {
  const o = put(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mt), x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  return o;
}
function cone(x, y, z, r, h, mt, seg = 10) {
  const o = put(new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mt), x, y, z);
  o.castShadow = true;
  return o;
}
function ball(x, y, z, r, mt, sx = 1, sy = 1, sz = 1) {
  const o = put(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mt), x, y, z);
  o.scale.set(sx, sy, sz);
  o.castShadow = true;
  return o;
}
function flatPlane(x, y, z, w, d, mt) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mt);
  o.rotation.x = -Math.PI / 2;
  o.receiveShadow = true;
  return put(o, x, y, z);
}
// A triangular prism roof. halfW = half the width of the base, height = ridge height, len = length of the ridge.
// The ridge runs along x, or along z when alongZ is set (a gable facing the street).
function roof(x, yb, z, halfW, height, len, mt, alongZ = false) {
  const r = halfW / 0.866;
  const g = new THREE.CylinderGeometry(r, r, len, 3);
  g.rotateZ(Math.PI / 2);
  g.rotateX(-Math.PI / 2);
  const o = new THREE.Mesh(g, mt);
  const sy = height / (1.5 * r);
  o.scale.y = sy;
  o.castShadow = true;
  if (alongZ) o.rotation.y = Math.PI / 2;
  return put(o, x, yb + 0.5 * r * sy, z);
}
function glow(x, y, z, size, color, op = 0.7) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gTex, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  s.raycast = () => {};
  return put(s, x, y, z);
}
function sign(x, y, z, w, h, text, color, bg, border) {
  const cw = 1024, ch = Math.max(64, Math.round(1024 * h / w));
  const tex = addTextTexture([{ text, size: Math.round(ch * 0.52), font: 'Fredoka, Arial, sans-serif', weight: '700', color, y: ch / 2 + ch * 0.03 }], { width: cw, height: ch, bg, border });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }));
  m.raycast = () => {};
  return put(m, x, y, z);
}

function commercialBuilding(name, x, z, targetHeight, rotation = 0) {
  // A late GLB must not appear in a different shift after a fast restart.
  const owner = root;
  const addModel = (source) => {
    if (!root || root !== owner) return;
    const model = source.clone(true);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    if (size.y > 0) model.scale.multiplyScalar(targetHeight / size.y);
    model.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(model);
    const centre = fitted.getCenter(new THREE.Vector3());
    model.position.add(new THREE.Vector3(x - centre.x, -fitted.min.y, z - centre.z));
    model.rotation.y = rotation;
    model.traverse((o) => {
      if (o.isMesh) {
        // Venue architecture is fixed; reserve moving shadows for cars and people.
        o.castShadow = false;
        o.receiveShadow = true;
      }
      o.raycast = () => {};
    });
    root.add(model);
  };

  if (commercialCache.has(name)) {
    addModel(commercialCache.get(name));
    return;
  }
  loader.load(`./assets/kenney-city-commercial/Models/GLB format/${name}`, (gltf) => {
    commercialCache.set(name, gltf.scene);
    addModel(gltf.scene);
  }, undefined, (error) => console.warn(`Commercial backdrop failed: ${name}`, error));
}
// A wall of windows painted on a canvas (cheap: one plane instead of hundreds of boxes). Faces +z (towards the camera).
function facade(x, y, z, w, h, cols, rows, { bg = '#101820', lit = '#ffd27a', p = 0.55, seed = 1 } = {}) {
  const can = document.createElement('canvas');
  can.width = 128;
  can.height = Math.max(64, Math.round(128 * h / w));
  const c = can.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, can.width, can.height);
  const cw = can.width / cols, ch = can.height / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const s = Math.sin((i * 12.9898 + j * 78.233 + seed * 37.7) * 43758.5453) * 43758.5453;
      const r = s - Math.floor(s);
      c.fillStyle = r < p ? lit : '#ffffff14';
      c.fillRect(i * cw + cw * 0.2, j * ch + ch * 0.2, cw * 0.6, ch * 0.58);
    }
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.raycast = () => {};
  return put(m, x, y, z);
}
// The lobby door the guests walk to is at x 10.5: every venue puts a lit entrance there.
function entrance(zFront) {
  DOOR.z = zFront;   // guests walk to / from this door

  box(10.5, 1.25, zFront - 0.02, 2.1, 2.5, 0.12, M(0x0a0f12, 0.3, 0.5));
  box(10.5, 1.25, zFront + 0.03, 1.7, 2.1, 0.05, E(0xffc87a, 0.9), false);
  glow(10.5, 1.5, zFront + 0.8, 3.4, 0xffc87a, 0.55);
}
function lamp(x, z, h, color, size = 3) {
  cyl(x, h / 2, z, 0.05, 0.08, h, M(0x30383a, 0.4, 0.7), 8);
  box(x, h, z, 0.34, 0.2, 0.34, E(color, 2), false);
  glow(x, h, z, size, color, 0.7);
}
// Dress the blue perimeter strips outside the paved parking lot. These pieces
// sit beyond the lot edge so the parking apron itself stays visually open.
// Painted in lot coordinates, with a single surface map per venue.
// These marks stay flat and never participate in collisions or job selection.
function forecourtTexture(resort) {
  const canvas=document.createElement('canvas');
  canvas.width=1024; canvas.height=768;
  const c=canvas.getContext('2d');
  c.scale(canvas.width/31,canvas.height/22);
  c.translate(15.5,12);
  let seed=7291;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const rect=(color,x,z,w,d)=>{c.fillStyle=color;c.fillRect(x,z,w,d);};
  const line=(color,width,...pts)=>{
    c.beginPath();
    pts.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  };
  const light=(x,z,r,color)=>{
    const g=c.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    rect(g,x-r,z-r,r*2,r*2);
  };
  const edge=resort?'#006573':'#b68a51';
  const trim=resort?'#fff1ce':'#d1a568';
  const stone=resort?['#b89877','#bda482','#bca07f','#b89d7e']:['#223048','#202f45','#1e2d42','#212f44'];
  rect(resort?'#877358':'#142133',-16,-12,32,23);
  const step=resort?1:1.5;
  for(let j=0;j<22/step;j++) for(let i=-9;i<=8;i++){
    const x=(i+(j%2)*.5)*step*2,z=j*step-12;
    rect(stone[Math.floor(random()*stone.length)],x,z,step*2-.027,step-.027);
    rect('#ffffff0b',x,z,step*2-.03,.042);
  }
  for(let i=0;i<27000;i++) rect(i%2?'#ffffff12':'#00000011',random()*31-15.5,random()*22-12,.035,.035);
  // Paired service aprons leave an unpainted lane between the two curbs.
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    rect(resort?'#87562c1a':'#050a1938',7.45,4.05,7.55,4.23);
    for(const z of [4.05,8.28]){
      rect(edge,7.45,z,7.5,.058);
      line(edge,.045,[7.45,z],[7.19,z+.1],[7.45,z+.17]);
      rect(edge,7.45,z+.14,7.5,.025);
    }
    for(const z of [-2.3,4.2]) light(13.55,z,1.65,'#000000ac');
    for(const z of [-7,-5.4,-3.8]) light(12.3,z,.58,'#00000090');
    rect(edge,14.32,-10,.4,20);
    for(let i=0;i<39;i++) rect(trim,14.39,i*.5-10,.26,.26);
    if(resort) {
      // Beach palms cast a deliberately soft silhouette over the paving.
      c.save();c.translate(12.8,-3.2);c.rotate(side*.6);
      c.globalAlpha=.21;
      for(let i=0;i<8;i++){
        c.rotate(.7854);
        c.beginPath(); c.moveTo(0,0);
        c.bezierCurveTo(1.3,-.64,2.8,-.64,4.1,.48);
        for(let k=8;k>0;k--){
          const x=k*.45, y=.48-.15*(9-k);
          c.lineTo(x,y+.59);c.lineTo(x-.19,y+.22);
        }
        c.closePath();c.fillStyle='#193c43';c.fill();
      }
      c.restore();
    } else {
      light(0,-6.9,3.6,'#ffae5438');
      light(6.4,-6.85,4.5,'#ffb35770');
      light(13,-.15,3.2,'#ffa44242');
      light(9,7.4,4.5,'#357fc136');
      for(let j=0;j<3;j++) line(edge,.046,[14.1-j*.15,8.57],[13.4-j*.15,9.28],[10,9.28]);
    }
    c.restore();
  }
  // Custom inlaid nameplate in the open foreground.
  c.save();c.translate(0,6.4);
  c.globalAlpha=resort ? .9 : .81;
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    for(let j=0;j<3;j++) line(edge,.048,[1.04+j*.16,-.45+j*.18],[3.7-j*.28,-.45+j*.18],[4-j*.28,-.72+j*.18],[5.5-j*.42,-.72+j*.18]);
    c.restore();
  }
  if(resort){
    c.fillStyle='#d54b31';c.beginPath();c.arc(0,-.46,.56,Math.PI,2*Math.PI);c.fill();
    for(let j=0;j<3;j++){
      c.beginPath();c.moveTo(-.85,j*.16-.4);c.bezierCurveTo(-.2,j*.16-.75,.2,j*.16-.07,.85,j*.16-.4);
      c.strokeStyle=edge;c.lineWidth=.09;c.stroke();
    }
  }else{
    line(edge,.055,[0,-1.24],[.87,-.4],[0,.42],[-.87,-.4],[0,-1.24]);
    c.font='bold .97px Georgia';c.textAlign='center';c.fillStyle=trim;c.fillText('N',0,-.08);
  }
  c.fillStyle=edge;c.font=resort?'bold .55px Arial':'.59px Georgia';c.textAlign='center';
  c.fillText(resort?'S E A S I D E':'N O C T U R N E',0,1.16);
  c.restore();
  // The curb mosaic sits below the steering controls.
  rect(edge,-15,8.89,30,.05);
  if(resort){
    rect(edge,-15,8.99,30,.49);
    for(let i=-30;i<30;i++){
      rect(i%2?'#28aca5':'#16888e',i*.5,9,.47,.45);
      line(trim,.072,[i*.5,9.29],[i*.5+.25,9.12],[i*.5+.5,9.29]);
    }
  }else rect(edge,-15,9.1,30,.03);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
// Keep the scenery on the fixed threshold and outside the two driveways.
function dressForecourt(resort) {
  const trim=M(resort?0xf8edcf:0xc39753);
  const base=M(resort?0x087880:0x142032);
  const leaf=M(resort?0x15955e:0x137053);
  const flower=M(resort?0xf3453c:0xf1c371);
  const lamp=E(resort?0xffdf94:0xffba58,.86);
  for(const side of [-1,1]){
    const x=side*6.45;
    // Shaded facade wings, facing the camera, outside the upper parking row.
    box(x,.28,-7.73,3.12,.53,1.04,base);
    box(x,.58,-7.73,3.18,.09,1.09,trim);
    for(let i=-3;i<=3;i++){
      ball(x+i*.42,.81,-7.75,.33,leaf,1,.87,1.3);
      ball(x+i*.42,.99,-7.53,.105,flower);
    }
    for(const dx of [-1.54,1.54]){
      box(x+dx,.96,-7.74,.22,.86,.22,trim);
      box(x+dx,1.44,-7.74,.33,.41,.33,lamp);
      box(x+dx,1.7,-7.74,.42,.08,.42,base);
      if(!resort) glow(x+dx,1.45,-7.47,2.75,0xffbc55,.52);
    }
    if(resort){
      palm(16.65*side,-3.8,3.55);
      palm(17.45*side,3.2,3.1);
      // Alternating triangular panels on a low beach parasol.
      cyl(side*16.6,1,.3,.05,.06,2,trim);
      for(let i=0;i<12;i++){
        const geo=new THREE.CylinderGeometry(.04,1.4,.55,1,1,true,i*Math.PI/6,Math.PI/6);
        put(new THREE.Mesh(geo,i%2?trim:flower),side*16.6,2,.3);
      }
    }else{
      // Brass luggage cart with a curved rail, wheels and stacked cases.
      const tx=side*16.13;
      for(const dx of [-.57,.57]){
        ball(tx+dx,.15,-5.48,.16,base);
        cyl(tx+dx,.97,-5.48,.042,.042,1.36,trim,8);
      }
      box(tx,.29,-5.48,1.39,.12,.78,trim);
      put(new THREE.Mesh(new THREE.TorusGeometry(.57,.047,6,14,Math.PI),trim),tx,1.65,-5.48);
      box(tx,.6,-5.48,1,.54,.65,M(0x91372b));
      box(tx-.11,1.06,-5.48,.74,.38,.55,M(0xcd7234));
      for(const dx of [-.3,.3])box(tx+dx,.6,-5.48,.055,.55,.67,trim);
      ball(tx,2.3,-5.48,.096,lamp);
    }
  }
  if(!resort){
    // A lit key desk beside the entrance lane, beyond the playable curb.
    box(-15.98,.55,.64,1.32,1.08,2.52,base);
    box(-15.98,1.1,.64,1.44,.1,2.64,trim);
    for(const z of [-.48,1.76]) cyl(-16.46,1.63,z,.048,.048,1.24,trim,8);
    box(-15.98,2.29,.64,1.59,.14,2.82,trim);
    box(-15.98,2.39,.64,1.52,.12,2.74,base);
    for(const z of [-.54,1.82]){
      ball(-15.38,2.5,z,.12,lamp);
      glow(-15.38,2.5,z,1.5,0xffba50,.42);
    }
    const label=sign(-15.98,2.47,.64,2.45,.9,'VALET','#ffdfa1','#142032','#c39753');
    label.rotation.set(-Math.PI/2,0,Math.PI/2);
  }
  for(let i=0;i<3;i++)box(0,.11+i*.09,-7.42-i*.34,8.8-i*.48,.15,.34,i===1?trim:base);
  if(resort){
    for(let i=-8;i<=8;i++){
      const cloth=i%2?trim:base;
      box(i*.52,1.35,-8.2,.52,.12,1.6,cloth).rotation.x=.28;
      box(i*.52,1.03,-7.44,.52,.26,.08,cloth);
    }
  }else{
    box(0,.4,-7.95,3.02,.08,1.94,M(0x82142b));
    for(const side of [-1,1])box(side*1.4,.45,-7.95,.062,.025,1.94,trim);
  }
}

function nocturneSideDressing() {
  const brass = M(0x78623c, 0.36, 0.7);
  const dark = M(0x17272b, 0.48, 0.45);
  const stone = M(0x26383a, 0.62, 0.22);
  const warm = E(0xffd58a, 1.55);
  for (const side of [-1, 1]) {
    const x = side * 18.65;
    // A low, segmented parapet makes the lot edge feel like a rooftop terrace.
    for (const z of [-7.6, -5.9, -0.7, 4.8]) {
      box(side * 17.25, 0.22, z, 0.28, 0.44, 1.55, stone);
      box(side * 17.25, 0.46, z, 0.34, 0.055, 1.6, brass, false);
    }
    for (const z of [-6.7, -3.1, 0.5, 4.1]) {
      cyl(x, 0.3, z, 0.23, 0.28, 0.6, dark, 10);
      cyl(x, 0.63, z, 0.29, 0.29, 0.08, brass, 10);
      box(x, 1.02, z, 0.42, 0.68, 0.42, warm, false);
      box(x, 1.39, z, 0.5, 0.065, 0.5, brass, false);
    }
  }
}
function palm(x, z, h = 4.2) {
  const t = cyl(x, h / 2, z, 0.12, 0.2, h, M(0x8a6a44, 0.9), 8);
  for(let j=0;j<5;j++) cyl(x-.04*j,h*(.12+j*.17),z,.22-j*.012,.18-j*.012,.11,M(0x68492e),8);
  t.rotation.z = 0.05;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const l = ball(x + Math.cos(a) * 0.9, h - 0.25, z + Math.sin(a) * 0.9, 0.55, M(i%2?0x138653:0x107557, 0.8), 2.0, 0.19, 0.65);
    l.rotation.order='YXZ';
    l.rotation.z=-.29;
    l.rotation.y = -a;
  }
  ball(x, h, z, 0.2, M(0x5a3a22));
}
function pine(x, z, h = 4.5) {
  cyl(x, 0.3, z, 0.15, 0.2, 0.6, M(0x4a3020), 8);
  for (let i = 0; i < 3; i++) cone(x, 0.6 + h * 0.3 + i * h * 0.26, z, 1.25 - i * 0.28, h * 0.45, M(0x1f4a35, 0.9), 9);
}

function glowTexture() {
  const can = document.createElement('canvas');
  can.width = can.height = 64;
  const c = can.getContext('2d');
  const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, '#ffffffff');
  g.addColorStop(0.4, '#ffffff55');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(can);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- lot surfaces ---------- */
const PERIOD = { paver: 8, neon: 8, casino: 8, dirt: 10, wet: 10, concrete: 8, cobble: 8, limestone: 14, gravel: 8, rooftop: 8, sand: 4 };

function lotTexture(kind, surfaceWidth = 31, surfaceDepth = 22) {
  const can = document.createElement('canvas');
  can.width = can.height = 256;
  const c = can.getContext('2d');
  let s = 20260;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const choose = (a) => a[(rnd() * a.length) | 0];
  const fill = (col) => { c.fillStyle = col; c.fillRect(0, 0, 256, 256); };
  const speck = (n, cols, sz = 2) => { for (let i = 0; i < n; i++) { c.fillStyle = choose(cols); c.fillRect(rnd() * 256, rnd() * 256, sz, sz); } };
  const grid = (step, col, w) => {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    for (let p = 0; p <= 256; p += step) { c.moveTo(p, 0); c.lineTo(p, 256); c.moveTo(0, p); c.lineTo(256, p); }
    c.stroke();
  };
  const blobs = (n, col, alpha, rmin, rmax) => {
    c.globalAlpha = alpha; c.fillStyle = col;
    for (let i = 0; i < n; i++) { c.beginPath(); c.ellipse(rnd() * 256, rnd() * 256, rmin + rnd() * (rmax - rmin), (rmin + rnd() * (rmax - rmin)) * 0.7, rnd() * 3, 0, 6.283); c.fill(); }
    c.globalAlpha = 1;
  };
  switch (kind) {
    case 'paver':
      fill('#9d8f78');
      for (let r = 0; r < 8; r++) for (let x = -64; x < 256; x += 64) { c.fillStyle = choose(['#d8cbb0', '#c9baa0', '#d2c4a8']); c.fillRect(x + (r % 2) * 32 + 1, r * 32 + 1, 62, 30); }
      break;
    case 'neon':
      fill('#4c4088'); speck(500, ['#5c4fa0', '#53478f'], 3); grid(64, '#ff3da840', 2); grid(128, '#38e8ff66', 3); speck(24, ['#ffffff'], 2);
      break;
    case 'casino':
      fill('#252632');
      for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 64) {
        c.fillStyle = choose(['#30313e', '#292a37', '#343340', '#2b2d39']);
        c.fillRect(x + 1, y + 1, 62, 30);
      }
      grid(64, '#151722', 2);
      for (let i = 0; i < 16; i++) {
        const x = rnd() * 256, y = rnd() * 256;
        c.fillStyle = i % 2 ? '#a5824b' : '#56415d';
        c.globalAlpha = 0.18;
        c.fillRect(x, y, 2, 2);
      }
      c.globalAlpha = 1;
      break;
    case 'dirt':
      fill('#8c7049'); speck(1200, ['#7c6240', '#9b7f55', '#6f5636'], 3);
      blobs(0, '#000', 0, 1, 2);
      c.globalAlpha = 0.35; c.fillStyle = '#5b4529'; c.fillRect(60, 0, 22, 256); c.fillRect(150, 0, 22, 256); c.globalAlpha = 1;
      blobs(3, '#6f8795', 0.5, 14, 26);
      break;
    case 'sand':
      // Fine, warm beach sand for the ground plane outside the paved lot.
      // It is a single small repeat texture, so it adds no geometry or draw calls.
      fill('#d9bf88');
      blobs(8, '#f2dfad', 0.12, 12, 34);
      speck(2300, ['#c9ad73', '#e9d39f', '#d1b77f', '#e4cc95'], 1);
      speck(360, ['#c5a96f', '#e9d49e', '#d2b77c'], 2);
      break;
    case 'wet':
      fill('#4a5d6c'); speck(700, ['#566b7b', '#3e505d'], 2); blobs(14, '#8fb4cc', 0.1, 14, 34);
      break;
    case 'concrete':
      fill('#a2a9ae'); speck(700, ['#979ea3', '#adb4b9'], 2); grid(128, '#6f767b', 3);
      break;
    case 'cobble':
      fill('#6a5a4e');
      for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) {
        c.fillStyle = choose(['#8d7d6e', '#7c6c5f', '#9a8a7a', '#6e6054']);
        c.beginPath(); c.ellipse(x + (y / 32 % 2) * 16 + 16, y + 16, 14, 13, 0, 0, 6.283); c.fill();
      }
      break;
    case 'limestone':
      fill('#b4a18a');
      for (let row = 0; row < 8; row++) {
        const offset = row % 2 ? 32 : 0;
        for (let x = -64 + offset; x < 256; x += 64) {
          c.fillStyle = choose(['#c9b89f', '#c2b097', '#bca98f', '#d1c1a8', '#b9a58b']);
          c.fillRect(x + 1, row * 32 + 1, 62, 30);
          c.fillStyle = 'rgba(255,244,220,0.12)';
          c.fillRect(x + 2, row * 32 + 2, 60, 2);
        }
      }
      speck(520, ['#9d8b73', '#d9c9ad', '#a7957c'], 1);
      break;
    case 'gravel':
      fill('#56676a'); speck(1600, ['#657678', '#4a5a5c', '#74868a', '#86989b'], 2); blobs(7, '#d4e2e6', 0.45, 20, 40);
      break;
    case 'rooftop':
      fill('#3c4e78'); speck(300, ['#475a88'], 3); grid(128, '#d4ae52', 4); grid(64, '#566a98', 1);
      break;
    default:
      fill('#3a4a50');
  }
  const t = new THREE.CanvasTexture(can);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(surfaceWidth / PERIOD[kind], surfaceDepth / PERIOD[kind]);
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function galaMarbleMap(name, repeatX, repeatY, onLoad, color = false) {
  const path = `./assets/ambientcg-marble/Marble001_1K-JPG_${name}.jpg`;
  return new THREE.TextureLoader().load(path, (texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = 4;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    onLoad(texture);
  }, undefined, (error) => console.warn(`Gala marble texture failed to load: ${path}`, error));
}

function venueSurfaceMap(folder, name, repeatX, repeatY, onLoad, color = false) {
  const path = `./assets/${folder}/${name}`;
  return new THREE.TextureLoader().load(path, (texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = 4;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    onLoad(texture);
  }, undefined, (error) => console.warn(`Storm surface texture failed to load: ${path}`, error));
}

/* ---------- the venues ---------- */
function seaside() {
  // The camera framing shows blue beyond the shared ground plane at the left
  // and right of the lot. Put dedicated sand panels in those visible margins;
  // the shared static-mesh pass combines both panels into one draw call.
  const sandMap = lotTexture('sand', 28, 52);
  const sand = new THREE.MeshStandardMaterial({ map: sandMap, color: 0xffffff, roughness: 0.98, metalness: 0 });
  flatPlane(-29.3, -0.18, -1, 28, 52, sand);
  flatPlane(29.3, -0.18, -1, 28, 52, sand);
  box(0, -0.2, -34, 140, 0.1, 26, M(0x2db4d8, 0.15, 0.1), false);   // the sea, seen on tall screens
  box(0, 2.0, -12.6, 27, 4.0, 4.4, M(0xf6efe0, 0.6));
  facade(0, 2.7, -10.38, 26, 1.8, 13, 2, { bg: '#2a7090', lit: '#c8ecff', p: 0.85, seed: 2 });
  box(0, 4.15, -11.2, 28, 0.3, 6.0, M(0xffffff, 0.5));
  for (let k = 0, i = -13; i <= 13; i += 2, k++) box(i, 3.2, -9.7, 1.9, 0.1, 1.5, M(k % 2 ? 0x19b5c8 : 0xffffff, 0.7), false).rotation.x = 0.4;
  sign(0, 5.1, -8.3, 8, 1.3, 'SEASIDE RESORT', '#12a4c4', '#ffffff', '#12a4c4');
  for (const x of [-14.2, -6.2, 5.2, 14.2]) palm(x, -8.8);
  for (const [x, c] of [[-11, 0xff6b5e], [-1.5, 0xffc247], [2.5, 0x19b5c8]]) {
    cyl(x, 1.0, -9.4, 0.04, 0.04, 2, M(0xeeeeee, 0.5), 8);
    cone(x, 2.1, -9.4, 1.2, 0.5, M(c, 0.7), 12);
  }
  [0xff6b5e, 0xffc247, 0x5ee6a8, 0x6cc8ff].forEach((c, i) => { const b = box(-7.6 + i * 0.45, 1.1, -10.1, 0.3, 2.1, 0.08, M(c, 0.4)); b.rotation.z = 0.08 * (i - 1.5); });
  entrance(-10.36);
}

// Static scenery stays on the outer pavement and behind the parking rows.
function nightDetails(id) {
  const inlay=flatPlane(0,-.068,-1,31,22,new THREE.MeshBasicMaterial({
    map:nightInlay(id),transparent:true,depthWrite:false,toneMapped:false
  }));
  inlay.name='night-inlay-'+id;
  inlay.renderOrder=-2;
  inlay.userData.staticBatchExclude=true;
  const gold=M(0xbd8b42), ebony=M(0x131125), light=E(0xffce83,1.1);
  for(const s of [-1,1]){
    if(id===3){
      const color=s<0?0xff3cac:0x28d9fc;
      const neon=E(color,1.35);
      for(const z of [-5.6,-.8,3.7,7.8]){
        const x=s*15.85;
        cyl(x,.36,z,.51,.69,.72,ebony,8);
        for(let i=0;i<4;i++)cyl(x,.83+i*.17,z,.5,.5,.155,i%2?neon:ebony,8);
        // Tilted dice frame the forecourt. The pips face up at the arcade camera.
        const die=box(x,2.11,z,1.18,1.18,1.18,M(s<0?0xae125d:0x065080));
        die.rotation.y=.23*s;
        for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++){
          if(s<0 ? Math.abs(k)!==Math.abs(j) : k===0) continue;
          cyl(x+k*.31+j*.074*s,2.715,z+j*.31-k*.074*s,.096,.096,.035,light,10);
        }
        glow(x,1.58,z,2.8,color,.43);
      }
      for(let k=0;k<4;k++){
        const x=s*(1.35+k*2.87);
        box(x,.48,-8.38,2.76,.84,.96,ebony);
        box(x,.92,-8.38,2.78,.08,.98,neon);
        for(let j=-2;j<=2;j++)ball(x+j*.55,.53,-7.85,.11,light);
      }
    }
    if(id===5){
      const velvet=M(0x740e27);
      for(const x of [s*3.85,s*7.42,s*12.93]){
        box(x,.45,-8.28,3.27,.94,1.07,velvet);
        for(let k=-3;k<=3;k++)cyl(x+k*.445,.88,-7.8,.22,.23,1.56,k%2?velvet:M(0x991133),10);
        box(x,1.69,-7.9,3.24,.12,.61,gold);
        for(let k=-3;k<=3;k++)ball(x+k*.44,1.75,-7.66,.095,light);
      }
      for(const z of [-5.43,.7,4.66]){
        const x=s*15.9;
        box(x,.24,z,1.08,.45,1.22,ebony);
        const fixture=cyl(x,.89,z,.49,.36,1,ebony);
        fixture.rotation.z=s*.54;
        const lens=cyl(x-s*.27,1.34,z,.41,.41,.06,light);
        lens.rotation.z=s*.54;
        glow(x-s*.35,1.39,z,2.8,0xffc772,.7);
      }
    }
    if(id===8 || id===5){
      // Press and audience silhouettes live outside the playable curbs.
      flatPlane(17.3*s,-.19,-.6,4.2,21,id===8?M(0x132b27):M(0x23213b));
      for(let k=0;k<6;k++){
        const z=-5.14+k*1.97;
        const x=s*(id===8?16:17.36);
        const fabric=[M(0x32174b),ebony,M(0x167668),M(0x8f203d)][k%4];
        const skin=[M(0xb76845),M(0xf2b177),M(0x78442e)][k%3];
        cyl(x,.58,z,.29,.41,1.09,fabric,8);
        ball(x,1.34,z,.246,skin);
        ball(x+s*.058,1.48,z,.25,k%2?ebony:M(0x613221),1,.65,1);
        if(id===5)for(const dz of [-.23,.23])ball(x-s*.15,.98,z+dz,.115,fabric,1.66,1,1);
        if(id===8){
          for(const dz of [-.21,.21])ball(x-s*.22,1.02,z+dz,.115,fabric,2,1,1);
          box(x-s*.42,1.25,z,.26,.36,.49,ebony);
          cyl(x-s*.63,1.27,z,.15,.13,.27,M(0x374052),10).rotation.z=Math.PI/2;
          box(x-s*.43,1.56,z,.13,.13,.24,light);
        }
      }
      for(const z of [-6.1,-3.3,-.5,2.3,5.1]){
        const x=s*(id===8?15.28:16.78);
        cyl(x,.43,z,.053,.08,.86,gold,8);
        ball(x,.9,z,.136,gold);
        if(z<5)for(const dir of [-1,1]){
          box(x,.69,z+1.4+dir*.7,.097,.085,1.42,M(0x94123d)).rotation.x=-dir*.18;
        }
      }
    }
    if(id===8){
      for(const x of [s*2.5,s*6.54,s*12.95]){
        box(x,.27,-8.45,3.63,.38,1.16,ebony);
        box(x,.51,-8.45,3.65,.12,1.17,gold);
        for(let k=-4;k<=4;k++){
          ball(x+k*.388,.82,-8.38,.328,M(0x10533c));
          ball(x+k*.388,1.06,-8.23,.139,k%2?M(0xffe4b2):M(0xd64266));
        }
        glow(x,1.19,-8.17,2.5,0xffc157,.33);
      }
    }
    if(id===9){
      const snow=M(0xc1def5), timber=M(0x663820);
      for(let k=0;k<23;k++){
        const z=k*.95-10;
        const h=.54+.22*Math.sin(k*1.7);
        const bank=put(new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),snow),s*(16.56+.21*Math.cos(k*2)),.02,z);
        bank.scale.set(1.42+.23*Math.sin(k),h,1.41);
      }
      for(const z of [-6.3,.11,5.92,8.49]){
        const x=s*15.41;
        cyl(x,.86,z,.11,.13,1.86,timber,8);
        box(x,1.96,z,.41,.68,.41,light);
        cone(x,2.45,z,.54,.41,timber,4);
        cone(x,2.57,z,.45,.36,snow,4);
        glow(x,2.02,z,3.7,0xff9f3c,.9);
      }
      for(let k=0;k<4;k++){
        const x=s*(1.21+k*2.24);
        box(x,.69,-8.54,2.21,1.44,1.25,timber);
        for(let j=-1;j<=1;j++)box(x+j*.54,.83,-7.88,.47,.72,.09,light);
        box(x,1.5,-8.54,2.25,.19,1.53,snow);
        glow(x,1,-7.72,2.6,0xff8e37,.51);
      }
    }
  }
}

// A single points draw for the entire snowfall. Positions are deterministic so
// ambient effects never consume the random sequence used by guest arrivals.
function flurries(){
  if(reduceMotion)return;
  const count=112, positions=new Float32Array(count*3);
  const geometry=new THREE.BufferGeometry();
  const attr=new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',attr);
  const flakes=put(new THREE.Points(geometry,new THREE.PointsMaterial({
    color:0xf2faff,transparent:true,opacity:.68,size:2.1,sizeAttenuation:false,depthWrite:false
  })),0,0,0);
  flakes.name='alpine-snow';
  flakes.frustumCulled=false;
  tick=()=>{
    for(let i=0;i<count;i++){
      const x=((i*19.331+T*.61)%36)-18;
      const y=8-((i*4.23+T*(1.52+i%5*.2))%8);
      const z=((i*13.57)%22)-11;
      attr.setXYZ(i,x+.16*Math.sin(T+i),y,z);
    }
    attr.needsUpdate=true;
  };
  tick();
}

function casino() {
  const pink = E(0xff3da8, 1.3), cyan = E(0x38e8ff, 1.2);
  commercialBuilding('building-l.glb', -9.0, -17.2, 7.2, 0);
  commercialBuilding('building-m.glb', 0.6, -18.0, 8.0, 0);
  commercialBuilding('building-n.glb', 10.4, -17.2, 7.0, 0);
  commercialBuilding('building-skyscraper-a.glb', -15.0, -19.0, 10.5, 0);
  commercialBuilding('building-skyscraper-b.glb', 15.0, -19.0, 11.5, 0);
  box(-1.0, 5.15, -10.0, 15.0, 2.15, 0.34, M(0x21172c, 0.42, 0.35), false);
  box(-1.0, 6.26, -9.78, 15.4, 0.12, 0.42, pink, false);
  box(-1.0, 4.04, -9.78, 15.4, 0.12, 0.42, cyan, false);
  const lucky = sign(-1.0, 5.2, -9.76, 11.5, 1.35, 'NEON PALACE  ·  CASINO', '#ffe4a3', '#21172c', '#d2a856');
  box(10.5, 3.0, -9.5, 2.6, 0.16, 0.95, M(0x23172c, 0.4, 0.2), false);
  box(10.5, 3.1, -9.0, 2.7, 0.05, 0.08, pink, false);
  entrance(-9.9);
  for (const x of [-14.2, -7.2, 6.8, 14.2]) lamp(x, -8.3, 3.2, x < 0 ? 0xff3da8 : 0x38e8ff, 2.8);
  for (let i = 0; i < 8; i++) {   // neon skyline on tall screens
    const x = -21 + i * 6, h = 9 + ((i * 37) % 7);
    box(x, h / 2, -23.5, 3.4, h, 2.4, M(0x171421, 0.58, 0.12));
    facade(x, h / 2, -22.28, 3.2, h - 0.4, 5, Math.round(h / 1.6), { bg: '#171421', lit: i % 2 ? '#38e8ff' : '#ff3da8', p: 0.28, seed: i });
    box(x, h + 0.1, -23.5, 3.5, 0.2, 2.5, i % 2 ? cyan : pink, false);
  }
  tick = () => {
    if(reduceMotion)return;
    lucky.material.color.setScalar(.94+.06*Math.sin(T*1.5));
    pink.emissiveIntensity = 1.1 + 0.25 * Math.sin(T * 3);
    cyan.emissiveIntensity = 1.0 + 0.22 * Math.sin(T * 3 + 2);
  };
}

// Arcade sees the first metre of the entrance and the two outer aprons.
// Keep all new props beyond the walkable lot and clear of the service roads.
function districtDetails(id) {
  const brass=M(0xb07a39), ink=M(0x163049), ivory=M(0xefe1bd);
  const leaf=M(0x157454), dark=M(0x163a38), red=M(0xb13228);
  const steel=M(0x465468), amber=M(0xff9712);
  const yellow=E(0xffad38,.92);
  function flowerBox(x,z,base,bloom) {
    box(x,.28,z,2.84,.52,.83,base);
    box(x,.56,z,2.91,.07,.9,brass);
    for(let k=-3;k<=3;k++){
      ball(x+k*.39,.72,z,.34,k%2?dark:leaf,1,1.02,1.15);
      ball(x+k*.39,.94,z+.16,.127,bloom);
      ball(x+k*.39+.11,.94,z-.11,.092,bloom);
    }
  }
  for(const s of [-1,1]){
    if(id===4){
      // Trestle barriers and a pair of warning lamps at each end.
      for(const x of [s*3.1,s*7.98]){
        for(const dx of [-2.18,2.18]){
          box(x+dx,.57,-8.24,.18,1.12,.18,steel);
          box(x+dx,.1,-8.24,.47,.18,.8,steel);
          cyl(x+dx,1.37,-8.24,.19,.22,.37,yellow,8);
          glow(x+dx,1.52,-8.2,1.46,0xff9811,.7);
        }
        box(x,.89,-8.24,4.85,.71,.32,ink);
        for(let i=-3;i<=3;i++) box(x+i*.64,.89,-8.05,.32,.74,.09,amber).rotation.z=-.42;
      }
      // Stacked pipes on dunnage, outside the turning loop.
      for(let k=0;k<3;k++) cyl(s*18.66,.33+k*.1,2+k*.78,.36,.36,2.7,steel,10).rotation.z=Math.PI/2;
      for(const z of [-5.8,-.22]){
        box(s*14.91,.41,z,.28,.8,2.23,steel);
        for(let k=-2;k<=2;k++) box(s*14.91,.85,z+.44*k,.3,.08,.22,amber);
        cyl(s*14.91,1.08,z,.14,.2,.4,yellow,8);
      }
    }
    if(id===6){
      const glass=M(0x17486c);
      for(let k=0;k<6;k++){
        const x=s*(1.03+k*2.14);
        box(x,1.4,-8.76,2.11,2.75,.22,glass);
        box(x,1.46,-8.62,1.84,2.24,.075,M(k%2?0x4796bf:0x6db1ca));
        box(x,.7,-8.56,1.8,.075,.09,ivory);
      }
      // Make the two directional panels readable beneath the top HUD.
      const panel=sign(s*6.65,.51,-7.85,4.42,.91,s<0?'A   DEPARTURES':'B   ARRIVALS',
        s<0?'#ffcf53':'#76ffdf','#102c4b','#6394ba');
      panel.rotation.x=-1.04;
      flatPlane(s*17.64,-.21,0,4.8,22,M(0x637a85));
      for(const z of [-3.45,4.81]){
        const x=s*15.94;
        flatPlane(x+.13,-.178,z+.15,1.42,2,M(0x364756));
        box(x,.34,z,1.24,.13,1.93,steel);
        for(const dz of [-.65,.65]) for(const dx of [-.48,.48]){
          cyl(x+dx,.17,z+dz,.18,.18,.125,ink,8).rotation.z=Math.PI/2;
        }
        for(let k=0;k<3;k++){
          const p=z-.59+k*.6;
          box(x,.73,p,1,.7,.53,[red,amber,glass][k]);
          box(x,1.11,p,.3,.08,.12,ink);
          for(const dx of [-.36,.36])box(x+dx,.74,p,.048,.72,.54,ivory);
        }
      }
    }
    if(id===7){
      for(const x of [s*4.05,s*11.28]){
        const cloth=x*s>8?dark:red;
        for(let k=-4;k<=4;k++){
          const dx=x+k*.49;
          box(dx,1.63,-8.59,.49,.13,1.64,k%2?cloth:ivory).rotation.x=.3;
          box(dx,1.27,-7.82,.49,.28,.1,k%2?cloth:ivory);
        }
        flowerBox(x,-8.14,M(0x74352b),M(0xff5972));
      }
      for(const z of [-4.37,1.18,4.6]){
        const x=s*16.45;
        cyl(x+.17,-.205,z+.16,.87,.87,.02,M(0x776458),14);
        cyl(x,.41,z,.09,.16,.87,brass,8);
        cyl(x,.9,z,.84,.84,.12,ivory,14);
        cyl(x,1.1,z,.14,.1,.27,red,8);
        ball(x,1.28,z,.22,leaf);
        for(const dz of [-1.13,1.13]){
          box(x,.46,z+dz,.69,.14,.6,dark);
          box(x,.78,z+dz*1.23,.7,.58,.09,dark);
          for(const dx of [-.25,.25])box(x+dx,.24,z+dz,.09,.47,.09,brass);
        }
      }
      for(const z of [-6.4,2.86]){
        const x=s*15.46;
        cyl(x,1.17,z,.06,.1,2.34,dark);
        box(x,2.45,z,.39,.59,.39,yellow);
        cone(x,2.94,z,.48,.39,dark,4);
        glow(x,2.49,z,1.92,0xffca77,.54);
      }
    }
    if(id===10){
      const neon=E(s<0?0xff488f:0x40cfff,1.2);
      const tint=s<0?0xf73592:0x32c6ff;
      for(let j=0;j<6;j++){
        const z=-7.45+2.96*j;
        box(s*15.46,.48,z,.19,.78,2.81,ink);
        box(s*15.46,.93,z,.155,.11,2.79,neon);
        glow(s*15.41,.97,z,2.06,tint,.4);
      }
      for(const x of [s*2.08,s*5.39,s*12.94]){
        flowerBox(x,-8.21,ink,neon);
        box(x,.63,-7.74,2.87,.046,.05,neon);
      }
      for(const z of [-3.04,6.17]){
        const x=s*15.98;
        cyl(x,.39,z,.44,.33,.76,ink,8);
        cyl(x,.8,z,.445,.45,.09,neon,8);
        cone(x,1.5,z,.64,1.96,dark,9);
        cone(x,2.13,z,.5,1.61,leaf,9);
      }
      for(let i=0;i<8;i++){
        const x=s*(.96+i*1.87);
        box(x,.32,9.73,1.76,.24,.25,ink);
        box(x,.48,9.73,1.7,.065,.18,neon);
      }
    }
  }
}

function buildingSite() {
  const entranceZ = -9.38;
  const netZ = entranceZ - 0.6;
  entrance(entranceZ);
  commercialBuilding('building-h.glb', -8.3, -13.2, 6.8, 0);
  commercialBuilding('building-j.glb', 0.6, -13.7, 7.6, 0);
  commercialBuilding('building-i.glb', 8.8, -13.2, 6.8, 0);
  const netWidth = 32, netHeight = 11.2;
  const netTexture = new THREE.TextureLoader().load(
    './assets/ambientcg-net/Net004A_Opacity.png',
    undefined,
    undefined,
    (error) => console.warn('Construction safety net texture failed to load', error),
  );
  netTexture.wrapS = THREE.RepeatWrapping;
  netTexture.wrapT = THREE.RepeatWrapping;
  netTexture.repeat.set(12, 4);
  const netWall = put(new THREE.Mesh(
    new THREE.PlaneGeometry(netWidth, netHeight),
    new THREE.MeshBasicMaterial({
      color: 0x32b64f,
      alphaMap: netTexture,
      transparent: true,
      opacity: 0.94,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  ), 0, netHeight / 2, netZ);
  netWall.raycast = () => {};
  const netFrame = M(0x4c574e, 0.52, 0.58);
  for (const x of [-15.4, -7.7, 0, 7.7, 15.4]) {
    box(x, netHeight / 2, netZ - 0.1, 0.16, netHeight, 0.18, netFrame, false);
  }
  for (const y of [0.12, netHeight - 0.12]) {
    box(0, y, netZ - 0.1, netWidth, 0.18, 0.18, netFrame, false);
  }
  sign(-6.6, 1.7, netZ + 0.12, 7.4, 1.05, 'SLOW WORKERS', '#161616', '#ffc400', '#161616');

  const serviceRoad = M(0x333a3b, 0.94);
  const roadPaint = M(0xd5d5c9, 0.78);
  flatPlane(0, -0.255, 12.1, 30.5, 4.2, M(0x3f4543, 0.95));
  for (const z of [10.15, 14.05]) {
    box(0, -0.23, z, 29.8, 0.018, 0.07, roadPaint, false);
  }
  for (let x = -13.5; x <= 13.5; x += 4.5) {
    box(x, -0.23, 12.1, 1.5, 0.018, 0.1, roadPaint, false);
  }
  for (const side of [-1, 1]) {
    const roadX = side * CONE_ALLEY_ROAD.rightX;
    flatPlane(roadX, -0.255, 1.05, 2.9, 26.3, serviceRoad);
    box(side * 15.3, -0.23, 1.05, 0.06, 0.018, 25.9, roadPaint, false);
    box(side * 17.35, -0.23, 1.05, 0.06, 0.018, 25.9, roadPaint, false);
    for (let z = -10.5; z <= 12; z += 3.5) {
      box(roadX, -0.23, z, 0.08, 0.018, 1.2, roadPaint, false);
    }
    for (const z of [-7, -1, 7, 11]) {
      pine(side * 18.6, z, 3.8);
    }
  }

  for (const x of [-14.6, 14.6]) {
    cyl(x, 2.0, -8.3, 0.06, 0.08, 4, M(0x30383a, 0.4, 0.7), 8);
    box(x, 4.1, -8.3, 0.9, 0.5, 0.2, E(0xfff2c8, 2), false);
    glow(x, 4.1, -8.3, 4, 0xfff2c8, 0.55);
  }
}

function opera() {
  const stone = M(0xcfc8b6, 0.6), col = M(0xe3dccb, 0.5);
  box(0, 0.12, -9.1, 17, 0.24, 1.2, M(0x8d887c, 0.8));
  box(0, 0.36, -9.7, 15, 0.24, 1.2, M(0x8d887c, 0.8));
  commercialBuilding('building-h.glb', -7.2, -16.8, 6.0, 0);
  commercialBuilding('building-j.glb', 2.4, -17.2, 6.4, 0);
  commercialBuilding('building-i.glb', 11.0, -16.8, 5.8, 0);
  for (let x = -6; x <= 6; x += 2) cyl(x, 2.8, -9.4, 0.34, 0.4, 5.2, col);
  sign(0, 5.55, -8.35, 6, 0.6, 'GRAND OPERA', '#ffe08a', '#1b1b24', '#d6b674');
  ball(0, 7.4, -12.4, 3.2, M(0x3b7a6e, 0.35, 0.5), 1, 0.75, 1);
  entrance(-10.06);
  for (const x of [-14.2, -9.5, 9.5, 14.2]) lamp(x, -8.4, 3.2, 0xffc27a, 3.2);
}

function airport() {
  commercialBuilding('low-detail-building-wide-a.glb', -8.8, -16.8, 3.8, 0);
  commercialBuilding('low-detail-building-wide-b.glb', 1.2, -17.2, 4.1, 0);
  commercialBuilding('low-detail-building-wide-a.glb', 10.8, -16.8, 3.8, 0);
  box(0, 4.7, -9.6, 30, 0.3, 3.4, M(0xffffff, 0.35, 0.1));
  box(0, 4.5, -7.95, 30, 0.08, 0.08, M(0xffc247, 0.4), false);
  for (let x = -13; x <= 13; x += 4.33) cyl(x, 2.35, -8.1, 0.14, 0.14, 4.7, M(0xb8c2cc, 0.3, 0.7), 8);
  sign(0, 5.35, -8.0, 7, 1.1, 'DEPARTURES', '#ffd34a', '#0f2a3d', '#ffd34a');
  entrance(-10.08);

  // Airport amenities stay on the outer pedestrian aprons, outside the bays and vehicle lanes.
  const wayfinding = M(0x183b55, 0.42, 0.35, { emissive: 0x102638, emissiveIntensity: 0.3 });
  const aluminum = M(0x71808a, 0.38, 0.72);
  const seat = M(0x344f5e, 0.52, 0.38);
  for (const side of [-1, 1]) {
    const sx = side * 17.3;
    // Freestanding gate signs on the outer sidewalk.
    box(sx, 0.76, -4.65, 0.12, 1.52, 0.12, aluminum);
    box(sx, 1.58, -4.65, 1.72, 0.82, 0.16, wayfinding);
    box(sx, 1.98, -4.55, 1.54, 0.035, 0.035, M(0xffd34a, 0.4, 0.1, { emissive: 0xb17a18, emissiveIntensity: 0.4 }), false);
    sign(sx, 1.62, -4.54, 1.45, 0.47, side < 0 ? 'GATE A' : 'GATE B', '#f3f8fb', '#183b55', '#d1a947');

    // A compact terminal bench sits beyond the curb; its footprint does not intrude into the lot.
    const bx = side * 17.25, bz = 2.9;
    box(bx, 0.53, bz, 1.85, 0.14, 0.56, seat);
    box(bx, 0.98, bz + 0.23, 1.85, 0.76, 0.12, seat);
    for (const dx of [-0.68, 0.68]) {
      box(bx + dx, 0.29, bz, 0.12, 0.5, 0.48, aluminum);
      box(bx + dx, 0.76, bz + 0.2, 0.12, 0.72, 0.1, aluminum);
    }

    // Small parked baggage trolley adds airport detail while remaining on the sidewalk apron.
    const tx = side * 18.95, tz = -4.45;
    box(tx, 0.56, tz, 0.9, 0.09, 0.68, aluminum);
    for (const dx of [-0.34, 0.34]) {
      cyl(tx + dx, 0.22, tz + 0.27, 0.18, 0.18, 0.08, M(0x27313a, 0.76), 12).rotation.x = Math.PI / 2;
      cyl(tx + dx, 0.22, tz - 0.27, 0.18, 0.18, 0.08, M(0x27313a, 0.76), 12).rotation.x = Math.PI / 2;
    }
    box(tx, 0.92, tz - 0.28, 0.78, 0.62, 0.08, M(0x7c8990, 0.72, 0.18));
  }

  cyl(-12.5, 5.5, -15, 0.9, 1.2, 11, M(0xdde3e8, 0.5));   // control tower and jet: visible on tall screens
  box(-12.5, 11.4, -15, 3, 1.5, 3, M(0x6fa8c8, 0.2, 0.6, { emissive: 0x335a70, emissiveIntensity: 0.5 }));
  if (!reduceMotion) {
    // A single translucent flyover on the floor, underneath all painted bays.
    const silhouette = new THREE.Shape();
    const outline = [[0,-3],[.3,-2.5],[.34,-1],[3,.55],[3,1],[.3,.35],[.22,1.96],[1,2.65],[1,2.93],[0,2.64]];
    silhouette.moveTo(...outline[0]);
    for(const [x,z] of outline.slice(1)) silhouette.lineTo(x,z);
    for(const [x,z] of outline.slice(0,-1).reverse()) silhouette.lineTo(-x,z);
    const shadow = put(new THREE.Mesh(new THREE.ShapeGeometry(silhouette),
      new THREE.MeshBasicMaterial({color:0x0b1731,side:THREE.DoubleSide,transparent:true,depthWrite:false,opacity:.105})),0,-.055,0);
    shadow.name='terminal-flyover';
    shadow.rotation.set(-Math.PI/2,0,Math.atan2(10.5,-5));
    shadow.userData.staticBatchExclude=true;
    shadow.visible=false;
    tick=()=>{
      const t=(T+19)%34;
      shadow.visible=t<4;
      if(shadow.visible)shadow.position.set(-21+10.5*t,-.055,10-5*t);
    };
  }
  const jet = new THREE.Group();
  jet.position.set(6, 1.5, -17.5);
  root.add(jet);
  const jm = (geo, mt, x, y, z, rz = 0) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = true; jet.add(o); return o; };
  const white = M(0xf4f6f8, 0.4, 0.2);
  jm(new THREE.CylinderGeometry(0.9, 0.9, 12, 14), white, 0, 0, 0, Math.PI / 2);
  jm(new THREE.ConeGeometry(0.9, 1.8, 14), white, 6.9, 0, 0, -Math.PI / 2);
  jm(new THREE.BoxGeometry(2.6, 0.12, 10.5), white, 0.5, -0.2, 0);
  jm(new THREE.BoxGeometry(1.4, 2.2, 0.12), M(0x1d6fb8, 0.4), -5.4, 1.3, 0);
  jm(new THREE.BoxGeometry(1.0, 0.1, 3.6), white, -5.4, 0.4, 0);
  for (const z of [-2.6, 2.6]) jm(new THREE.CylinderGeometry(0.4, 0.4, 1.8, 12), M(0x9aa4ad, 0.3, 0.6), 1.2, -0.7, z, Math.PI / 2);
}

function oldTown() {
  const widths = [4.8, 5.1, 4.6, 5.3, 4.7, 5.4, 4.8, 5.2, 4.6, 5.1];
  const walls = [0xd8b38f, 0xd7d0b6, 0xc98d70, 0xe0c582, 0xb4bdab, 0xd6a087];
  const shops = { 1: 'CAFE', 3: 'THE INN', 5: 'BAKERY', 8: 'BOOKSHOP' };
  const shutters = [0x526653, 0x7a4c3e, 0x53677a, 0x6b5940];
  const darkWood = M(0x49352b, 0.8);
  const trim = M(0xeee0c4, 0.78);
  const glass = M(0x38494a, 0.22, 0.18, { emissive: 0xc58b50, emissiveIntensity: 0.22 });
  const stone = M(0x99866e, 0.92);
  const terracotta = M(0x814537, 0.88);
  const iron = M(0x303b37, 0.42, 0.65);
  let x = -24.8;

  const window = (cx, y, z, width, shutterColor, flowerColor) => {
    box(cx, y, z, width + 0.24, 1.42, 0.14, darkWood, false);
    box(cx, y, z + 0.09, width, 1.18, 0.05, glass, false);
    box(cx, y, z + 0.13, 0.07, 1.16, 0.08, trim, false);
    box(cx, y, z + 0.13, width, 0.07, 0.08, trim, false);
    for (const side of [-1, 1]) {
      box(cx + side * (width * 0.62), y, z + 0.08, width * 0.2, 1.38, 0.12, M(shutterColor, 0.8), false);
      box(cx + side * (width * 0.62), y - 0.88, z + 0.15, width * 0.24, 0.16, 0.36, darkWood, false);
      for (let i = 0; i < 3; i++) {
        ball(cx + side * (width * 0.62) + (i - 1) * 0.12, y - 0.7, z + 0.18, 0.12, M(flowerColor, 0.9), 1.2, 0.8, 0.75);
      }
    }
    box(cx, y - 0.72, z + 0.14, width + 0.32, 0.1, 0.22, trim, false);
  };

  widths.forEach((w, i) => {
    const h = 5.0 + ((i * 7) % 5) * 0.42, cx = x + w / 2;
    const front = -9.5, centerZ = -11.05;
    const wall = M(walls[i % walls.length], 0.88);
    box(cx, h / 2, centerZ, w, h, 3.1, wall);
    box(cx, 0.38, front + 0.02, w + 0.08, 0.76, 0.22, stone, false);
    box(cx, h - 0.06, front + 0.04, w + 0.16, 0.18, 0.28, trim, false);
    const roofRise = 1.25 + (i % 3) * 0.14;
    const roofAngle = Math.atan2(roofRise, w / 2);
    const roofSlope = Math.hypot(w / 2, roofRise);
    const leftRoof = box(cx - w / 4, h + roofRise / 2, centerZ, roofSlope, 0.18, 3.3, terracotta, false);
    const rightRoof = box(cx + w / 4, h + roofRise / 2, centerZ, roofSlope, 0.18, 3.3, terracotta, false);
    leftRoof.rotation.z = roofAngle;
    rightRoof.rotation.z = -roofAngle;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-w / 2, 0);
    gableShape.lineTo(w / 2, 0);
    gableShape.lineTo(0, roofRise);
    gableShape.closePath();
    const gable = put(new THREE.Mesh(new THREE.ShapeGeometry(gableShape), wall), cx, h, centerZ + 1.56);
    gable.castShadow = true;
    gable.receiveShadow = true;
    box(cx, h + 0.12, front + 0.12, w + 0.42, 0.2, 0.28, darkWood, false);

    const upperY = h * 0.66;
    window(cx - w * 0.23, upperY, front + 0.13, w * 0.27, shutters[i % shutters.length], [0xc65d43, 0xe8b84d, 0x9b6b9b][i % 3]);
    window(cx + w * 0.23, upperY, front + 0.13, w * 0.27, shutters[(i + 1) % shutters.length], [0xe8b84d, 0x9b6b9b, 0xc65d43][i % 3]);
    box(cx, 3.48, front + 0.12, 0.1, 0.45, 0.14, trim, false);

    if (shops[i]) {
      const signColor = i % 2 ? '#f3e5c7' : '#f7d888';
      const signBg = i % 2 ? '#49604f' : '#713f32';
      const shopSign = sign(cx, 2.72, front + 0.18, Math.min(2.9, w * 0.62), 0.62, shops[i], signColor, signBg, '#c6a66f');
      shopSign.rotation.z = 0;
      const doorX = cx - w * 0.27;
      box(doorX, 1.48, front + 0.15, 1.05, 2.5, 0.18, darkWood, false);
      box(doorX, 1.54, front + 0.26, 0.82, 2.13, 0.06, M(0x6b4632, 0.72), false);
      box(doorX + 0.23, 1.48, front + 0.3, 0.05, 1.95, 0.04, trim, false);
      ball(doorX + 0.34, 1.38, front + 0.36, 0.07, M(0xe4bd6d, 0.35, 0.72));

      const awning = M(i % 2 ? 0x49604f : 0xa74d3e, 0.8);
      box(cx + w * 0.2, 2.82, front + 0.58, w * 0.42, 0.12, 0.9, darkWood, false);
      for (let stripe = 0; stripe < 6; stripe++) {
        const awningX = cx + w * 0.2 - w * 0.21 + (stripe + 0.5) * (w * 0.42 / 6);
        box(awningX, 2.98, front + 0.58, w * 0.42 / 6 - 0.02, 0.22, 0.9, stripe % 2 ? trim : awning, false);
      }
      box(cx + w * 0.2, 2.86, front + 1.0, w * 0.42, 0.12, 0.14, awning, false);
      box(cx + w * 0.2, 1.42, front + 0.16, w * 0.42, 1.95, 0.1, darkWood, false);
      box(cx + w * 0.2, 1.45, front + 0.23, w * 0.37, 1.7, 0.05, glass, false);
      box(cx + w * 0.2, 1.45, front + 0.27, 0.07, 1.7, 0.05, trim, false);
    } else if (i !== 7) {
      const doorX = cx - w * 0.24;
      box(doorX, 1.35, front + 0.14, 1.05, 2.25, 0.18, darkWood, false);
      box(doorX, 1.4, front + 0.25, 0.82, 1.9, 0.06, M(0x704b36, 0.78), false);
      ball(doorX + 0.3, 1.32, front + 0.34, 0.06, M(0xe4bd6d, 0.35, 0.72));
      box(cx + w * 0.2, 1.55, front + 0.14, w * 0.38, 2.0, 0.16, darkWood, false);
      box(cx + w * 0.2, 1.58, front + 0.24, w * 0.32, 1.72, 0.05, glass, false);
    }
    x += w;
  });
  entrance(-9.52);

  // The perimeter plaza continues beyond the parking kerb as a pedestrian street.
  const paving = M(0xb8a68d, 0.94);
  flatPlane(0, -0.245, 12.35, 31.0, 5.0, paving);
  for (const z of [9.9, 14.8]) box(0, -0.19, z, 30.8, 0.12, 0.16, stone, false);
  for (const side of [-1, 1]) {
    const sx = side * 17.45;
    flatPlane(sx, -0.245, 0, 4.6, 30.8, paving);
    box(side * 15.18, -0.19, 0, 0.18, 0.12, 30.5, stone, false);
    for (const z of [-8, -1, 6]) {
      lamp(side * 17.25, z, 3.4, 0xffd18b, 2.5);
      box(side * 20.0, 0.32, z, 1.45, 0.58, 1.45, stone, false);
      box(side * 20.0, 0.65, z, 1.22, 0.12, 1.22, M(0x534539, 0.95), false);
      cyl(side * 20.0, 1.28, z, 0.12, 0.16, 1.25, M(0x71533c, 0.92), 8);
      for (let leaf = 0; leaf < 5; leaf++) {
        const a = leaf * Math.PI * 0.4;
        ball(side * 20.0 + Math.cos(a) * 0.48, 2.05 + (leaf % 2) * 0.2, z + Math.sin(a) * 0.48, 0.56, M(leaf % 2 ? 0x64784f : 0x78845a, 0.95), 1.15, 0.95, 1.0);
      }
      ball(side * 20.0, 2.35, z, 0.56, M(0x718054, 0.95), 1.1, 1.0, 1.0);
    }
  }

  const benchWood = M(0x76513a, 0.8);
  for (const bx of [-11.4, 11.4]) {
    for (const plank of [-0.22, 0, 0.22]) box(bx, 0.52, 12.4 + plank, 2.0, 0.09, 0.16, benchWood, false);
    box(bx, 1.02, 12.82, 2.0, 0.78, 0.1, benchWood, false);
    for (const legX of [-0.72, 0.72]) {
      box(bx + legX, 0.32, 12.4, 0.12, 0.64, 0.12, iron, false);
      box(bx + legX, 0.8, 12.82, 0.12, 0.64, 0.12, iron, false);
    }
  }
  for (const bx of [-6.6, 6.6]) {
    box(bx, 0.34, 12.4, 1.15, 0.66, 1.15, stone, false);
    box(bx, 0.69, 12.4, 0.98, 0.08, 0.98, darkWood, false);
    for (let flower = 0; flower < 7; flower++) {
      const a = flower / 7 * Math.PI * 2;
      ball(bx + Math.cos(a) * 0.3, 0.92 + (flower % 2) * 0.12, 12.4 + Math.sin(a) * 0.3, 0.17, M([0xc65d43, 0xe8b84d, 0x9b6b9b][flower % 3], 0.9));
    }
  }

  for (let i = 0; i < 24; i++) glow(-14 + i * 1.2, 4.0 - 0.4 * Math.sin(i / 23 * Math.PI * 3), -9.05, 0.8, 0xffd27a, 0.72);
  for (const lx of [-14.6, -4, 4.5, 14.6]) lamp(lx, -8.2, 3.2, 0xffc477, 2.8);
  // Venue dressing is fixed in place and lit by the scene; exclude it from the
  // dynamic shadow pass, which should only track cars and people during play.
  root.traverse((object) => { if (object.isMesh) object.castShadow = false; });
  batchStaticMeshes(root);
  batchStaticGlows(root);
}

function gala() {
  const gold = M(0xd6b674, 0.3, 0.7, { emissive: 0x5a431e, emissiveIntensity: 0.3 });
  commercialBuilding('building-j.glb', -14.5, -17.3, 8.5, 0);
  commercialBuilding('building-m.glb', -5.0, -18.2, 8.0, 0);
  commercialBuilding('building-n.glb', 4.5, -17.7, 9.2, 0);
  commercialBuilding('building-k.glb', 15.0, -17.3, 8.0, 0);
  commercialBuilding('building-skyscraper-a.glb', -23.2, -20.0, 12.5, 0);
  commercialBuilding('building-skyscraper-b.glb', 23.2, -20.0, 12.5, 0);
  for (const x of [-13.5, -6.5, 6.5, 13.5]) cyl(x, 3.2, -9.7, 0.28, 0.3, 6.4, gold);
  box(0, 6.4, -9.8, 24.4, 0.35, 0.6, gold);
  box(0, 0.25, -9.8, 24.4, 0.3, 0.6, gold);
  sign(0, 5.0, -9.6, 9, 1.7, 'THE GALA', '#ffe08a', '#0b3229', '#d6b674');
  const carpet = M(0x104737, 0.9);
  const velvet = M(0x8e182e, 0.72);
  flatPlane(0, 0.03, -8.5, 28, 1.4, carpet);
  box(0, 0.04, -7.78, 28, 0.03, 0.08, gold, false);
  box(0, 0.04, -9.22, 28, 0.03, 0.08, gold, false);
  for (const side of [-1, 1]) {
    const ropeZ = -8.5 + side * 0.72;
    const positions = [];
    for (let px = -13; px <= 13; px += 2.2) {
      if (Math.abs(px - 10.5) < 1.2) continue;
      cyl(px, 0.45, ropeZ, 0.05, 0.05, 0.9, gold, 8);
      ball(px, 0.95, ropeZ, 0.08, gold);
      positions.push(px);
    }
    for (let i = 0; i < positions.length - 1; i++) {
      if (Math.abs((positions[i] + positions[i + 1]) / 2 - 10.5) < 1.6) continue;
      box((positions[i] + positions[i + 1]) / 2, 0.68, ropeZ, positions[i + 1] - positions[i], 0.065, 0.065, velvet, false);
    }
  }

  const urnGold = M(0xb78a47, 0.34, 0.68);
  const flowerColors = [0xffe6cf, 0xd94a5c, 0xffc247, 0xf3eeee];
  for (const [x, z] of [[-14.4, -8.5], [14.4, -8.5], [-14.4, 11.6], [14.4, 11.6]]) {
    cyl(x, 0.12, z, 0.55, 0.58, 0.24, urnGold, 12);
    cyl(x, 0.52, z, 0.43, 0.3, 0.62, urnGold, 12);
    cyl(x, 0.88, z, 0.31, 0.42, 0.16, gold, 12);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      ball(x + Math.cos(a) * 0.34, 1.2 + (i % 3) * 0.08, z + Math.sin(a) * 0.34, 0.2, M(flowerColors[i % flowerColors.length], 0.72), 1.0, 0.82, 1.0);
    }
    ball(x, 1.38, z, 0.2, M(0xffe6cf, 0.72));
  }

  entrance(-10.06);
  for (const x of [-9, -3, 3, 9]) glow(x, 4.3, -9.4, 2.6, 0xffd890, 0.7);
  const beams = [];   // searchlights sweeping the sky
  for (const [bx, base] of [[-14.5, -0.25], [14.5, 0.25]]) {
    const g = new THREE.CylinderGeometry(0.15, 1.3, 26, 16, 1, true);
    g.translate(0, 13, 0);
    const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    o.raycast = () => {};
    put(o, bx, 0.2, -9);
    o.userData.base = base;
    o.userData.staticBatchExclude = true;
    beams.push(o);
  }
  if(!reduceMotion) tick = () => beams.forEach((b, i) => { b.rotation.z = b.userData.base + Math.sin(T * 0.7 + i * 2) * 0.28; b.rotation.x = Math.sin(T * 0.5 + i) * 0.15; });
}

function lodge() {
  box(0, 2.0, -12.4, 20, 4.0, 4.4, M(0x5a3a22, 0.9));
  for (let j = 0; j < 7; j++) box(0, 0.3 + j * 0.55, -10.17, 20, 0.06, 0.08, M(0x3a2414, 0.9), false);
  facade(-4.5, 2.2, -10.14, 7, 1.7, 4, 1, { bg: '#241608', lit: '#ffb860', p: 1, seed: 3 });
  facade(3.5, 2.2, -10.14, 5, 1.7, 3, 1, { bg: '#241608', lit: '#ffb860', p: 1, seed: 8 });
  roof(0, 4.0, -12.4, 3.4, 2.4, 21, M(0x2c3a36, 0.9));
  box(-6, 6.3, -12.6, 1, 3, 1, M(0x6a6a66, 0.9));
  sign(-1, 3.5, -9.1, 4, 0.8, 'ALPINE LODGE', '#ffe3b0', '#3a2414', '#d6b674');
  entrance(-10.18);
  flurries();
  const snow = M(0xcce1f2, .94);
  for(const [x,z,h] of [[-16.3,-4,4.4],[16.3,-2,4.6],[-16.3,3,4.8],[16.3,4.5,4.4]]){
    for(let i=0;i<3;i++)cone(x,.6+h*(.36+i*.26),z,.98-i*.236,h*.36,snow,9);
  }
  for (const [x, z, h] of [[-15, -9.5, 5], [-12.8, -9.8, 4.4], [13, -9.6, 4.6], [15.2, -9.3, 5.2], [-16.3, -4, 4.4], [16.3, -2, 4.6], [-16.3, 3, 4.8], [16.3, 4.5, 4.4]]) pine(x, z, h);
  for (const [x, r, h] of [[-12, 9, 11], [4, 11, 13], [18, 8, 10]]) {   // mountains on tall screens
    cone(x, h / 2, -28, r, h, M(0x7e8e98, 1), 7);
    cone(x, h - 1.4, -28, r * 0.28, 2.8, M(0xf2f6f8, 0.9), 7);
  }
  for (const lx of [-14.6, -5.5, 5.5, 14.6]) lamp(lx, -8.4, 3.0, 0xffa860, 3);
}

function finale() {
  const gold = 0xffd27a;
  const skyline = [
    ['building-skyscraper-a.glb', -16.2, -6.5, 8],
    ['building-skyscraper-b.glb', -16.2, 1.5, 10],
    ['building-skyscraper-d.glb', 16.2, -6.5, 8],
    ['building-skyscraper-e.glb', 16.2, 1.5, 10],
  ];
  skyline.forEach(([asset, x, z, height]) => commercialBuilding(asset, x*1.106, z, height));

  const rail = M(0x7785a0, 0.42, 0.62);
  for (const side of [-1, 1]) {
    const x = side * 15.58;
    box(x, 1.12, -0.5, 0.12, 0.1, 19.8, rail, false);
    box(x, 0.56, -0.5, 0.1, 0.08, 19.8, rail, false);
    for (let z = -10.0; z <= 9; z += 2.8) box(x, 0.62, z, 0.1, 1.24, 0.1, rail, false);
  }
  box(0, 1.12, 10.22, 30.8, 0.1, 0.12, rail, false);
  box(0, 0.56, 10.22, 30.8, 0.08, 0.1, rail, false);
  for (let x = -15.0; x <= 15; x += 2.8) box(x, 0.62, 10.22, 0.1, 1.24, 0.1, rail, false);
  for (const x of [-15.58, 15.58]) {
    ball(x, 1.35, 10.22, 0.13, E(0xff526f, 1.8));
    glow(x, 1.4, 10.22, 1.8, 0xff526f, 0.6);
  }
  ball(-14, 19, -30, 2.6, E(0xdfe8ff, 1));   // the moon
  for (let x = -13; x <= 13; x += 1.3) glow(x, 4.3, -8.1, 0.8, gold, 0.8);   // festival lights along the canopy
  if (reduceMotion) return;
  const fw = [];
  let nextFw = 0.5;
  tick = (dt) => {
    nextFw -= dt;
    if (nextFw <= 0 && fw.length < 60) {
      nextFw = 1.6 + Math.random() * 1.8;
      const cx = -14 + Math.random() * 28, cy = 12 + Math.random() * 6, col = pick([0xffd27a, 0xff7ad0, 0x7ad8ff, 0xa0ff9a]);
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gTex, color: col, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.scale.set(0.7, 0.7, 1);
        s.raycast = () => {};
        put(s, cx, cy, -22);
        fw.push({ s, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, life: 1.6 });
      }
    }
    for (let i = fw.length - 1; i >= 0; i--) {
      const f = fw[i];
      f.life -= dt;
      if (f.life <= 0) { root.remove(f.s); f.s.material.dispose(); fw.splice(i, 1); continue; }
      f.vy -= 2 * dt;
      f.s.position.x += f.vx * dt;
      f.s.position.y += f.vy * dt;
      f.s.material.opacity = f.life / 1.6 * 0.9;
    }
  };
}

const BUILD = { 2: seaside, 3: casino, 4: buildingSite, 5: opera, 6: airport, 7: oldTown, 8: gala, 9: lodge, 10: finale };

/* ---------- public API ---------- */
// Sets the venue for a shift id (null / unknown = the Nocturne Hotel). Cheap when the venue does not change.
import { dressLighting } from './car-visuals.js';

// Reflected light from the sky and the venue's key feature, in linear RGB.
const reflections = [
  null,
  [[.42,.74,1],[1,.65,.28]], [[.48,.85,1],[1,.86,.53]],
  [[.07,.76,1],[1,.08,.52]], [[.61,.77,.88],[1,.53,.12]],
  [[.64,.75,.97],[1,.46,.23]], [[.47,.79,1],[.45,.94,1]],
  [[.91,.75,.60],[1,.51,.19]], [[.26,.86,.70],[1,.77,.27]],
  [[.61,.84,1],[.49,.72,1]], [[.22,.44,1],[1,.18,.65]],
];

export function applyVenue(id = 1) {
  if (!rig.hemi || !surf.ground) return;
  const key = VENUES[id] ? id : 1;
  if (key === built) return;
  built = key;
  dressLighting(...reflections[key]);
  const generation = ++textureGeneration;
  const v = VENUES[key];
  reset();
  scene.background.set(v.bg);
  scene.fog.color.set(v.fog[0]);
  scene.fog.density = v.fog[1];
  renderer.toneMappingExposure = v.exposure;
  rig.hemi.color.setHex(v.hemi[0]);
  rig.hemi.groundColor.setHex(v.hemi[1]);
  rig.hemi.intensity = v.hemi[2];
  rig.moon.color.setHex(v.moon[0]);
  rig.moon.intensity = v.moon[1];
  rig.moon.position.set(...v.moon[2]);
  [rig.hotel, rig.warm, rig.cool].forEach((l, i) => { l.color.setHex(v.lights[i][0]); l.intensity = v.lights[i][1]; });
  if (groundTex) { groundTex.dispose(); groundTex = null; }
  if (lotNormalTex) { lotNormalTex.dispose(); lotNormalTex = null; }
  if (lotRoughnessTex) { lotRoughnessTex.dispose(); lotRoughnessTex = null; }
  if (groundNormalTex) { groundNormalTex.dispose(); groundNormalTex = null; }
  if (groundRoughnessTex) { groundRoughnessTex.dispose(); groundRoughnessTex = null; }
  surf.ground.map = null;
  surf.ground.normalMap = null;
  surf.ground.roughnessMap = null;
  surf.ground.normalScale.set(1, 1);
  surf.ground.color.setHex(v.ground);
  const a = surf.asphalt, ap = v.asphalt;
  if (lotTex) { lotTex.dispose(); lotTex = null; }
  a.map = null;
  a.normalMap = null;
  a.roughnessMap = null;
  a.normalScale.set(1, 1);
  if (key === 8) {
    lotTex = galaMarbleMap('Color', 31 / 8, 22 / 8, (texture) => {
      if (generation !== textureGeneration) { texture.dispose(); return; }
      a.map = texture;
      groundTex = texture.clone();
      groundTex.repeat.set(52 / 8, 42 / 8);
      groundTex.needsUpdate = true;
      surf.ground.map = groundTex;
      surf.ground.needsUpdate = true;
      a.needsUpdate = true;
    }, true);
    lotNormalTex = galaMarbleMap('NormalGL', 31 / 8, 22 / 8, (texture) => {
      if (generation !== textureGeneration) { texture.dispose(); return; }
      a.normalMap = texture;
      a.needsUpdate = true;
    });
    lotRoughnessTex = galaMarbleMap('Roughness', 31 / 8, 22 / 8, (texture) => {
      if (generation !== textureGeneration) { texture.dispose(); return; }
      a.roughnessMap = texture;
      a.needsUpdate = true;
    });
    a.normalScale.set(0.08, 0.08);
    a.color.setHex(0x194b48);
    surf.ground.color.setHex(0x132c2c);
  } else if (ap.tex) {
    lotTex = key <= 2 ? forecourtTexture(key === 2)
      : [4,6,7].includes(key) ? districtSurface(key) : lotTexture(ap.tex);
    a.map = lotTex;
    a.color.setHex(0xffffff);
    if (key === 2) {
      groundTex = lotTexture('sand', 52, 42);
      surf.ground.map = groundTex;
      surf.ground.color.setHex(0xffffff);
    } else if (key === 7 || key === 8) {
      groundTex = lotTexture(ap.tex, 52, 42);
      surf.ground.map = groundTex;
      surf.ground.color.setHex(0xffffff);
    }
  } else if (key === 9) {
    const assignStormMap = (path, target, repeats, color = false) => venueSurfaceMap('ambientcg-storm', path, repeats[0], repeats[1], (texture) => {
      if (generation !== textureGeneration) { texture.dispose(); return; }
      target(texture);
      a.needsUpdate = true;
      surf.ground.needsUpdate = true;
    }, color);
    lotTex = assignStormMap('Asphalt001_1K-JPG_Color.jpg', (texture) => { a.map = texture; }, [31 / 8, 22 / 8], true);
    lotNormalTex = assignStormMap('Asphalt001_1K-JPG_NormalGL.jpg', (texture) => { a.normalMap = texture; }, [31 / 8, 22 / 8]);
    lotRoughnessTex = assignStormMap('Asphalt001_1K-JPG_Roughness.jpg', (texture) => { a.roughnessMap = texture; }, [31 / 8, 22 / 8]);
    groundTex = assignStormMap('Snow001_1K-JPG_Color.jpg', (texture) => { surf.ground.map = texture; }, [52 / 18, 42 / 18], true);
    groundNormalTex = assignStormMap('Snow001_1K-JPG_NormalGL.jpg', (texture) => { surf.ground.normalMap = texture; }, [52 / 18, 42 / 18]);
    groundRoughnessTex = assignStormMap('Snow001_1K-JPG_Roughness.jpg', (texture) => { surf.ground.roughnessMap = texture; }, [52 / 18, 42 / 18]);
    a.color.setHex(0x71828c);
    a.normalScale.set(0.095, 0.095);
    surf.ground.color.setHex(0xd4e1eb);
    surf.ground.normalScale.set(0.12, 0.12);
  } else if (key === 10) {
    const lotRepeat = [31 / 2.2, 22 / 1.1];
    const groundRepeat = [52 / 2.2, 42 / 1.1];
    const assignFinaleMap = (name, setLot, setGround, color = false) => venueSurfaceMap('ambientcg-finale', name, lotRepeat[0], lotRepeat[1], (texture) => {
      if (generation !== textureGeneration) { texture.dispose(); return; }
      setLot(texture);
      const groundTexture = texture.clone();
      groundTexture.repeat.set(groundRepeat[0], groundRepeat[1]);
      groundTexture.needsUpdate = true;
      setGround(groundTexture);
      a.needsUpdate = true;
      surf.ground.needsUpdate = true;
    }, color);
    lotTex = districtSurface(10);
    a.map = lotTex;
    lotNormalTex = assignFinaleMap('Concrete034_1K-JPG_NormalGL.jpg', (texture) => { a.normalMap = texture; }, (texture) => { surf.ground.normalMap = texture; });
    lotRoughnessTex = assignFinaleMap('Concrete034_1K-JPG_Roughness.jpg', (texture) => { a.roughnessMap = texture; }, (texture) => { surf.ground.roughnessMap = texture; });
    a.color.setHex(0xffffff);
    a.normalScale.set(0.12, 0.12);
    surf.ground.color.setHex(0x35415c);
    surf.ground.normalScale.set(0.08, 0.08);
  } else a.color.setHex(ap.color);
  surf.ground.roughness = key === 8 ? 0.62 : key === 10 ? 0.88 : 0.95;
  surf.ground.needsUpdate = true;
  a.roughness = ap.rough;
  a.metalness = ap.metal;
  a.needsUpdate = true;
  shell.visible = !!v.shell;
  root = new THREE.Group();
  root.userData.drawCategory = 'venue';
  scene.add(root);
  if (gTex) gTex.dispose();
  gTex = glowTexture();
  T = 0;
  DOOR.z = -9.08;   // the hotel's door; the other venues' entrance() moves it
  if (key === 1) nocturneSideDressing();
  if (BUILD[key]) BUILD[key]();
  if (key <= 2) dressForecourt(key === 2);
  if ([4,6,7,10].includes(key)) districtDetails(key);
  if ([3,5,8,9].includes(key)) nightDetails(key);

  // Most venue dressing is static. Merge compatible boxes and glow sprites once
  // at venue creation, rather than submitting a draw for each small decoration.
  // Animated beams are meshes with non-box geometry; fireworks are added later.
  root.traverse((object) => {
    if (object.isMesh) object.castShadow = false;
  });
  batchStaticMeshes(root);
  batchStaticGlows(root);
}

// Per-frame animation for the current venue (neon flicker, searchlights, fireworks). Called while a shift runs.
export function updateVenue(dt) {
  if (!tick) return;
  T += dt;
  tick(dt);
}
