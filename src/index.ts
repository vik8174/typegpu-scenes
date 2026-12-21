import * as web from '@typegpu/kit/web';
import { SCENES, sceneOf, type Entry } from './scenes/index.ts';
import { hasWebGPU, showNotice } from './support.ts';

const canvas = document.querySelector('canvas') as HTMLCanvasElement;
const switcher = document.querySelector('#scenes') as HTMLElement;

/** The scene running now, so switching can tear it down first. */
let hosted: { destroy(): void } | undefined;

/** Starts `entry` on the canvas and stops whatever ran before it. */
function run(entry: Entry) {
  hosted?.destroy();
  hosted = web.host(entry.create, {
    canvas,
    attach: ({ scene }) => web.orbitControls(scene.view, canvas),
    // A device can still fail after the check, so the notice is the end of
    // both roads rather than only of the missing one.
    onError: showNotice,
  });
  if (location.hash.slice(1) !== entry.key) history.replaceState(null, '', `#${entry.key}`);
  for (const button of switcher.children) {
    button.classList.toggle('on', (button as HTMLElement).dataset.key === entry.key);
  }
}

if (hasWebGPU()) {
  // The switch appears once there is a second scene to switch to
  if (SCENES.length > 1) {
    for (const entry of SCENES) {
      const button = document.createElement('button');
      button.textContent = entry.title;
      button.dataset.key = entry.key;
      button.addEventListener('click', () => run(entry));
      switcher.append(button);
    }
  }

  run(sceneOf(location.hash.slice(1)));
  window.addEventListener('hashchange', () => run(sceneOf(location.hash.slice(1))));
} else {
  showNotice();
}
