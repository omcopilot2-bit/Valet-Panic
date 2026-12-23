import { track, flush } from './analytics.js';

track('boot', { device: navigator.maxTouchPoints ? 'touch' : 'desktop' });
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => {
  track('visibility_change', { hidden: document.hidden });
  if (document.hidden) flush();
});
window.addEventListener('error', () => track('error', { stage: 'window' }));
window.addEventListener('unhandledrejection', () => track('error', { stage: 'promise' }));
import('./game.js').catch(error => {
  console.error('Game startup failed', error);
  track('boot_failed', { stage: 'module_or_renderer' });
  flush();
  const button = document.querySelector('#startRush');
  button.disabled = false;
  button.textContent = 'Reload game';
  button.onclick = () => location.reload();
  document.querySelector('.mode-desc').textContent = 'Could not start 3D graphics. Check your connection and WebGL support.';
});
