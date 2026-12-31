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
// [name, cx, cy, polygon points, adjacent territory names]
const WORLD_REGIONS = [
  ["North America", 5], ["South America", 2], ["Europe", 5],
  ["Africa", 3], ["Asia", 7], ["Australia", 2],
];
const WORLD_DATA = [
 // North America (9, +5)
 ["Alaska",0,70,80,"25,55 95,35 120,70 95,115 45,120 20,90",["Northwest Terr.","Alberta","Kamchatka"]],
 ["Northwest Terr.",0,165,65,"120,40 215,35 225,85 175,105 120,90",["Alaska","Alberta","Ontario","Greenland"]],
 ["Alberta",0,135,140,"95,115 175,105 180,165 110,175 90,145",["Alaska","Northwest Terr.","Ontario","Western US"]],
 ["Ontario",0,220,140,"175,105 260,100 275,150 225,180 180,165",["Alberta","Northwest Terr.","Quebec","Greenland","Western US","Eastern US"]],
 ["Quebec",0,295,135,"260,100 330,110 325,165 275,175 275,150",["Ontario","Greenland","Eastern US"]],
 ["Greenland",0,335,60,"275,25 375,20 385,75 330,105 285,80",["Northwest Terr.","Ontario","Quebec","Iceland"]],
 ["Western US",0,150,215,"110,175 200,180 205,245 130,260 105,215",["Alberta","Ontario","Eastern US","Central America"]],
 ["Eastern US",0,255,215,"200,180 275,175 300,215 265,260 205,245",["Western US","Ontario","Quebec","Central America"]],
 ["Central America",0,185,290,"130,260 230,260 245,300 190,330 150,305",["Western US","Eastern US","Venezuela"]],
 // South America (4, +2)
 ["Venezuela",1,245,350,"190,330 290,330 300,375 235,390 205,360",["Central America","Brazil","Peru"]],
 ["Brazil",1,320,420,"290,345 375,375 365,465 300,475 275,410",["Venezuela","Peru","Argentina","North Africa"]],
 ["Peru",1,250,430,"235,390 300,400 300,475 245,490 225,435",["Venezuela","Brazil","Argentina"]],
 ["Argentina",1,275,530,"245,490 310,480 300,575 260,580 240,530",["Peru","Brazil"]],
 // Europe (7, +5)
 ["Iceland",2,415,80,"385,60 445,55 450,100 400,110 380,85",["Greenland","Britain","Scandinavia"]],
 ["Britain",2,445,150,"425,120 465,125 460,185 430,190 418,155",["Iceland","Scandinavia","N. Europe","W. Europe"]],
 ["Scandinavia",2,510,105,"470,60 545,55 555,120 500,145 465,120",["Iceland","Britain","N. Europe","Ukraine"]],
 ["N. Europe",2,515,175,"465,145 555,140 560,200 480,210 460,180",["Britain","Scandinavia","Ukraine","W. Europe","S. Europe"]],
 ["W. Europe",2,460,240,"430,195 495,205 490,275 440,280 425,235",["Britain","N. Europe","S. Europe","North Africa"]],
 ["S. Europe",2,540,245,"495,205 585,205 595,260 525,285 490,255",["W. Europe","N. Europe","Ukraine","Middle East","Egypt","North Africa"]],
 ["Ukraine",2,600,150,"555,95 650,90 655,185 585,205 555,160",["Scandinavia","N. Europe","S. Europe","Ural","Afghanistan","Middle East"]],
 // Africa (6, +3)
 ["North Africa",3,470,345,"405,300 525,295 545,360 470,395 410,360",["Brazil","W. Europe","S. Europe","Egypt","East Africa","Congo"]],
 ["Egypt",3,565,330,"525,295 610,300 605,365 545,360",["North Africa","S. Europe","Middle East","East Africa"]],
 ["East Africa",3,585,425,"545,365 635,370 630,475 565,485 545,425",["Egypt","North Africa","Congo","South Africa","Madagascar","Middle East"]],
 ["Congo",3,500,445,"470,395 545,400 550,490 480,500 460,445",["North Africa","East Africa","South Africa"]],
 ["South Africa",3,545,535,"480,500 590,490 600,565 510,580 475,540",["Congo","East Africa","Madagascar"]],
 ["Madagascar",3,650,520,"630,475 670,485 660,565 625,550",["East Africa","South Africa"]],
 // Asia (12, +7)
 ["Ural",4,680,130,"650,90 715,85 720,180 655,185",["Ukraine","Siberia","China","Afghanistan"]],
 ["Siberia",4,765,100,"715,60 825,55 830,140 740,155 715,110",["Ural","Yakutsk","Irkutsk","Mongolia","China"]],
 ["Yakutsk",4,865,85,"825,50 915,55 910,125 830,130",["Siberia","Irkutsk","Kamchatka"]],
 ["Kamchatka",4,945,110,"910,60 975,80 960,175 915,160 905,110",["Yakutsk","Irkutsk","Mongolia","Japan","Alaska"]],
 ["Irkutsk",4,830,175,"780,145 885,140 895,205 800,215",["Siberia","Yakutsk","Kamchatka","Mongolia"]],
 ["Mongolia",4,835,245,"770,200 900,205 905,275 790,285",["Siberia","Irkutsk","Kamchatka","Japan","China"]],
 ["Japan",4,945,245,"925,205 965,220 950,295 920,275",["Kamchatka","Mongolia"]],
 ["Afghanistan",4,675,235,"620,205 720,195 730,275 645,285",["Ukraine","Ural","China","India","Middle East"]],
 ["China",4,780,300,"720,240 850,270 845,355 735,360 715,300",["Afghanistan","Ural","Siberia","Mongolia","India","Siam"]],
 ["Middle East",4,630,320,"585,265 675,285 670,370 600,375 580,320",["S. Europe","Ukraine","Afghanistan","India","East Africa","Egypt"]],
 ["India",4,715,380,"670,320 760,350 735,445 685,420 665,365",["Middle East","Afghanistan","China","Siam"]],
 ["Siam",4,800,405,"760,360 845,360 840,445 775,450",["India","China","Indonesia"]],
 // Australia (4, +2)
 ["Indonesia",5,825,485,"775,460 870,455 875,505 790,515",["Siam","New Guinea","W. Australia"]],
 ["New Guinea",5,925,475,"880,450 970,460 960,510 885,505",["Indonesia","W. Australia","E. Australia"]],
 ["W. Australia",5,845,550,"790,515 885,510 890,585 800,590",["Indonesia","New Guinea","E. Australia"]],
 ["E. Australia",5,935,550,"890,510 970,515 965,590 890,585",["W. Australia","New Guinea"]],
];
function buildWorldMap() {
  const byName = new Map(WORLD_DATA.map((d, i) => [d[0], i]));
  const territories = WORLD_DATA.map(([name, region, cx, cy, pts, adj], id) => ({
    id, name, region: WORLD_REGIONS[region][0], cx, cy,
    points: pts.split(" ").map(p => p.split(",").map(Number)),
    adjacent: adj.map(n => byName.get(n)).sort((a, b) => a - b),
  }));
  const regions = WORLD_REGIONS.map(([name, bonus], r) => ({
    name, bonus,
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
