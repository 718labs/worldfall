import assert from "node:assert";
import { clampView, viewPoint, zoomAt, zoomBy, panBy, pinchView, doubleTapWidth, annotationScale, focusView, nearestWithin, MIN_W, MAX_W, HOME_VIEW } from "../src/view.js";

let passed = 0; const ok = (name, fn) => { fn(); passed++; console.log("ok -", name); };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} !~= ${b}`);

ok("clamp keeps whole world exact and zoom within range", () => {
  assert.deepEqual(clampView({ x: 50, y: 50, w: 1000 }), HOME_VIEW);
  assert.equal(clampView({ x: 0, y: 0, w: 5000 }).w, MAX_W);
  assert.equal(clampView({ x: 0, y: 0, w: 10 }).w, MIN_W);
});

ok("clamp pan to bounds with small margin", () => {
  const v = clampView({ x: -9999, y: 9999, w: 400 });
  assert.equal(v.x, -40);
  assert.equal(v.y, 600 - 240 + 24);
  const v2 = clampView({ x: 9999, y: -9999, w: 400 });
  assert.equal(v2.x, 1000 - 400 + 40);
  assert.equal(v2.y, -24);
});

ok("zoomAt anchors the map point at the given fraction", () => {
  const start = { x: 100, y: 60, w: 800 };
  const anchor = viewPoint(start, 0.25, 0.75);
  const z = zoomAt(start, anchor, 0.25, 0.75, 400);
  const after = viewPoint(z, 0.25, 0.75);
  near(after.x, anchor.x); near(after.y, anchor.y);
  assert.equal(z.w, 400);
});

ok("zoomBy center keeps center fixed, clamps at Europe-close", () => {
  const z = zoomBy(HOME_VIEW, 0.5, 0.5, 0.5);
  near(viewPoint(z, 0.5, 0.5).x, 500); near(viewPoint(z, 0.5, 0.5).y, 300);
  assert.equal(zoomBy(z, 0.5, 0.5, 0.01).w, MIN_W);
  assert.deepEqual(zoomBy(z, 0.5, 0.5, 99), HOME_VIEW);
});

ok("pinch spreading zooms in anchored at midpoint", () => {
  const start = { x: 0, y: 0, w: 1000 };
  const mid = { fx: 0.46, fy: 0.3 }; // roughly Europe
  const anchor = viewPoint(start, mid.fx, mid.fy);
  const z = pinchView(start, 100, mid, 200, mid); // fingers double distance
  assert.equal(z.w, 500);
  near(viewPoint(z, mid.fx, mid.fy).x, anchor.x);
  near(viewPoint(z, mid.fx, mid.fy).y, anchor.y);
});

ok("pinch with moving midpoint pans with the fingers", () => {
  const start = { x: 200, y: 120, w: 600 };
  const z = pinchView(start, 100, { fx: 0.5, fy: 0.5 }, 100, { fx: 0.6, fy: 0.5 });
  assert.equal(z.w, 600);
  near(z.x, 200 - 0.1 * 600); // view shifts left as midpoint moves right
  near(z.y, 120);
});

ok("pinch degenerate distances are safe", () => {
  assert.deepEqual(pinchView(HOME_VIEW, 0, { fx: 0, fy: 0 }, 100, { fx: 0, fy: 0 }), HOME_VIEW);
});

ok("panBy converts screen pixels to map units and clamps", () => {
  const v = panBy({ x: 300, y: 180, w: 400 }, 50, -25, 500); // scale 0.8
  near(v.x, 260); near(v.y, 200);
  assert.equal(panBy(HOME_VIEW, 500, 500, 500).x, 0); // can't pan whole world
});

ok("double-tap steps in then home", () => {
  assert.equal(doubleTapWidth(1000), 380);
  assert.equal(doubleTapWidth(380), MIN_W);
  assert.equal(doubleTapWidth(MIN_W), MAX_W);
});

ok("annotation scale shrinks in map units as zoom deepens", () => {
  near(annotationScale(1000), 1);
  assert.ok(annotationScale(220) < 0.5);
  assert.ok(annotationScale(220) > 0.4); // still readable
});


ok("focusView frames points, caps width", () => {
  const v = focusView([{x:460,y:120},{x:520,y:180}]);
  assert.ok(v.w >= MIN_W && v.w <= 560);
  assert.ok(v.x <= 460 && v.x + v.w >= 520);
  assert.equal(focusView([{x:0,y:0},{x:1000,y:600}]).w, 560);
  assert.deepEqual(focusView([]), HOME_VIEW);
});
ok("nearestWithin respects distance cap", () => {
  const cands = [{id:1,x:100,y:100},{id:2,x:300,y:300}];
  assert.equal(nearestWithin({x:120,y:110}, cands, 50).id, 1);
  assert.equal(nearestWithin({x:200,y:200}, cands, 50), null);
});
console.log(`\n${passed} view tests passed`);
