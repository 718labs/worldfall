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

// World map: original artwork, geographic names, classic 42-territory structure.
// Hand-authored polygons sharing border vertices; continents touch, no floating blocks.
// [name, region, cx, cy, label, polygon points, adjacent territory names]
const WORLD_REGIONS = [
  ["North America", 5, "#e11d48"], ["South America", 2, "#f59e0b"], ["Europe", 5, "#3b82f6"],
  ["Africa", 3, "#22c55e"], ["Asia", 7, "#a855f7"], ["Australia", 2, "#06b6d4"],
];
const WORLD_DATA = [
 // North America (9, +5)
 ["Alaska",0,72,92,"Alaska","10,132 26,116 18,98 34,78 52,60 80,48 104,44 128,56 130,86 118,112 100,128 76,124 56,136 34,146 18,144",["Northwest Terr.", "Alberta", "Kamchatka"]],
 ["Northwest Terr.",0,190,76,"NW Terr.","128,56 162,40 204,34 238,46 254,70 242,98 214,108 182,102 154,110 130,86",["Alaska", "Alberta", "Ontario", "Greenland"]],
 ["Alberta",0,142,142,"Alberta","118,112 130,86 154,110 182,102 186,140 172,170 132,172 112,148",["Alaska", "Northwest Terr.", "Ontario", "Western US"]],
 ["Ontario",0,216,140,"Ontario","182,102 214,108 242,98 256,122 244,152 220,172 186,170 186,140",["Northwest Terr.", "Alberta", "Quebec", "Greenland", "Western US", "Eastern US"]],
 ["Quebec",0,282,132,"Quebec","242,98 254,70 288,66 316,86 322,118 302,150 272,158 244,152 256,122",["Ontario", "Greenland", "Eastern US"]],
 ["Greenland",0,342,62,"Greenland","288,66 316,40 356,24 388,38 392,72 366,100 330,96 308,78",["Northwest Terr.", "Ontario", "Quebec", "Iceland"]],
 ["Western US",0,150,216,"Western US","112,148 132,172 172,170 206,176 210,226 192,256 150,254 120,228 104,190",["Alberta", "Ontario", "Eastern US", "Central America"]],
 ["Eastern US",0,258,212,"Eastern US","206,176 220,172 244,152 272,158 302,150 320,178 306,222 278,252 238,258 210,226",["Ontario", "Quebec", "Western US", "Central America"]],
 ["Central America",0,202,290,"C. America","150,254 192,256 238,258 254,278 240,304 220,328 202,314 182,290 162,272",["Western US", "Eastern US", "Venezuela"]],
 // South America (4, +2)
 ["Venezuela",1,258,348,"Venezuela","202,314 220,328 252,316 290,324 308,346 286,370 248,372 224,350",["Central America", "Brazil", "Peru"]],
 ["Brazil",1,326,418,"Brazil","286,370 308,346 344,354 372,378 382,408 368,440 336,468 298,460 272,432 264,398",["Venezuela", "Peru", "Argentina", "North Africa"]],
 ["Peru",1,242,424,"Peru","224,350 248,372 264,398 272,432 260,472 236,484 218,444 214,392",["Venezuela", "Brazil", "Argentina"]],
 ["Argentina",1,282,528,"Argentina","236,484 260,472 298,460 336,468 324,516 300,566 274,572 256,530",["Brazil", "Peru"]],
 // Europe (7, +5)
 ["Iceland",2,424,80,"Iceland","396,84 410,62 440,54 462,68 456,96 428,106 402,100",["Greenland", "Britain", "Scandinavia"]],
 ["Britain",2,450,156,"Britain","438,118 454,108 466,128 460,152 474,180 456,202 440,186 430,158 428,134",["Iceland", "Scandinavia", "N. Europe", "W. Europe"]],
 ["Scandinavia",2,514,96,"Scandinavia","474,84 496,56 532,44 556,66 552,104 528,130 498,134 476,116",["Iceland", "Britain", "N. Europe", "Ukraine"]],
 ["N. Europe",2,514,168,"N. Europe","472,150 498,134 528,130 552,142 556,176 528,194 492,190 466,172",["Britain", "Scandinavia", "W. Europe", "S. Europe", "Ukraine"]],
 ["W. Europe",2,458,234,"W. Europe","436,182 452,200 466,172 492,190 498,220 486,256 458,270 434,254 422,224",["Britain", "N. Europe", "S. Europe", "North Africa"]],
 ["S. Europe",2,542,232,"S. Europe","492,190 528,194 556,176 586,192 596,222 578,250 562,284 546,288 534,254 512,240 486,256 498,220",["N. Europe", "W. Europe", "Ukraine", "North Africa", "Egypt", "Middle East"]],
 ["Ukraine",2,602,142,"Ukraine","528,130 552,104 588,88 634,92 648,128 630,170 596,192 586,192 556,176 552,142",["Scandinavia", "N. Europe", "S. Europe", "Ural", "Afghanistan", "Middle East"]],
 // Africa (6, +3)
 ["North Africa",3,470,330,"North Africa","398,318 414,294 448,280 486,278 524,292 530,332 498,360 452,358 420,342 402,332",["Brazil", "W. Europe", "S. Europe", "Egypt", "East Africa", "Congo"]],
 ["Egypt",3,556,322,"Egypt","524,292 562,284 590,302 580,342 530,332",["S. Europe", "North Africa", "East Africa", "Middle East"]],
 ["East Africa",3,584,412,"East Africa","530,332 580,342 612,362 630,392 610,432 576,452 546,428 532,382",["North Africa", "Egypt", "Congo", "South Africa", "Madagascar", "Middle East"]],
 ["Congo",3,492,414,"Congo","452,358 498,360 530,332 532,382 546,428 526,466 486,468 460,436 446,394",["North Africa", "East Africa", "South Africa"]],
 ["South Africa",3,540,518,"South Africa","486,468 526,466 576,452 594,486 576,534 536,556 502,536 484,502",["East Africa", "Congo", "Madagascar"]],
 ["Madagascar",3,630,500,"Madagascar","618,448 644,460 640,516 616,538 604,492",["East Africa", "South Africa"]],
 // Asia (12, +7)
 ["Ural",4,672,132,"Ural","634,92 676,80 698,112 692,162 666,182 648,128",["Ukraine", "Siberia", "Afghanistan", "China"]],
 ["Siberia",4,758,102,"Siberia","676,80 734,58 796,60 810,100 786,140 736,148 698,112",["Ural", "Yakutsk", "Irkutsk", "Mongolia", "China"]],
 ["Yakutsk",4,856,96,"Yakutsk","796,60 858,50 900,70 892,118 848,134 810,100",["Siberia", "Kamchatka", "Irkutsk"]],
 ["Kamchatka",4,924,122,"Kamchatka","892,118 900,70 936,62 964,92 954,150 926,184 904,156",["Alaska", "Yakutsk", "Irkutsk", "Mongolia", "Japan"]],
 ["Irkutsk",4,822,174,"Irkutsk","736,148 786,140 848,134 870,168 840,200 784,198 754,174",["Siberia", "Yakutsk", "Kamchatka", "Mongolia"]],
 ["Mongolia",4,824,232,"Mongolia","754,174 784,198 840,200 870,168 896,192 884,236 826,250 776,236",["Siberia", "Kamchatka", "Irkutsk", "Japan", "China"]],
 ["Japan",4,938,248,"Japan","916,200 940,192 958,224 948,276 930,300 918,258 910,224",["Kamchatka", "Mongolia"]],
 ["Afghanistan",4,662,226,"Afghanistan","596,192 630,170 666,182 692,162 700,214 676,252 640,258 618,226",["Ukraine", "Ural", "China", "Middle East", "India"]],
 ["China",4,778,296,"China","700,214 736,222 776,236 826,250 850,286 830,330 782,346 734,328 706,286 676,252",["Ural", "Siberia", "Mongolia", "Afghanistan", "India", "Siam"]],
 ["Middle East",4,618,308,"Middle East","578,250 596,222 618,226 640,258 656,292 644,340 616,364 592,336 576,296",["S. Europe", "Ukraine", "Egypt", "East Africa", "Afghanistan", "India"]],
 ["India",4,708,374,"India","640,258 676,252 706,286 734,328 752,372 736,416 716,440 700,398 684,348 656,292",["Afghanistan", "China", "Middle East", "Siam"]],
 ["Siam",4,806,398,"Siam","734,328 782,346 830,330 854,360 842,410 818,450 800,406 788,364",["China", "India", "Indonesia"]],
 // Australia (4, +2)
 ["Indonesia",5,816,482,"Indonesia","764,472 806,458 856,464 876,486 846,504 792,500 764,490",["Siam", "New Guinea", "W. Australia"]],
 ["New Guinea",5,928,480,"New Guinea","884,460 936,454 974,474 960,502 904,500 882,484",["Indonesia", "W. Australia", "E. Australia"]],
 ["W. Australia",5,824,548,"W. Australia","786,520 812,508 852,506 862,552 840,584 806,586 786,560 780,536",["Indonesia", "New Guinea", "E. Australia"]],
 ["E. Australia",5,912,548,"E. Australia","852,506 888,498 904,478 922,486 918,512 944,528 936,568 900,588 862,552",["New Guinea", "W. Australia"]],
];
// Dashed sea routes for non-land adjacencies (Alaska-Kamchatka wraps the map edge).
export const WORLD_SEA_ROUTES = [
  ["Alaska", "Kamchatka"], ["Greenland", "Iceland"], ["Iceland", "Britain"], ["Iceland", "Scandinavia"],
  ["Britain", "Scandinavia"], ["Britain", "W. Europe"], ["Brazil", "North Africa"], ["W. Europe", "North Africa"],
  ["S. Europe", "Egypt"], ["S. Europe", "Middle East"], ["Middle East", "East Africa"], ["East Africa", "Madagascar"],
  ["South Africa", "Madagascar"], ["Kamchatka", "Japan"], ["Mongolia", "Japan"], ["Siam", "Indonesia"],
  ["Indonesia", "New Guinea"], ["Indonesia", "W. Australia"], ["New Guinea", "W. Australia"], ["New Guinea", "E. Australia"],
  ["Central America", "Venezuela"],
];
function buildWorldMap() {
  const byName = new Map(WORLD_DATA.map((d, i) => [d[0], i]));
  const territories = WORLD_DATA.map(([name, region, cx, cy, label, pts, adj], id) => ({
    id, name, region: WORLD_REGIONS[region][0], regionColor: WORLD_REGIONS[region][2], cx, cy, label,
    points: pts.split(" ").map(p => p.split(",").map(Number)),
    adjacent: adj.map(n => byName.get(n)).sort((a, b) => a - b),
  }));
  const regions = WORLD_REGIONS.map(([name, bonus, color], r) => ({
    name, bonus, color,
    territories: WORLD_DATA.map((d, i) => d[1] === r ? i : -1).filter(i => i >= 0),
  }));
  return { id: "world", name: "Worldfall (world, 42)", territories, regions };
}
export const WORLD_MAP = buildWorldMap();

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
  const humans = state.players.map((pl, i) => i).filter(i => !state.players[i].neutral);
  for (const i of humans)
    if (state.owners.every(o => o === i)) return i;
  if (state.winMode === "target" && !state.players[state.turn]?.neutral &&
      territoriesOf(state, state.turn) >= state.target) return state.turn;
  return null;
}
export const NEUTRAL_COLOR = "#64748b";
export function initialArmies(mapId, playerCount) {
  const table = mapId === "world" ? { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 } : { 2: 20, 3: 17, 4: 14, 5: 12, 6: 10 };
  return table[playerCount];
}
export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
