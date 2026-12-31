// Pure map view-transform helpers. View = {x, y, w} in map units;
// visible height is w * ASPECT. No DOM, unit-tested in tests/view.test.mjs.
export const MAP_W = 1000, MAP_H = 600, ASPECT = 0.6;
export const MIN_W = 220, MAX_W = 1000;
export const HOME_VIEW = { x: 0, y: 0, w: MAX_W };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function clampView(view) {
  const w = clamp(view.w, MIN_W, MAX_W), h = w * ASPECT;
  // Small overscroll margin when zoomed; none at whole-world.
  const mx = w >= MAX_W ? 0 : 40, my = w >= MAX_W ? 0 : 24;
  return {
    w,
    x: clamp(view.x, -mx, MAP_W - w + mx),
    y: clamp(view.y, -my, MAP_H - h + my),
  };
}

// Map point under a fractional position (0..1 across the visible view).
export function viewPoint(view, fx, fy) {
  return { x: view.x + fx * view.w, y: view.y + fy * view.w * ASPECT };
}

// Zoom to newW keeping mapPoint anchored at fractional position (fx, fy).
export function zoomAt(view, mapPoint, fx, fy, newW) {
  const w = clamp(newW, MIN_W, MAX_W);
  return clampView({ w, x: mapPoint.x - fx * w, y: mapPoint.y - fy * w * ASPECT });
}

export function zoomBy(view, fx, fy, factor) {
  return zoomAt(view, viewPoint(view, fx, fy), fx, fy, view.w * factor);
}

// Pan by screen pixels; rectW = on-screen width of the map element.
export function panBy(view, dxPx, dyPx, rectW) {
  const scale = view.w / rectW;
  return clampView({ w: view.w, x: view.x - dxPx * scale, y: view.y - dyPx * scale });
}

// Pinch: startView/startDist/startMidFrac captured at gesture start;
// dist/midFrac are current. The map point first under the pinch midpoint
// stays under the (possibly moved) midpoint, so pinch also pans.
export function pinchView(startView, startDist, startMid, dist, mid) {
  if (!(startDist > 0) || !(dist > 0)) return clampView(startView);
  const anchor = viewPoint(startView, startMid.fx, startMid.fy);
  return zoomAt(startView, anchor, mid.fx, mid.fy, startView.w * (startDist / dist));
}

// Double-tap target width: step in, then back home from closest zoom.
export function doubleTapWidth(w) {
  if (w > 600) return 380;
  if (w > MIN_W + 10) return MIN_W;
  return MAX_W;
}

// Label/badge scale in map units: shrink as you zoom so on-screen size
// grows gently instead of exploding with the polygons.
export function annotationScale(w) {
  return Math.sqrt(clamp(w, MIN_W, MAX_W) / MAX_W);
}
