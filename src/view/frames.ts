/**
 * Draw again and again. A frame that goes wrong is skipped and named in the console, once for every kind of fault: the next frame is asked for
 * before this one is drawn, so one fault never stops the picture for good.
 */
export function frames(draw: (dt: number) => void, next: (again: (t: number) => void) => unknown = requestAnimationFrame, from = performance.now()): void {
  let last = from;
  const said = new Set<string>();
  const loop = (t: number): void => {
    next(loop);
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    try {
      draw(dt);
    } catch (e) {
      const what = String(e);
      if (said.has(what)) return;
      said.add(what);
      console.error('A frame was skipped.', e);
    }
  };
  next(loop);
}
