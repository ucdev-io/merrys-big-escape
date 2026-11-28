/**
 * 🐶 Keep the dog in view beside a card (choosing a dog, 🐶 My dog, 👕 Dress up…). The camera looks at the dog, so
 * she's in the middle of the screen: right where a card goes. This shifts the picture instead (the camera's view
 * offset: nothing in the world moves) so the middle of the screen lands in the middle of the space the card leaves
 * free: left of a card docked on the right, or above one docked at the bottom (a phone held upright).
 * Follows the card as it changes size and the screen turns round; clear() puts the picture back.
 * @param camera  the THREE camera the game draws with
 * @param page    the card's page element (its box decides the free space)
 * @returns {{ update(): void, clear(): void }}
 */
export function keepDogInView(camera, page) {
  let on = true, queued = false;
  const TOP = 52; // (the goal and the pills along the top: the dog goes below them)
  const update = () => {
    queued = false;
    if (!on || !camera?.setViewOffset) return;
    const W = innerWidth, H = innerHeight, r = page.isConnected ? page.getBoundingClientRect() : null;
    if (!r?.width || !W || !H) { camera.clearViewOffset(); return; }
    const left = r.left / W, above = (r.top - TOP) / H;
    let cx = W / 2, cy = H / 2;
    if (left >= above && left > 0.18) cx = r.left / 2;          // the card's on the right: the dog on the left
    else if (above > 0.18) cy = TOP + (r.top - TOP) / 2;       // the card's at the bottom: the dog above it
    if (Math.abs(cx - W / 2) < 1 && Math.abs(cy - H / 2) < 1) camera.clearViewOffset();
    else camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
  };
  const later = () => { if (!queued && on) { queued = true; requestAnimationFrame(update); } };
  const ro = window.ResizeObserver ? new ResizeObserver(later) : null;
  ro?.observe(page);
  addEventListener('resize', later);
  update();
  return {
    update,
    clear() {
      if (!on) return;
      on = false;
      ro?.disconnect();
      removeEventListener('resize', later);
      camera?.clearViewOffset?.();
    },
  };
}
