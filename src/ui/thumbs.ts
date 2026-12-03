// Small pictures of fields are slow to make, as each builds the real ground. So they are painted one
// a frame, which lets a screen full of them open at once and fill in, and each is kept for next time.

const kept = new Map<string, HTMLCanvasElement>();
/** Pictures still to paint. Each says whether it did any work. */
const waiting: (() => boolean)[] = [];
let running = false;

function next() {
  while (waiting.length) {
    if (waiting.shift()!()) {
      requestAnimationFrame(next);
      return;
    }
  }
  running = false;
}

/**
 * Paints a picture onto a canvas already sized for it: at once if it has been made before, otherwise
 * when its turn comes. Returns how to call it off, for a canvas that has gone.
 */
export function thumbnail(what: string, canvas: HTMLCanvasElement, paint: (onto: HTMLCanvasElement) => void): () => void {
  const key = `${what}@${canvas.width}x${canvas.height}`;
  const show = (made: HTMLCanvasElement) => canvas.getContext("2d")!.drawImage(made, 0, 0);
  const have = kept.get(key);
  if (have) {
    show(have);
    return () => {};
  }
  let wanted = true;
  waiting.push(() => {
    if (!wanted) return false;
    const before = kept.get(key);
    if (before) {
      show(before);
      return false;
    }
    const made = document.createElement("canvas");
    made.width = canvas.width;
    made.height = canvas.height;
    paint(made);
    if (kept.size >= 32) kept.delete(kept.keys().next().value!);
    kept.set(key, made);
    show(made);
    return true;
  });
  if (!running) {
    running = true;
    requestAnimationFrame(next);
  }
  return () => {
    wanted = false;
  };
}
