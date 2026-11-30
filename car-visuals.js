// Small visual helpers for model parts that are not animated by the source GLBs.
export function setCarFrontSteer(car, angle) {
  if (!car.frontWheels) return;
  const lock = Math.max(-0.48, Math.min(0.48, angle));
  for (const wheel of car.frontWheels) wheel.node.rotation.y = wheel.baseY + lock;
}
