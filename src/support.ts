/**
 * What the page says when it cannot draw.
 *
 * The scenes need WebGPU. Without it the page would leave a black canvas and
 * no explanation, which reads as a broken demo rather than a missing browser
 * feature. A reader who arrived from a link has no reason to guess, so the
 * page tells them, and tells them what to do about it.
 */

/** The notice in `index.html`, shown in place of the picture. */
const notice = document.querySelector('#unsupported') as HTMLElement;

/** Reports whether this browser provides WebGPU at all. */
export function hasWebGPU() {
  return 'gpu' in navigator;
}

/**
 * Shows the notice and hides the picture.
 *
 * Also used for a failure after the start, such as an adapter the browser
 * advertises but will not give, or a device that is lost. The scene's frames
 * have stopped by the time this runs, so the picture is already dead.
 *
 * @param reason - What went wrong, for the console. The reader is not shown
 *   it, because a GPU error message is nothing they can act on.
 */
export function showNotice(reason?: unknown) {
  if (reason !== undefined) console.error(reason);
  notice.hidden = false;
  for (const hide of document.querySelectorAll<HTMLElement>('canvas, #scenes')) {
    hide.hidden = true;
  }
}
