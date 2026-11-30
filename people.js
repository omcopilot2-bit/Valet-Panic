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
  add(FIG.petHead, head, 0, 0.35, 0.2).scale.set(isFox ? 0.9 : 1, 0.95, 1.05);
  add(FIG.petMuzzle, isFox ? cream : belly, 0, 0.27, 0.34).scale.set(isFox ? 0.95 : 0.82, 0.58, isFox ? 1.35 : 0.9);
  add(FIG.petEye, black, -0.075, 0.39, 0.34).scale.set(0.55, 0.75, 0.45);
  add(FIG.petEye, black, 0.075, 0.39, 0.34).scale.set(0.55, 0.75, 0.45);
  const earGeo = isCat || isFox ? FIG.petEar : FIG.petWing;
  const earColor = isFox ? 0xb54e2f : fur;
  for (const side of [-1, 1]) {
    const ear = add(earGeo, earColor, side * 0.11, isCat || isFox ? 0.52 : 0.43, 0.17);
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
  Object.assign(rig, { id, sfx: data?.sfx || null, tier: bondTier(bondOf(id)), reactCd: 0, petCd: 0, carHopT: 0 });
  dressCompanion(rig, rig.tier);
  return rig;
}

const figures = new Set();
const companions = new Set();

let valetFig = null;

function makePerson(role, withCompanion = false) {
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

  let companionRig = null;
  if (role === 'valet' && withCompanion) {
    const companion = equippedCompanion();
    if (companion) {
      companionRig = makeCompanion(companion.species, companion.id);
    }
  }

  const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);                  // blob shadow, like the cars
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.scale.set(0.26, 0.26, 1);
  shadow.raycast = () => {};
  root.add(shadow);

  return { role, root, upper, legL, legR, armL, armR, bag, companionRig };
}

export function spawnFigure(role, x, z, yaw = 0, withCompanion = false) {
  const f = makePerson(role, withCompanion);
  Object.assign(f, {
    anim: 'idle', moveAnim: 'walk', after: 'idle', t: Math.random() * 6, yaw,
    path: null, speed: 0, onDone: null, delay: 0, life: null, poof: null, popIn: 0,
    px: x, pz: z, vs: 0, gait: 0, amp: 0, leanS: 0, blockT: 0, noCollide: false, buildingRoute: false,   // measured speed + gait phase, obstacle bookkeeping
    r: role === 'dog' ? 0.22 : 0.3,
  });
  f.root.position.set(x, 0.02, z);
  f.root.rotation.y = yaw;
  f.root.scale.setScalar(0.001);
  if (f.companionRig) {
    const pet = f.companionRig;
    companions.add(pet);
    pet.owner = f;
    pet.mode = 'follow';
    pet.x = x + Math.cos(yaw) * 0.62 + Math.sin(yaw) * -0.55;
    pet.z = z - Math.sin(yaw) * 0.62 + Math.cos(yaw) * -0.55;
    pet.root.position.x = pet.x;
    pet.root.position.z = pet.z;
    pet.root.rotation.y = yaw;
    pet.root.scale.setScalar(0.001);
    scene.add(pet.root);
  }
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
  if (f.companionRig) {
    scene.remove(f.companionRig.root);
    companions.delete(f.companionRig);
  }
  scene.remove(f.root);
  figures.delete(f);
  if (valetFig === f) valetFig = null;
}

export function clearFigures() {
  for (const f of [...figures]) removeFigure(f);
  for (const pet of companions) scene.remove(pet.root);
  companions.clear();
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
  f.upper.rotation.x = f.leanS;
  f.upper.position.y = bob;
}

const CAR_SEAT = { side: 0.5, back: 0.1, y: 0.72, scale: 1.15 };
const seatPos = (car) => ({
  x: car.x - Math.sin(car.yaw) * CAR_SEAT.back + Math.cos(car.yaw) * CAR_SEAT.side,
  z: car.z - Math.cos(car.yaw) * CAR_SEAT.back - Math.sin(car.yaw) * CAR_SEAT.side,
});
const earnsRewards = () => !rush.debugRun && !rush.sceneLab && !rush.tutorialRun && !tutorial.on;

export const activePet = () => {
  const pl = rush.pl;
  return pl ? pl.companionRig || (pl.fig && pl.fig.companionRig) || null : null;
};

function petSay(pet, event, chance = 1) {
  if (Math.random() >= chance) return;
  const lines = companionById(pet.id)?.voice?.[event];
  if (lines?.length) bubble(lines[Math.floor(Math.random() * lines.length)], pet.x, pet.z, pet.mode === 'carFollow' ? 1.9 : 1.5, true);
  if (pet.sfx && event !== 'sleep') audio.play('pet', 0, pet.sfx);
}

const REACT_ACTION = { perfect: 'hop', hand: 'hop', combo: 'hop', win: 'trick', bump: 'sit', rival: 'sniff', pet: 'hop' };
const ACTION_TIME = { hop: 0.9, sit: 1.8, sniff: 1.3 };

export function companionReact(pet, event) {
  if (!pet || (pet.reactCd > 0 && event !== 'pet')) return;
  pet.reactCd = 1;
  if (pet.mode === 'follow' || pet.mode === 'perch') {
    if (pet.mode === 'perch') { pet.mode = 'follow'; pet.perchCooldown = 2.2; }
    let action = REACT_ACTION[event] || 'hop';
    if (pet.hover || pet.species === 'parrot') action = event === 'bump' || event === 'rival' ? 'flutter' : 'trick';
    if (pet.species === 'cat' && event === 'bump') action = 'groom';
    pet.action = action; pet.goal = null;
    const trickTime = pet.species === 'parrot' ? 1.5 : pet.species === 'dog' ? 1.35 : 1.25;
    pet.actionTime = action === 'trick' ? trickTime : action === 'flutter' ? 1.3 : action === 'groom' ? 1.5 : ACTION_TIME[action] || 0.9;
    pet.decisionTime = Math.max(pet.decisionTime, 3);
  } else if (pet.mode === 'inCar' || pet.mode === 'carFollow') pet.carHopT = 0.5;
  else return;
  if (pet.species === 'parrot' && lastBubble && event !== 'pet' && Math.random() < 0.5) {
    pet.mimicText = lastBubble; pet.mimicIn = 1.4; return;
  }
  petSay(pet, event, event === 'perfect' || event === 'combo' ? 0.7 : 1);
}

export function petThePet() {
  const pet = activePet();
  if (!pet || pet.petCd > 0 || !['follow', 'perch', 'inCar', 'carFollow'].includes(pet.mode)) return false;
  pet.petCd = 0.7;
  companionReact(pet, 'pet');
  for (let i = 0; i < 3; i++) puff(pet.x + (Math.random() - 0.5) * 0.4, pet.root.position.y + 0.55, pet.z + (Math.random() - 0.5) * 0.4, { color: 0xff6f91, size: 0.3, life: 0.9, vy: 1, grow: 1.5, opacity: 0.9, add: true });
  if (earnsRewards() && (rush.petPets || 0) < 5) { rush.petPets = (rush.petPets || 0) + 1; addBond(pet.id, 1); }
  return true;
}

export function tapPetAt(clientX, clientY) {
  const pet = activePet();
  if (!pet || pet.mode === 'boarding' || pet.mode === 'exiting') return false;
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
  pet.phase += dt * (pet.speed > 0.3 ? 9 : 2.3);
  pet.actionTime = Math.max(0, pet.actionTime - dt);
  pet.reactCd = Math.max(0, (pet.reactCd || 0) - dt);
  pet.petCd = Math.max(0, (pet.petCd || 0) - dt);
  pet.carHopT = Math.max(0, (pet.carHopT || 0) - dt);
  if (pet.mimicIn > 0 && (pet.mimicIn -= dt) <= 0) { bubble(pet.mimicText, pet.x, pet.z, pet.mode === 'carFollow' ? 1.9 : 1.6, true); audio.play('pet', 0, 'chirp'); }
  if (pet.mode === 'boarding' || pet.mode === 'exiting') {
    const b = pet.boarding;
    b.time = Math.min(b.duration, b.time + dt);
    const t = b.time / b.duration, ease = t * t * (3 - 2 * t);
    pet.x = THREE.MathUtils.lerp(b.fromX, b.toX, ease);
    pet.z = THREE.MathUtils.lerp(b.fromZ, b.toZ, ease);
    const jumpHeight = pet.mode === 'boarding' ? 0.55 : 0.32;
    pet.root.position.set(pet.x, THREE.MathUtils.lerp(b.fromY, b.toY, ease) + Math.sin(t * Math.PI) * jumpHeight, pet.z);
    const turn = Math.atan2(Math.sin(b.yaw - pet.root.rotation.y), Math.cos(b.yaw - pet.root.rotation.y));
    pet.root.rotation.y += turn * (1 - Math.exp(-dt * 7));
    pet.root.scale.setScalar(pet.mode === 'boarding' ? THREE.MathUtils.lerp(1.3, CAR_SEAT.scale, ease) : THREE.MathUtils.lerp(CAR_SEAT.scale, 1.3, ease));
    if (t >= 1) {
      pet.boarding = null;
      if (pet.mode === 'boarding') pet.mode = 'inCar';
      else { pet.mode = 'follow'; pet.goal = null; pet.root.position.y = 0.02; }
    }
    return;
  }
  if (pet.mode === 'inCar' && pet.car) {
    const car = pet.car, seat = seatPos(car), speed = Math.min(1, car.speed / 4);
    pet.x = seat.x; pet.z = seat.z;
    const hop = pet.carHopT > 0 ? Math.sin((1 - pet.carHopT / 0.5) * Math.PI) * 0.2 : 0;
    pet.root.position.set(pet.x, CAR_SEAT.y + (pet.hover ? 0.2 : 0) + hop + Math.sin(pet.phase * 1.3) * 0.015 * (0.4 + speed), pet.z);
    const want = car.yaw + 0.5;
    pet.root.rotation.y += Math.atan2(Math.sin(want - pet.root.rotation.y), Math.cos(want - pet.root.rotation.y)) * Math.min(1, dt * 6);
    if (pet.tail) pet.tail.rotation.y = Math.sin(pet.phase * 1.8) * (0.3 + speed * 0.4);
    if (pet.head) pet.head.rotation.x = -speed * 0.15;
    pet.legs.forEach((leg) => { leg.rotation.x = 0; });
    pet.body.scale.set(1, 1, 1); pet.body.position.y = 0;
    pet.root.scale.setScalar(CAR_SEAT.scale);
    return;
  }
  if (pet.mode === 'carFollow' && pet.car) {
    const car = pet.car, fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), sx = Math.cos(car.yaw), sz = -Math.sin(car.yaw);
    const tx = car.x - fx * 2.05 + sx * 0.72, tz = car.z - fz * 2.05 + sz * 0.72;
    const dx = tx - pet.x, dz = tz - pet.z, d = Math.hypot(dx, dz);
    const step = Math.min(d * (1 - Math.exp(-dt * 5)), (d > 4 ? 7 : 5.2) * dt);
    if (d > 0.001) { pet.x += dx / d * step; pet.z += dz / d * step; }
    pet.yaw = car.yaw + 0.25;
    pet.root.position.set(pet.x, 1.0 + Math.sin(pet.phase * 0.55) * 0.08 + (pet.carHopT > 0 ? Math.sin((1 - pet.carHopT / 0.5) * Math.PI) * 0.3 : 0), pet.z);
    pet.root.rotation.y += Math.atan2(Math.sin(pet.yaw - pet.root.rotation.y), Math.cos(pet.yaw - pet.root.rotation.y)) * Math.min(1, dt * 4);
    pet.wings.forEach((wing, i) => { wing.rotation.z = Math.sin(pet.phase * 5 + i * Math.PI) * 0.72; });
    pet.root.scale.setScalar(1.3);
    return;
  }

  const owner = pet.owner;
  if (!owner || owner.poof !== null) return;
  const pos = owner.root.position;
  const yaw = owner.root.rotation.y;
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
  const distance = Math.hypot(pet.x - pos.x, pet.z - pos.z);

  if (pet.species === 'parrot') {
    const running = owner.anim === 'run' && owner.vs > 0.55;
    pet.stillTime = !running && owner.vs < 0.08 ? (pet.stillTime || 0) + dt : 0;
    pet.perchCooldown = Math.max(0, (pet.perchCooldown || 0) - dt);
    pet.perchTrickTime = (pet.perchTrickTime ?? 14) - dt;
    if (running && pet.mode === 'perch') {
      pet.mode = 'follow'; pet.goal = null;
      pet.takeoffTime = 0.52;
      pet.action = 'flutter'; pet.actionTime = 0.52;
    }
    else if (pet.stillTime >= 1.5 && pet.perchCooldown <= 0) pet.mode = 'perch';
    if (pet.mode === 'perch') {
      if (pet.perchTrickTime <= 0) {
        pet.mode = 'follow'; pet.action = 'trick'; pet.actionTime = 1.5; pet.goal = null;
        pet.perchCooldown = 2.2; pet.perchTrickTime = 22 + Math.random() * 18;
      } else {
        const tx = pos.x + sideX * 0.2 + forwardX * 0.04;
        const tz = pos.z + sideZ * 0.2 + forwardZ * 0.04;
        const blend = 1 - Math.exp(-dt * 8);
        pet.x += (tx - pet.x) * blend; pet.z += (tz - pet.z) * blend;
        pet.root.position.set(pet.x, 0.88 + Math.sin(pet.phase * 0.7) * 0.015, pet.z);
        pet.yaw = yaw;
        pet.wings.forEach((wing) => { wing.rotation.z *= Math.exp(-dt * 9); });
        pet.root.rotation.y += Math.atan2(Math.sin(pet.yaw - pet.root.rotation.y), Math.cos(pet.yaw - pet.root.rotation.y)) * blend;
        pet.root.scale.setScalar(Math.min(1, Math.min(1, owner.popIn / 0.15)) * 1.3);
        return;
      }
    }
  }

  if (pet.species === 'cat') {
    pet.napT = owner.vs < 0.08 ? (pet.napT || 0) + dt : 0;
    if (pet.action === 'follow' && pet.napT > 6) { pet.action = 'sleep'; pet.actionTime = 99; pet.goal = null; pet.zzzT = 0; }
    if (pet.action === 'sleep') {
      pet.zzzT -= dt;
      if (pet.zzzT <= 0) { pet.zzzT = 3; petSay(pet, 'sleep'); }
      if (owner.vs > 0.25) { pet.action = 'follow'; pet.actionTime = 0; pet.napT = 0; }
    }
  }

  pet.decisionTime -= dt;
  if (pet.actionTime <= 0 && pet.action !== 'follow') {
    if (pet.action === 'sniff' && pet.digFind) petFindCoins(pet);
    pet.digFind = false;
    pet.action = 'follow'; pet.goal = null;
  }
  pet.takeoffTime = Math.max(0, (pet.takeoffTime || 0) - dt);
  if (pet.action === 'follow' && pet.decisionTime <= 0 && distance < 2.4) {
    pet.decisionTime = 6 + Math.random() * 8;
    const roll = Math.random();
    if (pet.species === 'dog') {
      const trickBoost = 0.04 * (pet.tier || 0);
      if (roll < 0.07 + trickBoost) { pet.action = 'trick'; pet.actionTime = 1.35; pet.goal = null; petSay(pet, 'idle', 0.5); }
      else if (roll < 0.34 + trickBoost) { pet.action = 'sniff'; pet.actionTime = 1.3 + Math.random() * 1.3; pet.goal = null; pet.digFind = Math.random() < 0.18; }
      else if (roll < 0.5 + trickBoost) { pet.action = 'sit'; pet.actionTime = 1.8 + Math.random() * 2; pet.goal = null; }
      else if (roll < 0.56 + trickBoost) { pet.action = 'hop'; pet.actionTime = 0.9; pet.goal = null; }
      else if (roll < 0.62 + trickBoost) { pet.action = 'spin'; pet.actionTime = 1.4; pet.goal = null; }
      else if (roll < 0.78 + trickBoost) {
        pet.action = 'explore'; pet.actionTime = 2 + Math.random() * 1.5;
        const a = Math.random() * Math.PI * 2, r = 1.1 + Math.random() * 1.1;
        pet.goal = [pos.x + Math.cos(a) * r, pos.z + Math.sin(a) * r];
      }
    } else if ((pet.species === 'cat' || pet.species === 'fox' || pet.species === 'parrot' || pet.species === 'robot') && roll < 0.1 + 0.04 * (pet.tier || 0)) {
      pet.action = 'trick'; pet.actionTime = pet.species === 'parrot' ? 1.5 : 1.25; pet.goal = null; petSay(pet, 'idle', 0.5);
    } else if (pet.species === 'cat' && roll < 0.28) { pet.action = 'groom'; pet.actionTime = 1.5; pet.goal = null; }
    else if (pet.species === 'fox' && roll < 0.25) { pet.action = 'hop'; pet.actionTime = 0.9; pet.goal = null; }
    else if (pet.species === 'parrot' && roll < 0.3) { pet.action = 'flutter'; pet.actionTime = 1.3; pet.goal = null; }
  }

  if (!pet.goal || (pet.action === 'follow' && distance > 1.35)) {
    const gap = owner.vs > 0.4 ? 0.95 : 0.72;
    const side = pet.species === 'parrot' ? 0.9 + Math.sin(pet.phase * 0.4) * 0.28 : 0.65 + Math.sin(pet.phase * 0.25) * 0.35;
    pet.goal = [pos.x - forwardX * gap + sideX * side, pos.z - forwardZ * gap + sideZ * side];
  }
  let dx = pet.goal ? pet.goal[0] - pet.x : 0, dz = pet.goal ? pet.goal[1] - pet.z : 0;
  let d = Math.hypot(dx, dz);
  let speed = pet.action === 'explore' ? 2.25 : owner.vs > 2.5 || distance > 2.2 ? 4.8 : 2.65;
  if (pet.species === 'cat') speed *= 0.78;
  if (pet.species === 'parrot' || pet.species === 'robot') speed *= 1.15;
  const stillActions = ['sniff', 'sit', 'spin', 'hop', 'groom', 'flutter', 'trick', 'sleep'];
  let moving = d > 0.12 && !stillActions.includes(pet.action);
  if (distance > 3.4) { pet.action = 'follow'; pet.goal = [pos.x - forwardX * 0.7, pos.z - forwardZ * 0.7]; dx = pet.goal[0] - pet.x; dz = pet.goal[1] - pet.z; d = Math.hypot(dx, dz); moving = d > 0.12; speed = 5.5; }
  if (moving && d > 0) {
    const step = Math.min(d, speed * dt), targetYaw = Math.atan2(dx, dz);
    const currentYaw = pet.moveYaw ?? targetYaw;
    const turn = Math.atan2(Math.sin(targetYaw - currentYaw), Math.cos(targetYaw - currentYaw));
    pet.moveYaw = currentYaw + THREE.MathUtils.clamp(turn, -4.8 * dt, 4.8 * dt);
    const proxy = { x: pet.x, z: pet.z, r: 0.19, role: 'companion', buildingRoute: false, noCollide: false };
    let chosen = null;
    const turnStep = Math.max(0.04, 5.2 * dt);
    for (const offset of [0, turnStep, -turnStep, turnStep * 2, -turnStep * 2, turnStep * 3, -turnStep * 3, Math.PI]) {
      const a = pet.moveYaw + offset;
      const x = pet.x + Math.sin(a) * step, z = pet.z + Math.cos(a) * step;
      if (clearWalkerStep(proxy, x, z)) { chosen = [x, z, a]; break; }
    }
    if (chosen) { pet.x = chosen[0]; pet.z = chosen[1]; pet.moveYaw = chosen[2]; }
    pet.yaw = pet.moveYaw;
  } else if (pet.action === 'spin' || pet.action === 'trick' && (pet.species === 'dog' || pet.species === 'robot' || pet.species === 'parrot')) pet.yaw += dt * (pet.species === 'robot' ? 6 : 5.2);

  const travel = Math.hypot(pet.x - (pet.lastX ?? pet.x), pet.z - (pet.lastZ ?? pet.z));
  pet.speed += (Math.min(6, travel / Math.max(dt, 1e-4)) - pet.speed) * (1 - Math.exp(-dt * 8));
  pet.lastX = pet.x; pet.lastZ = pet.z;
  const walk = Math.min(1, pet.speed / 2.2);
  const trickDuration = pet.species === 'parrot' ? 1.5 : pet.species === 'dog' ? 1.35 : 1.25;
  const trickProgress = pet.action === 'trick' ? 1 - pet.actionTime / trickDuration : 0;
  const trickArc = pet.action === 'trick' ? Math.sin(Math.PI * THREE.MathUtils.clamp(trickProgress, 0, 1)) : 0;
  pet.root.position.x = pet.x;
  pet.root.position.z = pet.z;
  const turn = Math.atan2(Math.sin(pet.yaw - pet.root.rotation.y), Math.cos(pet.yaw - pet.root.rotation.y));
  pet.root.rotation.y += turn * (1 - Math.exp(-dt * 7));

  if (pet.species === 'dog') {
    const stride = Math.sin(pet.phase) * 0.58 * walk;
    pet.legs.forEach((leg, i) => { leg.rotation.x = stride * (i === 0 || i === 3 ? 1 : -1); });
    pet.body.position.y = Math.abs(Math.sin(pet.phase * 2)) * 0.035 * walk - (pet.action === 'sit' ? 0.07 : 0);
    pet.tail.rotation.y = Math.sin(pet.phase * 1.8) * 0.5;
    pet.head.rotation.x = pet.action === 'sniff' ? 0.42 : pet.action === 'sit' ? -0.12 : Math.sin(pet.phase * 0.5) * 0.035;
    pet.root.position.y = 0.02 + (pet.action === 'hop' ? Math.sin((1 - pet.actionTime / 0.9) * Math.PI) * 0.36 : trickArc * 0.28);
  } else {
    const sleeping = pet.action === 'sleep';
    pet.body.scale.y += ((sleeping ? 0.78 : 1) - pet.body.scale.y) * Math.min(1, dt * 6);
    pet.body.position.y = sleeping ? -0.05 : 0;
    pet.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(pet.phase + i * Math.PI) * 0.35 * walk; });
    pet.body.rotation.x = pet.species === 'cat' && pet.action === 'groom' ? 0.24 + Math.sin(pet.phase * 2) * 0.04 : 0;
    pet.body.rotation.z = pet.species === 'cat' && pet.action === 'trick' ? Math.sin(Math.PI * trickProgress) * Math.PI : 0;
    if (pet.tail) pet.tail.rotation.y = Math.sin(pet.phase * 1.1) * (pet.species === 'cat' ? 0.42 : 0.28);
    const flapSpeed = pet.action === 'trick' || pet.action === 'flutter' ? 7 : 3;
    pet.wings.forEach((wing, i) => { wing.rotation.z = Math.sin(pet.phase * (pet.species === 'parrot' ? flapSpeed : 1.5) + i * Math.PI) * (pet.species === 'parrot' ? (pet.action === 'trick' || pet.action === 'flutter' ? 0.78 : 0.48) : 0.22); });
    if (pet.hover) pet.root.position.y = 0.32 + Math.sin(pet.phase * 0.45) * 0.07 + trickArc * 0.28;
    else if (pet.species === 'parrot') {
      const takeoff = pet.takeoffTime > 0 ? Math.sin((pet.takeoffTime / 0.52) * Math.PI) * 0.16 : 0;
      pet.root.position.y = 0.94 + Math.sin(pet.phase * 0.65) * 0.09 + trickArc * 0.55 + takeoff;
    }
    else pet.root.position.y = 0.02 + (pet.action === 'hop' ? Math.abs(Math.sin(pet.phase * 1.4)) * 0.13 : pet.species === 'fox' && pet.action === 'trick' ? trickArc * 0.42 : 0);
    if (pet.species === 'fox' && pet.action === 'trick') {
      const fx = Math.sin(pet.yaw), fz = Math.cos(pet.yaw);
      pet.root.position.x += fx * trickArc * 0.38; pet.root.position.z += fz * trickArc * 0.38;
    }
  }
  const appear = Math.min(1, owner.popIn / 0.15);
  pet.root.scale.setScalar(Math.max(0.001, appear * 1.3));
}

export function companionEnterCar(fig, car) {
  const pet = fig && fig.companionRig;
  if (!pet) return null;
  fig.companionRig = null;
  pet.owner = null;
  pet.car = car;
  pet.goal = null;
  if (pet.species === 'parrot') {
    pet.mode = 'carFollow';
    return pet;
  }
  const dx = pet.x - car.x, dz = pet.z - car.z, distance = Math.hypot(dx, dz);
  if (distance > 1.8) { pet.x = car.x + dx / distance * 1.4; pet.z = car.z + dz / distance * 1.4; }
  const seat = seatPos(car);
  pet.mode = 'boarding';
  pet.boarding = {
    time: 0, duration: 0.55,
    fromX: pet.x, fromZ: pet.z, fromY: pet.root.position.y,
    toX: seat.x, toZ: seat.z, toY: CAR_SEAT.y + (pet.hover ? 0.2 : 0), yaw: car.yaw + 0.5,
  };
  return pet;
}

export function companionExitCar(fig, pet) {
  if (!fig || !pet) return;
  fig.companionRig = pet;
  pet.owner = fig;
  pet.car = null;
  pet.goal = null;
  pet.action = 'follow';
  pet.actionTime = 0;
  pet.decisionTime = 4 + Math.random() * 4;
  if (pet.species === 'parrot') {
    pet.mode = 'follow';
    pet.stillTime = 0;
    pet.root.scale.setScalar(1.3);
    return;
  }
  pet.mode = 'exiting';
  pet.boarding = {
    time: 0, duration: 0.38,
    fromX: pet.x, fromZ: pet.z, fromY: CAR_SEAT.y,
    toX: fig.root.position.x + 0.55, toZ: fig.root.position.z - 0.35, toY: 0.02, yaw: fig.root.rotation.y,
  };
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
    if (f.delay > 0) {
      f.delay -= dt;
      if (f.delay <= 0 && f.path) f.anim = f.moveAnim;
    } else if (f.path) {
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
