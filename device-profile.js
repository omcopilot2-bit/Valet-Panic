// Small device check shared by renderer quality and transient-effect budgets.
// Mobile WebGL exposes the GPU on Chromium through this extension; memory/core
// hints remain fallbacks for browsers that mask the renderer string.
let constrainedMobile;

export function isConstrainedMobile(gl = null) {
  if (constrainedMobile !== undefined) return constrainedMobile;

  const touch = navigator.maxTouchPoints > 0
    || 'ontouchstart' in window
    || matchMedia('(any-pointer: coarse)').matches;
  if (!touch) return (constrainedMobile = false);

  const memory = Number(navigator.deviceMemory) || 0;
  const cores = Number(navigator.hardwareConcurrency) || 0;
  let gpu = '';
  try {
    const extension = gl?.getExtension('WEBGL_debug_renderer_info');
    if (extension) gpu = gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) || '';
  } catch (error) { /* Some mobile browsers intentionally hide GPU details. */ }

  const entryGpu = /Mali[ -](?:T(?:720|760|820|830)|G(?:31|51|52|57|68))|Adreno(?:\s*\(TM\))?\s*(?:505|506|508|509|510|610|612|615|616|618|619|620|630|640|642L?)\b|PowerVR.*(?:GE8100|GE8200|GE8300|GE8320)/i.test(gpu);
  return (constrainedMobile = memory > 0 && memory <= 4 || cores > 0 && cores <= 4 || entryGpu);
}
