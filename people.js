import { uniforms } from './uniforms.js';
import { edgeLight } from './car-visuals.js';
import { reduceMotion } from './config.js';
import { groundRing } from './rings.js';
// People (valet, guests, rival, doorman, dog), the drop-off / pick-up rings and the guide arrow.
import * as THREE from 'three';
import { mergeGeometries } from './assets/utils/BufferGeometryUtils.js';
import { bodyOffsets, CAR_BODY_RADIUS, circleVsCollider, circleVsParkingBox, separationNormal } from './collision.js';
import { SHADOW_GEO, SHADOW_MAT } from './cars.js';
import { arrivalPath, BOUNDS, BUILDING_MIN_Z, DROPOFF, HANDOFF, HATS, OUTFITS, PARKED_HALF, SPAWN, WALK_Z } from './config.js';
import { audio, bubble, lastBubble, scene, worldToScreen } from './core.js';
import { addBond, addCoins, bondOf, equippedCompanion, equippedItem } from './progress.js';
import { bondTier, companionById } from './economy.js';
import { puff } from './fx.js';
import { cars, G, rush, slots, tutorial } from './state.js';
import { addTextTexture } from './world.js';

const SKIN_TONES = [
  0xf5d9bf, 0xf1c8a0, 0xe3b28b, 0xd9a273,
  0xc58b65, 0xb07a52, 0x8a5a3c, 0x5d3a26,
];

const HAIR_TONES = [
  0x171210, // black
  0x302018, // dark brown
  0x493020, // brown
  0x70452c, // chestnut
  0x944d32, // auburn
  0xb8793f, // copper
  0xd0aa69, // blonde
  0xe1c99a, // light blonde
  0x77777b, // grey
  0xaaa9a5, // silver
];

const COAT_TONES = [0x6e3b4a, 0x2f4f6e, 0x7a6a3c, 0x3d5b4a, 0x58406e, 0x8a4a3a, 0x30343a, 0xc2b8a2];

const PANT_TONES = [0x20262c, 0x3a3328, 0x2b3a4a, 0x4a4a4a];

const pick = (a) => a[Math.floor(Math.random() * a.length)];

const CAT_HEAD_FORWARD_OFFSET = 0.30;
const DOG_HEAD_FORWARD_OFFSET = CAT_HEAD_FORWARD_OFFSET;

const CAT_TORSO_PROFILE = [
  { z: -0.38, rx: 0.004, ry: 0.008, cy: 0.18 },
  { z: -0.34, rx: 0.075, ry: 0.085, cy: 0.18 },
  { z: -0.26, rx: 0.13, ry: 0.125, cy: 0.18 },
  { z: -0.18, rx: 0.145, ry: 0.14, cy: 0.19 },
  { z: -0.1, rx: 0.12, ry: 0.125, cy: 0.185 },
  { z: -0.03, rx: 0.097, ry: 0.105, cy: 0.18 },
  { z: 0.06, rx: 0.115, ry: 0.12, cy: 0.185 },
  { z: 0.15, rx: 0.15, ry: 0.145, cy: 0.2 },
  { z: 0.22, rx: 0.13, ry: 0.125, cy: 0.205 },
  { z: 0.28, rx: 0.085, ry: 0.08, cy: 0.21 },
  { z: 0.31, rx: 0.004, ry: 0.008, cy: 0.21 },
];

function catTorsoProfileAt(z) {
  const first = CAT_TORSO_PROFILE[0], last = CAT_TORSO_PROFILE[CAT_TORSO_PROFILE.length - 1];
  if (z <= first.z) return first;
  if (z >= last.z) return last;
  const i = CAT_TORSO_PROFILE.findIndex((point, index) => index < CAT_TORSO_PROFILE.length - 1 && z <= CAT_TORSO_PROFILE[index + 1].z);
  const p0 = CAT_TORSO_PROFILE[i], p1 = CAT_TORSO_PROFILE[i + 1];
  const before = CAT_TORSO_PROFILE[Math.max(0, i - 1)], after = CAT_TORSO_PROFILE[Math.min(CAT_TORSO_PROFILE.length - 1, i + 2)];
  const span = p1.z - p0.z, t = (z - p0.z) / span;
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t;
  const h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2;
  const sample = (key) => {
    const m0 = (p1[key] - before[key]) / (p1.z - before.z || span);
    const m1 = (after[key] - p0[key]) / (after.z - p0.z || span);
    return h00 * p0[key] + h10 * span * m0 + h01 * p1[key] + h11 * span * m1;
  };
  return { z, rx: Math.max(0.003, sample('rx')), ry: Math.max(0.004, sample('ry')), cy: sample('cy') };
}

function catTorsoTopY(x, z) {
  const { rx, ry, cy } = catTorsoProfileAt(z);
  return cy + ry * Math.sqrt(Math.max(0.015, 1 - (x / rx) ** 2));
}

function catTorsoFrontZ(x, y) {
  let front = -0.38;
  for (let z = -0.38; z <= 0.31; z += 0.004) {
    const profile = catTorsoProfileAt(z);
    const inside = (x / profile.rx) ** 2 + ((y - profile.cy) / profile.ry) ** 2;
    if (inside <= 1) front = z;
  }
  return front + 0.002;
}

function createCatTorsoGeometry() {
  const longitudinalSegments = 64, radialSegments = 24, stride = radialSegments + 1;
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i <= longitudinalSegments; i++) {
    const t = i / longitudinalSegments;
    const z = THREE.MathUtils.lerp(CAT_TORSO_PROFILE[0].z, CAT_TORSO_PROFILE[CAT_TORSO_PROFILE.length - 1].z, t);
    const profile = catTorsoProfileAt(z);
    for (let j = 0; j <= radialSegments; j++) {
      const angle = j / radialSegments * Math.PI * 2;
      positions.push(profile.rx * Math.cos(angle), profile.cy + profile.ry * Math.sin(angle), z);
      uvs.push(j / radialSegments, t);
    }
  }
  for (let i = 0; i < longitudinalSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j, b = a + stride, c = b + 1, d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }
  const startCenter = positions.length / 3;
  positions.push(0, CAT_TORSO_PROFILE[0].cy, CAT_TORSO_PROFILE[0].z); uvs.push(0.5, 0);
  const endCenter = positions.length / 3;
  positions.push(0, CAT_TORSO_PROFILE[CAT_TORSO_PROFILE.length - 1].cy, CAT_TORSO_PROFILE[CAT_TORSO_PROFILE.length - 1].z);
  uvs.push(0.5, 1);
  for (let j = 0; j < radialSegments; j++) {
    indices.push(startCenter, j + 1, j);
    const end = longitudinalSegments * stride + j;
    indices.push(endCenter, end, end + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

// Geometry and materials are shared by every figure, so removing a figure never disposes anything.
const FIG = {
  cuff: new THREE.CylinderGeometry(.054,.054,.05,10),
  piping: new THREE.BoxGeometry(.1,.013,.035),
  scarf: new THREE.CylinderGeometry(.175,.19,.072,12),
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

  // Dedicated fox geometry
  foxBody: new THREE.SphereGeometry(0.22, 18, 14),
  foxTorso: new THREE.SphereGeometry(0.22, 22, 16),
  foxHead: new THREE.SphereGeometry(0.17, 20, 16),
  foxEar: new THREE.ConeGeometry(0.067, 0.23, 7),
  foxMuzzle: new THREE.ConeGeometry(0.074, 0.24, 8),
  foxTailTip: new THREE.SphereGeometry(0.105, 14, 10),

  catBody: createCatTorsoGeometry(),
  catHead: new THREE.SphereGeometry(0.17, 32, 24),
  petMuzzle: new THREE.SphereGeometry(0.095, 8, 6),
  petEye: new THREE.SphereGeometry(0.035, 8, 6),
  petEar: new THREE.ConeGeometry(0.085, 0.2, 5),
  petLeg: new THREE.CapsuleGeometry(0.045, 0.13, 2, 5),
  petTail: new THREE.CylinderGeometry(0.035, 0.06, 0.34, 6),
  petWing: new THREE.SphereGeometry(0.13, 8, 6),
  petBeak: new THREE.ConeGeometry(0.07, 0.14, 5),
  petFoot: new THREE.CylinderGeometry(0.025, 0.025, 0.1, 5),
  catWhisker: new THREE.CylinderGeometry(0.002, 0.003, 0.19, 5),
  catTail: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.11, -0.035),
    new THREE.Vector3(0, 0.23, -0.11), new THREE.Vector3(0, 0.34, -0.22),
    new THREE.Vector3(0, 0.36, -0.33),
  ]), 24, 0.042, 8, false),
  catTailRing: new THREE.TorusGeometry(0.038, 0.005, 6, 12),
  catBedBase: new THREE.CylinderGeometry(0.49, 0.54, 0.15, 14),
  catBedPad: new THREE.SphereGeometry(0.4, 12, 8),
  catBedRim: new THREE.TorusGeometry(0.36, 0.075, 6, 16),
  petRestBase: new THREE.CylinderGeometry(0.46, 0.5, 0.13, 12),
  petRestPad: new THREE.SphereGeometry(0.39, 10, 8),
  petRestRing: new THREE.TorusGeometry(0.34, 0.065, 5, 14),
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

// ---- Guest appearance -------------------------------------------------------
// Each guest costs the same draw calls as before: one head mesh (face, nose,
// ears and neck together) and one hair mesh. Hair is generated from the head's
// own surface, so it follows every head shape and cannot cut through it.

const GUEST_SKIN = [0xf0d0b8, 0xe6bc9c, 0xd6a581, 0xc28e68, 0xab7753, 0x8d5d3f, 0x7d5137, 0x68422f];

const HAIR = {
  black: 0x17120f, darkBrown: 0x2d1f17, brown: 0x4a3223, lightBrown: 0x6f5139,
  darkBlonde: 0x93744f, blonde: 0xbb9c6c, auburn: 0x6a3222, grey: 0x6e6a66, silver: 0xa5a29d,
};

// Natural pairings per skin tone (same order as GUEST_SKIN). Repeats weight the odds.
const LIGHT_HAIR = ['darkBrown', 'brown', 'brown', 'lightBrown', 'darkBlonde', 'blonde', 'auburn', 'black', 'grey', 'silver'];
const MEDIUM_HAIR = ['black', 'black', 'darkBrown', 'darkBrown', 'brown', 'grey'];
const DEEP_HAIR = ['black', 'black', 'black', 'black', 'darkBrown', 'grey'];
const GUEST_HAIR_BY_SKIN = [LIGHT_HAIR, LIGHT_HAIR, LIGHT_HAIR, MEDIUM_HAIR, MEDIUM_HAIR, DEEP_HAIR, DEEP_HAIR, DEEP_HAIR];

const GUEST_HEAD_SHAPES = [
  { w: 1.00, h: 1.00, d: 1.00, jaw: 0.86 }, // oval
  { w: 1.05, h: 0.97, d: 1.00, jaw: 0.94 }, // round
  { w: 0.95, h: 1.02, d: 0.98, jaw: 0.84 }, // narrow
  { w: 1.05, h: 1.00, d: 1.01, jaw: 0.96 }, // broad
  { w: 0.99, h: 1.00, d: 1.03, jaw: 0.90 }, // soft jaw
  { w: 1.02, h: 0.99, d: 0.98, jaw: 1.00 }, // square jaw
];

const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
const bump = (az, el, a0, e0, sa, se) => Math.exp(-(((az - a0) / sa) ** 2) - ((el - e0) / se) ** 2);

// Point on the skin in the direction (az: 0 = face, el: up), relative to the head centre.
function guestSkinPoint(shape, az, el) {
  const dx = Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = Math.cos(az) * Math.cos(el);
  const lower = smooth(0, 0.95, -dy);
  const p = new THREE.Vector3(
    dx * 0.132 * shape.w * THREE.MathUtils.lerp(1, shape.jaw, lower),
    dy * (dy < 0 ? 0.158 : 0.165) * shape.h,
    dz * 0.14 * shape.d * (dz > 0 ? 1 - 0.04 * smooth(0, 0.6, dy) : 1.02),
  );
  if (dz > 0) {
    p.z += 0.017 * bump(az, el, 0, -0.2, 0.11, 0.1)        // nose tip
      + 0.007 * bump(az, el, 0, -0.04, 0.07, 0.17)         // nose bridge
      + 0.003 * bump(az, el, 0, 0.19, 0.55, 0.09)          // brow
      - 0.0045 * (bump(az, el, -0.34, 0.03, 0.17, 0.1) + bump(az, el, 0.34, 0.03, 0.17, 0.1)) // eye sockets
      + 0.008 * bump(az, el, 0, -0.78, 0.35, 0.17);        // chin
  }
  return p;
}

function mergeGuestParts(parts, extra) {
  const data = { position: [], normal: [], [extra]: [] };
  const indices = [];
  let offset = 0;
  for (const geometry of parts) {
    for (const name of Object.keys(data)) {
      for (const value of geometry.getAttribute(name).array) data[name].push(value);
    }
    for (const index of geometry.index.array) indices.push(index + offset);
    offset += geometry.getAttribute('position').count;
    geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries(data)) {
    merged.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'uv' ? 2 : 3));
  }
  merged.setIndex(indices);
  merged.computeBoundingSphere();
  return merged;
}

// Ears and neck sample a blank patch of the face texture (the back of the head).
function plainSkin(geometry) {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.75, 0.5);
  return geometry;
}

function makeGuestHeadGeometry(shape) {
  const ws = 48, hs = 36;
  const head = new THREE.SphereGeometry(1, ws, hs);
  const pos = head.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const p = guestSkinPoint(shape, Math.atan2(x, z), Math.asin(THREE.MathUtils.clamp(y, -1, 1)));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  head.computeVertexNormals();
  const normal = head.getAttribute('normal');       // hide the texture seam
  for (let row = 0; row <= hs; row++) {
    const a = row * (ws + 1), b = a + ws;
    const n = new THREE.Vector3().fromBufferAttribute(normal, a)
      .add(new THREE.Vector3().fromBufferAttribute(normal, b)).normalize();
    normal.setXYZ(a, n.x, n.y, n.z);
    normal.setXYZ(b, n.x, n.y, n.z);
  }

  const parts = [head];
  for (const side of [-1, 1]) {
    const at = guestSkinPoint(shape, side * Math.PI / 2, -0.04);
    const ear = new THREE.SphereGeometry(1, 10, 8);
    ear.scale(0.012, 0.032, 0.021);
    ear.translate(at.x + side * 0.004, at.y, at.z - 0.008);
    parts.push(plainSkin(ear));
  }
  const neck = new THREE.CylinderGeometry(0.05, 0.056, 0.1, 14, 1, true);
  neck.translate(0, -0.14, -0.012);
  parts.push(plainSkin(neck));
  return mergeGuestParts(parts, 'uv');
}

const GUEST_HEADS = GUEST_HEAD_SHAPES.map(makeGuestHeadGeometry);

// Hairlines: [angle away from the face, lowest elevation covered by hair].
const SHORT_LINE = [[0, 0.64], [0.55, 0.6], [0.95, 0.42], [1.2, 0.08], [1.34, 0.06], [1.45, 0.3], [1.75, 0.27], [2.05, -0.2], [2.5, -0.42], [Math.PI, -0.46]];
const FULL_LINE = [[0, 0.62], [0.45, 0.55], [0.85, 0.34], [1.15, 0.12], [1.45, -0.12], [1.9, -0.5], [Math.PI, -0.62]];

function hairlineAt(line, angle) {
  let i = 1;
  while (i < line.length - 1 && angle > line[i][0]) i++;
  const [a0, e0] = line[i - 1], [a1, e1] = line[i];
  return THREE.MathUtils.lerp(e0, e1, THREE.MathUtils.clamp((angle - a0) / (a1 - a0), 0, 1));
}

// Soft strand streaks, stored as vertex colours so one material tint still works.
function shadeStrands(geometry, phase) {
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length / 3; i++) {
    colors.fill(0.9 + 0.1 * Math.sin(phase(i) * 31) * Math.sin(phase(i) * 13 + 1.7), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// A closed-around grid surface: point(u, v) gives each vertex.
function guestSurface(cols, rows, point) {
  const positions = [], indices = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const p = point(c / cols, r / rows);
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + cols + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return shadeStrands(geometry, (i) => (i % (cols + 1)) / cols * Math.PI * 2);
}

function guestHairBall(sx, sy, sz, x, y, z, tilt = 0) {
  const geometry = new THREE.SphereGeometry(1, 18, 12);
  geometry.scale(sx, sy, sz);
  geometry.rotateX(tilt);
  geometry.translate(x, y, z);
  return shadeStrands(geometry, (i) => (i % 19) / 18 * Math.PI * 2);
}

const HAIR_STYLES = {
  maleShort: { line: SHORT_LINE, volume: 0.008 },
  malePart: { line: SHORT_LINE, volume: 0.011, top: 0.012, part: -0.55 },
  maleCurly: { line: SHORT_LINE, volume: 0.018, curl: 0.006 },
  maleSwept: { line: SHORT_LINE, volume: 0.01, quiff: 0.028 },
  femaleBob: { line: FULL_LINE, volume: 0.016, part: -0.4, drop: -0.13 },
  femaleLong: { line: FULL_LINE, volume: 0.015, part: 0.15, drop: -0.27 },
  femalePonytail: { line: FULL_LINE, volume: 0.01 },
  femaleBun: { line: FULL_LINE, volume: 0.01 },
};

function makeGuestHair(shape, name) {
  const style = HAIR_STYLES[name];
  const outward = (az, el, lift) => {
    const p = guestSkinPoint(shape, az, el);
    return p.addScaledVector(p.clone().normalize(), lift);
  };
  const parts = [guestSurface(96, 22, (u, v) => {
    const az = u * Math.PI * 2 - Math.PI;
    const ragged = 0.011 * Math.sin(az * 23) + 0.007 * Math.sin(az * 41 + 1);
    const el = THREE.MathUtils.lerp(hairlineAt(style.line, Math.abs(az)) + ragged, Math.PI / 2, v);
    const crown = smooth(0.35, 1.0, el);
    let lift = style.volume + (style.top || 0) * crown
      + (style.quiff || 0) * bump(az, el, 0.15, 0.95, 0.9, 0.35);
    if (style.curl) lift += style.curl * Math.sin(az * 14) * Math.sin(el * 16) * Math.cos(el);
    if (style.part !== undefined) lift -= 0.008 * Math.exp(-(((az - style.part) / 0.12) ** 2)) * smooth(0.6, 0.9, el) * (1 - smooth(1.25, 1.5, el));
    // Thin out to almost nothing at the hairline so it reads as growing from the skin.
    return outward(az, el, THREE.MathUtils.lerp(0.0015, lift, Math.sqrt(Math.min(1, v / 0.2))));
  })];

  if (style.drop !== undefined) {
    // Hair hanging from the temples around the back of the head.
    parts.push(guestSurface(48, 12, (u, v) => {
      const from = 1.22 + 0.3 * Math.sin(v * Math.PI / 2);   // front edge sweeps back
      const az = from + u * (Math.PI * 2 - 2 * from);
      const start = outward(az, 0.22, style.volume + 0.004);
      const tuck = smooth(0.75, 1, v);
      const flare = 1 + 0.1 * Math.sin(v * Math.PI * 0.8) - 0.14 * tuck;
      const edge = smooth(0, 0.12, Math.min(u, 1 - u));
      const spread = THREE.MathUtils.lerp(0.98, flare + 0.04 * Math.sin(v * Math.PI), edge);
      const back = Math.max(0, -Math.cos(az));
      return new THREE.Vector3(
        start.x * spread,
        THREE.MathUtils.lerp(start.y, style.drop - 0.015 * back, v),
        start.z * spread - 0.025 * back * v,
      );
    }));
  }
  const rear = guestSkinPoint(shape, Math.PI, 0).z;
  if (name === 'femalePonytail') {
    parts.push(guestHairBall(0.036, 0.036, 0.034, 0, 0.035, rear - 0.02));
    parts.push(guestHairBall(0.044, 0.12, 0.036, 0, -0.065, rear - 0.047, 0.22));
  } else if (name === 'femaleBun') {
    parts.push(guestHairBall(0.062, 0.058, 0.052, 0, 0.06, rear - 0.026));
  }
  return mergeGuestParts(parts, 'color');
}

const guestHairGeos = new Map();
function guestHairGeometryFor(headIndex, name) {
  const key = `${headIndex}:${name}`;
  let geometry = guestHairGeos.get(key);
  if (!geometry) {
    geometry = makeGuestHair(GUEST_HEAD_SHAPES[headIndex], name);
    guestHairGeos.set(key, geometry);
  }
  return geometry;
}

const GUEST_HAIR = {
  male: ['maleShort', 'maleShort', 'malePart', 'maleCurly', 'maleSwept'],
  female: ['femaleBob', 'femaleLong', 'femaleLong', 'femalePonytail', 'femaleBun'],
};

const guestHairMats = new Map();
function guestHairMaterial(hex) {
  let material = guestHairMats.get(hex);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color: hex, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    guestHairMats.set(hex, material);
  }
  return material;
}

const figMats = new Map();
const guestHeadMats = new Map();
let catCoatMat = null;

const figMat = (hex) => {
  let m = figMats.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 });
    figMats.set(hex, m);
  }
  return m;
};

// Keep limbs articulated, but merge the two rigid pieces on each limb (arm+hand
// or leg+shoe) into one vertex-colored mesh. This removes four submissions per
// person without changing the animated pivots or their silhouettes.
const LIMB_MATERIAL = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8 });
const FIGURE_LEG_COLOR = new THREE.Color();
const FIGURE_LEG_MATRIX = new THREE.Matrix4();
let figureLegGeometry = null;
let figureLegMaterial = null;
let figureLegBatch = null;

function sharedFigureLegGeometry() {
  if (figureLegGeometry) return figureLegGeometry;
  const parts = [];
  for (const [geometrySource, y, z, color] of [[FIG.leg, -0.2, 0, 0xffffff], [FIG.shoe, -0.37, 0.04, 0x101010]]) {
    const geometry = geometrySource.clone();
    const transform = new THREE.Matrix4().makeTranslation(0, y, z);
    geometry.applyMatrix4(transform);
    if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const tint = new THREE.Color(color), count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { colors[i * 3] = tint.r; colors[i * 3 + 1] = tint.g; colors[i * 3 + 2] = tint.b; }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  figureLegGeometry = mergeGeometries(parts, false);
  parts.forEach((geometry) => geometry.dispose());
  figureLegMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8 });
  return figureLegGeometry;
}

function ensureFigureLegBatch() {
  if (figureLegBatch) return figureLegBatch;
  figureLegBatch = new THREE.InstancedMesh(sharedFigureLegGeometry(), figureLegMaterial, 256);
  figureLegBatch.name = 'animated-crowd-leg-batch';
  figureLegBatch.userData.drawCategory = 'people';
  figureLegBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  figureLegBatch.frustumCulled = false;
  figureLegBatch.raycast = () => {};
  scene.add(figureLegBatch);
  return figureLegBatch;
}
function mergeLimbParts(pivot) {
  const parts = pivot.children.filter((child) => child.isMesh);
  if (parts.length < 2) return;
  const geometries = [];
  for (const part of parts) {
    const geometry = part.geometry.clone();
    part.updateMatrix();
    geometry.applyMatrix4(part.matrix);
    if (!geometry.getAttribute('uv')) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const material = Array.isArray(part.material) ? part.material[0] : part.material;
    const color = material?.color || new THREE.Color(0xffffff);
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < geometry.getAttribute('position').count; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometries.push(geometry);
  }
  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  if (!merged) return;
  for (const part of parts) pivot.remove(part);
  const mesh = new THREE.Mesh(merged, LIMB_MATERIAL);
  mesh.castShadow = false;
  mesh.raycast = () => {};
  pivot.add(mesh);
}

// A rig's sibling meshes share the same animated parent transform. Merge those
// siblings by shader/material features and bake their colors into vertex colors;
// leave child Groups intact so head, tail, wings, and gait pivots still animate.
function mergeRigSiblings(parent) {
  const batches = new Map();
  for (const object of parent.children) {
    if (!object.isMesh || object.isInstancedMesh || !object.visible || object.material?.transparent) continue;
    const sourceMaterial = Array.isArray(object.material) ? null : object.material;
    if (!sourceMaterial || sourceMaterial.isShaderMaterial || sourceMaterial.isRawShaderMaterial) continue;
    const attributes = [object.geometry.index ? 'indexed' : 'non-indexed', ...Object.entries(object.geometry.attributes)
      .map(([name, attr]) => `${name}:${attr.itemSize}:${attr.array.constructor.name}`)
      .sort()].join(',');
    const key = [sourceMaterial.type, sourceMaterial.map?.uuid, sourceMaterial.alphaMap?.uuid,
      sourceMaterial.normalMap?.uuid, sourceMaterial.roughnessMap?.uuid, sourceMaterial.metalnessMap?.uuid,
      sourceMaterial.emissiveMap?.uuid, sourceMaterial.emissive?.getHexString(), sourceMaterial.emissiveIntensity,
      sourceMaterial.metalness, sourceMaterial.transparent,
      sourceMaterial.opacity, sourceMaterial.depthWrite, sourceMaterial.blending, sourceMaterial.toneMapped,
      sourceMaterial.flatShading, sourceMaterial.alphaTest,
      object.castShadow ? 1 : 0, object.receiveShadow ? 1 : 0, attributes].join('|');
    let batch = batches.get(key);
    if (!batch) {
      batch = { material: sourceMaterial, sources: [], geometries: [], castShadow: object.castShadow, receiveShadow: object.receiveShadow };
      batches.set(key, batch);
    }
    const geometry = object.geometry.clone();
    object.updateMatrix();
    geometry.clearGroups();
    geometry.applyMatrix4(object.matrix);
    if (!geometry.getAttribute('uv')) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const count = geometry.getAttribute('position').count;
    const sourceColors = sourceMaterial.vertexColors ? geometry.getAttribute('color') : null;
    const tint = sourceMaterial.color || new THREE.Color(0xffffff);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = (sourceColors ? sourceColors.getX(i) : 1) * tint.r;
      colors[i * 3 + 1] = (sourceColors ? sourceColors.getY(i) : 1) * tint.g;
      colors[i * 3 + 2] = (sourceColors ? sourceColors.getZ(i) : 1) * tint.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    batch.sources.push(object);
    batch.geometries.push(geometry);
  }
  for (const batch of batches.values()) {
    if (batch.sources.length < 2) {
      batch.geometries.forEach((geometry) => geometry.dispose());
      continue;
    }
    const geometry = mergeGeometries(batch.geometries, false);
    batch.geometries.forEach((source) => source.dispose());
    if (!geometry) continue;
    for (const source of batch.sources) parent.remove(source);
    const material = batch.material.clone();
    material.color?.set(0xffffff);
    material.vertexColors = true;
    // Figure surfaces are opaque and lit alike; use a common matte two-sided
    // material so hair/clothes of different tints can share a single draw.
    material.roughness = Math.max(material.roughness || 0, 0.8);
    material.side = THREE.DoubleSide;
    if(parent.userData.uniform) material.onBeforeCompile=lightUniform;
    material.needsUpdate = true;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.receiveShadow = batch.receiveShadow;
    mesh.raycast = () => {};
    parent.add(mesh);
  }
}

// A narrow venue-colored rim keeps dark uniforms legible on night floors.
function lightUniform(shader){
  shader.uniforms.valetEdge=edgeLight;
  shader.fragmentShader='uniform vec3 valetEdge;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    #include <emissivemap_fragment>
    float edge=1.-abs(dot(normal,normalize(vViewPosition)));
    totalEmissiveRadiance+=(valetEdge+vec3(.18))*edge*edge*.21;
  `);
}

function finalizeFigureMeshes(root) {
  const visit = (parent) => {
    for (const child of [...parent.children]) if (child.isGroup && !child.isMesh) visit(child);
    mergeRigSiblings(parent);
  };
  visit(root);
  root.traverse((object) => { if (object.isMesh) object.castShadow = false; });
}

// Face details are baked into the head texture; no extra facial meshes or draw calls.
// Drawing coordinates are on a 512 x 256 wrap of the head; (128, 128) is the face centre.
function guestHeadMaterial(skin, expression, female, fairBrows) {
  const key = `${skin}:${expression}:${female}:${fairBrows}`;
  let material = guestHeadMats.get(key);
  if (material) return material;

  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return figMat(skin);
  ctx.scale(0.75, 0.75);

  // The skin colour moved towards another colour; alpha 0..1.
  const base = [(skin >> 16) & 255, (skin >> 8) & 255, skin & 255];
  const tone = (to, amount, alpha = 1) => `rgba(${base.map((c, i) => Math.round(c + (to[i] - c) * amount)).join(',')},${alpha})`;
  const shadow = [60, 25, 18], rose = [175, 60, 62];

  ctx.fillStyle = tone(base, 0);
  ctx.fillRect(0, 0, 512, 256);

  const soft = (x, y, rx, ry, to, amount, alpha) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, tone(to, amount, alpha));
    g.addColorStop(1, tone(to, amount, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  const curve = (points, color, width) => {
    const [x0, y0, cx, cy, x1, y1] = points;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  };

  const cx = 128;
  const browColor = fairBrows ? tone([75, 50, 30], 0.65) : tone([25, 16, 12], 0.82);

  for (const side of [-1, 1]) {
    const ex = cx + side * 27, ey = 126;
    soft(cx + side * 40, 146, 18, 13, rose, 0.5, female ? 0.34 : 0.2);   // cheek warmth
    soft(ex, ey - 2, 17, 10, shadow, 0.35, 0.45);                        // eye socket

    // brow: thicker at the nose, tapering outwards
    curve([ex - side * 11, 115, ex + side * 1, 109.5, ex + side * 13, 114], browColor, female ? 2.4 : 3.4);

    // almond eye
    const almond = () => {
      ctx.beginPath();
      ctx.moveTo(ex - 10, ey);
      ctx.quadraticCurveTo(ex, ey - 8, ex + 10, ey);
      ctx.quadraticCurveTo(ex, ey + 6, ex - 10, ey);
    };
    ctx.save();
    almond();
    ctx.fillStyle = '#e9e1da';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#3d281d';
    ctx.beginPath();
    ctx.arc(ex, ey - 0.5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#100b09';
    ctx.beginPath();
    ctx.arc(ex, ey - 0.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(ex - 2.4, ey - 2.8, 1.7, 1.7);
    ctx.restore();

    curve([ex - 10.5, ey, ex, ey - 8.6, ex + 10.5, ey - 0.3], tone([22, 12, 10], 0.85), female ? 2.6 : 1.9); // upper lid
    curve([ex - 9, ey - 6, ex, ey - 11.5, ex + 9, ey - 6], tone(shadow, 0.45, 0.55), 1.2);                   // lid crease
    curve([ex - 8, ey + 2, ex, ey + 5.6, ex + 8, ey + 2], tone(shadow, 0.4, 0.5), 1);                        // lower lid

    soft(cx + side * 6.5, 146, 4.5, 3, shadow, 0.65, 0.85);              // nostril
    soft(cx + side * 9, 134, 5, 14, shadow, 0.3, 0.4);                   // side of nose
  }
  soft(cx, 150, 11, 4, shadow, 0.35, 0.5);                               // under the nose

  // lips, tinted from the skin colour
  const y = 163, wide = female ? 14 : 15;
  const lift = expression === 'smile' ? 3 : expression === 'soft' ? 1.4 : 0;
  ctx.fillStyle = tone(rose, female ? 0.62 : 0.34);
  ctx.beginPath();                                                       // upper lip
  ctx.moveTo(cx - wide, y - lift);
  ctx.quadraticCurveTo(cx - 6, y - 6, cx, y - 3);
  ctx.quadraticCurveTo(cx + 6, y - 6, cx + wide, y - lift);
  ctx.quadraticCurveTo(cx, y + 2, cx - wide, y - lift);
  ctx.fill();
  ctx.fillStyle = tone(rose, female ? 0.5 : 0.24);
  ctx.beginPath();                                                       // lower lip
  ctx.moveTo(cx - wide, y - lift);
  ctx.quadraticCurveTo(cx, y + 2, cx + wide, y - lift);
  ctx.quadraticCurveTo(cx, y + (female ? 11 : 9), cx - wide, y - lift);
  ctx.fill();
  curve([cx - wide, y - lift, cx, y + 2, cx + wide, y - lift], tone(shadow, 0.65), 1.4); // mouth line
  soft(cx, y + 12, 12, 4, shadow, 0.3, 0.4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.72 });
  guestHeadMats.set(key, material);
  return material;
}

const FOX_TORSO_MATERIAL = figMat(0xc96326);
const FOX_TAIL_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0.02, 0),
  new THREE.Vector3(0, 0.055, -0.12),
  new THREE.Vector3(0, 0.14, -0.24),
  new THREE.Vector3(0, 0.255, -0.34),
  new THREE.Vector3(0, 0.31, -0.42),
]);
const FOX_TAIL_BASE_GEOMETRY = new THREE.TubeGeometry(FOX_TAIL_CURVE, 16, 0.09, 10, false);
const FOX_TAIL_MATERIAL = figMat(0xc96326);
const foxTailCenter = (t) => FOX_TAIL_CURVE.getPoint(t);

function catCoatMaterial() {
  if (catCoatMat) return catCoatMat;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const base = ctx.createLinearGradient(0, 0, 512, 512);
  base.addColorStop(0, '#efad63'); base.addColorStop(0.48, '#d9823d'); base.addColorStop(1, '#bb6330');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1500; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const light = Math.random() < 0.62;
    ctx.strokeStyle = light ? 'rgba(255,224,174,0.12)' : 'rgba(91,43,24,0.1)';
    ctx.lineWidth = 0.45 + Math.random() * 0.85;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 4, y + 4, x + (Math.random() - 0.5) * 7, y + 9 + Math.random() * 7);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  catCoatMat = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92 });
  return catCoatMat;
}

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
  root.userData.drawCategory = 'companions';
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

  // Main elongated torso
  add(FIG.petBody, fur, 0, 0.21, -0.01)
    .scale.set(0.80, 0.64, 1.26);

  // Fuller shoulders and chest
  add(FIG.petBody, fur, 0, 0.22, 0.13)
    .scale.set(0.68, 0.66, 0.64);

  // Rounded hindquarters
  add(FIG.petBody, fur, 0, 0.205, -0.16)
    .scale.set(0.70, 0.68, 0.66);

  // Subtle cream underside
  add(FIG.petBody, cream, 0, 0.135, 0.04)
    .scale.set(0.48, 0.38, 0.76);

  // Neck connecting the head to the chest
  add(FIG.petBody, fur, 0, 0.265, 0.18)
    .scale.set(0.52, 0.56, 0.58);

  // Head pivot
  const head = new THREE.Group();
  head.position.set(0, 0.30, DOG_HEAD_FORWARD_OFFSET);
  body.add(head);
  rig.head = head;

  // Smaller, more proportional head
  add(FIG.petHead, fur, 0, 0.04, 0.05, head)
    .scale.set(0.88, 0.80, 0.88);

  // Muzzle
  add(FIG.petMuzzle, cream, 0, -0.035, 0.15, head)
    .scale.set(0.82, 0.50, 1.08);

  // Nose
  add(FIG.petMuzzle, black, 0, -0.005, 0.26, head)
    .scale.set(0.33, 0.28, 0.34);

  // Eyes and floppy ears
  for (const side of [-1, 1]) {
    add(FIG.petEye, black, side * 0.07, 0.075, 0.14, head)
      .scale.set(0.45, 0.65, 0.35);

    const ear = add(
      FIG.petWing, 0x704224,
      side * 0.12, 0.02, 0.01, head
    );

    ear.scale.set(0.42, 0.64, 0.34);
    ear.rotation.z = side * 0.35;
  }

  // Collar
  const collar = add(
    new THREE.BoxGeometry(0.22, 0.05, 0.07),
    0x4a9bb4, 0, 0.29, 0.13
  );
  collar.rotation.x = -0.1;

  add(FIG.petEye, 0xffc247, 0, 0.265, 0.17)
    .scale.setScalar(0.42);

  // Tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.24, -0.24);
  body.add(tail);

  add(FIG.petTail, fur, 0, 0.04, -0.13, tail)
    .rotation.x = Math.PI / 2;

  rig.tail = tail;

  // Four properly positioned legs with rounded paws
  for (const side of [-1, 1]) {
    for (const z of [-0.17, 0.17]) {
      const leg = new THREE.Group();

      leg.position.set(side * 0.12, 0.19, z);

      add(FIG.petLeg, fur, 0, -0.08, 0, leg)
        .scale.set(0.84, 1.08, 0.84);

      add(FIG.petBody, fur, 0, -0.17, 0.015, leg)
        .scale.set(0.24, 0.15, 0.34);

      body.add(leg);
      rig.legs.push(leg);
    }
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
  const fur = isFox ? 0xd66f32 : 0xc99150;
  const head = isFox ? 0xe17b3d : 0xd7a95f;
  const belly = isFox ? cream : 0xf2dda9;
  if (isCat) {
    const creamFur = 0xf3e7d4, pink = 0xe48c91, tabby = 0x87401f;
    const addCoat = (geo, x, y, z, parent = body) => {
      const mesh = new THREE.Mesh(geo, catCoatMaterial());
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.raycast = () => {};
      parent.add(mesh); return mesh;
    };
    addCoat(FIG.catBody, 0, 0, 0);

    const addMarking = (points, radius = 0.004, parent = body) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const stripe = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 5, false), figMat(tabby));
      stripe.raycast = () => {}; parent.add(stripe); return stripe;
    };
    for (const z of [-0.25, -0.16, -0.07, 0.04, 0.14]) {
      const points = [];
      const halfWidth = catTorsoProfileAt(z).rx * 0.82;
      for (let i = -3; i <= 3; i++) {
        const x = i / 3 * halfWidth;
        const zz = z + Math.sin(i * 0.8 + z * 13) * 0.008;
        points.push([x, catTorsoTopY(x, zz) + 0.004, zz]);
      }
      addMarking(points, 0.01);
    }

    const bibShape = new THREE.Shape();
    bibShape.moveTo(-0.075, 0.245);
    bibShape.quadraticCurveTo(0, 0.28, 0.075, 0.245);
    bibShape.quadraticCurveTo(0.055, 0.2, 0, 0.125);
    bibShape.quadraticCurveTo(-0.055, 0.2, -0.075, 0.245);
    const bibGeometry = new THREE.ShapeGeometry(bibShape);
    const bibPositions = bibGeometry.getAttribute('position');
    for (let i = 0; i < bibPositions.count; i++) {
      const x = bibPositions.getX(i), y = bibPositions.getY(i);
      bibPositions.setZ(i, catTorsoFrontZ(x, y));
    }
    bibPositions.needsUpdate = true; bibGeometry.computeVertexNormals();
    const bib = new THREE.Mesh(bibGeometry, figMat(creamFur));
    bib.raycast = () => {}; body.add(bib);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.14, CAT_HEAD_FORWARD_OFFSET);
    body.add(headPivot); rig.head = headPivot;
    addCoat(FIG.catHead, 0, 0.19, 0.07, headPivot).scale.set(0.8, 0.82, 0.9);
    const headFrontZ = (x, y) => {
      const shape = 1 - (x / 0.136) ** 2 - ((y - 0.19) / 0.139) ** 2;
      return 0.07 + 0.153 * Math.sqrt(Math.max(0.04, shape));
    };

    const earShape = new THREE.Shape();
    earShape.moveTo(-0.06, 0);
    earShape.quadraticCurveTo(-0.075, 0.025, -0.012, 0.165);
    earShape.quadraticCurveTo(0, 0.19, 0.012, 0.165);
    earShape.quadraticCurveTo(0.075, 0.025, 0.06, 0);
    earShape.quadraticCurveTo(0, -0.018, -0.06, 0);
    const earGeometry = new THREE.ExtrudeGeometry(earShape, {
      depth: 0.018, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.003, bevelThickness: 0.003,
    });
    const innerEarShape = new THREE.Shape();
    innerEarShape.moveTo(-0.031, 0.008);
    innerEarShape.quadraticCurveTo(-0.038, 0.02, -0.006, 0.115);
    innerEarShape.quadraticCurveTo(0, 0.128, 0.006, 0.115);
    innerEarShape.quadraticCurveTo(0.038, 0.02, 0.031, 0.008);
    innerEarShape.quadraticCurveTo(0, -0.004, -0.031, 0.008);
    const innerEarGeometry = new THREE.ShapeGeometry(innerEarShape);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeometry, catCoatMaterial());
      ear.position.set(side * 0.075, 0.27, 0.165); ear.scale.x = side;
      ear.castShadow = true; ear.raycast = () => {}; headPivot.add(ear);
      const inner = new THREE.Mesh(innerEarGeometry, figMat(pink));
      inner.position.set(side * 0.075, 0.285, 0.187); inner.scale.x = side;
      inner.raycast = () => {}; headPivot.add(inner);

      const eyeX = side * 0.065, eyeY = 0.2, eyeZ = headFrontZ(eyeX, eyeY);
      add(FIG.petEye, 0x4d3025, eyeX, eyeY, eyeZ + 0.004, headPivot).scale.set(0.92, 0.78, 0.38);
      add(FIG.petEye, 0xa2b451, eyeX, eyeY + 0.001, eyeZ + 0.012, headPivot).scale.set(0.68, 0.69, 0.38);
      add(FIG.petEye, 0x171b16, eyeX, eyeY + 0.001, eyeZ + 0.02, headPivot).scale.set(0.17, 0.72, 0.22);
      add(FIG.petEye, 0xffffff, eyeX - side * 0.008, eyeY + 0.01, eyeZ + 0.028, headPivot).scale.setScalar(0.16);
      const muzzleZ = headFrontZ(side * 0.036, 0.108);
      add(FIG.petMuzzle, creamFur, side * 0.036, 0.108, muzzleZ + 0.005, headPivot).scale.set(0.4, 0.27, 0.36);
      for (let whisker = 0; whisker < 3; whisker++) {
        const whiskerY = 0.115 - whisker * 0.018;
        const whiskerZ = headFrontZ(side * 0.09, whiskerY) + 0.004;
        const w = add(FIG.catWhisker, 0xf1e9dd, side * 0.115, whiskerY, whiskerZ, headPivot);
        w.rotation.z = -side * (Math.PI / 2 + (whisker - 1) * 0.14);
        w.rotation.x = 0.1;
      }
    }

    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.023, 0.01);
    noseShape.quadraticCurveTo(0, 0.024, 0.023, 0.01);
    noseShape.quadraticCurveTo(0.018, -0.012, 0, -0.022);
    noseShape.quadraticCurveTo(-0.018, -0.012, -0.023, 0.01);
    const nose = new THREE.Mesh(new THREE.ShapeGeometry(noseShape), figMat(pink));
    nose.position.set(0, 0.132, headFrontZ(0, 0.132) + 0.006); nose.raycast = () => {}; headPivot.add(nose);
    addMarking([
      [-0.024, 0.11, headFrontZ(-0.024, 0.11) + 0.004],
      [0, 0.098, headFrontZ(0, 0.098) + 0.004],
      [0.024, 0.11, headFrontZ(0.024, 0.11) + 0.004],
    ], 0.0025, headPivot);
    const forehead = new THREE.CatmullRomCurve3([
      [-0.075, 0.26], [-0.038, 0.3], [0, 0.275], [0.038, 0.3], [0.075, 0.26],
    ].map(([x, y]) => new THREE.Vector3(x, y, headFrontZ(x, y) + 0.004)));
    const foreheadMark = new THREE.Mesh(new THREE.TubeGeometry(forehead, 20, 0.0035, 5, false), figMat(tabby));
    foreheadMark.raycast = () => {}; headPivot.add(foreheadMark);

    for (const side of [-1, 1]) for (const z of [-0.14, 0.14]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.12, 0.1, z);
      addCoat(FIG.petLeg, 0, -0.045, 0.015, leg).scale.set(0.68, 0.88, 0.68);
      add(FIG.petBody, creamFur, 0, -0.105, 0.045, leg).scale.set(0.22, 0.08, 0.23);
      body.add(leg); rig.legs.push(leg);
    }
    const tail = new THREE.Group(); tail.position.set(0, 0.2, -0.25); body.add(tail);
    addCoat(FIG.catTail, 0, 0, 0, tail);
    for (const [y, z, angle] of [[0.11, -0.04, 1.9], [0.22, -0.11, 2.15], [0.3, -0.2, 2.2]]) {
      const ring = add(FIG.catTailRing, tabby, 0, y, z, tail);
      ring.rotation.x = angle;
    }
    rig.tail = tail;
    return rig;
  }

  // ==========================================
  // RED FOX MODEL
  // ==========================================
  if (isFox) {
    const foxOrange = 0xc96326;
    const foxLight = 0xdf7832;
    const foxCream = 0xf3e7d5;
    const foxDark = 0x382722;
    const foxInnerEar = 0xa85a4d;
    const foxAmber = 0xc58a35;

    // Slim athletic torso
    const torso = new THREE.Mesh(FIG.foxTorso, FOX_TORSO_MATERIAL);
    torso.position.set(0, 0.20, -0.015);
    torso.scale.set(0.79, 0.66, 1.25);
    torso.castShadow = true;
    torso.receiveShadow = true;
    torso.raycast = () => {};
    body.add(torso);

    // Fuller shoulders
    add(FIG.foxBody, foxLight, 0, 0.215, 0.12)
      .scale.set(0.66, 0.67, 0.66);

    // Hindquarters
    add(FIG.foxBody, foxOrange, 0, 0.20, -0.15)
      .scale.set(0.68, 0.67, 0.68);

    // Cream chest and underside
    add(FIG.foxBody, foxCream, 0, 0.16, 0.205)
      .scale.set(0.36, 0.48, 0.27);

    add(FIG.foxBody, foxCream, 0, 0.115, 0.015)
      .scale.set(0.46, 0.30, 0.76);

    // Neck
    add(FIG.foxBody, foxLight, 0, 0.245, 0.205)
      .scale.set(0.49, 0.54, 0.52);

    // Head pivot
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.285, 0.275);
    body.add(headPivot);
    rig.head = headPivot;

    // Fox head
    add(FIG.foxHead, foxLight, 0, 0.025, 0.025, headPivot)
      .scale.set(0.84, 0.82, 0.92);

    // Pointed muzzle
    const muzzle = add(
      FIG.foxMuzzle, foxOrange, 0, -0.035, 0.155, headPivot
    );
    muzzle.rotation.x = Math.PI / 2;

    // Cream muzzle pads
    for (const side of [-1, 1]) {
      add(FIG.foxBody, foxCream, side * 0.032, -0.075, 0.17, headPivot)
        .scale.set(0.34, 0.24, 0.38);
    }

    // Black nose
    add(FIG.petEye, foxDark, 0, -0.035, 0.277, headPivot)
      .scale.set(0.52, 0.48, 0.62);

    // Amber eyes
    for (const side of [-1, 1]) {
      add(FIG.petEye, foxAmber, side * 0.083, 0.065, 0.115, headPivot)
        .scale.set(0.78, 0.82, 0.52);

      add(FIG.petEye, foxDark, side * 0.079, 0.065, 0.132, headPivot)
        .scale.set(0.27, 0.62, 0.30);

      add(FIG.petEye, 0xffe8c5, side * 0.073, 0.078, 0.143, headPivot)
        .scale.setScalar(0.12);
    }

    // Tall pointed ears with dark tips
    rig.ears = [];

    for (const side of [-1, 1]) {
      const ear = new THREE.Group();

      ear.position.set(side * 0.105, 0.105, -0.015);
      ear.rotation.z = -side * 0.10;
      headPivot.add(ear);

      add(FIG.foxEar, foxLight, 0, 0.075, 0, ear);

      add(FIG.foxEar, foxDark, 0, 0.145, 0.003, ear)
        .scale.set(0.60, 0.48, 0.62);

      add(FIG.petWing, foxInnerEar, 0, 0.065, 0.047, ear)
        .scale.set(0.25, 0.58, 0.12);

      ear.userData.restZ = ear.rotation.z;
      ear.userData.restX = ear.rotation.x;

      rig.ears.push(ear);
    }

    // Four dark legs and paws
    for (const side of [-1, 1]) {
      for (const z of [-0.18, 0.175]) {
        const leg = new THREE.Group();

        leg.position.set(side * 0.12, 0.155, z);

        add(FIG.petLeg, foxDark, 0, -0.065, 0, leg)
          .scale.set(0.72, 1.12, 0.72);

        add(FIG.foxBody, foxDark, 0, -0.145, 0.018, leg)
          .scale.set(0.25, 0.15, 0.32);

        body.add(leg);
        rig.legs.push(leg);
      }
    }

    // Large bushy tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.215, -0.245);
    body.add(tail);

    // Continuous tapered tail geometry
    const tailBaseMesh = new THREE.Mesh(
      FOX_TAIL_BASE_GEOMETRY,
      FOX_TAIL_MATERIAL
    );
    tailBaseMesh.castShadow = true;
    tailBaseMesh.receiveShadow = true;
    tailBaseMesh.raycast = () => {};
    tail.add(tailBaseMesh);

    // Independent flexible cream tip
    const tailTip = new THREE.Group();
    const tailJoint = foxTailCenter(0.78);
    tailTip.position.set(tailJoint.x, tailJoint.y, tailJoint.z);

    const tailTipMesh = new THREE.Mesh(FIG.foxTailTip, figMat(foxCream));
    tailTipMesh.scale.set(0.9, 0.92, 1.05);
    tailTipMesh.castShadow = true;
    tailTipMesh.receiveShadow = true;
    tailTipMesh.raycast = () => {};
    tailTip.add(tailTipMesh);
    tail.add(tailTip);

    rig.tail = tail;
    rig.tailTip = tailTip;

    return rig;
  }

  add(FIG.petBody, fur, 0, 0.2, 0).scale.set(0.95, 0.8, 1.25);
  add(FIG.petBody, belly, 0, 0.13, 0.07).scale.set(0.68, 0.57, 0.96);
  const headPivot = new THREE.Group();
  body.add(headPivot);
  rig.head = headPivot;
  add(FIG.petHead, head, 0, 0.35, 0.2, headPivot).scale.set(isFox ? 0.9 : 1, 0.95, 1.05);
  add(FIG.petMuzzle, isFox ? cream : belly, 0, 0.27, 0.34, headPivot).scale.set(isFox ? 0.95 : 0.82, 0.58, isFox ? 1.35 : 0.9);
  add(FIG.petEye, black, -0.075, 0.39, 0.34, headPivot).scale.set(0.55, 0.75, 0.45);
  add(FIG.petEye, black, 0.075, 0.39, 0.34, headPivot).scale.set(0.55, 0.75, 0.45);
  const earGeo = isFox ? FIG.petEar : FIG.petWing;
  const earColor = isFox ? 0xb54e2f : fur;
  for (const side of [-1, 1]) {
    const ear = add(earGeo, earColor, side * 0.11, isFox ? 0.52 : 0.43, 0.17, headPivot);
    if (isFox) ear.rotation.z = side * -0.2;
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

const NECK = { dog: [0, 0.27, 0.14], cat: [0, 0.28, 0.2], fox: [0, 0.25, 0.21], parrot: [0, 0.1, 0.1], robot: [0, 0.13, 0.02] };
const CROWN = { dog: [0, 0.49, 0.2], cat: [0, 0.56, 0.24], fox: [0, 0.62, 0.29], parrot: [0, 0.33, 0.12], robot: [0, 0.34, 0] };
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
  finalizeFigureMeshes(rig.root);
  // All companion meshes use a single inexpensive ground contact shadow instead
  // of submitting every fur/face/limb mesh to the shadow map.
  rig.shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);
  rig.shadow.name = 'companion-contact-shadow';
  rig.shadow.rotation.x = -Math.PI / 2;
  rig.shadow.position.y = 0.03;
  rig.shadow.scale.set(0.29, 0.29, 1);
  rig.shadow.updateMatrix();
  rig.shadow.visible = false;
  rig.shadow.raycast = () => {};
  rig.root.add(rig.shadow);
  return rig;
}

export const figures = new Set();
const companions = new Set();
let figureShadowBatch = null;
const figureShadowMatrix = new THREE.Matrix4();

// One instanced contact-shadow draw serves the changing crowd. Each shadow keeps
// its actor's exact local offset/scale and follows the fully animated root matrix.
export function syncFigureShadows() {
  if (!figureShadowBatch) {
    figureShadowBatch = new THREE.InstancedMesh(SHADOW_GEO, SHADOW_MAT, 256);
    figureShadowBatch.name = 'figure-contact-shadows';
    figureShadowBatch.userData.drawCategory = 'people';
    figureShadowBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    figureShadowBatch.frustumCulled = false;
    figureShadowBatch.raycast = () => {};
    scene.add(figureShadowBatch);
  }
  let index = 0;
  for (const figure of figures) {
    if (!figure.shadow || figure.root.parent !== scene || index >= 256) continue;
    figure.root.updateWorldMatrix(false, false);
    figureShadowMatrix.multiplyMatrices(figure.root.matrixWorld, figure.shadow.matrix);
    figureShadowBatch.setMatrixAt(index++, figureShadowMatrix);
  }
  // Companions roam freely, but do not cast dozens of separate mesh shadows.
  // A single contact shadow is kept while grounded and omitted during jumps or
  // elevated perch/interaction animations.
  for (const companion of companions) {
    if (!companion.shadow || companion.root.parent !== scene || index >= 256) continue;
    companion.root.updateWorldMatrix(false, false);
    if (companion.root.position.y > 0.42 || companion.action === 'sleep') continue;
    figureShadowMatrix.multiplyMatrices(companion.root.matrixWorld, companion.shadow.matrix);
    figureShadowBatch.setMatrixAt(index++, figureShadowMatrix);
  }
  figureShadowBatch.count = index;
  figureShadowBatch.instanceMatrix.needsUpdate = true;

  // Each valet/guest keeps independent hip pivots and gait animation, while both
  // shoes and legs are submitted through one shared instanced geometry.
  const legBatch = ensureFigureLegBatch();
  let legIndex = 0;
  for (const figure of figures) {
    if (figure.role === 'dog' || !figure.legL || !figure.legR || figure.root.parent !== scene || legIndex + 1 >= 256) continue;
    figure.root.updateWorldMatrix(false, false);
    for (const pivot of [figure.legL, figure.legR]) {
      pivot.updateMatrix();
      FIGURE_LEG_MATRIX.multiplyMatrices(figure.root.matrixWorld, pivot.matrix);
      legBatch.setMatrixAt(legIndex, FIGURE_LEG_MATRIX);
      FIGURE_LEG_COLOR.setHex(figure.legTint || 0x20262c);
      legBatch.setColorAt(legIndex, FIGURE_LEG_COLOR);
      legIndex++;
    }
  }
  legBatch.count = legIndex;
  legBatch.instanceMatrix.needsUpdate = true;
  if (legBatch.instanceColor) legBatch.instanceColor.needsUpdate = true;
}

let valetFig = null;
let activeCompanion = null;
let dogBed = null;
let catBed = null;
let foxDen = null;
let robotDock = null;

function createDogBed() {
  if (dogBed) return dogBed;
  const root = new THREE.Group();
    // Corners clear of the guest sidewalk (z -6.85), the arrival column (x -11.4) and the door / exit lane (x 10.5 to 12.2).
  const points = [[-13.4, -7.2], [13.4, -7.2], [-13.4, -6.2], [13.4, -6.2]];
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
  finalizeFigureMeshes(root);
  dogBed = { root, x: point[0], z: point[1] };
  scene.add(root);
  return dogBed;
}

function createCatBed() {
  if (catBed) return catBed;
  const root = new THREE.Group();
  const points = [[13.4, -7.2], [-13.4, -7.2], [13.4, -6.2], [-13.4, -6.2]];
  const proxy = { x: 0, z: 0, r: 0.52, role: 'companion', buildingRoute: false, noCollide: false };
  const point = points.find(([x, z]) => { proxy.x = x; proxy.z = z; return clearWalkerStep(proxy, x, z); }) || points[0];
  root.position.set(point[0], 0, point[1]);
  const add = (geo, color, y, scale = [1, 1, 1]) => {
    const part = new THREE.Mesh(geo, figMat(color));
    part.position.y = y; part.scale.set(...scale); part.castShadow = true; part.receiveShadow = true; part.raycast = () => {};
    root.add(part); return part;
  };
  add(FIG.catBedBase, 0x405e68, 0.08);
  add(FIG.catBedPad, 0xb77f77, 0.2, [1, 0.34, 1]);
  const rim = add(FIG.catBedRim, 0xe1b49a, 0.2); rim.rotation.x = Math.PI / 2;
  finalizeFigureMeshes(root);
  catBed = { root, x: point[0], z: point[1] };
  scene.add(root);
  return catBed;
}

function createRestArea(kind) {
  const current = kind === 'fox' ? foxDen : robotDock;
  if (current) return current;
  const points = kind === 'fox'
    ? [[-13.4, -6.2], [-13.4, -7.2], [13.4, -6.2]]
    : [[13.4, -6.2], [13.4, -7.2], [-13.4, -6.2]];
  const proxy = { x: 0, z: 0, r: 0.52, role: 'companion', buildingRoute: false, noCollide: false };
  const point = points.find(([x, z]) => { proxy.x = x; proxy.z = z; return clearWalkerStep(proxy, x, z); }) || points[0];
  const root = new THREE.Group(); root.position.set(point[0], 0, point[1]);
  const add = (geo, color, y, sx = 1, sy = 1, sz = 1) => {
    const mesh = new THREE.Mesh(geo, figMat(color));
    mesh.position.y = y; mesh.scale.set(sx, sy, sz); mesh.castShadow = true; mesh.receiveShadow = true; mesh.raycast = () => {};
    root.add(mesh); return mesh;
  };
  if (kind === 'fox') {
    add(FIG.petRestBase, 0x554232, 0.07, 1.05, 0.7, 0.9);
    add(FIG.petRestPad, 0xc78354, 0.17, 1.1, 0.28, 0.95);
    const rim = add(FIG.petRestRing, 0xe0a36e, 0.18); rim.rotation.x = Math.PI / 2;
  } else {
    add(FIG.petRestBase, 0x263844, 0.07, 1.05, 0.7, 0.9);
    add(FIG.petRestPad, 0x496878, 0.17, 1.1, 0.24, 0.95);
    const ring = add(FIG.petRestRing, 0x62d7e4, 0.19); ring.rotation.x = Math.PI / 2;
  }
  finalizeFigureMeshes(root);
  const area = { root, x: point[0], z: point[1] };
  if (kind === 'fox') foxDen = area; else robotDock = area;
  scene.add(root);
  return area;
}

// Palettes follow each venue. Reuse the rig so accessories batch with the torso.
const wardrobes = {
  1:[0x2d456e,0xbb6452,0x22655f], 2:[0xff694c,0x16a492,0xffb535],
  3:[0x802663,0x0c6577,0xd4434d], 4:[0xe47d18,0x296299,0xb75032],
  5:[0x441956,0x921a36,0x20314c], 6:[0x28508c,0xb68856,0x34787c],
  7:[0x297a80,0xd25742,0x8468b9], 8:[0x1a2238,0x03614f,0x97325a],
  9:[0xb52542,0x205796,0xf79e2e], 10:[0x853acc,0x2082c4,0xce3884],
};
function makePerson(role) {
  if (role === 'dog') return makeDog();
  const valet = role === 'valet' || role === 'rival' || role === 'doorman';
  const guest = role === 'guest';
  const skinIndex = guest ? Math.floor(Math.random() * GUEST_SKIN.length) : 0;
  const venue=G.mode==='rush' ? rush.lv?.id : 1;
  const rival=role==='rival' ? uniforms[rush.club?.name] || uniforms.Benny : null;
  const skin = rival ? rival.skin : guest ? GUEST_SKIN[skinIndex] : pick(SKIN_TONES);
  const femaleGuest = guest && Math.random() < 0.5;
  const guestExpression = guest ? pick(['smile', 'soft', 'neutral']) : null;
  const guestHairName = guest ? pick(GUEST_HAIR_BY_SKIN[skinIndex]) : null;
  const guestHairStyle = guest ? pick(GUEST_HAIR[femaleGuest ? 'female' : 'male']) : null;
  const headIndex = guest ? Math.floor(Math.random() * GUEST_HEADS.length) : 0;
  const guestHeadGeometry = guest ? GUEST_HEADS[headIndex] : FIG.head;
  const outfit = !valet ? null : rival ? rival : role === 'doorman' ? { coat: 0x24262b, trim: 0xd6b674 } : equippedItem('outfit', OUTFITS);
  const coat = valet ? outfit.coat : pick(guest ? wardrobes[venue] || COAT_TONES : COAT_TONES);          // valet: the equipped uniform (default Nocturne burgundy)
  const dress = !valet && Math.random() < 0.3;
  const pants = valet ? 0x14181a : pick(PANT_TONES);

  const root = new THREE.Group();
  const upper = new THREE.Group();
  upper.userData.uniform=valet;   // everything above the hips (leans when running, bobs when walking)
  root.add(upper);

  const mk = (geo, color, x, y, z, parent = upper) => {
    const m = new THREE.Mesh(geo, figMat(color));
    m.position.set(x, y, z);
    // Figures already carry a soft blob shadow; casting one for every animated
    // limb, shoe, hat and face piece multiplies shadow-pass work with no clear gain.
    m.castShadow = false;
    m.raycast = () => {};
    parent.add(m);
    return m;
  };
  const limb = (geo, color, x, y, len, handColor) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    mk(geo, color, 0, -len / 2, 0, pivot);
    if (handColor !== undefined) {
      const hand=mk(FIG.hand, valet ? 0xfff5dc : handColor, 0, -len - 0.02, 0, pivot);
      if(valet) {
        hand.scale.setScalar(1.32);
        mk(FIG.cuff,outfit.trim,0,-len+.049,0,pivot);
      }
    } else if (geo === FIG.leg) {
      mk(FIG.shoe, 0x101010, 0, -len + 0.03, 0.04, pivot);
    }
    mergeLimbParts(pivot);
    return pivot;
  };

  // legs (pivot at the hip), shoes
  const legColor = dress ? skin : pants;
  const legL = limb(FIG.leg, legColor, -0.075, 0.4, 0.4);
  const legR = limb(FIG.leg, legColor, 0.075, 0.4, 0.4);
  for (const pivot of [legL, legR]) pivot.children.forEach((mesh) => { if (mesh.isMesh) mesh.visible = false; });
  root.add(legL, legR);
  if (dress) mk(FIG.skirt, coat, 0, 0.36, 0, root);

  // torso, arms, head
  const torso = mk(FIG.torso, coat, 0, 0.62, 0);
  torso.scale.set(1.15, 1, 0.8);
  // Fill the space between the independent hip pivots and the jacket.
  if(!dress) mk(FIG.belt,pants,0,.404,0).scale.set(.79,1.77,.74);
  const armL = limb(FIG.arm, coat, -0.2, 0.8, 0.33, skin);
  const armR = limb(FIG.arm, coat, 0.2, 0.8, 0.33, skin);
  upper.add(armL, armR);
  const head = mk(guestHeadGeometry, skin, 0, role === 'guest' ? 1.025 : 1.0, 0);

  if (role === 'guest') {
    const fairBrows = ['lightBrown', 'darkBlonde', 'blonde', 'auburn', 'silver'].includes(guestHairName);
    head.material = guestHeadMaterial(skin, guestExpression, femaleGuest, fairBrows);
  }

  let bag = null;
  if (valet) {
    head.scale.setScalar(1.13);
    const hair=rival?.hair || 0x36222b;
    mk(FIG.head,hair,0,1.01,-.071).scale.set(1.13,.95,.8);
    for(const side of [-1,1]){
      mk(FIG.button,0x161627,.063*side,1.006,.158).scale.set(.76,1.17,.52);
      const smile=mk(FIG.piping,0x622f25,.016*side,.948,.162);
      smile.scale.set(.38,1.15,.38);
      smile.rotation.z=side*(rival===uniforms.Ace ? .05:.39);
      mk(FIG.button,skin,.164*side,.987,0).scale.set(1.13,1.55,1.14);
      mk(FIG.shoe,outfit.trim,.181*side,.802,0).scale.set(.94,.62,.74);
      mk(FIG.piping,0xfff1ce,.049*side,.784,.102).rotation.z=.83*side;
    }
    if(rival===uniforms.Sofia) mk(FIG.head,hair,0,.91,-.195).scale.set(.83,1.13,.85);
    if(rival===uniforms.Ace) mk(FIG.shoe,0x0b1020,0,1.011,.146).scale.set(2.25,1.12,.3);
    mk(FIG.belt, outfit.trim, 0, 0.45, 0);                                   // gold belt
    mk(FIG.button, outfit.trim, -0.05, 0.62, 0.125);                         // gold buttons
    mk(FIG.button, outfit.trim, 0.05, 0.62, 0.125);
    mk(FIG.button, outfit.trim, -0.05, 0.72, 0.115);
    mk(FIG.button, outfit.trim, 0.05, 0.72, 0.115);
    const hat = role === 'valet' ? equippedItem('hat', HATS).id : rival?.hat || 'cap';
    if (hat === 'tophat') {
      mk(FIG.hatBrimS, 0x14181a, 0, 1.1, 0);
      mk(FIG.topCrown, 0x14181a, 0, 1.21, 0);
      mk(FIG.capBand,outfit.trim,0,1.16,0).scale.set(.77,1.45,.77);
    } else if (hat === 'beret') {
      const b = mk(FIG.beret, outfit.coat, 0.03, 1.12, 0);
      b.scale.set(1.16, .62, 1.14);
      b.rotation.z=-.19;
      mk(FIG.button,outfit.trim,.133,1.203,.062).scale.setScalar(1.7);
    } else if (hat === 'crown') {
      mk(FIG.crownBase, 0xffd34a, 0, 1.13, 0);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        mk(FIG.spike, 0xffd34a, Math.cos(a) * 0.13, 1.21, Math.sin(a) * 0.13);
      }
    } else {
      if(hat==='band'||hat==='visor'){
        mk(FIG.hair,hair,0,1.099,-.009).scale.set(1.12,.81,1.12);
      }else{
        mk(FIG.capTop,outfit.coat,0,1.16,0).scale.set(1.25,1.13,1.25);
        // Gold chevron reads from the overhead arcade view.
        for(const side of [-1,1])
          mk(FIG.piping,outfit.trim,.04*side,1.214,.02).rotation.y=.55*side;
      }
      mk(FIG.capBand,outfit.trim,0,1.111,0).scale.set(1.18,1.74,1.18);
      if(hat!=='band') mk(FIG.brim,hat==='visor'?outfit.coat:0x111629,0,1.092,.176).scale.set(1.36,1,1.25);
    }
  } else {
    if (role === 'guest') {
      // One shared hair mesh per guest, plus an occasional hat over the hairstyle.
      const hair = mk(guestHairGeometryFor(headIndex, guestHairStyle), skin, 0, 1.025, 0);
      hair.material = guestHairMaterial(HAIR[guestHairName]);
      if(venue===9){
        mk(FIG.scarf,0xffefcf,0,.819,0);
        mk(FIG.hair,coat,0,1.152,0).scale.set(1.24,.92,1.24);
        mk(FIG.hand,0xffefcf,0,1.326,0);
      }else if(venue===2 || venue===7){
        mk(FIG.hatBrim,0xffd796,0,1.151,0);
        mk(FIG.hatCrown,0xfab85c,0,1.21,0);
        mk(FIG.capBand,coat,0,1.18,0).scale.set(.87,1,.87);
      }else if(venue===8 || venue===5){
        for(const side of [-1,1]) mk(FIG.spike,0xffda88,.046*side,.808,.119).rotation.z=side*1.57;
      }else
      // Hats only go on styles that sit flat enough to fit under the crown.
      if (['maleShort', 'malePart', 'femaleBob', 'femaleLong'].includes(guestHairStyle) && Math.random() < 0.2) {
        mk(FIG.hatBrim, 0x22262a, 0, 1.135, -0.005).scale.set(0.76, 1, 0.76);
        mk(FIG.hatCrown, 0x22262a, 0, 1.19, -0.005).scale.set(0.97, 1, 1.02);
      }
    } else if (Math.random() < 0.3) {
      mk(FIG.hatBrim, 0x22262a, 0, 1.1, 0);
      mk(FIG.hatCrown, 0x22262a, 0, 1.17, 0);
    } else {
      mk(FIG.hair, pick(HAIR_TONES), 0, 1.01, -0.01);
    }
    if ((guest && venue===6) || Math.random() < 0.4) {
      bag = new THREE.Mesh(FIG.bag, figMat(pick([0x4a3426, 0x2a2f3a, 0x8a6a3a])));
      bag.position.set(0, -0.46, 0);
      bag.castShadow = false;
      bag.raycast = () => {};
      if(guest && venue===6){
        bag.material=figMat(0xe95d24);
        bag.scale.set(1.55,1.3,1.14);
        mk(FIG.belt,0xffdc83,0,-.46,0,armL).scale.set(.48,1.22,1.41);
      }
      armL.add(bag);
    }
  }

  const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);                  // blob shadow, like the cars
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.scale.set(0.26, 0.26, 1);
  shadow.updateMatrix();
  shadow.visible = false;
  shadow.raycast = () => {};
  root.add(shadow);

  return { role, root, upper, legL, legR, legTint: legColor, armL, armR, bag, shadow };
}

export function spawnFigure(role, x, z, yaw = 0) {
  const f = makePerson(role);
  finalizeFigureMeshes(f.root);
  f.root.userData.drawCategory = role === 'dog' ? 'companions' : 'people';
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
  if (catBed) { scene.remove(catBed.root); catBed = null; }
  if (foxDen) { scene.remove(foxDen.root); foxDen = null; }
  if (robotDock) { scene.remove(robotDock.root); robotDock = null; }
  valetFig = null;
}

// Limbs follow the real ground speed: the stride phase advances with the distance covered (no foot sliding),
// the swing eases in and out instead of snapping between idle / walk / run.
// Predict a near miss from the actual velocity (including reverse and slides).
// Check each body circle so long cars trigger the reaction at the bumper.
function approachingCar(f) {
  const p = f.root.position;
  let best = .44, threat = null;
  for (const car of cars) {
    if (car.parked || car.snap || car.waiting) continue;
    const {vx,vz} = car;
    const speed2 = vx*vx + vz*vz;
    if (!(speed2 > 1.44)) continue;
    const sx = Math.sin(car.yaw), sz = Math.cos(car.yaw);
    const radius = CAR_BODY_RADIUS + f.r + .14;
    for (const off of bodyOffsets(car)) {
      const dx = p.x - car.x - sx*off, dz = p.z - car.z - sz*off;
      const ahead = dx*vx + dz*vz, dist2 = dx*dx + dz*dz;
      if (ahead <= 0 || dist2 > 3.3*3.3) continue;
      const disc = ahead*ahead - speed2*(dist2-radius*radius);
      if (disc <= 0) continue;
      const time = Math.max(0,(ahead-Math.sqrt(disc))/speed2);
      if (time >= best) continue;
      const speed = Math.sqrt(speed2);
      best = time;
      threat = {dx, dz, ux:vx/speed, uz:vz/speed};
    }
  }
  return threat;
}

function stepAside(f, dt) {
  if ((f.role !== 'guest' && f.role !== 'rival') || f.poof !== null || f.popIn < .1 ||
      f.noCollide || f.slip > 0 || f.catching) return false;
  const p = f.root.position;
  if (!f.fright) {
    if (f.frightCooldown > 0) { f.frightCooldown -= dt; return false; }
    const car = approachingCar(f);
    if (!car) return false;
    const {dx,dz,ux,uz} = car;
    const side = dx*uz - dz*ux >= 0 ? 1 : -1;
    // Prefer a diagonal backstep out of the lane. Check the full retreat
    // against walls, parked cars and other walkers before committing.
    const reaction = {time:.55, x:0, z:0, yaw:f.yaw};
    for (const sign of [side,-side,0]) {
      const x = ux*.53 + sign*uz*1.05, z = uz*.53 - sign*ux*1.05;
      if (![.33,.66,1].every(k=>clearWalkerStep(f,p.x+x*k,p.z+z*k))) continue;
      reaction.x = x; reaction.z = z;
      break;
    }
    f.fright = reaction;
    f.yaw = Math.atan2(-dx,-dz);
    f.frightCooldown = 1.25;
  }
  const r = f.fright;
  const ease = t => Math.max(0,(t-.21)/.34)**2;
  const step = ease(r.time) - ease(r.time-dt);
  const x = p.x + r.x*step, z = p.z + r.z*step;
  if (step > 0 && clearWalkerStep(f,x,z)) { p.x = x; p.z = z; }
  r.time -= dt;
  if (r.time <= 0) { f.yaw = r.yaw; f.fright = null; }
  return true;
}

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
  f.armL.rotation.y=f.armR.rotation.y=0;
  if(!reduceMotion && f.role==='guest' && f.cheer>0){
    f.cheer=Math.max(0,f.cheer-dt);
    f.armL.rotation.x=f.armR.rotation.x=-1.5;
    f.armR.rotation.order=f.armL.rotation.order='YXZ';
    f.armR.rotation.y=-.32-.17*Math.sin(f.cheer*20);
    f.armL.rotation.y=-f.armR.rotation.y;
  }
  f.upper.rotation.z=0;
  f.upper.rotation.y=0;
  if(!reduceMotion && (f.role==='rival'||f.role==='valet')){
    f.upper.rotation.y=sw*amp*.19;
    if(f.catching){
      f.armR.rotation.x=-1.95;
      f.armR.rotation.z=.67;
      f.upper.rotation.y=-.26;
    }else if(f.role==='rival' && f.slip>0){
      f.slip=Math.max(0,f.slip-dt);
      const wobble=Math.sin(f.slip*15)*Math.sin(Math.PI*f.slip);
      f.upper.rotation.z=wobble*.6;
      f.armL.rotation.z=-1.42+wobble;
      f.armR.rotation.z=1.42+wobble;
    }else if(f.disappointed>0){
      f.disappointed=Math.max(0,f.disappointed-dt);
      f.armL.rotation.z=-1.12;
      f.armR.rotation.z=1.12;
      f.upper.rotation.y=Math.sin(f.disappointed*14)*.34;
    }else if(f.anim==='wave' && amp<.2){
      f.upper.position.y+=.07*Math.max(0,Math.sin(f.t*12));
      f.armL.rotation.z=-2.25+Math.sin(f.t*11)*.25;
    }
  }
  if (f.fright) {
    const t = .55 - f.fright.time;
    const blend = Math.min(1,t/.075,f.fright.time/.2);
    const startle = blend * (reduceMotion ? .45 : 1);
    f.upper.rotation.x += (-.32 - f.upper.rotation.x)*startle;
    f.armL.rotation.x += (-1.68 - f.armL.rotation.x)*startle;
    f.armR.rotation.x += (-1.95 - f.armR.rotation.x)*startle;
    f.armL.rotation.z -= .58*startle;
    f.armR.rotation.z += .69*startle;
    if (!reduceMotion) {
      const stride = Math.sin(Math.min(1,t/.34)*Math.PI*2);
      f.upper.position.y += .09*startle*Math.abs(stride);
      f.legL.rotation.x += (.68*stride - f.legL.rotation.x)*blend;
      f.legR.rotation.x = -f.legL.rotation.x;
    }
  }
}

const earnsRewards = () => !rush.daily && !rush.exhibition && !rush.debugRun && !rush.sceneLab && !rush.tutorialRun && !tutorial.on;
const REST_EXERTION = 18;
const REST_TIME = 15;
const PARROT_PLAYER_PHASE = 12;
const PARROT_INDEPENDENT_PHASE = 12;
const SHOULDER_Y = 1.17, SHOULDER_SIDE = 0.27, SHOULDER_SCALE = 0.7, PARROT_SCALE = 1.3;
// Birds rest only on stable, raised scenery; traffic and small cones are not valid perches.
const PERCH_Y = { planter: 1.05, bollard: 0.95, fountain: 0.5 };
const COMPANION_PATROL = [
  [DROPOFF.x + 0.9, DROPOFF.z - 0.8], [-11.5, 2.4], [-7.2, 3.8], [-3.6, -1.7],
  [0, 3.8], [0, -1.7], [3.6, -1.7], [7.2, 3.8], [11.4, 2.4],
  [HANDOFF.x - 0.9, HANDOFF.z - 0.8], [11.8, -5.9], [5.5, -6.4], [0, -6.4], [-5.5, -6.4], [-11.8, -5.9],
];

function choosePerchSpot(pet) {
  let best = null, bestD = Infinity;
  const consider = (x, z, y, car = null) => {
    const d = Math.hypot(x - pet.x, z - pet.z);
    if (d < bestD) { bestD = d; best = { x, z, y, car }; }
  };
  for (const collider of G.colliders) {
    if (collider.disabled || PERCH_Y[collider.kind] === undefined) continue;
    if (collider.kind === 'fountain') {
      // The collider marks the water's inner circle; perch on the raised outer rim instead.
      const angle = Math.atan2(pet.z - collider.z, pet.x - collider.x);
      const radius = 1.78;
      consider(collider.x + Math.cos(angle) * radius, collider.z + Math.sin(angle) * radius, PERCH_Y.fountain);
    } else consider(collider.x, collider.z, PERCH_Y[collider.kind]);
  }
  return best;
}

function chooseRestSpot(pet) {
  if (pet.species === 'dog') return dogBed ? { x: dogBed.x, z: dogBed.z } : { x: pet.x, z: pet.z };
  if (pet.species === 'cat') return catBed ? { x: catBed.x, z: catBed.z } : { x: pet.x, z: pet.z };
  if (pet.species === 'fox') return foxDen ? { x: foxDen.x, z: foxDen.z } : { x: pet.x, z: pet.z };
  if (pet.species === 'robot') return robotDock ? { x: robotDock.x, z: robotDock.z } : { x: pet.x, z: pet.z };
  if (pet.species === 'parrot') {
    const perch = choosePerchSpot(pet);
    if (perch) { pet.perch = perch; return perch; }
  }
  pet.perch = null;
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
  const spot = choices[0] || { x: pet.x, z: pet.z };
  if (pet.species === 'parrot') pet.perch = { x: spot.x, z: spot.z, y: 0.22, car: null };
  return spot;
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
  for (const offset of bodyOffsets(car)) distance = Math.min(distance, Math.hypot(x - (car.x + fx * offset), z - (car.z + fz * offset)) - CAR_BODY_RADIUS);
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

function chooseCatDodgeGoal(pet, car) {
  const away = Math.atan2(pet.x - car.x, pet.z - car.z);
  const proxy = { x: pet.x, z: pet.z, r: 0.19, role: 'companion', buildingRoute: false, noCollide: false };
  const currentClearance = carClearance(pet.x, pet.z, car);
  const options = [];
  // Cats sidestep first, then saunter to a nearby clear spot instead of bolting across the lot.
  for (const radius of [1.8, 2.4, 3]) for (const turn of [1.15, -1.15, 0.72, -0.72, 1.8, -1.8, Math.PI]) {
    const angle = away + turn;
    const x = pet.x + Math.sin(angle) * radius, z = pet.z + Math.cos(angle) * radius;
    const clearance = carClearance(x, z, car);
    if (clearance > currentClearance + 0.32 && clearWalkerStepIgnoringCar(proxy, x, z, car)) {
      options.push({ x, z, score: Math.abs(turn) * 0.4 - clearance * 0.24 + radius * 0.08 });
    }
  }
  options.sort((a, b) => a.score - b.score);
  return options[0] ? [options[0].x, options[0].z] : chooseFleeGoal(pet, car);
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
  return { x: figure.root.position.x - sideX * SHOULDER_SIDE + forwardX * 0.02, z: figure.root.position.z - sideZ * SHOULDER_SIDE + forwardZ * 0.02, yaw };
}

export const activePet = () => activeCompanion;

export function spawnEquippedCompanion() {
  if (activeCompanion) {
    scene.remove(activeCompanion.root);
    companions.delete(activeCompanion);
    activeCompanion = null;
  }
  const data = equippedCompanion();
  if (!data) return null;
  const pet = makeCompanion(data.species, data.id);
  for (const [species, area] of [['dog', dogBed], ['cat', catBed], ['fox', foxDen], ['robot', robotDock]]) {
    if (area && species !== data.species) {
      scene.remove(area.root);
      if (species === 'dog') dogBed = null;
      else if (species === 'cat') catBed = null;
      else if (species === 'fox') foxDen = null;
      else robotDock = null;
    }
  }
  if (data.species === 'dog') pet.bed = createDogBed();
  if (data.species === 'cat') pet.bed = createCatBed();
  if (data.species === 'fox') pet.bed = createRestArea('fox');
  if (data.species === 'robot') pet.bed = createRestArea('robot');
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

const SUMMON_SPEED = { dog: 5.6, fox: 5.2, cat: 4.3, robot: 4.5, parrot: 6.4 };

// Pets look toward the player when close, glance around when idle, and turn less while running.
function updateGaze(pet, dt, moving) {
  if (pet.action === 'sleep' || pet.shoulderState === 'perched') return;
  const node = pet.head || pet.body;
  let want = 0;
  const pl = rush.pl, car = pl?.mode === 'drive' ? G.activeCar : null;
  const px = car ? car.x : pl?.x, pz = car ? car.z : pl?.z;
  if (px !== undefined && Math.hypot(px - pet.x, pz - pet.z) < 6) {
    const rel = Math.atan2(px - pet.x, pz - pet.z) - pet.root.rotation.y;
    want = THREE.MathUtils.clamp(Math.atan2(Math.sin(rel), Math.cos(rel)), -0.9, 0.9) * (moving ? 0.35 : 1);
  } else if (!moving) want = Math.sin(pet.phase * 0.31) * 0.3;
  const rot = THREE.MathUtils.damp(node.rotation.y, want * (pet.head ? 1 : 0.5), 6, dt);
  node.rotation.y = rot;
  if (pet.head && pet.species !== 'fox') {            // cat / fox: pivot is at the body origin, head sits 0.2 ahead
    pet.head.position.x = -0.2 * Math.sin(rot);
    pet.head.position.z = (pet.species === 'cat' ? CAT_HEAD_FORWARD_OFFSET : pet.species === 'dog' ? DOG_HEAD_FORWARD_OFFSET : 0) + 0.2 * (1 - Math.cos(rot));
  }
}

const REACT_ACTION = { perfect: 'hop', hand: 'hop', combo: 'hop', win: 'trick', bump: 'sit', rival: 'sniff', pet: 'hop' };
const ACTION_TIME = { hop: 0.9, sit: 1.8, sniff: 1.3 };

export function companionReact(pet, event) {
  if (!pet || (pet.reactCd > 0 && event !== 'pet')) return;
  if (['sleep', 'resting', 'restApproach', 'socialPetting', 'guestCuddle'].includes(pet.action)) return;
  if (['summon', 'waitPet'].includes(pet.action) && event !== 'pet') {   // celebrate without leaving the player
    pet.reactCd = 1; pet.petPulse = 1; petSay(pet, event, 0.6); return;
  }
  pet.reactCd = 1;
  let action = REACT_ACTION[event] || 'hop';
  if (pet.hover || pet.species === 'parrot') action = event === 'bump' || event === 'rival' ? 'flutter' : 'trick';
  if (pet.species === 'cat' && event === 'bump') action = 'groom';
  pet.action = action; pet.lastAction = null; pet.goal = null;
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
  if (!pet || (pet.petCd > 0 && pet.action !== 'restApproach' && pet.species !== 'parrot') || ['sleep', 'resting', 'socialPetting', 'guestCuddle'].includes(pet.action)) return false;
  if (pet.action === 'restApproach') {
    // Manual attention cancels a stalled nap approach and releases its old perch target.
    pet.restSpot = null; pet.perch = null; pet.goal = null; pet.blockedTime = 0;
    pet.fatigue = Math.min(pet.fatigue || 0, REST_EXERTION - 1);
    pet.restCooldown = Math.max(pet.restCooldown || 0, 4);
    pet.action = 'wander'; pet.actionTime = 0;
  }
  const pl = rush.pl && rush.pl.mode === 'foot' && rush.pl.fig ? rush.pl : null;
  const d = pl ? Math.hypot(pet.x - pl.x, pet.z - pl.z) : Infinity;

  const drivenCar = rush.pl?.mode === 'drive' ? G.activeCar : null;
  if (drivenCar && pet.species === 'parrot') {
    // A direct F call takes priority over the bird's independent phase when the player is driving.
    const yaw = drivenCar.yaw;
    const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
    const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
    pet.petCd = 0.45; pet.petPulse = 1.4;
    pet.parrotCycle = 'player'; pet.parrotPlayerMode = 'drive';
    pet.playerPhaseTime = PARROT_PLAYER_PHASE; pet.shoulderState = 'carFollow';
    pet.action = 'flightFollow'; pet.actionTime = 999; pet.flightTargetY = 1.55;
    pet.goal = [drivenCar.x + sideX * 1.85 - forwardX * 0.5, drivenCar.z + sideZ * 1.85 - forwardZ * 0.5];
    petSay(pet, 'pet');
    return true;
  }

  if (pl && pet.species === 'parrot') {
    // F explicitly calls the bird to the owner's shoulder, even from across the lot.
    pet.petCd = 0.45; pet.petPulse = 1.4;
    pet.parrotCycle = 'player'; pet.parrotPlayerMode = 'foot'; pet.playerPhaseTime = PARROT_PLAYER_PHASE;
    const alreadyPerched = pet.shoulderState === 'perched';
    pet.shoulderState = alreadyPerched ? 'perched' : 'approach';
    pet.parrotLandingStartsPhase = !alreadyPerched;
    pet.action = alreadyPerched ? 'shoulder' : 'shoulderApproach'; pet.actionTime = 999;
    const shoulder = parrotShoulderPoint(pl);
    pet.goal = !alreadyPerched && shoulder ? [shoulder.x, shoulder.z] : null;
    if (d < 1.9) {
      pl.yaw = Math.atan2(pet.x - pl.x, pet.z - pl.z);
      pl.fig.interactionTime = 1.3; pl.fig.interactionAnimation = 'pet';
    }
    petSay(pet, 'pet');
    for (let i = 0; i < 3; i++) puff(pet.x + (Math.random() - 0.5) * 0.4, pet.root.position.y + 0.55, pet.z + (Math.random() - 0.5) * 0.4, { color: 0xff6f91, size: 0.3, life: 0.9, vy: 1, grow: 1.5, opacity: 0.9, add: true });
    if (earnsRewards() && (rush.petPets || 0) < 5) { rush.petPets = (rush.petPets || 0) + 1; addBond(pet.id, 1); }
    return true;
  }

  if (pl && d > 1.9) {                         // too far to pet: call it over
    pet.petCd = 0.5;
    cancelGuestPlay(pet);
    pet.callT = 12; pet.action = 'summon'; pet.actionTime = 999; pet.goal = null; pet.socialTarget = null;
    petSay(pet, 'pet');                         // happy bark / chirp / meow
    return true;
  }

  pet.petCd = 0.7;
  pet.petPulse = 1.4;
  if (pl) {                                     // close: pet it
    pl.yaw = Math.atan2(pet.x - pl.x, pet.z - pl.z);
    pl.fig.interactionTime = 1.3; pl.fig.interactionAnimation = 'pet';
    if (pet.action !== 'waitPet') { pet.callT = 7; pet.action = 'waitPet'; pet.actionTime = 999; pet.goal = null; }
    else if (pet.callT > 0) pet.callT = Math.max(pet.callT, 6);
    petSay(pet, 'pet');
  } else companionReact(pet, 'pet');            // driving: old behaviour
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
  if (pet.action !== pet.lastAction) { pet.lastAction = pet.action; pet.actionTotal = Math.max(0.01, pet.actionTime); }
  pet.phase += dt * (pet.speed > 0.3 ? 5 + pet.speed * 1.6 : 2.2);   // legs keep up with running speed
  pet.petPulse = Math.max(0, (pet.petPulse || 0) - dt * 0.9);
  pet.actionTime = Math.max(0, pet.actionTime - dt);
  pet.reactCd = Math.max(0, (pet.reactCd || 0) - dt);
  pet.petCd = Math.max(0, (pet.petCd || 0) - dt);
  pet.carAvoidCooldown = Math.max(0, (pet.carAvoidCooldown || 0) - dt);
  pet.restCooldown = Math.max(0, (pet.restCooldown || 0) - dt);
  pet.socialCooldown = Math.max(0, (pet.socialCooldown || 0) - dt);
  pet.decisionTime -= dt;
  pet.sleepPose = pet.sleepPose || 0;
  if (pet.mimicIn > 0 && (pet.mimicIn -= dt) <= 0) { bubble(pet.mimicText, pet.x, pet.z, 1.6, true); audio.play('pet', 0, 'chirp'); }

  // Every ground companion responds to moving cars in its own way; birds can simply fly above them.
  // Car threat checks are sensory AI work, not animation work. Refresh at 8 Hz instead
  // of scanning every car on every rendered frame, while keeping the response immediate.
  pet.carSenseT = (pet.carSenseT || 0) - dt;
  if (pet.carSenseT <= 0) {
    pet.carSenseT = 0.12;
    pet.carThreat = pet.species !== 'parrot' && pet.action !== 'sleep' ? closestMovingCar(pet) : null;
  }
  const threat = pet.species !== 'parrot' && pet.action !== 'sleep' ? pet.carThreat : null;
  const avoidingCar = ['flee', 'catDodge', 'robotDodge'].includes(pet.action);
  if (threat && pet.carAvoidCooldown <= 0 && (!avoidingCar || pet.action === 'flee' && pet.actionTime < 0.3)) {
    cancelGuestPlay(pet);
    pet.socialTarget = null; pet.goal = null;
    if (pet.species === 'cat') {
      pet.action = 'catDodge'; pet.actionTime = 0.9;
      pet.goal = chooseCatDodgeGoal(pet, threat);
      pet.carAvoidCooldown = 1.4;
      petSay(pet, 'idle', 0.16);
    } else if (pet.species === 'robot') {
      pet.action = 'robotDodge'; pet.actionTime = 0.85;
      pet.goal = chooseFleeGoal(pet, threat);
      pet.carAvoidCooldown = 1.2;
    } else {
      pet.action = 'flee'; pet.actionTime = pet.species === 'fox' ? 1.3 : 1.7;
      pet.goal = chooseFleeGoal(pet, threat);
      pet.carAvoidCooldown = 0.35;
      petSay(pet, 'bump', 0.35);
    }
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
    const perch = pet.species === 'parrot' ? pet.perch : null;
    if (perch) {
      const car = perch.car;
      if (car && (!cars.has(car) || !car.parked || car.leaving || car.speed > 0.35)) pet.sleepTime = 0;
      else {
        if (car) { perch.x = car.x; perch.z = car.z; }
        pet.x = THREE.MathUtils.damp(pet.x, perch.x, 10, dt);
        pet.z = THREE.MathUtils.damp(pet.z, perch.z, 10, dt);
      }
    }
    pet.sleepTime = Math.max(0, (pet.sleepTime || 0) - dt);
    pet.zzzT = (pet.zzzT || 0) - dt;
    if (pet.zzzT <= 0) {
      pet.zzzT = 2.1 + Math.random() * 0.8;
      bubble('Z z z', pet.x, pet.z, pet.species === 'parrot' ? (perch?.y ?? 0.3) + 0.95 : pet.hover ? 1.8 : 1.2, true);
    }
    if (pet.sleepTime <= 0) {
      pet.perch = null;
      pet.action = 'wake'; pet.actionTime = 1.1; pet.restCooldown = 24 + Math.random() * 18;
      pet.fatigue = 0; pet.decisionTime = 1.5;
      if (pet.species === 'parrot' && rush.pl?.mode === 'drive' && G.activeCar) {
        // If the player drove off during the minimum nap, join their car on waking.
        const car = G.activeCar, yaw = car.yaw;
        const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
        const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
        pet.parrotCycle = 'player'; pet.parrotPlayerMode = 'drive';
        pet.playerPhaseTime = PARROT_PLAYER_PHASE; pet.shoulderState = 'carFollow';
        pet.action = 'flightFollow'; pet.actionTime = 999; pet.flightTargetY = 1.55;
        pet.goal = [car.x + sideX * 1.85 - forwardX * 0.5, car.z + sideZ * 1.85 - forwardZ * 0.5];
      }
    }
  } else {
    const activePlay = pet.action === 'social' || pet.action === 'socialPetting' || pet.action === 'guestCuddle' || pet.action === 'flightFollow' || pet.action === 'trick' || pet.action === 'hop' || pet.action === 'flutter';
    const exerting = pet.speed > 1.7 || activePlay;
    pet.fatigue = Math.min(REST_EXERTION, Math.max(0, (pet.fatigue || 0) + dt * (exerting ? 1 : -0.1)));
    if (pet.fatigue >= REST_EXERTION && pet.restCooldown <= 0 && pet.action !== 'restApproach' && pet.action !== 'socialPetting' && pet.action !== 'guestCuddle' && pet.action !== 'flee' && pet.action !== 'summon' && pet.action !== 'waitPet') {
      if (pet.species === 'parrot') pet.shoulderState = 'free';
      pet.restSpot = chooseRestSpot(pet);
      pet.goal = [pet.restSpot.x, pet.restSpot.z];
      pet.action = 'restApproach'; pet.socialTarget = null;
    }
    if (pet.action === 'restApproach') {
      const perchCar = pet.species === 'parrot' ? pet.perch?.car : null;
      if (perchCar && (!cars.has(perchCar) || !perchCar.parked || perchCar.leaving || perchCar.speed > 0.35)) {
        // Never chase a perch that has started moving; settle at a safe nearby point instead.
        pet.perch = { x: pet.x, z: pet.z, y: 0.22, car: null };
        pet.restSpot = { x: pet.x, z: pet.z };
        pet.goal = [pet.x, pet.z];
        pet.blockedTime = 0;
      }
      if (pet.restSpot && Math.hypot(pet.restSpot.x - pet.x, pet.restSpot.z - pet.z) < 0.24) {
        if (pet.species === 'dog') { pet.yaw = 0; pet.moveYaw = 0; }
        pet.action = 'sleep'; pet.sleepTime = REST_TIME; pet.zzzT = 0.45; pet.goal = null;
      }
    } else if (pet.action === 'summon' || pet.action === 'waitPet') {
      const pl = rush.pl && rush.pl.mode === 'foot' ? rush.pl : null;
      pet.callT = (pet.callT || 0) - dt;
      if (!pl || pet.callT <= 0) {               // player drove off or got bored
        pet.callT = 0; pet.goal = null; pet.action = 'happy'; pet.actionTime = 0.5; pet.decisionTime = 0.3;
      } else {
        const dx = pet.x - pl.x, dz = pet.z - pl.z, d = Math.max(0.001, Math.hypot(dx, dz));
        if (pet.action === 'summon' && d < 1.3) {            // arrived: sit and wait to be petted
          pet.action = 'waitPet'; pet.goal = null; pet.callT = Math.max(pet.callT, 7); petSay(pet, 'pet', 0.6);
        } else if (pet.action === 'waitPet' && d > 2.5) pet.action = 'summon';   // player walked away: follow
        pet.actionTime = 999;
        if (pet.action === 'summon') pet.goal = [pl.x + dx / d * 0.95, pl.z + dz / d * 0.95];
        else { pet.goal = null; pet.yaw = Math.atan2(-dx, -dz); }              // face the player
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
          const cuddleChance = pet.species === 'dog' ? 0.32 : pet.species === 'cat' ? 0.08 : pet.species === 'fox' ? 0.18 : 0;
          const cuddle = pet.species !== 'parrot'
            && Math.hypot(guest.root.position.x - HANDOFF.x, guest.root.position.z - HANDOFF.z) < 4.8
            && Math.random() < cuddleChance;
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
      pet.action = pet.callT > 0 && rush.pl?.mode === 'foot' ? 'summon' : 'wander';
      if (pet.action === 'summon') pet.actionTime = 999;
      if (pet.action === 'wander' && pet.decisionTime <= 0) {
        pet.decisionTime = 0.8 + Math.random() * 0.7;
        pet.trot = pet.species === 'dog' && Math.random() < 0.3;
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
          else if (pet.species === 'fox' && antics < 0.10) {
            pet.action = 'sniff';
            pet.actionTime = 1.1 + Math.random() * 0.8;
            pet.goal = null;
          }
          else if (pet.species === 'fox' && antics < 0.18) {
            pet.action = 'hop';
            pet.actionTime = 0.9;
            pet.goal = null;
          }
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
  const watchMovement = pet.action === 'restApproach' || pet.action === 'wander';
  if (watchMovement) {
    const goal = pet.goal;
    const changedGoal = !goal || !pet.moveWatchGoal || Math.hypot(goal[0] - pet.moveWatchGoal[0], goal[1] - pet.moveWatchGoal[1]) > 0.18;
    if (changedGoal || pet.moveWatchAction !== pet.action) {
      pet.moveWatchGoal = goal ? [...goal] : null;
      pet.moveWatchDistance = distance;
      pet.moveWatchAction = pet.action;
      pet.blockedTime = 0;
    }
  } else {
    pet.moveWatchGoal = null;
    pet.moveWatchDistance = null;
    pet.moveWatchAction = null;
    pet.blockedTime = 0;
  }
  let desiredSpeed = pet.action === 'summon'
    ? (SUMMON_SPEED[pet.species] || 4) * Math.min(1, 0.3 + distance / 2.5)   // sprint, then ease in
    : pet.action === 'flee' ? (pet.species === 'fox' ? 5.5 : 5.1)
    : pet.action === 'catDodge' ? 2.75
    : pet.action === 'robotDodge' ? 3.2
    : pet.action === 'flightFollow' || pet.action === 'shoulderApproach' ? 6.4
    : pet.action === 'restApproach' ? (pet.species === 'parrot' ? 3 : 1.15)
    : pet.action === 'social' ? 2.35
    : pet.species === 'cat' ? 1.72
    : pet.species === 'parrot' ? 3.5
    : pet.species === 'robot' ? 3.1
    : 3.25;
  if (pet.action === 'wander' && pet.trot) desiredSpeed *= 1.3;
  pet.cruise = THREE.MathUtils.damp(pet.cruise || 0, moving ? desiredSpeed : 0, pet.action === 'flee' || pet.action === 'summon' ? 14 : 7, dt);
  if (moving && distance > 0) {
    const step = Math.min(distance, Math.max(0.3, pet.cruise) * dt), target = Math.atan2(dx, dz);
    pet.moveYaw ??= target;
    const turn = Math.atan2(Math.sin(target - pet.moveYaw), Math.cos(target - pet.moveYaw));
    const turnMax = (pet.action === 'summon' || ['flee', 'catDodge', 'robotDodge'].includes(pet.action) ? 9 : pet.species === 'cat' ? 3.6 : 4.8) * dt;
    pet.moveYaw += THREE.MathUtils.clamp(turn, -turnMax, turnMax);
    const proxy = { x: pet.x, z: pet.z, r: 0.19, role: 'companion', buildingRoute: false, noCollide: false };
    let chosen = null;
    for (const offset of [0, 0.55, -0.55, 1.05, -1.05, 1.7, -1.7, Math.PI]) {
      const a = pet.moveYaw + offset, x = pet.x + Math.sin(a) * step, z = pet.z + Math.cos(a) * step;
      // The bird is airborne: clear world bounds, but do not let the perch it just left trap it.
      const flyOver = pet.species === 'parrot';
      const clear = flyOver
        ? x > BOUNDS.minX + 0.2 && x < BOUNDS.maxX - 0.2 && z > BOUNDS.minZ + 0.2 && z < BOUNDS.maxZ - 0.2
        : ['flee', 'catDodge', 'robotDodge'].includes(pet.action) && threat
          ? clearWalkerStepIgnoringCar(proxy, x, z, threat) && carClearance(x, z, threat) > carClearance(pet.x, pet.z, threat) + 0.01
          : clearWalkerStep(proxy, x, z);
      if (clear) { chosen = [x, z, a]; break; }
    }
    if (chosen) {
      pet.x = chosen[0]; pet.z = chosen[1]; pet.moveYaw = chosen[2];
      if (watchMovement && pet.goal) {
        const remaining = Math.hypot(pet.goal[0] - pet.x, pet.goal[1] - pet.z);
        if (pet.moveWatchDistance - remaining > 0.008) pet.blockedTime = 0;
        else pet.blockedTime = (pet.blockedTime || 0) + dt;
        pet.moveWatchDistance = remaining;
      }
    } else pet.blockedTime = (pet.blockedTime || 0) + dt;
    if (watchMovement && pet.blockedTime > 1.25) {
      if (pet.action === 'restApproach' && pet.species === 'parrot') {
        // A nearby ground perch guarantees the bird can finish its rest instead of orbiting a blocked target.
        pet.perch = { x: pet.x, z: pet.z, y: 0.22, car: null };
        pet.restSpot = { x: pet.x, z: pet.z };
        pet.goal = [pet.x, pet.z];
      } else if (pet.action === 'wander') {
        pet.patrolIndex = ((pet.patrolIndex || 0) + 1) % COMPANION_PATROL.length;
        pet.goal = choosePatrolGoal(pet);
        pet.moveWatchGoal = pet.goal ? [...pet.goal] : null;
        pet.moveWatchDistance = pet.goal ? Math.hypot(pet.goal[0] - pet.x, pet.goal[1] - pet.z) : 0;
      } else {
        pet.goal = null; pet.action = 'wander'; pet.decisionTime = 0.1;
      }
      pet.blockedTime = 0;
    }
    pet.yaw = pet.moveYaw;
    if (pet.speed > 3.8 && !pet.hover && pet.species !== 'parrot' && (pet.dustT = (pet.dustT || 0) - dt) <= 0) {
      pet.dustT = 0.11;
      puff(pet.x - Math.sin(pet.yaw) * 0.2, 0.08, pet.z - Math.cos(pet.yaw) * 0.2, { color: 0xe8dcc0, size: 0.22, life: 0.4, vy: 0.5, grow: 2, opacity: 0.35 });
    }
  } else if (pet.action === 'spin' || (pet.action === 'trick' && ['dog', 'robot', 'parrot'].includes(pet.species))) pet.yaw += dt * (pet.species === 'robot' ? 5.5 : 4.6);

  const travel = Math.hypot(pet.x - (pet.lastX ?? pet.x), pet.z - (pet.lastZ ?? pet.z));
  pet.speed += (Math.min(5, travel / Math.max(dt, 1e-4)) - pet.speed) * (1 - Math.exp(-dt * 8));
  pet.lastX = pet.x; pet.lastZ = pet.z;
  const walk = Math.min(1, pet.speed / 2.2);
  const trickArc = ['trick', 'hop'].includes(pet.action) ? Math.sin(Math.PI * (1 - pet.actionTime / (pet.actionTotal || 1))) : 0;
  const catDodgeArc = pet.action === 'catDodge' ? Math.sin(Math.PI * THREE.MathUtils.clamp(1 - pet.actionTime / (pet.actionTotal || 0.9), 0, 1)) : 0;
  pet.root.position.x = pet.x; pet.root.position.z = pet.z;
  const yawTurn = Math.atan2(Math.sin(pet.yaw - pet.root.rotation.y), Math.cos(pet.yaw - pet.root.rotation.y));
  pet.root.rotation.y += yawTurn * (1 - Math.exp(-dt * 7));

  const sleeping = pet.action === 'sleep';
  const cuddleLift = pet.action === 'guestCuddle' ? 0.5 : 0;
  pet.cuddleLift = THREE.MathUtils.damp(pet.cuddleLift || 0, cuddleLift, 8, dt);
  pet.sleepPose += ((sleeping ? 1 : 0) - pet.sleepPose) * Math.min(1, dt * 3.5);
  if (pet.species === 'dog') {
    const run = THREE.MathUtils.clamp((pet.speed - 2.4) / 3, 0, 1);
    const eager = ['happy', 'waitPet', 'socialPetting', 'guestCuddle', 'summon'].includes(pet.action);
    const joy = Math.max(pet.petPulse || 0, eager ? 0.6 : 0);
    pet.sitPose = THREE.MathUtils.damp(pet.sitPose || 0, pet.action === 'waitPet' || pet.action === 'sit' ? 1 : 0, 9, dt);
    const sp = pet.sitPose, sl = pet.sleepPose;
    pet.legs.forEach((leg, i) => {            // 0,2 = back legs, 1,3 = front legs
      const back = i === 0 || i === 2;
      const trot = Math.sin(pet.phase) * 0.5 * walk * (i === 0 || i === 3 ? 1 : -1);
      const gallop = Math.sin(pet.phase + (back ? 1.3 : 0)) * 0.95 * walk;     // front pair / back pair bound together
      let r = THREE.MathUtils.lerp(trot, gallop, run);
      r = THREE.MathUtils.lerp(r, back ? -1.15 : 0.05, sp);                    // sitting: haunches folded
      leg.rotation.x = THREE.MathUtils.lerp(r, i === 1 || i === 3 ? -0.55 : 0.48, sl);
    });
    if (pet.action === 'socialPetting' || pet.action === 'guestCuddle' || pet.action === 'happy') {
      pet.legs[1].rotation.x = -0.28 + Math.sin(pet.phase * 4) * 0.13;
      pet.legs[3].rotation.x = -0.28 - Math.sin(pet.phase * 4) * 0.13;
    }
    const bob = Math.abs(Math.sin(pet.phase * (run > 0.3 ? 1 : 2))) * (0.03 + run * 0.06) * walk;
    pet.body.position.y = (1 - sl) * (bob - sp * 0.09 - (pet.action === 'sit' ? 0.07 : 0)) + sl * (Math.sin(pet.phase * 0.65) * 0.012 - 0.02);
    pet.body.scale.y = 1 - sl * 0.14;
    pet.body.rotation.x = -0.3 * sp + Math.sin(pet.phase + 1) * 0.07 * run;   // sit tilt / gallop rock
    pet.body.rotation.z = sl * 1.28;
    pet.tail.rotation.y = Math.sin(pet.phase * (sleeping ? 0.5 : joy > 0.5 ? 6 : 1.8 + run * 1.5)) * (sleeping ? 0.06 : 0.35 + joy * 0.4);
    pet.tail.rotation.x = 0.1 + run * 0.35 + joy * 0.2;                         // tail streams up when running / happy
    pet.head.rotation.x = sleeping ? 0.22 : pet.action === 'sniff' ? 0.4
      : joy > 0.5 ? -0.15 - sp * 0.1 + Math.sin(pet.phase * 3) * 0.07
      : Math.sin(pet.phase * 0.5) * 0.035 - run * 0.1;
    if (sleeping) pet.head.rotation.z = 0.18 * sl; else pet.head.rotation.z *= Math.exp(-dt * 5);
    pet.root.position.y = 0.02 + sl * 0.2 + pet.cuddleLift
      + (pet.action === 'hop' ? trickArc * 0.34 : pet.action === 'trick' ? trickArc * 0.25 : 0)
      + Math.abs(Math.sin(pet.phase * 4)) * 0.03 * (pet.petPulse || 0);         // happy bounce while being petted
  } else if (pet.species === 'cat') {
    const walkEase = Math.min(1, walk * 1.25);
    const sl = pet.sleepPose, grooming = pet.action === 'groom';
    pet.legs.forEach((leg, i) => {
      const phase = pet.phase + ((i === 0 || i === 3) ? 0 : Math.PI);
      const stride = pet.action === 'catDodge' ? 0.62 : 0.28;
      leg.rotation.x = Math.sin(phase) * stride * walkEase - sl * 0.42;
      leg.rotation.z = Math.sin(phase + Math.PI / 2) * 0.035 * walkEase + sl * 0.08;
    });
    pet.body.scale.y += ((sleeping ? 0.8 : 1) - pet.body.scale.y) * Math.min(1, dt * 5);
    pet.body.position.y = -sl * 0.055 + Math.sin(pet.phase * 2) * 0.008 * walkEase;
    pet.body.rotation.x = THREE.MathUtils.damp(pet.body.rotation.x, grooming ? 0.28 : catDodgeArc > 0.05 ? -0.18 : 0, 7, dt);
    pet.body.rotation.z = THREE.MathUtils.damp(pet.body.rotation.z, sl * 0.34 + Math.sin(pet.phase * 0.5) * 0.025 * walkEase, 5, dt);
    pet.head.rotation.x = THREE.MathUtils.damp(pet.head.rotation.x, grooming ? 0.3 + Math.sin(pet.phase * 2.2) * 0.08 : sleeping ? 0.18 : catDodgeArc > 0.05 ? -0.3 : -0.3 + Math.sin(pet.phase * 0.7) * 0.025, 7, dt);
    pet.tail.rotation.y = Math.sin(pet.phase * (sleeping ? 0.45 : 1.15 + (pet.action === 'socialPetting' ? 2.8 : 0))) * (sleeping ? 0.08 : pet.action === 'socialPetting' ? 0.62 : 0.3);
    pet.tail.rotation.x = THREE.MathUtils.damp(pet.tail.rotation.x, sleeping ? 0.05 : catDodgeArc > 0.05 ? -1.05 : grooming ? -0.3 : -0.12, 4, dt);
    pet.root.position.y = 0.02 + sl * 0.5 + catDodgeArc * 0.42 + (grooming ? Math.sin(pet.phase * 2.2) * 0.012 : 0);
  } else {
    const run = THREE.MathUtils.clamp((pet.speed - 2.4) / 3, 0, 1), pulse = pet.petPulse || 0;
    pet.body.scale.y += ((sleeping ? 0.78 : 1) - pet.body.scale.y) * Math.min(1, dt * 6);
    pet.body.position.y = -pet.sleepPose * 0.07 + Math.abs(Math.sin(pet.phase * 5)) * 0.03 * pulse;
    pet.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(pet.phase + (i === 0 || i === 3 ? 0 : Math.PI)) * (0.35 + run * 0.4) * walk; });   // diagonal pairs
    pet.body.rotation.x = pet.species === 'cat' && pet.action === 'groom'
      ? 0.24 + Math.sin(pet.phase * 2) * 0.04
      : THREE.MathUtils.damp(pet.body.rotation.x, run * (pet.hover ? 0.14 : 0.06), 8, dt);   // lean into the run
    if (pet.head && (pet.action === 'socialPetting' || pet.action === 'guestCuddle' || pet.action === 'happy')) pet.head.rotation.x = -0.1 + Math.sin(pet.phase * 3) * 0.07;
    pet.body.rotation.z = pet.species === 'cat' && pet.action === 'trick' ? trickArc * Math.PI : pet.sleepPose * 0.1;
        if (pet.tail) {
      const wag = Math.sin(
        pet.phase * (sleeping ? 0.35 : 0.8 + pulse * 1.5)
      );

      pet.tail.rotation.y = pet.species === 'fox'
        ? wag * (sleeping ? 0.035 : 0.14 + pulse * 0.16)
        : wag * (pet.species === 'cat' ? 0.42 : 0.3);
    }

    // Fox-specific head, ear and tail behaviour
    if (pet.species === 'fox') {
      const headTarget = pet.action === 'sniff'
        ? 0.34
        : sleeping
          ? 0.08
          : pet.action === 'hop'
            ? -0.12
            : Math.sin(pet.phase * 0.55) * 0.025;

      pet.head.rotation.x = THREE.MathUtils.damp(
        pet.head.rotation.x,
        headTarget,
        7,
        dt
      );

      // Naturally raised bushy tail
      const tailTarget = sleeping
        ? 0.02
        : pet.action === 'hop'
          ? 0.25
          : 0.12 + run * 0.10;
      pet.tail.rotation.x = THREE.MathUtils.damp(
        pet.tail.rotation.x,
        tailTarget,
        4,
        dt
      );
      const tipYaw = Math.sin(pet.phase * 0.8) * (sleeping ? 0.025 : 0.12 + pulse * 0.12);
      const tipLift = sleeping ? -0.08 : pet.action === 'hop' ? 0.22 : pet.action === 'sniff' ? -0.1 : 0.04;
      pet.tailTip.rotation.y = THREE.MathUtils.damp(
        pet.tailTip.rotation.y,
        tipYaw,
        5,
        dt
      );
      pet.tailTip.rotation.x = THREE.MathUtils.damp(
        pet.tailTip.rotation.x,
        tipLift,
        5,
        dt
      );

      // Independent ear flicks
      pet.ears?.forEach((ear, i) => {
        const base = ear.userData.restZ || 0;

        const flick = Math.sin(
          pet.phase * 1.7 + i * 2
        ) * 0.025;

        const target = base + flick;

        ear.rotation.z = THREE.MathUtils.damp(
          ear.rotation.z,
          target,
          9,
          dt
        );
      });
    }
    pet.wings.forEach((wing, i) => { wing.rotation.z = Math.sin(pet.phase * (pet.action === 'flutter' || pet.action === 'trick' ? 7 : 2) + i * Math.PI) * (pet.species === 'parrot' ? sleeping ? 0.015 : pet.action === 'flutter' || pet.action === 'trick' ? 0.8 : 0.42 : 0.2); });
    if (pet.hover) pet.root.position.y = 0.32 + pet.cuddleLift + Math.sin(pet.phase * 0.45) * 0.07 + trickArc * 0.28;
    else if (pet.species === 'parrot') {
      const wantY = pet.action === 'flightFollow' ? pet.flightTargetY
        : pet.perch && pet.action === 'restApproach' ? pet.perch.y + Math.min(0.7, Math.hypot(pet.perch.x - pet.x, pet.perch.z - pet.z) * 0.3)
          : pet.perch && pet.action === 'sleep' ? pet.perch.y : 0.94;
      pet.altY = THREE.MathUtils.damp(pet.altY ?? 0.94, wantY, 6, dt);
      pet.root.position.y = pet.altY + pet.cuddleLift + Math.sin(pet.phase * 0.65) * 0.08 * (1 - pet.sleepPose)
        + (pet.action === 'flutter' ? Math.abs(Math.sin(pet.phase * 2)) * 0.12 : pet.action === 'takeoff' ? Math.sin((1 - pet.actionTime / 0.55) * Math.PI) * 0.28 : 0)
        + trickArc * 0.42;
    } else pet.root.position.y = 0.02 + pet.cuddleLift + (pet.action === 'hop' ? trickArc * 0.15 : pet.species === 'fox' && pet.action === 'trick' ? trickArc * 0.4 : 0);
  }
  updateGaze(pet, dt, moving);
  const onShoulder = pet.species === 'parrot' && (pet.shoulderState === 'perched' || pet.shoulderState === 'landing');
    const targetSize = pet.species === 'parrot'
    ? (onShoulder ? SHOULDER_SCALE : PARROT_SCALE)
    : pet.species === 'cat' ? 1.3
    : pet.species === 'dog' ? 1.1
    : pet.species === 'fox' ? 1.12
    : 1;
  pet.sizeK = THREE.MathUtils.damp(pet.sizeK ?? targetSize, targetSize, 8, dt);
  pet.root.scale.setScalar(Math.min(1, ((pet.appearTime = Math.min(0.18, (pet.appearTime || 0) + dt)) / 0.18)) * pet.sizeK);
  if (pet.species === 'parrot' && pet.shoulderState === 'perched') {
    const shoulder = parrotShoulderPoint(rush.pl);
    if (shoulder) {
      pet.x = shoulder.x; pet.z = shoulder.z;
      pet.altY = SHOULDER_Y;
      pet.root.position.set(pet.x, SHOULDER_Y + Math.sin(pet.phase * 1.3) * 0.012, pet.z);
      pet.wings.forEach((wing, i) => { wing.rotation.z += (Math.sin(pet.phase * 0.8 + i * Math.PI) * 0.045 - wing.rotation.z) * Math.min(1, dt * 7); });
      pet.body.rotation.z = Math.sin(pet.phase * 1.1) * 0.018;
    }
  } else if (pet.species === 'parrot' && pet.shoulderState === 'landing' && pet.shoulderFrom && pet.shoulderTo) {
    const t = THREE.MathUtils.clamp(1 - pet.actionTime / 0.55, 0, 1);
    const ease = t * t * (3 - 2 * t);
    pet.x = THREE.MathUtils.lerp(pet.shoulderFrom.x, pet.shoulderTo.x, ease);
    pet.z = THREE.MathUtils.lerp(pet.shoulderFrom.z, pet.shoulderTo.z, ease);
    pet.root.position.set(pet.x, THREE.MathUtils.lerp(pet.shoulderFrom.y, SHOULDER_Y, ease) + Math.sin(t * Math.PI) * 0.18, pet.z);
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
      for (const off of bodyOffsets(c)) {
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
  const active = [...figures].filter((f) => f.poof === null && f.popIn >= 0.1);
  const crowdCellSize = 2;
  for (let pass = 0; pass < 2; pass++) {
    // Spatial buckets avoid comparing walkers across the entire lot. Nearby-cell
    // checks preserve the same separation while crowd counts grow in later shifts.
    const cells = new Map();
    for (let i = 0; i < active.length; i++) {
      const p = active[i].root.position;
      const key = `${Math.floor(p.x / crowdCellSize)},${Math.floor(p.z / crowdCellSize)}`;
      let bucket = cells.get(key);
      if (!bucket) cells.set(key, bucket = []);
      bucket.push(i);
    }
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      const ap = a.root.position;
      const cx = Math.floor(ap.x / crowdCellSize), cz = Math.floor(ap.z / crowdCellSize);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const bucket = cells.get(`${cx + ox},${cz + oz}`);
        if (!bucket) continue;
        for (const j of bucket) {
          if (j <= i) continue;
          const b = active[j];
          if (a.buildingRoute && b.buildingRoute
            && (a.role === 'guest' || a.role === 'doorman')
            && (b.role === 'guest' || b.role === 'doorman')) continue;
          const bp = b.root.position;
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
  }
  for (const f of [...figures]) {
    f.t += dt;
    const socialising = (f.interactionTime || 0) > 0;
    if (socialising) {
      f.interactionTime = Math.max(0, f.interactionTime - dt);
      f.anim = f.interactionAnimation || 'pet';
      if (f.interactionTime === 0) { f.anim = f.after; f.interactionPet = null; f.interactionAnimation = null; }
    }
    const retreating = stepAside(f, dt);
    if (f.delay > 0) {
      f.delay -= dt;
      if (f.delay <= 0 && f.path) f.anim = f.moveAnim;
    } else if (f.path && !socialising && !retreating) {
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
    // The AI keeps navigation coordinates separately from its rendered rig.
    // Resolve crowd pressure on the walker before the player car's physics.
    if (f.role === 'rival' && rush.rival?.fig === f && f.poof === null) {
      const p = f.root.position;
      pushFromObstacles(p, f.r);
      rush.rival.x = p.x; rush.rival.z = p.z;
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
    f.root.scale.setScalar(Math.max(0.001, s * (f.role==='valet'||f.role==='rival' ? 1.46 : 1.3)));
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
  group.userData.staticBatchExclude = true;
  const ring = groundRing(color);
  group.add(ring);
  const tex = addTextTexture(
    [{ text: label, size: 88, font: 'Fredoka, Arial, sans-serif', weight: '700', color: css, y: 128 }],
    { width: 512, height: 256, bg: '#0d1f1b', border: css },
  );
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(0, 0.11, 1.0);
  group.add(decal);
  group.visible = false;
  scene.add(group);
  return { group, ringMat: ring.material };
}

export const handoff = buildRing(HANDOFF.x, HANDOFF.z, 0x5ee6a8, '#5ee6a8', 'PICK-UP');

export const dropoff = buildRing(DROPOFF.x, DROPOFF.z, 0xffc247, '#ffc247', 'DROP-OFF');

/* ---------- guide arrow, dust, sparks and ring bursts ---------- */
export const guide = new THREE.Group();
// Moves with the player. Never bake its two layers into the static venue.
guide.userData.staticBatchExclude=true;

{
  // Flat, outlined chevron stays legible on marble, snow and asphalt.
  const arrow=new THREE.Shape();
  arrow.moveTo(0,.57);
  arrow.lineTo(-.43,-.38);
  arrow.lineTo(0,-.21);
  arrow.lineTo(.43,-.38);
  arrow.closePath();
  const geometry=new THREE.ShapeGeometry(arrow);
  const tip=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    color:0xffc247,side:THREE.DoubleSide,toneMapped:false,depthWrite:false
  }));
  tip.rotation.x=Math.PI/2;
  tip.position.y=.16;
  const border=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    color:0x081728,side:THREE.DoubleSide,toneMapped:false,depthWrite:false
  }));
  border.rotation.x=tip.rotation.x;
  border.scale.set(1.36,1.32,1);
  border.position.y=.14;
  tip.renderOrder=2;
  border.renderOrder=1;
  tip.raycast=border.raycast=()=>{};
  guide.add(tip,border);
  guide.visible = false;
  scene.add(guide);
}
