// Where the camera looks, and turning screen points into field points and back.

export interface Camera {
  /** World point at the middle of the view. */
  x: number;
  y: number;
  /** Screen pixels per world unit. */
  zoom: number;
}

export interface View {
  w: number;
  h: number;
  dpr: number;
  /** Screen space taken by the bars over the top and bottom of the battlefield. */
  padTop: number;
  padBottom: number;
}

/** How far above the top of the map the camera may look, to follow a high lob. */
const HEADROOM = 420;

export function zoomLimits(view: View, worldW: number): [number, number] {
  return [view.w / worldW, 2.4];
}

/** A zoom that shows a good stretch of the field on this screen: wider on a wide one. */
export function defaultZoom(view: View, worldW: number): number {
  const [min, max] = zoomLimits(view, worldW);
  return Math.max(min, Math.min(max, 1.6, Math.max(view.w / 1000, view.h / 1050)));
}

/** Keeps the camera on the map. */
export function clampCamera(cam: Camera, view: View, world: { w: number; h: number }) {
  const [min, max] = zoomLimits(view, world.w);
  cam.zoom = Math.max(min, Math.min(max, cam.zoom));
  const vw = view.w / cam.zoom;
  const vh = view.h / cam.zoom;
  cam.x = Math.max(vw / 2, Math.min(world.w - vw / 2, cam.x));
  const bottom = world.h + view.padBottom / cam.zoom - vh / 2;
  const top = -HEADROOM + vh / 2;
  cam.y = top > bottom ? bottom : Math.max(top, Math.min(bottom, cam.y));
}

export function screenToWorld(cam: Camera, view: View, sx: number, sy: number) {
  return { x: cam.x + (sx - view.w / 2) / cam.zoom, y: cam.y + (sy - view.h / 2) / cam.zoom };
}

export function worldToScreen(cam: Camera, view: View, x: number, y: number) {
  return { x: (x - cam.x) * cam.zoom + view.w / 2, y: (y - cam.y) * cam.zoom + view.h / 2 };
}
