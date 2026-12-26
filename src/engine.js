// Worldfall engine: original maps, pure rules helpers. No DOM.
function jitter(seed, amt) { const x = Math.sin(seed * 127.1) * 43758.5453; return ((x - Math.floor(x)) - 0.5) * 2 * amt; }
function cluster(region, names, ox, oy, cols, dx, dy, startId) {
  return names.map((name, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const cx = ox + col * dx + jitter(startId + i + 1, 10);
    const cy = oy + row * dy + jitter(startId + i + 31, 8);
    const rx = dx * 0.64, ry = dy * 0.66, pts = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const r = 0.82 + Math.abs(jitter(startId + i * 7 + k, 0.22));
      pts.push([Math.round(cx + Math.cos(a) * rx * r), Math.round(cy + Math.sin(a) * ry * r)]);
    }
    return { id: startId + i, name, region, cx: Math.round(cx), cy: Math.round(cy), points: pts, col, row };
  });
}
function buildMap(id, name, regions, bridges) {
  const territories = []; const regionList = [];
  for (const r of regions) {
    const ts = cluster(r.name, r.names, r.x, r.y, r.cols, r.dx, r.dy, territories.length);
    regionList.push({ name: r.name, bonus: r.bonus, territories: ts.map(t => t.id) });
    territories.push(...ts);
  }
  const adj = territories.map(() => new Set());
  const link = (a, b) => { adj[a].add(b); adj[b].add(a); };
  // grid adjacency inside each cluster
  let base = 0;
  for (const r of regions) {
    r.names.forEach((_, i) => {
      const col = i % r.cols;
      if (col + 1 < r.cols && i + 1 < r.names.length) link(base + i, base + i + 1);
      if (i + r.cols < r.names.length) link(base + i, base + i + r.cols);
    });
    base += r.names.length;
  }
  for (const [a, b] of bridges) link(a, b);
  territories.forEach((t, i) => { t.adjacent = [...adj[i]].sort((a, b) => a - b); delete t.col; delete t.row; });
  return { id, name, territories, regions: regionList };
}

export const QUICK_MAP = buildMap("quick", "The Shattered Coast (quick, 24)", [
  { name: "Emberfall", bonus: 2, x: 150, y: 110, cols: 3, dx: 115, dy: 92, names: ["Cinder Port", "Ashwood", "Ember Peak", "Sootmere", "Kindle Bay", "Pyre Fields"] },
  { name: "Verdania", bonus: 2, x: 590, y: 110, cols: 3, dx: 115, dy: 92, names: ["Mossgate", "Fern Hollow", "Verdant Reach", "Thornwick", "Glenmere", "Briar Coast"] },
  { name: "Frostmere", bonus: 2, x: 150, y: 390, cols: 3, dx: 115, dy: 92, names: ["Rime Harbor", "Palewood", "Frostfall", "Glacier Step", "Wintermere", "Snowline"] },
  { name: "Dunewatch", bonus: 2, x: 590, y: 390, cols: 3, dx: 115, dy: 92, names: ["Sandgate", "Dune Sea", "Oasis Watch", "Mirage Flats", "Sunspire", "Salt Coast"] },
], [[2, 6], [5, 9], [4, 13], [3, 12], [10, 19], [11, 18], [14, 21], [8, 17]]);

export const WORLD_MAP = buildMap("world", "Worldfall (world, 42)", [
  { name: "Northreach", bonus: 5, x: 85, y: 75, cols: 3, dx: 92, dy: 78, names: ["Koldvik", "Borealis", "Tundra Gate", "Westmere", "Highpine", "Ironfjord", "Southpine", "Prairiehold", "Lakeshore"] },
  { name: "Southreach", bonus: 2, x: 175, y: 360, cols: 2, dx: 95, dy: 85, names: ["Verdal", "Rio Alto", "Pampas", "Cape Sable"] },
  { name: "Aurelia", bonus: 4, x: 420, y: 70, cols: 3, dx: 82, dy: 72, names: ["Norhaven", "Baltmere", "Ostmark", "Gallica", "Rheinwald", "Iberia Nova", "Sicilia"] },
  { name: "Sundara", bonus: 3, x: 445, y: 320, cols: 2, dx: 95, dy: 82, names: ["Sahara Gate", "Nubia", "Kongo Basin", "Savanna", "Zambara", "Cape Meridian"] },
  { name: "Kharath", bonus: 6, x: 665, y: 70, cols: 4, dx: 78, dy: 74, names: ["Steppe West", "Siber Gate", "Taiga", "Amur Reach", "Caspian Shore", "Kharath Heart", "Jade Coast", "Monsoon Vale", "Deccan Rise", "Lotus Delta"] },
  { name: "Meridian Isles", bonus: 3, x: 740, y: 385, cols: 3, dx: 82, dy: 80, names: ["Coral Gate", "Tidewater", "Palmreach", "Outback West", "Red Centre", "South Cape"] },
], [[8, 16], [7, 9], [14, 20], [18, 20], [15, 26], [17, 21], [23, 34], [25, 35], [34, 36], [33, 37], [2, 27], [12, 20]]);

export const MAPS = { quick: QUICK_MAP, world: WORLD_MAP };
export const PLAYER_COLORS = ["#e11d48", "#2563eb", "#16a34a", "#f59e0b", "#9333ea", "#0891b2"];
export const SYMBOLS = ["infantry", "cavalry", "artillery"];

export function territoriesOf(state, p) { return state.owners.filter(o => o === p).length; }
export function continentBonus(map, owners, p) {
  return map.regions.reduce((sum, r) => sum + (r.territories.every(t => owners[t] === p) ? r.bonus : 0), 0);
}
export function reinforcements(map, owners, p) {
  return Math.max(3, Math.floor(territoriesOf({ owners }, p) / 3)) + continentBonus(map, owners, p);
}
export function tradeValue(tradeCount) {
  const seq = [4, 6, 8, 10, 12, 15];
  return tradeCount < seq.length ? seq[tradeCount] : 15 + (tradeCount - 5) * 5;
}
export function isValidSet(symbols) {
  if (symbols.length !== 3) return false;
  const wilds = symbols.filter(s => s === "wild").length;
  const rest = symbols.filter(s => s !== "wild");
  if (wilds >= 2) return true;
  if (wilds === 1) return true; // wild completes pair or trio
  return rest.every(s => s === rest[0]) || new Set(rest).size === 3;
}
export function rollDice(n, rng = Math.random) {
  return Array.from({ length: n }, () => 1 + Math.floor(rng() * 6)).sort((a, b) => b - a);
}
export function resolveBattle(atkDice, defDice) {
  const a = [...atkDice].sort((x, y) => y - x), d = [...defDice].sort((x, y) => y - x);
  let atkLoss = 0, defLoss = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    if (a[i] > d[i]) defLoss++; else atkLoss++; // ties go to defender
  }
  return { atkLoss, defLoss };
}
export function connectedOwn(map, owners, p, from, to) {
  if (owners[from] !== p || owners[to] !== p) return false;
  const seen = new Set([from]), queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === to) return true;
    for (const n of map.territories[cur].adjacent) {
      if (owners[n] === p && !seen.has(n)) { seen.add(n); queue.push(n); }
    }
  }
  return false;
}
export function checkWinner(state) {
  const alive = state.players.map((pl, i) => i).filter(i => territoriesOf(state, i) > 0);
  if (alive.length === 1) return alive[0];
  if (state.winMode === "target" && territoriesOf(state, state.turn) >= state.target) return state.turn;
  return null;
}
export function initialArmies(mapId, playerCount) {
  const table = mapId === "world" ? { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 } : { 2: 20, 3: 17, 4: 14, 5: 12, 6: 10 };
  return table[playerCount];
}
export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
