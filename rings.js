import * as THREE from 'three';

// One unlit decal per marker. The bright rim ends at 80% of the texture
// radius, leaving space for light to fall off beyond the scoring boundary.
const textures = new Map();
export function ringTexture(color) {
  if (textures.has(color)) return textures.get(color);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128,128,0,128,128,128);
  const tint = '#' + color.toString(16).padStart(6,'0');
  for (const [at, value] of [
    [0,tint+'08'], [.54,tint+'19'], [.68,tint+'88'],
    [.71,'#0b2034bb'], [.73,tint], [.76,'#fffef4'], [.78,tint],
    [.80,tint], [.81,'#07192dde'], [.83,'#07192daa'],
    [.85,tint+'a6'], [.92,tint+'45'], [1,tint+'00'],
  ]) gradient.addColorStop(at,value);
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,256,256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures.set(color,texture);
  return texture;
}

export function ringMaterial(color) {
  return new THREE.MeshBasicMaterial({
    map: ringTexture(color), transparent: true, depthWrite: false, toneMapped: false, fog: false,
  });
}

export function groundRing(color, radius = 1.7) {
  const size = radius * 2 / 0.8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size,size), ringMaterial(color));
  mesh.userData.staticBatchExclude = true;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.09;
  mesh.raycast = () => {};
  return mesh;
}
