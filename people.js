// People (valet, guests, rival, doorman, dog), the drop-off / pick-up rings and the guide arrow.
import * as THREE from 'three';
import { CAR_BODY_OFFSETS, CAR_BODY_RADIUS, circleVsCollider, circleVsParkingBox, separationNormal } from './collision.js';
import { SHADOW_GEO, SHADOW_MAT } from './cars.js';
import { arrivalPath, BOUNDS, BUILDING_MIN_Z, DROPOFF, HANDOFF, HATS, OUTFITS, PARKED_HALF, SPAWN, WALK_Z } from './config.js';
import { audio, bubble, lastBubble, scene, worldToScreen } from './core.js';
import { addBond, addCoins, bondOf, equippedCompanion, equippedItem } from './progress.js';
import { bondTier, companionById } from './economy.js';
import { puff } from './fx.js';
import { cars, G, rush, slots, tutorial } from './state.js';
import { addTextTexture } from './world.js';

const SKIN_TONES = [0xf1c8a0, 0xd9a273, 0xb07a52, 0x8a5a3c, 0x5d3a26];

const HAIR_TONES = [0x1c1410, 0x3a2416, 0x6b4a2a, 0xb08a4a, 0x8c8c90, 0x7a2a1e];

const COAT_TONES = [0x6e3b4a, 0x2f4f6e, 0x7a6a3c, 0x3d5b4a, 0x58406e, 0x8a4a3a, 0x30343a, 0xc2b8a2];

const PANT_TONES = [0x20262c, 0x3a3328, 0x2b3a4a, 0x4a4a4a];

const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Geometry and materials are shared by every figure, so removing a figure never disposes anything.
const FIG = {
  head: new THREE.SphereGeometry(0.15, 16, 12),
  hair: new THREE.SphereGeometry(0.162, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
  torso: new THREE.CapsuleGeometry(0.15, 0.2, 4, 12),
  arm: new THREE.CapsuleGeometry(0.045, 0.22, 4, 8),
  leg: new THREE.CapsuleGeometry(0.065, 0.24, 4, 8),
  hand: new THREE.SphereGeometry(0.05, 8, 6),
  shoe: new THREE.BoxGeometry(0.12, 0.06, 0.2),
  skirt: new THREE.CylinderGeometry(0.15, 0.23, 0.26, 14),
  capTop: new THREE.CylinderGeometry(0.15, 0.17, 0.09, 16),
  capBand: new THREE.CylinderGeometry(0.172, 0.172, 0.025, 16),
  brim: new THREE.BoxGeometry(0.2, 0.025, 0.13),
  hatBrim: new THREE.CylinderGeometry(0.26, 0.26, 0.02, 20),
  hatCrown: new THREE.CylinderGeometry(0.14, 0.16, 0.12, 16),
  belt: new THREE.BoxGeometry(0.36, 0.045, 0.25),
  button: new THREE.SphereGeometry(0.025, 8, 6),
  bag: new THREE.BoxGeometry(0.1, 0.24, 0.3),
  hatBrimS: new THREE.CylinderGeometry(0.2, 0.2, 0.02, 18),
  topCrown: new THREE.CylinderGeometry(0.12, 0.13, 0.2, 16),
  beret: new THREE.SphereGeometry(0.19, 14, 8),
  crownBase: new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16),
  spike: new THREE.ConeGeometry(0.035, 0.09, 6),
  dogBody: new THREE.BoxGeometry(0.16, 0.14, 0.34),
  dogHead: new THREE.BoxGeometry(0.12, 0.11, 0.13),
  dogTail: new THREE.BoxGeometry(0.03, 0.03, 0.14),
  dogLeg: new THREE.BoxGeometry(0.04, 0.14, 0.04),
  petBody: new THREE.SphereGeometry(0.22, 10, 8),
  petHead: new THREE.SphereGeometry(0.17, 10, 8),
  petMuzzle: new THREE.SphereGeometry(0.095, 8, 6),
  petEye: new THREE.SphereGeometry(0.035, 8, 6),
  petEar: new THREE.ConeGeometry(0.085, 0.2, 5),
  petLeg: new THREE.CapsuleGeometry(0.045, 0.13, 2, 5),
  petTail: new THREE.CylinderGeometry(0.035, 0.06, 0.34, 6),
  petWing: new THREE.SphereGeometry(0.13, 8, 6),
  petBeak: new THREE.ConeGeometry(0.07, 0.14, 5),
  petFoot: new THREE.CylinderGeometry(0.025, 0.025, 0.1, 5),
  petRobotBody: new THREE.BoxGeometry(0.3, 0.27, 0.28),
  petRobotFace: new THREE.BoxGeometry(0.18, 0.1, 0.035),
  petAntenna: new THREE.CylinderGeometry(0.018, 0.018, 0.13, 5),
  dogBedBase: new THREE.BoxGeometry(1.24, 0.13, 0.94),
  dogBedPad: new THREE.BoxGeometry(1.04, 0.14, 0.72),
  dogBedSide: new THREE.BoxGeometry(0.15, 0.19, 0.78),
  dogBedEnd: new THREE.BoxGeometry(0.92, 0.17, 0.13),
  dogBedMark: new THREE.SphereGeometry(0.075, 10, 8),
  dogBedBone: new THREE.BoxGeometry(0.16, 0.045, 0.1),
};

const figMats = new Map();

const figMat = (hex) => {
  let m = figMats.get(hex);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 }); figMats.set(hex, m); }
  return m;
};

// A small procedural dog (same pose interface as a person: legs swing when it walks).
function makeDog() {
  const fur = pick([0x8a5a3c, 0xd9c7a0, 0x3a2a20, 0xb07a52]);
  const root = new THREE.Group();
  const upper = new THREE.Group();
  root.add(upper);
  const add = (geo, x, y, z, parent = upper) => {
    const m = new THREE.Mesh(geo, figMat(fur));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.raycast = () => {};
    parent.add(m);
    return m;
  };
  add(FIG.dogBody, 0, 0.2, 0);
  add(FIG.dogHead, 0, 0.3, 0.2);
  add(FIG.dogTail, 0, 0.27, -0.2).rotation.x = -0.6;
  const legF = new THREE.Group();
  legF.position.set(0, 0.16, 0.1);
  add(FIG.dogLeg, -0.05, -0.08, 0, legF);
  add(FIG.dogLeg, 0.05, -0.08, 0, legF);
  const legB = new THREE.Group();
  legB.position.set(0, 0.16, -0.1);
  add(FIG.dogLeg, -0.05, -0.08, 0, legB);
  add(FIG.dogLeg, 0.05, -0.08, 0, legB);
  root.add(legF, legB);
  return { role: 'dog', root, upper, legL: legF, legR: legB, armL: new THREE.Group(), armR: new THREE.Group(), bag: null };
}

function buildCompanion(species) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const add = (geo, color, x, y, z, parent = body) => {
    const mesh = new THREE.Mesh(geo, figMat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.raycast = () => {};
    parent.add(mesh);
    return mesh;
  };
  const black = 0x172027, cream = 0xffe7bd;
  const rig = { root, body, species, tail: null, wings: [], legs: [], hover: species === 'robot', phase: Math.random() * 8, action: 'follow', actionTime: 0, decisionTime: 2 + Math.random() * 3, goal: null, yaw: 0, speed: 0 };

  if (species === 'dog') {
    root.position.set(0, 0.02, 0);
    const fur = 0xc99150, cream = 0xf2dda9, black = 0x241b16;
    add(FIG.petBody, fur, 0, 0.2, 0).scale.set(0.95, 0.8, 1.25);
    add(FIG.petBody, cream, 0, 0.14, 0.08).scale.set(0.66, 0.55, 0.94);
    const head = new THREE.Group();
    head.position.set(0, 0.32, 0.17);
    body.add(head);
    rig.head = head;
    add(FIG.petHead, fur, 0, 0.04, 0.05, head).scale.set(0.98, 0.86, 0.92);
    add(FIG.petMuzzle, cream, 0, -0.045, 0.16, head).scale.set(0.9, 0.52, 1.18);
    add(FIG.petMuzzle, black, 0, -0.015, 0.28, head).scale.set(0.36, 0.3, 0.38);
    for (const side of [-1, 1]) {
      add(FIG.petEye, black, side * 0.075, 0.09, 0.115, head).scale.set(0.5, 0.7, 0.4);
      const ear = add(FIG.petEar, 0x704224, side * 0.12, 0.13, -0.01, head);
      ear.rotation.z = side * -0.18;
      ear.scale.set(0.78, 1.05, 0.7);
    }
    const collar = add(new THREE.BoxGeometry(0.22, 0.05, 0.08), 0x4a9bb4, 0, 0.29, 0.12);
    collar.rotation.x = -0.1;
    add(FIG.petEye, 0xffc247, 0, 0.26, 0.17).scale.setScalar(0.42);
    const tail = new THREE.Group();
    tail.position.set(0, 0.26, -0.18);
    body.add(tail);
    add(FIG.petTail, fur, 0, 0.04, -0.13, tail).rotation.x = Math.PI / 2;
    rig.tail = tail;
    for (const side of [-1, 1]) for (const z of [-0.12, 0.13]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.12, 0.13, z);
      add(FIG.petLeg, fur, 0, -0.07, 0, leg).scale.set(0.85, 0.9, 0.85);
      body.add(leg);
      rig.legs.push(leg);
    }
    return rig;
  }

  if (species === 'parrot') {
    root.position.set(0, 0.94, 0);
    const green = 0x36a878;
    add(FIG.petBody, green, 0, 0.02, 0).scale.set(0.78, 1.05, 0.72);
    add(FIG.petHead, 0x40bf83, 0, 0.19, 0.12).scale.set(0.78, 0.82, 0.8);
    add(FIG.petBeak, 0xf7bd3c, 0, 0.13, 0.28).rotation.x = Math.PI / 2;
    add(FIG.petEye, 0xffffff, -0.075, 0.23, 0.22);
    add(FIG.petEye, 0xffffff, 0.075, 0.23, 0.22);
    add(FIG.petEye, black, -0.075, 0.23, 0.25).scale.setScalar(0.45);
    add(FIG.petEye, black, 0.075, 0.23, 0.25).scale.setScalar(0.45);
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.14, 0.03, 0);
      add(FIG.petWing, side < 0 ? 0x20845f : 0x28a878, 0, 0, 0, wing).scale.set(0.7, 0.9, 0.5);
      body.add(wing);
      rig.wings.push(wing);
    }
    add(FIG.petTail, 0x2875b4, -0.04, -0.09, -0.19).rotation.x = Math.PI / 3;
    for (const side of [-1, 1]) add(FIG.petFoot, 0xf08a32, side * 0.055, -0.08, 0.04);
    return rig;
  }

  if (species === 'robot') {
    root.position.set(0, 0.32, 0);
    add(FIG.petRobotBody, 0x8babb9, 0, 0, 0).scale.set(1, 0.92, 0.92);
    add(FIG.petRobotFace, 0x173b4d, 0, 0.015, 0.155);
    add(FIG.petEye, 0x67e6ff, -0.045, 0.02, 0.18).scale.set(0.55, 0.65, 0.4);
    add(FIG.petEye, 0x67e6ff, 0.045, 0.02, 0.18).scale.set(0.55, 0.65, 0.4);
    add(FIG.petAntenna, 0xd7e8ef, 0, 0.2, 0);
    add(FIG.petEye, 0xffc247, 0, 0.275, 0).scale.setScalar(0.75);
    add(FIG.petTail, 0x58788a, 0, -0.17, -0.12).rotation.x = Math.PI / 2;
    return rig;
  }

  root.position.set(0, 0.02, 0);
  const isFox = species === 'fox';
  const isCat = species === 'cat';
  const fur = isFox ? 0xd66f32 : isCat ? 0x73818a : 0xc99150;
  const head = isFox ? 0xe17b3d : isCat ? 0x8c9aa1 : 0xd7a95f;
  const belly = isFox ? cream : isCat ? 0xdce4e4 : 0xf2dda9;
  add(FIG.petBody, fur, 0, 0.2, 0).scale.set(0.95, 0.8, 1.25);
  add(FIG.petBody, belly, 0, 0.13, 0.07).scale.set(0.68, 0.57, 0.96);
  const headPivot = new THREE.Group();
  body.add(headPivot);
  rig.head = headPivot;
  add(FIG.petHead, head, 0, 0.35, 0.2, headPivot).scale.set(isFox ? 0.9 : 1, 0.95, 1.05);
  add(FIG.petMuzzle, isFox ? cream : belly, 0, 0.27, 0.34, headPivot).scale.set(isFox ? 0.95 : 0.82, 0.58, isFox ? 1.35 : 0.9);
  add(FIG.petEye, black, -0.075, 0.39, 0.34, headPivot).scale.set(0.55, 0.75, 0.45);
  add(FIG.petEye, black, 0.075, 0.39, 0.34, headPivot).scale.set(0.55, 0.75, 0.45);
  const earGeo = isCat || isFox ? FIG.petEar : FIG.petWing;
  const earColor = isFox ? 0xb54e2f : fur;
  for (const side of [-1, 1]) {
    const ear = add(earGeo, earColor, side * 0.11, isCat || isFox ? 0.52 : 0.43, 0.17, headPivot);
    if (isCat || isFox) ear.rotation.z = side * -0.2;
    else ear.scale.set(0.62, 0.9, 0.45);
    for (const z of [-0.13, 0.14]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.13, 0.1, z);
      add(FIG.petLeg, fur, 0, -0.035, 0, leg).scale.set(0.8, 0.85, 0.8);
      body.add(leg);
      rig.legs.push(leg);
    }
  }
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.25, -0.18);
  body.add(tailPivot);
  add(FIG.petTail, isFox ? 0xe5d5ba : fur, 0, 0, -0.13, tailPivot).rotation.x = Math.PI / 2;
  if (isFox) add(FIG.petMuzzle, cream, 0, 0, -0.29, tailPivot).scale.set(0.48, 0.48, 0.48);
  rig.tail = tailPivot;
  return rig;
}

const NECK = { dog: [0, 0.27, 0.14], cat: [0, 0.29, 0.16], fox: [0, 0.29, 0.16], parrot: [0, 0.1, 0.1], robot: [0, 0.13, 0.02] };
const CROWN = { dog: [0, 0.49, 0.2], cat: [0, 0.64, 0.2], fox: [0, 0.64, 0.2], parrot: [0, 0.33, 0.12], robot: [0, 0.34, 0] };
let collarGeo = null, partyHatGeo = null;

function dressCompanion(rig, tier) {
  if (tier >= 2) {
    collarGeo ||= new THREE.TorusGeometry(0.1, 0.02, 6, 18);
    const collar = new THREE.Mesh(collarGeo, figMat(0xffc247));
    collar.position.set(...NECK[rig.species]); collar.rotation.x = Math.PI / 2 - 0.25;
    collar.castShadow = true; collar.raycast = () => {}; rig.body.add(collar);
  }
  if (tier >= 3) {
    partyHatGeo ||= new THREE.ConeGeometry(0.075, 0.18, 10);
    const hat = new THREE.Mesh(partyHatGeo, figMat(0xff6fa8));
    hat.position.set(...CROWN[rig.species]); hat.rotation.z = 0.15;
    hat.castShadow = true; hat.raycast = () => {}; rig.body.add(hat);
  }
}

function makeCompanion(species, id) {
  const rig = buildCompanion(species);
  const data = companionById(id);
  Object.assign(rig, { id, sfx: data?.sfx || null, tier: bondTier(bondOf(id)), reactCd: 0, petCd: 0, mode: 'roam', action: 'wander', actionTime: 0, decisionTime: 0.2 + Math.random() * 0.3, goal: null, yaw: 0, speed: 0, fatigue: 0, socialCooldown: 0 });
  dressCompanion(rig, rig.tier);
  return rig;
}

const figures = new Set();
const companions = new Set();

let valetFig = null;
let activeCompanion = null;
let dogBed = null;

function createDogBed() {
  if (dogBed) return dogBed;
  const root = new THREE.Group();
  const points = [[0, -6.85], [12.4, -6.9], [-12.4, -6.9]];
  const proxy = { x: 0, z: 0, r: 0.52, role: 'companion', buildingRoute: false, noCollide: false };
  const point = points.find(([x, z]) => { proxy.x = x; proxy.z = z; return clearWalkerStep(proxy, x, z); }) || points[0];
  root.position.set(point[0], 0, point[1]);
  const mesh = (geo, color, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const part = new THREE.Mesh(geo, figMat(color));
    part.position.set(x, y, z); part.scale.set(sx, sy, sz);
    part.castShadow = true; part.receiveShadow = true; part.raycast = () => {};
    root.add(part);
    return part;
  };
  mesh(FIG.dogBedBase, 0x493129, 0, 0.08, 0);
  mesh(FIG.dogBedPad, 0xd88774, 0, 0.19, 0);
  for (const x of [-0.52, 0.52]) mesh(FIG.dogBedSide, 0xf0b799, x, 0.19, 0);
  for (const z of [-0.34, 0.34]) mesh(FIG.dogBedEnd, 0xf0b799, 0, 0.18, z);
  mesh(FIG.dogBedMark, 0xffe8c8, -0.08, 0.27, 0);
  mesh(FIG.dogBedMark, 0xffe8c8, 0.08, 0.27, 0);
  mesh(FIG.dogBedBone, 0xffe8c8, 0, 0.27, 0);
  dogBed = { root, x: point[0], z: point[1] };
  scene.add(root);
  return dogBed;
}

function makePerson(role) {
  if (role === 'dog') return makeDog();
  const valet = role === 'valet' || role === 'rival' || role === 'doorman';
  const skin = pick(SKIN_TONES);
  const outfit = !valet ? null : role === 'rival' ? { coat: 0x1f3a7a, trim: 0xc0d4ff } : role === 'doorman' ? { coat: 0x24262b, trim: 0xd6b674 } : equippedItem('outfit', OUTFITS);
  const coat = valet ? outfit.coat : pick(COAT_TONES);          // valet: the equipped uniform (default Nocturne burgundy)
  const dress = !valet && Math.random() < 0.3;
  const pants = valet ? 0x14181a : pick(PANT_TONES);

  const root = new THREE.Group();
  const upper = new THREE.Group();   // everything above the hips (leans when running, bobs when walking)
  root.add(upper);

  const mk = (geo, color, x, y, z, parent = upper) => {
    const m = new THREE.Mesh(geo, figMat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.raycast = () => {};
    parent.add(m);
    return m;
  };
  const limb = (geo, color, x, y, len, handColor) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    mk(geo, color, 0, -len / 2, 0, pivot);
    if (handColor !== undefined) mk(FIG.hand, handColor, 0, -len - 0.02, 0, pivot);
    return pivot;
  };

  // legs (pivot at the hip), shoes
  const legColor = dress ? skin : pants;
  const legL = limb(FIG.leg, legColor, -0.075, 0.4, 0.4);
  const legR = limb(FIG.leg, legColor, 0.075, 0.4, 0.4);
  mk(FIG.shoe, 0x101010, 0, -0.37, 0.04, legL);
  mk(FIG.shoe, 0x101010, 0, -0.37, 0.04, legR);
  root.add(legL, legR);
  if (dress) mk(FIG.skirt, coat, 0, 0.36, 0, root);

  // torso, arms, head
  const torso = mk(FIG.torso, coat, 0, 0.62, 0);
  torso.scale.set(1.15, 1, 0.8);
  const armL = limb(FIG.arm, coat, -0.2, 0.8, 0.33, skin);
  const armR = limb(FIG.arm, coat, 0.2, 0.8, 0.33, skin);
  upper.add(armL, armR);
  mk(FIG.head, skin, 0, 1.0, 0);

  let bag = null;
  if (valet) {
    mk(FIG.belt, outfit.trim, 0, 0.45, 0);                                   // gold belt
    mk(FIG.button, outfit.trim, -0.05, 0.62, 0.125);                         // gold buttons
    mk(FIG.button, outfit.trim, 0.05, 0.62, 0.125);
    mk(FIG.button, outfit.trim, -0.05, 0.72, 0.115);
    mk(FIG.button, outfit.trim, 0.05, 0.72, 0.115);
    const hat = role === 'valet' ? equippedItem('hat', HATS).id : 'cap';
    if (hat === 'tophat') {
      mk(FIG.hatBrimS, 0x14181a, 0, 1.1, 0);
      mk(FIG.topCrown, 0x14181a, 0, 1.21, 0);
    } else if (hat === 'beret') {
      const b = mk(FIG.beret, outfit.coat, 0.03, 1.12, 0);
      b.scale.set(1, 0.45, 1);
    } else if (hat === 'crown') {
      mk(FIG.crownBase, 0xffd34a, 0, 1.13, 0);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        mk(FIG.spike, 0xffd34a, Math.cos(a) * 0.13, 1.21, Math.sin(a) * 0.13);
      }
    } else {
      mk(FIG.capTop, outfit.coat, 0, 1.13, 0);                                 // peaked valet cap
      mk(FIG.capBand, outfit.trim, 0, 1.095, 0);
      mk(FIG.brim, 0x14181a, 0, 1.085, 0.14);
    }
  } else {
    if (Math.random() < 0.3) {                                            // hat
      mk(FIG.hatBrim, 0x22262a, 0, 1.1, 0);
      mk(FIG.hatCrown, 0x22262a, 0, 1.17, 0);
    } else {
      mk(FIG.hair, pick(HAIR_TONES), 0, 1.01, -0.01);
    }
    if (Math.random() < 0.4) {                                            // carrying a bag
      bag = new THREE.Mesh(FIG.bag, figMat(pick([0x4a3426, 0x2a2f3a, 0x8a6a3a])));
      bag.position.set(0, -0.46, 0);
      bag.castShadow = true;
      bag.raycast = () => {};
      armL.add(bag);
    }
  }

  const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);                  // blob shadow, like the cars
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.scale.set(0.26, 0.26, 1);
  shadow.raycast = () => {};
  root.add(shadow);

  return { role, root, upper, legL, legR, armL, armR, bag };
}

export function spawnFigure(role, x, z, yaw = 0) {
  const f = makePerson(role);
  Object.assign(f, {
    anim: 'idle', moveAnim: 'walk', after: 'idle', t: Math.random() * 6, yaw,
    path: null, speed: 0, onDone: null, delay: 0, life: null, poof: null, popIn: 0,
    px: x, pz: z, vs: 0, gait: 0, amp: 0, leanS: 0, blockT: 0, noCollide: false, buildingRoute: false,   // measured speed + gait phase, obstacle bookkeeping
    r: role === 'dog' ? 0.22 : 0.3,
  });
  f.root.position.set(x, 0.02, z);
  f.root.rotation.y = yaw;
  f.root.scale.setScalar(0.001);
  scene.add(f.root);
  figures.add(f);
  return f;
}

function setAnim(f, anim) { f.anim = anim; }

export function walkTo(f, path, speed, onDone, anim = 'walk') {
  f.path = path.map((p) => [p[0], p[1]]);
  f.buildingRoute = (f.role === 'guest' || f.role === 'dog') && (onDone === enterBuilding || path.some((point) => point[1] < BOUNDS.minZ));
  f.speed = speed;
  f.onDone = onDone || null;
  f.moveAnim = anim;
  if (!(f.delay > 0)) f.anim = anim;
}

export function poof(f) { if (f && f.poof === null) f.poof = 0.25; }

export function removeFigure(f) {
  if (!f) return;
  scene.remove(f.root);
  figures.delete(f);
  if (valetFig === f) valetFig = null;
}

export function clearFigures() {
  for (const f of [...figures]) removeFigure(f);
  for (const pet of companions) {
    scene.remove(pet.root);
  }
  companions.clear();
  activeCompanion = null;
  if (dogBed) { scene.remove(dogBed.root); dogBed = null; }
  valetFig = null;
}

// Limbs follow the real ground speed: the stride phase advances with the distance covered (no foot sliding),
// the swing eases in and out instead of snapping between idle / walk / run.
function posePerson(f, dt) {
  const v = f.vs;
  const target = Math.min(1.15, v * 0.22) * (v > 0.12 ? 1 : 0);
  f.amp += (target - f.amp) * Math.min(1, dt * 12);
  f.gait += v * dt * 2.9;
  const lean = Math.max(0, Math.min(1, (v - 3.5) / 1.5)) * 0.28;
  f.leanS += (lean - f.leanS) * Math.min(1, dt * 8);
  const sw = Math.sin(f.gait);
  const amp = f.amp;
  const bob = f.amp > 0.05 ? Math.abs(sw) * 0.03 * Math.min(1, amp / 0.7) : Math.sin(f.t * 2.2) * 0.006;
  f.legL.rotation.x = sw * amp;
  f.legR.rotation.x = -sw * amp;
  f.armL.rotation.x = -sw * amp * 0.9;
  f.armR.rotation.x = sw * amp * 0.9;
  f.armL.rotation.z = -0.06;
  f.armR.rotation.z = 0.06;
  if (f.anim === 'wave' && amp < 0.2) {
    f.armR.rotation.x = 0;
    f.armR.rotation.z = 2.5 + Math.sin(f.t * 11) * 0.28;
  }
  if (f.bag && v < 4) f.armL.rotation.x = -sw * amp * 0.3;     // a heavy bag swings less
  if (f.anim === 'pet') {
    f.armR.rotation.x = -1.35 + Math.sin(f.t * 7) * 0.12;
    f.armR.rotation.z = 0.18;
    f.armL.rotation.x = -0.75;
    f.armL.rotation.z = -0.12;
  }
  if (f.anim === 'cuddle') {
    f.armR.rotation.x = -1.1 + Math.sin(f.t * 5) * 0.06;
    f.armL.rotation.x = -1.1 - Math.sin(f.t * 5) * 0.06;
    f.armR.rotation.z = 0.42;
    f.armL.rotation.z = -0.42;
  }
  f.upper.rotation.x = f.anim === 'cuddle' ? 0.28 : f.anim === 'pet' ? 0.18 : f.leanS;
  f.upper.position.y = bob;
}

const earnsRewards = () => !rush.debugRun && !rush.sceneLab && !rush.tutorialRun && !tutorial.on;
const REST_EXERTION = 18;
const REST_TIME = 15;
const PARROT_PLAYER_PHASE = 12;
const PARROT_INDEPENDENT_PHASE = 12;
const COMPANION_PATROL = [
  [DROPOFF.x + 0.9, DROPOFF.z - 0.8], [-11.5, 2.4], [-7.2, 3.8], [-3.6, -1.7],
  [0, 3.8], [0, -1.7], [3.6, -1.7], [7.2, 3.8], [11.4, 2.4],
  [HANDOFF.x - 0.9, HANDOFF.z - 0.8], [11.8, -5.9], [5.5, -6.4], [0, -6.4], [-5.5, -6.4], [-11.8, -5.9],
];

function chooseRestSpot(pet) {
  if (pet.species === 'dog') return dogBed ? { x: dogBed.x, z: dogBed.z } : { x: pet.x, z: pet.z };
  const proxy = { x: pet.x, z: pet.z, r: 0.22, role: 'companion', buildingRoute: false, noCollide: false };
  const choices = [];
  for (let i = 0; i < 18; i++) {
    const a = i * Math.PI / 9 + pet.phase * 0.13;
    const radius = 0.65 + (i % 3) * 0.25;
    const x = pet.x + Math.cos(a) * radius;
    const z = pet.z + Math.sin(a) * radius;
    if (clearWalkerStep(proxy, x, z)) choices.push({ x, z });
  }
  choices.sort((a, b) => Math.hypot(a.x - pet.x, a.z - pet.z) - Math.hypot(b.x - pet.x, b.z - pet.z));
  return choices[0] || { x: pet.x, z: pet.z };
}

function choosePatrolGoal(pet) {
  const proxy = { x: pet.x, z: pet.z, r: 0.22, role: 'companion', buildingRoute: false, noCollide: false };
  for (let attempt = 0; attempt < COMPANION_PATROL.length; attempt++) {
    const index = ((pet.patrolIndex || 0) + attempt) % COMPANION_PATROL.length;
    const [cx, cz] = COMPANION_PATROL[index];
    for (let sample = 0; sample < 8; sample++) {
      const a = sample * Math.PI / 4 + pet.phase * 0.1;
      const radius = sample === 0 ? 0 : 0.35 + (sample % 2) * 0.35;
      const x = THREE.MathUtils.clamp(cx + Math.cos(a) * radius, BOUNDS.minX + 0.45, BOUNDS.maxX - 0.45);
      const z = THREE.MathUtils.clamp(cz + Math.sin(a) * radius, BOUNDS.minZ + 0.45, BOUNDS.maxZ - 0.45);
      if (clearWalkerStep(proxy, x, z) && Math.hypot(x - pet.x, z - pet.z) > 2.4) {
        pet.patrolIndex = (index + 1) % COMPANION_PATROL.length;
        return [x, z];
      }
    }
  }
  pet.patrolIndex = ((pet.patrolIndex || 0) + 1) % COMPANION_PATROL.length;
  return [pet.x, pet.z];
}

function closestMovingCar(pet) {
  let nearest = null, nearestDistance = 3.4;
  for (const car of cars) {
    if (car.speed < 0.35) continue;
    const distance = carClearance(pet.x, pet.z, car);
    if (distance < nearestDistance) { nearest = car; nearestDistance = distance; }
  }
  return nearest;
}

function carClearance(x, z, car) {
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  let distance = Infinity;
  for (const offset of CAR_BODY_OFFSETS) distance = Math.min(distance, Math.hypot(x - (car.x + fx * offset), z - (car.z + fz * offset)) - CAR_BODY_RADIUS);
  return distance;
}

function chooseFleeGoal(pet, car) {
  const away = Math.atan2(pet.x - car.x, pet.z - car.z);
  const proxy = { x: pet.x, z: pet.z, r: 0.22, role: 'companion', buildingRoute: false, noCollide: false };
  const choices = [];
  for (const radius of [3.8, 5.2]) for (const turn of [0, 0.55, -0.55, 1.05, -1.05, 1.7, -1.7, Math.PI]) {
    const angle = away + turn;
    const x = pet.x + Math.sin(angle) * radius, z = pet.z + Math.cos(angle) * radius;
    if (clearWalkerStepIgnoringCar(proxy, x, z, car)) choices.push({ x, z, score: -carClearance(x, z, car) + Math.hypot(x - pet.x, z - pet.z) * 0.12 });
  }
  choices.sort((a, b) => a.score - b.score);
  return choices[0] ? [choices[0].x, choices[0].z] : [pet.x, pet.z];
}

function cancelGuestPlay(pet) {
  const guest = pet.socialGuest;
  if (guest?.interactionPet === pet) {
    guest.interactionTime = 0;
    guest.interactionPet = null;
    guest.interactionAnimation = null;
    guest.anim = guest.after;
  }
  pet.socialGuest = null;
  pet.socialTarget = null;
}

function findSocialGuest(pet) {
  return [...figures]
    .filter((f) => (f.role === 'guest' || f.role === 'doorman') && f.poof === null && f.popIn >= 0.1 && !(f.interactionTime > 0) && !f.noCollide
      && f.root.position.x >= BOUNDS.minX && f.root.position.x <= BOUNDS.maxX
      && f.root.position.z >= BOUNDS.minZ + 0.2 && f.root.position.z <= BOUNDS.maxZ)
    .map((fig) => ({ fig, d: Math.hypot(fig.root.position.x - pet.x, fig.root.position.z - pet.z) }))
    .filter((candidate) => candidate.d < 22)
    .sort((a, b) => a.d - b.d)[0]?.fig || null;
}

function parrotShoulderPoint(player) {
  const figure = player?.fig;
  if (!figure) return null;
  const yaw = figure.root.rotation.y;
  const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  return { x: figure.root.position.x - sideX * 0.68 + forwardX * 0.08, z: figure.root.position.z - sideZ * 0.68 + forwardZ * 0.08, yaw };
}

export const activePet = () => activeCompanion;

export function spawnEquippedCompanion() {
  const data = equippedCompanion();
  if (!data) return null;
  if (activeCompanion) { scene.remove(activeCompanion.root); companions.delete(activeCompanion); }
  const pet = makeCompanion(data.species, data.id);
  if (data.species === 'dog') pet.bed = createDogBed();
  const proxy = { x: 0, z: 0, r: 0.22, role: 'companion', buildingRoute: false, noCollide: false };
  const candidates = [[-12.2, 5.8], [11.8, 5.8], [-11.8, -5.8], [11.8, -5.8], [0, 7.2], [0, -7.2]];
  let point = candidates.find(([x, z]) => { proxy.x = x; proxy.z = z; return clearWalkerStep(proxy, x, z); }) || [0, 0];
  pet.x = point[0]; pet.z = point[1]; pet.yaw = Math.random() * Math.PI * 2;
  if (pet.species === 'parrot' && rush.pl?.mode === 'foot' && rush.pl.fig) {
    const shoulder = parrotShoulderPoint(rush.pl);
    pet.x = shoulder.x; pet.z = shoulder.z; pet.yaw = shoulder.yaw;
    pet.parrotCycle = 'player'; pet.playerPhaseTime = PARROT_PLAYER_PHASE;
    pet.shoulderState = 'perched';
    pet.action = 'shoulder'; pet.actionTime = 999;
  }
  pet.root.position.set(pet.x, pet.hover ? 0.32 : 0.02, pet.z);
  pet.root.rotation.y = pet.yaw; pet.root.scale.setScalar(0.001);
  companions.add(pet); activeCompanion = pet; scene.add(pet.root);
  return pet;
}

function petSay(pet, event, chance = 1) {
  if (Math.random() >= chance) return;
  const lines = companionById(pet.id)?.voice?.[event];
  if (lines?.length) bubble(lines[Math.floor(Math.random() * lines.length)], pet.x, pet.z, pet.hover ? 1.8 : 1.35, true);
  if (pet.sfx && event !== 'sleep') audio.play('pet', 0, pet.sfx);
}

const REACT_ACTION = { perfect: 'hop', hand: 'hop', combo: 'hop', win: 'trick', bump: 'sit', rival: 'sniff', pet: 'hop' };
const ACTION_TIME = { hop: 0.9, sit: 1.8, sniff: 1.3 };

export function companionReact(pet, event) {
  if (!pet || (pet.reactCd > 0 && event !== 'pet')) return;
  if (['sleep', 'resting', 'restApproach', 'socialPetting', 'guestCuddle'].includes(pet.action)) return;
  pet.reactCd = 1;
  let action = REACT_ACTION[event] || 'hop';
  if (pet.hover || pet.species === 'parrot') action = event === 'bump' || event === 'rival' ? 'flutter' : 'trick';
  if (pet.species === 'cat' && event === 'bump') action = 'groom';
  pet.action = action; pet.goal = null;
  pet.socialTarget = null;
  pet.actionTime = action === 'trick' ? (pet.species === 'parrot' ? 1.5 : pet.species === 'dog' ? 1.35 : 1.25) : action === 'flutter' ? 1.3 : action === 'groom' ? 1.5 : ACTION_TIME[action] || 0.9;
  pet.decisionTime = Math.max(pet.decisionTime, 2);
  if (pet.species === 'parrot' && lastBubble && event !== 'pet' && Math.random() < 0.5) {
    pet.mimicText = lastBubble; pet.mimicIn = 1.4; return;
  }
  petSay(pet, event, event === 'perfect' || event === 'combo' ? 0.7 : 1);
}

export function petThePet() {
  const pet = activePet();
  if (!pet || pet.petCd > 0 || ['sleep', 'resting', 'restApproach', 'socialPetting', 'guestCuddle'].includes(pet.action)) return false;
  pet.petCd = 0.7;
  companionReact(pet, 'pet');
  for (let i = 0; i < 3; i++) puff(pet.x + (Math.random() - 0.5) * 0.4, pet.root.position.y + 0.55, pet.z + (Math.random() - 0.5) * 0.4, { color: 0xff6f91, size: 0.3, life: 0.9, vy: 1, grow: 1.5, opacity: 0.9, add: true });
  if (earnsRewards() && (rush.petPets || 0) < 5) { rush.petPets = (rush.petPets || 0) + 1; addBond(pet.id, 1); }
  return true;
}

export function tapPetAt(clientX, clientY) {
  const pet = activePet();
  if (!pet) return false;
  const point = worldToScreen(pet.x, pet.z, pet.root.position.y + 0.3);
  return Math.hypot(point.x - clientX, point.y - clientY) <= 46 && petThePet();
}

function petFindCoins(pet) {
  if (!earnsRewards() || (rush.petFinds || 0) >= 3) return;
  rush.petFinds = (rush.petFinds || 0) + 1;
  const coins = 1 + Math.floor(Math.random() * 3);
  addCoins(coins);
  bubble(`🪙 +${coins}!`, pet.x, pet.z, 1.3, true);
  audio.play('jar');
  for (let i = 0; i < 4; i++) puff(pet.x + (Math.random() - 0.5) * 0.5, 0.4, pet.z + (Math.random() - 0.5) * 0.5, { color: 0xffd34a, size: 0.25, life: 0.7, vy: 1.4, grow: 1.3, opacity: 0.95, add: true });
}

function updateCompanion(pet, dt) {
  pet.phase += dt * (pet.speed > 0.3 ? 9 : 2.2);
  pet.actionTime = Math.max(0, pet.actionTime - dt);
  pet.reactCd = Math.max(0, (pet.reactCd || 0) - dt);
  pet.petCd = Math.max(0, (pet.petCd || 0) - dt);
  pet.restCooldown = Math.max(0, (pet.restCooldown || 0) - dt);
  pet.socialCooldown = Math.max(0, (pet.socialCooldown || 0) - dt);
  pet.decisionTime -= dt;
  pet.sleepPose = pet.sleepPose || 0;
  if (pet.mimicIn > 0 && (pet.mimicIn -= dt) <= 0) { bubble(pet.mimicText, pet.x, pet.z, 1.6, true); audio.play('pet', 0, 'chirp'); }

  // A dog gives moving vehicles a wide berth and bolts toward the nearest safe open space.
  const threat = pet.species === 'dog' && pet.action !== 'sleep' ? closestMovingCar(pet) : null;
  if (threat && (pet.action !== 'flee' || pet.actionTime < 0.3)) {
    cancelGuestPlay(pet);
    pet.action = 'flee'; pet.actionTime = 1.7;
    pet.goal = chooseFleeGoal(pet, threat);
    petSay(pet, 'bump', 0.35);
  }

  if (pet.species === 'parrot' && !['sleep', 'restApproach', 'flee'].includes(pet.action)) {
    const player = rush.pl;
    const inCar = player?.mode === 'drive' && !!G.activeCar;
    pet.parrotCycle ||= 'independent';
    pet.shoulderState ||= 'free';
    if (pet.parrotCycle === 'player') pet.playerPhaseTime ??= PARROT_PLAYER_PHASE;
    else pet.independentPhaseTime ??= PARROT_INDEPENDENT_PHASE;

    if (pet.parrotCycle === 'independent') {
      pet.independentPhaseTime = Math.max(0, pet.independentPhaseTime - dt);
      // Let guest greetings finish cleanly before the bird switches back to its owner.
      const finishingGuestPlay = ['social', 'socialPetting', 'guestCuddle'].includes(pet.action);
      if (pet.independentPhaseTime <= 0 && !finishingGuestPlay) {
        pet.parrotCycle = 'player';
        pet.playerPhaseTime = 0;
        pet.parrotPlayerMode = null;
        pet.shoulderState = inCar ? 'carFollow' : 'approach';
        if (inCar) pet.playerPhaseTime = PARROT_PLAYER_PHASE;
        else pet.parrotLandingStartsPhase = true;
      }
      if (pet.parrotCycle === 'independent') {
        // This half belongs to the companion: no shoulder attachment or player/car tracking.
        if (pet.shoulderState !== 'free' || pet.action === 'flightFollow' || pet.action === 'shoulder') {
          pet.shoulderState = 'free'; pet.action = 'takeoff'; pet.actionTime = 0.45;
          pet.goal = choosePatrolGoal(pet);
        }
      }
    }

    if (pet.parrotCycle === 'player') {
      if (inCar) {
        // A fresh 12-second car-follow window begins when the player boards.
        if (pet.parrotPlayerMode !== 'drive') pet.playerPhaseTime = PARROT_PLAYER_PHASE;
        pet.parrotPlayerMode = 'drive';
        pet.shoulderState = 'carFollow';
        pet.playerPhaseTime = Math.max(0, pet.playerPhaseTime - dt);
        const car = G.activeCar, yaw = car.yaw;
        const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
        const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
        pet.goal = [car.x + sideX * 1.85 - forwardX * 0.5, car.z + sideZ * 1.85 - forwardZ * 0.5];
        pet.action = 'flightFollow'; pet.actionTime = 999; pet.flightTargetY = 1.55;
      } else if (player?.mode === 'foot' && player.fig) {
        pet.parrotPlayerMode = 'foot';
        if (pet.shoulderState === 'carFollow') pet.shoulderState = 'approach';
        if (pet.shoulderState === 'perched') pet.playerPhaseTime = Math.max(0, pet.playerPhaseTime - dt);
        if (pet.shoulderState === 'free') pet.shoulderState = 'approach';

        const target = parrotShoulderPoint(player);
        if (target) {
          pet.yaw = target.yaw;
          if (pet.shoulderState === 'approach') {
            pet.goal = [target.x, target.z]; pet.action = 'shoulderApproach'; pet.actionTime = 999;
            if (Math.hypot(target.x - pet.x, target.z - pet.z) < 0.72) {
              pet.shoulderState = 'landing'; pet.shoulderTo = target;
              pet.shoulderFrom = { x: pet.x, z: pet.z, y: pet.root.position.y };
              pet.action = 'shoulderLand'; pet.actionTime = 0.55; pet.goal = null;
            }
          } else if (pet.shoulderState === 'landing') {
            pet.shoulderTo = target;
            if (pet.actionTime <= 0) {
              pet.shoulderState = 'perched';
              if (pet.parrotLandingStartsPhase) pet.playerPhaseTime = PARROT_PLAYER_PHASE;
              pet.parrotLandingStartsPhase = false;
              pet.action = 'shoulder'; pet.actionTime = 999; pet.goal = null;
            }
          } else if (pet.shoulderState === 'perched') {
            pet.action = 'shoulder'; pet.actionTime = 999; pet.goal = null;
          }
        }
      }

      const phaseComplete = pet.parrotPlayerMode === 'drive'
        ? pet.playerPhaseTime <= 0
        : pet.shoulderState === 'perched' && pet.playerPhaseTime <= 0;
      if (phaseComplete) {
        pet.parrotCycle = 'independent'; pet.independentPhaseTime = PARROT_INDEPENDENT_PHASE;
        pet.parrotPlayerMode = null; pet.shoulderState = 'free';
        pet.action = 'takeoff'; pet.actionTime = 0.5; pet.goal = choosePatrolGoal(pet);
      }
    }
  }

  // A nap is an autonomous need: player movement and other events cannot interrupt its full 15 seconds.
  if (pet.action === 'sleep') {
    pet.sleepTime = Math.max(0, (pet.sleepTime || 0) - dt);
    pet.zzzT = (pet.zzzT || 0) - dt;
    if (pet.zzzT <= 0) {
      pet.zzzT = 2.1 + Math.random() * 0.8;
      bubble('Z z z', pet.x, pet.z, pet.hover ? 1.8 : 1.2, true);
    }
    if (pet.sleepTime <= 0) {
      pet.action = 'wake'; pet.actionTime = 1.1; pet.restCooldown = 24 + Math.random() * 18;
      pet.fatigue = 0; pet.decisionTime = 1.5;
    }
  } else {
    const activePlay = pet.action === 'social' || pet.action === 'socialPetting' || pet.action === 'guestCuddle' || pet.action === 'flightFollow' || pet.action === 'trick' || pet.action === 'hop' || pet.action === 'flutter';
    const exerting = pet.speed > 1.7 || activePlay;
    pet.fatigue = Math.min(REST_EXERTION, Math.max(0, (pet.fatigue || 0) + dt * (exerting ? 1 : -0.1)));
    if (pet.fatigue >= REST_EXERTION && pet.restCooldown <= 0 && pet.action !== 'restApproach' && pet.action !== 'socialPetting' && pet.action !== 'guestCuddle' && pet.action !== 'flee') {
      if (pet.species === 'parrot') pet.shoulderState = 'free';
      pet.restSpot = chooseRestSpot(pet);
      pet.goal = [pet.restSpot.x, pet.restSpot.z];
      pet.action = 'restApproach'; pet.socialTarget = null;
    }
    if (pet.action === 'restApproach') {
      if (pet.restSpot && Math.hypot(pet.restSpot.x - pet.x, pet.restSpot.z - pet.z) < 0.24) {
        if (pet.species === 'dog') { pet.yaw = 0; pet.moveYaw = 0; }
        pet.action = 'sleep'; pet.sleepTime = REST_TIME; pet.zzzT = 0.45; pet.goal = null;
      }
    } else if (pet.action === 'social' && pet.socialTarget) {
      const guest = pet.socialTarget;
      if (guest.poof !== null || guest.noCollide || guest.interactionTime > 0
        || guest.root.position.z < BOUNDS.minZ + 0.2 || guest.root.position.z > BOUNDS.maxZ) {
        pet.action = 'wander'; pet.socialTarget = null; pet.goal = null; pet.decisionTime = 0.4;
      } else {
        // Keep approaching the guest's current position while they walk around the lot.
        const dx = pet.x - guest.root.position.x, dz = pet.z - guest.root.position.z;
        const d = Math.max(0.001, Math.hypot(dx, dz));
        pet.goal = [guest.root.position.x + dx / d * 0.78, guest.root.position.z + dz / d * 0.78];
        pet.yaw = Math.atan2(guest.root.position.x - pet.x, guest.root.position.z - pet.z);
        if (d < 1.05) {
          const cuddle = pet.species !== 'parrot'
            && Math.hypot(guest.root.position.x - HANDOFF.x, guest.root.position.z - HANDOFF.z) < 4.8
            && Math.random() < 0.32;
          pet.action = cuddle ? 'guestCuddle' : 'socialPetting'; pet.actionTime = 4.6; pet.goal = null;
          guest.interactionTime = 4.6; guest.interactionPet = pet;
          guest.interactionAnimation = cuddle ? 'cuddle' : 'pet';
          pet.socialGuest = guest;
          guest.yaw = Math.atan2(pet.x - guest.root.position.x, pet.z - guest.root.position.z);
          pet.yaw = Math.atan2(guest.root.position.x - pet.x, guest.root.position.z - pet.z);
          pet.socialTarget = null; pet.socialCooldown = 0.2;
          bubble('What a sweet buddy!', guest.root.position.x, guest.root.position.z, 1.75, true);
          for (let i = 0; i < 3; i++) puff(pet.x + (Math.random() - 0.5) * 0.3, pet.root.position.y + 0.6, pet.z + (Math.random() - 0.5) * 0.3, { color: 0xff83ad, size: 0.22, life: 0.85, vy: 0.8, grow: 1.4, opacity: 0.9, add: true });
          petSay(pet, 'pet');
        }
      }
    } else if (pet.action === 'socialPetting' || pet.action === 'guestCuddle') {
      if (pet.socialGuest && (pet.socialGuest.poof !== null || pet.socialGuest.noCollide)) {
        pet.socialGuest = null; pet.action = 'happy'; pet.actionTime = 0.35; pet.decisionTime = 0.1;
      } else if (pet.actionTime <= 0) {
        pet.socialGuest = null; pet.action = 'happy'; pet.actionTime = 0.3; pet.decisionTime = 0.05; pet.socialCooldown = 0;
      }
    } else if (pet.actionTime <= 0 && !['restApproach', 'sleep'].includes(pet.action)) {
      pet.action = 'wander';
      if (pet.decisionTime <= 0) {
        pet.decisionTime = 0.8 + Math.random() * 0.7;
        if (pet.fatigue >= REST_EXERTION && pet.restCooldown <= 0) {
          pet.restSpot = chooseRestSpot(pet);
          pet.goal = [pet.restSpot.x, pet.restSpot.z];
          pet.action = 'restApproach';
        } else if (pet.socialCooldown <= 0.35) {
          const guest = findSocialGuest(pet);
          if (guest) { pet.action = 'social'; pet.socialTarget = guest; }
        }
        if (pet.action === 'wander') {
          pet.goal = choosePatrolGoal(pet);
          const antics = Math.random();
          if (pet.species === 'dog' && antics < 0.13) { pet.action = 'sniff'; pet.actionTime = 1.2 + Math.random(); pet.goal = null; }
          else if (pet.species === 'cat' && antics < 0.16) { pet.action = 'groom'; pet.actionTime = 1.5; pet.goal = null; }
          else if (pet.species === 'fox' && antics < 0.18) { pet.action = 'hop'; pet.actionTime = 0.9; pet.goal = null; }
          else if (pet.species === 'parrot' && antics < 0.22) { pet.action = 'flutter'; pet.actionTime = 1.2; pet.goal = null; }
          else if (pet.species === 'robot' && antics < 0.2) { pet.action = 'spin'; pet.actionTime = 1.2; pet.goal = null; }
          if (pet.action !== 'wander') petSay(pet, 'idle', 0.25);
        }
      }
    }
  }

  const still = ['sleep', 'socialPetting', 'guestCuddle', 'sniff', 'groom', 'hop', 'trick', 'flutter', 'spin', 'wake', 'happy'];
  let dx = pet.goal ? pet.goal[0] - pet.x : 0, dz = pet.goal ? pet.goal[1] - pet.z : 0;
  let distance = Math.hypot(dx, dz);
  let moving = distance > 0.12 && !still.includes(pet.action);
  let desiredSpeed = pet.action === 'flee' ? 5.1 : pet.action === 'flightFollow' || pet.action === 'shoulderApproach' ? 6.4 : pet.action === 'restApproach' ? 1.15 : pet.action === 'social' ? 2.35 : pet.species === 'cat' ? 2.45 : pet.species === 'parrot' ? 3.5 : pet.species === 'robot' ? 3.1 : 3.25;
  if (pet.action === 'wander' && pet.species === 'dog' && Math.random() < 0.02) desiredSpeed = 4.2;
  if (moving && distance > 0) {
    const step = Math.min(distance, desiredSpeed * dt), target = Math.atan2(dx, dz);
    pet.moveYaw ??= target;
    const turn = Math.atan2(Math.sin(target - pet.moveYaw), Math.cos(target - pet.moveYaw));
    pet.moveYaw += THREE.MathUtils.clamp(turn, -4.8 * dt, 4.8 * dt);
    const proxy = { x: pet.x, z: pet.z, r: 0.19, role: 'companion', buildingRoute: false, noCollide: false };
    let chosen = null;
    for (const offset of [0, 0.55, -0.55, 1.05, -1.05, 1.7, -1.7, Math.PI]) {
      const a = pet.moveYaw + offset, x = pet.x + Math.sin(a) * step, z = pet.z + Math.cos(a) * step;
      const clear = pet.action === 'flee' && threat
        ? clearWalkerStepIgnoringCar(proxy, x, z, threat) && carClearance(x, z, threat) > carClearance(pet.x, pet.z, threat) + 0.01
        : clearWalkerStep(proxy, x, z);
      if (clear) { chosen = [x, z, a]; break; }
    }
    if (chosen) { pet.x = chosen[0]; pet.z = chosen[1]; pet.moveYaw = chosen[2]; }
    else { pet.blockedTime = (pet.blockedTime || 0) + dt; if (pet.blockedTime > 1.1) { pet.goal = null; pet.action = 'wander'; pet.decisionTime = 0.1; pet.blockedTime = 0; } }
    pet.yaw = pet.moveYaw;
  } else if (pet.action === 'spin' || (pet.action === 'trick' && ['dog', 'robot', 'parrot'].includes(pet.species))) pet.yaw += dt * (pet.species === 'robot' ? 5.5 : 4.6);

  const travel = Math.hypot(pet.x - (pet.lastX ?? pet.x), pet.z - (pet.lastZ ?? pet.z));
  pet.speed += (Math.min(5, travel / Math.max(dt, 1e-4)) - pet.speed) * (1 - Math.exp(-dt * 8));
  pet.lastX = pet.x; pet.lastZ = pet.z;
  const walk = Math.min(1, pet.speed / 2.2);
  const trickArc = ['trick', 'hop'].includes(pet.action) ? Math.sin(Math.PI * (1 - pet.actionTime / (pet.species === 'dog' ? 1.35 : 1.25))) : 0;
  pet.root.position.x = pet.x; pet.root.position.z = pet.z;
  const yawTurn = Math.atan2(Math.sin(pet.yaw - pet.root.rotation.y), Math.cos(pet.yaw - pet.root.rotation.y));
  pet.root.rotation.y += yawTurn * (1 - Math.exp(-dt * 7));

  const sleeping = pet.action === 'sleep';
  const cuddleLift = pet.action === 'guestCuddle' ? 0.5 : 0;
  pet.cuddleLift = THREE.MathUtils.damp(pet.cuddleLift || 0, cuddleLift, 8, dt);
  pet.sleepPose += ((sleeping ? 1 : 0) - pet.sleepPose) * Math.min(1, dt * 3.5);
  if (pet.species === 'dog') {
    const stride = Math.sin(pet.phase) * 0.58 * walk;
    pet.legs.forEach((leg, i) => {
      const sleepCurl = i === 1 || i === 3 ? -0.55 : 0.48;
      leg.rotation.x = THREE.MathUtils.lerp(stride * (i === 0 || i === 3 ? 1 : -1), sleepCurl, pet.sleepPose);
    });
    if (pet.action === 'socialPetting' || pet.action === 'guestCuddle' || pet.action === 'happy') {
      pet.legs[1].rotation.x = -0.28 + Math.sin(pet.phase * 4) * 0.13;
      pet.legs[3].rotation.x = -0.28 - Math.sin(pet.phase * 4) * 0.13;
    }
    pet.body.position.y = Math.abs(Math.sin(pet.phase * 2)) * 0.035 * walk - (pet.action === 'sit' ? 0.07 : 0) - pet.sleepPose * 0.11;
    pet.body.scale.y = 1 - pet.sleepPose * 0.14;
    pet.body.rotation.z = pet.sleepPose * 0.1;
    pet.tail.rotation.y = Math.sin(pet.phase * (sleeping ? 0.5 : 1.8)) * (sleeping ? 0.06 : pet.action === 'happy' || pet.action === 'socialPetting' ? 0.72 : 0.48);
    pet.head.rotation.x = sleeping ? 0.22 : pet.action === 'sniff' ? 0.4 : Math.sin(pet.phase * 0.5) * 0.035;
    if (pet.action === 'socialPetting' || pet.action === 'guestCuddle' || pet.action === 'happy') pet.head.rotation.x = -0.12 + Math.sin(pet.phase * 3) * 0.09;
    pet.body.rotation.z = pet.sleepPose * 1.28;
    pet.body.position.y = Math.sin(pet.phase * 0.65) * 0.012 * pet.sleepPose - pet.sleepPose * 0.02;
    if (sleeping) pet.head.rotation.z = 0.18 * pet.sleepPose;
    else pet.head.rotation.z *= Math.exp(-dt * 5);
    pet.root.position.y = 0.02 + pet.sleepPose * 0.2 + pet.cuddleLift + (pet.action === 'hop' ? trickArc * 0.34 : pet.action === 'trick' ? trickArc * 0.25 : 0);
  } else {
    pet.body.scale.y += ((sleeping ? 0.78 : 1) - pet.body.scale.y) * Math.min(1, dt * 6);
    pet.body.position.y = -pet.sleepPose * 0.07;
    pet.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(pet.phase + i * Math.PI) * 0.35 * walk; });
    pet.body.rotation.x = pet.species === 'cat' && pet.action === 'groom' ? 0.24 + Math.sin(pet.phase * 2) * 0.04 : 0;
    if (pet.head && (pet.action === 'socialPetting' || pet.action === 'guestCuddle' || pet.action === 'happy')) pet.head.rotation.x = -0.1 + Math.sin(pet.phase * 3) * 0.07;
    pet.body.rotation.z = pet.species === 'cat' && pet.action === 'trick' ? trickArc * Math.PI : pet.sleepPose * 0.1;
    if (pet.tail) pet.tail.rotation.y = Math.sin(pet.phase * (sleeping ? 0.45 : 1.2)) * (pet.species === 'cat' ? 0.42 : 0.3);
    pet.wings.forEach((wing, i) => { wing.rotation.z = Math.sin(pet.phase * (pet.action === 'flutter' || pet.action === 'trick' ? 7 : 2) + i * Math.PI) * (pet.species === 'parrot' ? sleeping ? 0.015 : pet.action === 'flutter' || pet.action === 'trick' ? 0.8 : 0.42 : 0.2); });
    if (pet.hover) pet.root.position.y = 0.32 + pet.cuddleLift + Math.sin(pet.phase * 0.45) * 0.07 + trickArc * 0.28;
    else if (pet.species === 'parrot') pet.root.position.y = (pet.action === 'flightFollow' ? pet.flightTargetY : 0.94) + pet.cuddleLift + Math.sin(pet.phase * 0.65) * 0.08 + (pet.action === 'flutter' ? Math.abs(Math.sin(pet.phase * 2)) * 0.12 : pet.action === 'takeoff' ? Math.sin((1 - pet.actionTime / 0.55) * Math.PI) * 0.28 : 0) + trickArc * 0.42;
    else pet.root.position.y = 0.02 + pet.cuddleLift + (pet.action === 'hop' ? trickArc * 0.15 : pet.species === 'fox' && pet.action === 'trick' ? trickArc * 0.4 : 0);
  }
  pet.root.scale.setScalar(Math.min(1, ((pet.appearTime = Math.min(0.18, (pet.appearTime || 0) + dt)) / 0.18)) * (pet.species === 'parrot' ? 1.3 : 1));
  if (pet.species === 'parrot' && pet.shoulderState === 'perched') {
    const shoulder = parrotShoulderPoint(rush.pl);
    if (shoulder) {
      pet.x = shoulder.x; pet.z = shoulder.z;
      pet.root.position.set(pet.x, 1.02 + Math.sin(pet.phase * 1.3) * 0.018, pet.z);
      pet.wings.forEach((wing, i) => { wing.rotation.z += (Math.sin(pet.phase * 0.8 + i * Math.PI) * 0.045 - wing.rotation.z) * Math.min(1, dt * 7); });
      pet.body.rotation.z = Math.sin(pet.phase * 1.1) * 0.018;
    }
  } else if (pet.species === 'parrot' && pet.shoulderState === 'landing' && pet.shoulderFrom && pet.shoulderTo) {
    const t = THREE.MathUtils.clamp(1 - pet.actionTime / 0.55, 0, 1);
    const ease = t * t * (3 - 2 * t);
    pet.x = THREE.MathUtils.lerp(pet.shoulderFrom.x, pet.shoulderTo.x, ease);
    pet.z = THREE.MathUtils.lerp(pet.shoulderFrom.z, pet.shoulderTo.z, ease);
    pet.root.position.set(pet.x, THREE.MathUtils.lerp(pet.shoulderFrom.y, 1.02, ease) + Math.sin(t * Math.PI) * 0.18, pet.z);
  }
}

// Pushes a point (a walker) out of everything solid: props, closed bays, parked and moving cars.
// Returns true when it had to move. `skip` is a car to ignore (the one being boarded).
export function pushFromObstacles(p, r, skip = null) {
  let moved = false;
  const out = (dx, dz, d, min, seed = 'obstacle') => {
    const [nx, nz] = separationNormal(dx, dz, seed);
    p.x += nx * (min - d); p.z += nz * (min - d); moved = true;
  };
  for (const c of G.colliders) {
    if (c.disabled) continue;
    const hit = circleVsCollider(p.x, p.z, r, c, c.kind || 'prop');
    if (hit) { p.x += hit.nx * hit.depth; p.z += hit.nz * hit.depth; moved = true; }
  }
  for (const s of slots) {
    if (!s.closed && !(s.car && s.car !== skip)) continue;
    const hit = circleVsParkingBox(p.x, p.z, r, s, PARKED_HALF.x, PARKED_HALF.z);
    if (hit) { p.x += hit.nx * hit.depth; p.z += hit.nz * hit.depth; moved = true; }
  }
  for (const c of cars) {
    if (c === skip) continue;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      for (const off of CAR_BODY_OFFSETS) {
        const dx = p.x - (c.x + fx * off), dz = p.z - (c.z + fz * off), d = Math.hypot(dx, dz), min = r + CAR_BODY_RADIUS;
        if (d < min) out(dx, dz, d, min, `${c.id}:${p.role || 'walker'}`);
    }
  }
  return moved;
}

// Live positions of the people the valet and the rival must not walk through.
export function otherPeople(except) {
  const list = [];
  for (const f of figures) {
    if (f === except || f.poof !== null || f.popIn < 0.1) continue;
    if (f.role === 'valet' || f.role === 'rival' || f.role === 'guest' || f.role === 'doorman' || f.role === 'dog') {
      list.push({ x: f.root.position.x, z: f.root.position.z, r: f.r, fig: f });
    }
  }
  return list;
}

// Two walkers never overlap: the one that is not in charge of its own movement gives way.
export function pushFromPeople(p, r, except, passThroughCrowd = false) {
  let moved = false;
  for (const o of otherPeople(except)) {
    // Walking guests / dogs on a building route may overlap each other: the door is one body wide, and two guests pushing each
    // other head-on (one going in, one coming out) used to deadlock the whole queue.
    if (passThroughCrowd && (o.fig?.role === 'guest' || o.fig?.role === 'dog')) continue;
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = r + o.r;
    if (d < min) {
      const [nx, nz] = separationNormal(dx, dz, `${except?.role || p.role || 'walker'}:${o.fig?.role || 'person'}`);
      p.x += nx * (min - d); p.z += nz * (min - d); moved = true;
    }
  }
  return moved;
}

function clearWalkerStep(f, x, z) {
  // The hotel doors sit behind the lot's driving boundary. Let guest routes cross that threshold;
  // keeping the lot bound here strands every arriving/departing guest just outside the building.
  const minZ = f.buildingRoute ? BUILDING_MIN_Z : BOUNDS.minZ;
  if (x < BOUNDS.minX + f.r || x > BOUNDS.maxX - f.r || z < minZ || z > BOUNDS.maxZ - f.r) return false;
  if (f.noCollide) return true;
  // Guests heading for the lobby: once they reach the sidewalk strip behind the bays (and the door steps) nothing on the lot blocks them.
  // Angled and staggered bays used to reach into this strip and trap them just short of the door.
  if (!(f.buildingRoute && z < WALK_Z + 0.55)) {
    const probe = { x, z };
    pushFromObstacles(probe, f.r);
    if (Math.hypot(probe.x - x, probe.z - z) > 0.025) return false;
  }
  for (const o of otherPeople(f)) {
    if (o.fig?.role !== 'valet' && o.fig?.role !== 'rival') continue;
    if (Math.hypot(x - o.x, z - o.z) < f.r + o.r + 0.04) return false;
  }
  return true;
}

function clearWalkerStepIgnoringCar(f, x, z, skipCar) {
  const minZ = f.buildingRoute ? BUILDING_MIN_Z : BOUNDS.minZ;
  if (x < BOUNDS.minX + f.r || x > BOUNDS.maxX - f.r || z < minZ || z > BOUNDS.maxZ - f.r) return false;
  if (f.noCollide) return true;
  if (!(f.buildingRoute && z < WALK_Z + 0.55)) {
    const probe = { x, z };
    pushFromObstacles(probe, f.r, skipCar);
    if (Math.hypot(probe.x - x, probe.z - z) > 0.025) return false;
  }
  for (const o of otherPeople(f)) {
    if (o.fig?.role !== 'valet' && o.fig?.role !== 'rival') continue;
    if (Math.hypot(x - o.x, z - o.z) < f.r + o.r + 0.04) return false;
  }
  return true;
}

// A walker goes in through the lobby door: removed once it is behind the facade (never shrunk or faded in plain view).
export const enterBuilding = (f) => removeFigure(f);

export function updateFigures(dt) {
  // Crowd separation is applied before and after individual walker steps. This keeps guests,
  // the rival valet and the player valet from becoming a permanent stack in the curb/door lane.
  for (let pass = 0; pass < 2; pass++) {
    const active = [...figures].filter((f) =>
      f.poof === null && f.popIn >= 0.1);
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      for (let j = i + 1; j < active.length; j++) {
        const b = active[j];
        if (a.buildingRoute && b.buildingRoute
          && (a.role === 'guest' || a.role === 'doorman')
          && (b.role === 'guest' || b.role === 'doorman')) continue;
        const ap = a.root.position, bp = b.root.position;
        const dx = ap.x - bp.x, dz = ap.z - bp.z;
        const d = Math.hypot(dx, dz);
        const min = a.r + b.r + 0.14;
        if (d >= min) continue;
        const angle = d > 0.001 ? Math.atan2(dz, dx)
          : (i * 1.618 + j * 0.913) % (Math.PI * 2);
        const nx = Math.cos(angle), nz = Math.sin(angle);
        const overlap = min - d;
        const aPriority = a.role === 'guest' ? 0.58 : 0.5;
        ap.x += nx * overlap * aPriority;
        ap.z += nz * overlap * aPriority;
        bp.x -= nx * overlap * (1 - aPriority);
        bp.z -= nz * overlap * (1 - aPriority);
      }
    }
  }
  for (const f of [...figures]) {
    f.t += dt;
    const socialising = (f.interactionTime || 0) > 0;
    if (socialising) {
      f.interactionTime = Math.max(0, f.interactionTime - dt);
      f.anim = f.interactionAnimation || 'pet';
      if (f.interactionTime === 0) { f.anim = f.after; f.interactionPet = null; f.interactionAnimation = null; }
    }
    if (f.delay > 0) {
      f.delay -= dt;
      if (f.delay <= 0 && f.path) f.anim = f.moveAnim;
    } else if (f.path && !socialising) {
      const p = f.path[0];
      const dx = p[0] - f.root.position.x, dz = p[1] - f.root.position.z, d = Math.hypot(dx, dz);
      if (d <= 1e-4) f.path.shift();
      else {
        const step = Math.min(f.speed * dt, d);
        const fx = dx / d, fz = dz / d;
        const sx = -fz, sz = fx;
        const choices = [
          [f.root.position.x + fx * step, f.root.position.z + fz * step, d <= f.speed * dt],
          [f.root.position.x + (fx * 0.45 + sx * 0.9) * step, f.root.position.z + (fz * 0.45 + sz * 0.9) * step, false],
          [f.root.position.x + (fx * 0.45 - sx * 0.9) * step, f.root.position.z + (fz * 0.45 - sz * 0.9) * step, false],
        ];
        // Blocked for a moment: try to go AROUND (sideways and diagonal) before anything else.
        if ((f.stuckT || 0) > 0.25) {
          const px = f.root.position.x, pz = f.root.position.z;
          for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75]) {
            const ca = Math.cos(a), sa = Math.sin(a);
            choices.push([px + (fx * ca - fz * sa) * step, pz + (fx * sa + fz * ca) * step, false]);
          }
        }
        let best = null, bestD = Infinity;
        for (const [x, z, reachesWaypoint] of choices) {
          if (!clearWalkerStep(f, x, z)) continue;
          const nd = Math.hypot(p[0] - x, p[1] - z);
          if (nd < bestD) { best = [x, z, reachesWaypoint]; bestD = nd; }
        }
        // Boxed in for more than a moment (a valet, a car or a prop in the way): walk straight on instead of freezing forever.
        if (!best) {
          f.stuckT = (f.stuckT || 0) + dt;
          if (f.stuckT > 2.5 && f.role !== 'valet') {
            const [gx, gz] = choices[0];
            if (gx >= BOUNDS.minX && gx <= BOUNDS.maxX && gz >= (f.buildingRoute ? BUILDING_MIN_Z : BOUNDS.minZ) && gz <= BOUNDS.maxZ) best = choices[0];
          }
        } else f.stuckT = 0;
        if (best) {
          f.root.position.x = best[0];
          f.root.position.z = best[1];
          f.yaw = Math.atan2(best[0] - f.px, best[1] - f.pz);
          f.anim = f.moveAnim;
          if (best[2]) f.path.shift();
        } else f.anim = 'idle';
      }
      if (!f.path?.length) {
        f.path = null;
        f.anim = f.after;
        const cb = f.onDone;
        f.onDone = null;
        if (cb) cb(f);
      }
    }
    // Bystanders (guests, the dog, the doorman) never stand inside a car or a prop: they step out of the way.
    if (!f.noCollide && f.poof === null && f.popIn >= 0.1 && (f.role === 'guest' || f.role === 'dog' || f.role === 'doorman')) {
      const pos = f.root.position;
      if (!(f.buildingRoute && pos.z < WALK_Z + 0.55) && pushFromObstacles(pos, f.r)) {
        f.blockT += dt;
      } else f.blockT = 0;
      // Robustness: a walker that is blocked or crawling for too long ignores obstacles so a guest can never get stuck.
      f.walkT = f.path ? (f.walkT || 0) + dt : 0;
      if (f.path && (f.blockT > 3.0 || f.walkT > 25)) { f.noCollide = true; f.blockT = 0; }
      if (!f.noCollide) pushFromPeople(pos, f.r, f, f.buildingRoute && !!f.path && (f.role === 'guest' || f.role === 'dog'));
      pos.x = THREE.MathUtils.clamp(pos.x, BOUNDS.minX + f.r, BOUNDS.maxX - f.r);
      pos.z = THREE.MathUtils.clamp(pos.z, (f.buildingRoute ? BUILDING_MIN_Z : BOUNDS.minZ) + f.r, BOUNDS.maxZ - f.r);
    }
    const mx = f.root.position.x - f.px, mz = f.root.position.z - f.pz;
    f.px = f.root.position.x; f.pz = f.root.position.z;
    f.vs += (Math.min(8, Math.hypot(mx, mz) / Math.max(dt, 1e-4)) - f.vs) * Math.min(1, dt * 10);
    const dy = Math.atan2(Math.sin(f.yaw - f.root.rotation.y), Math.cos(f.yaw - f.root.rotation.y));
    f.root.rotation.y += dy * Math.min(1, dt * 12);
    posePerson(f, dt);

    let s = 1;
    if (f.popIn < 0.15) { f.popIn = Math.min(0.15, f.popIn + dt); s = f.popIn / 0.15; }
    if (f.poof !== null) {
      f.poof -= dt;
      if (f.poof <= 0) { removeFigure(f); continue; }
      s *= f.poof / 0.25;
    } else if (f.life !== null) {
      f.life -= dt;
      if (f.life <= 0) f.poof = 0.25;
    }
    f.root.scale.setScalar(Math.max(0.001, s * 1.3));
  }
  for (const pet of [...companions]) updateCompanion(pet, dt);
}

// A guest steps out beside the new car, waves the keys over, then strolls into the lobby.
export function arrivalGuest() {
  const g = spawnFigure('guest', SPAWN.x - 0.7, SPAWN.z + 1.3, 0);
  g.delay = 0.45;
  setAnim(g, 'wave');
  walkTo(g, arrivalPath(), 3.6, enterBuilding);
}

// The valet hops out of a car they just parked and waves.
export function valetHop(car, bay) {
  if (valetFig) removeFigure(valetFig);
  const x = bay.x + 1.4, z = bay.z + 0.3;
  rush.lastPark = { x, z };
  valetFig = spawnFigure('valet', x, z, 0);
  setAnim(valetFig, 'wave');
  valetFig.life = 1.1;
}

/* ---------- drop-off and pick-up rings (Rush Hour) ---------- */
function buildRing(x, z, color, css, label) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.52, 1.7, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  group.add(ring);
  const fillMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false });
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1.52, 48), fillMat);
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.07;
  group.add(fill);
  const tex = addTextTexture(
    [{ text: label, size: 88, font: 'Fredoka, Arial, sans-serif', weight: '700', color: css, y: 128 }],
    { width: 512, height: 256, bg: '#0d1f1b', border: css },
  );
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(0, 0.03, 1.0);
  group.add(decal);
  group.visible = false;
  scene.add(group);
  return { group, ringMat, fillMat };
}

export const handoff = buildRing(HANDOFF.x, HANDOFF.z, 0x5ee6a8, '#5ee6a8', 'PICK-UP');

export const dropoff = buildRing(DROPOFF.x, DROPOFF.z, 0xffc247, '#ffc247', 'DROP-OFF');

/* ---------- guide arrow, dust, sparks and ring bursts ---------- */
export const guide = new THREE.Group();

{
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.75, 3),
    new THREE.MeshBasicMaterial({ color: 0xffc247, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  cone.rotation.x = Math.PI / 2;     // the tip points along +z
  cone.position.y = 0.15;
  guide.add(cone);
  guide.visible = false;
  scene.add(guide);
}
