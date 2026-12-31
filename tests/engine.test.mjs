import assert from "node:assert";
import { MAPS, reinforcements, continentBonus, tradeValue, isValidSet, resolveBattle, connectedOwn, checkWinner } from "../src/engine.js";

let passed = 0; const ok = (name, fn) => { fn(); passed++; console.log("ok -", name); };

ok("map sizes", () => {
  assert.equal(MAPS.quick.territories.length, 24);
  assert.equal(MAPS.world.territories.length, 42);
  assert.equal(MAPS.world.regions.length, 6);
});
ok("adjacency symmetric and connected", () => {
  for (const m of Object.values(MAPS)) {
    for (const t of m.territories) for (const n of t.adjacent)
      assert.ok(m.territories[n].adjacent.includes(t.id), `${t.name}->${n}`);
    const seen = new Set([0]), q = [0];
    while (q.length) for (const n of m.territories[q.pop()].adjacent) if (!seen.has(n)) { seen.add(n); q.push(n); }
    assert.equal(seen.size, m.territories.length);
  }
});
ok("reinforcements floor and continent bonus", () => {
  const m = MAPS.quick, owners = new Array(24).fill(1);
  owners[0] = owners[1] = owners[2] = 0;
  assert.equal(reinforcements(m, owners, 0), 3);
  m.regions[0].territories.forEach(t => owners[t] = 0);
  assert.equal(continentBonus(m, owners, 0), 2);
  assert.equal(reinforcements(m, owners, 0), 3 + 2);
});
ok("card sets and escalating values", () => {
  assert.ok(isValidSet(["infantry", "infantry", "infantry"]));
  assert.ok(isValidSet(["infantry", "cavalry", "artillery"]));
  assert.ok(isValidSet(["infantry", "cavalry", "wild"]));
  assert.ok(!isValidSet(["infantry", "infantry", "cavalry"]));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(tradeValue), [4, 6, 8, 10, 12, 15, 20, 25]);
});
ok("dice ties go to defender", () => {
  assert.deepEqual(resolveBattle([6, 5, 1], [6, 4]), { atkLoss: 1, defLoss: 1 });
  assert.deepEqual(resolveBattle([3], [3]), { atkLoss: 1, defLoss: 0 });
  assert.deepEqual(resolveBattle([6, 6], [1, 1]), { atkLoss: 0, defLoss: 2 });
});
ok("fortify path through own territories only", () => {
  const m = MAPS.quick, owners = new Array(24).fill(1);
  owners[0] = owners[1] = owners[2] = 0;
  assert.ok(connectedOwn(m, owners, 0, 0, 2));
  owners[1] = 1;
  assert.ok(!connectedOwn(m, owners, 0, 0, 2));
});
ok("win by domination and target", () => {
  const base = { players: [{}, {}], owners: new Array(24).fill(0), turn: 0, winMode: "domination", target: 16 };
  assert.equal(checkWinner(base), 0);
  const t = { ...base, owners: [...new Array(16).fill(0), ...new Array(8).fill(1)], winMode: "target" };
  assert.equal(checkWinner(t), 0);
  assert.equal(checkWinner({ ...t, turn: 1 }), null);
});

ok("world map classic split and bonuses", () => {
  assert.deepEqual(MAPS.world.regions.map(r => r.territories.length), [9, 4, 7, 6, 12, 4]);
  assert.deepEqual(MAPS.world.regions.map(r => r.bonus), [5, 2, 5, 3, 7, 2]);
});
ok("world choke points", () => {
  const byName = Object.fromEntries(MAPS.world.territories.map(t => [t.name, t]));
  const adj = n => byName[n].adjacent.map(i => MAPS.world.territories[i].name);
  assert.ok(adj("Alaska").includes("Kamchatka"));
  assert.ok(adj("Brazil").includes("North Africa"));
  assert.deepEqual(adj("Indonesia").filter(n => ["Siam","New Guinea","W. Australia"].includes(n)).sort(),
    ["New Guinea", "Siam", "W. Australia"]);
  // Australia's only entry from outside is Siam -> Indonesia
  const aus = new Set(MAPS.world.regions[5].territories);
  const entries = MAPS.world.territories.filter(t => !aus.has(t.id) && t.adjacent.some(a => aus.has(a))).map(t => t.name);
  assert.deepEqual(entries, ["Siam"]);
  assert.ok(adj("Ukraine").length >= 6);
  assert.ok(adj("Middle East").includes("East Africa") && adj("Middle East").includes("S. Europe"));
  assert.ok(adj("Iceland").includes("Britain") && adj("Iceland").includes("Scandinavia") && adj("Iceland").includes("Greenland"));
});
ok("neutral army does not win or block domination check", () => {
  const players = [{}, {}, { neutral: true }];
  const owners = [...new Array(28).fill(0), ...new Array(14).fill(2)];
  assert.equal(checkWinner({ players, owners, turn: 0, winMode: "domination", target: 28 }), null);
  assert.equal(checkWinner({ players, owners: new Array(42).fill(0), turn: 0, winMode: "domination", target: 28 }), 0);
  assert.equal(checkWinner({ players, owners, turn: 0, winMode: "target", target: 28 }), 0);
  assert.equal(checkWinner({ players, owners, turn: 2, winMode: "target", target: 14 }), null);
});

ok("world adjacency unchanged from wf00002", () => {
  const expected = {"Alaska": ["Alberta", "Kamchatka", "Northwest Terr."], "Northwest Terr.": ["Alaska", "Alberta", "Greenland", "Ontario"], "Alberta": ["Alaska", "Northwest Terr.", "Ontario", "Western US"], "Ontario": ["Alberta", "Eastern US", "Greenland", "Northwest Terr.", "Quebec", "Western US"], "Quebec": ["Eastern US", "Greenland", "Ontario"], "Greenland": ["Iceland", "Northwest Terr.", "Ontario", "Quebec"], "Western US": ["Alberta", "Central America", "Eastern US", "Ontario"], "Eastern US": ["Central America", "Ontario", "Quebec", "Western US"], "Central America": ["Eastern US", "Venezuela", "Western US"], "Venezuela": ["Brazil", "Central America", "Peru"], "Brazil": ["Argentina", "North Africa", "Peru", "Venezuela"], "Peru": ["Argentina", "Brazil", "Venezuela"], "Argentina": ["Brazil", "Peru"], "Iceland": ["Britain", "Greenland", "Scandinavia"], "Britain": ["Iceland", "N. Europe", "Scandinavia", "W. Europe"], "Scandinavia": ["Britain", "Iceland", "N. Europe", "Ukraine"], "N. Europe": ["Britain", "S. Europe", "Scandinavia", "Ukraine", "W. Europe"], "W. Europe": ["Britain", "N. Europe", "North Africa", "S. Europe"], "S. Europe": ["Egypt", "Middle East", "N. Europe", "North Africa", "Ukraine", "W. Europe"], "Ukraine": ["Afghanistan", "Middle East", "N. Europe", "S. Europe", "Scandinavia", "Ural"], "North Africa": ["Brazil", "Congo", "East Africa", "Egypt", "S. Europe", "W. Europe"], "Egypt": ["East Africa", "Middle East", "North Africa", "S. Europe"], "East Africa": ["Congo", "Egypt", "Madagascar", "Middle East", "North Africa", "South Africa"], "Congo": ["East Africa", "North Africa", "South Africa"], "South Africa": ["Congo", "East Africa", "Madagascar"], "Madagascar": ["East Africa", "South Africa"], "Ural": ["Afghanistan", "China", "Siberia", "Ukraine"], "Siberia": ["China", "Irkutsk", "Mongolia", "Ural", "Yakutsk"], "Yakutsk": ["Irkutsk", "Kamchatka", "Siberia"], "Kamchatka": ["Alaska", "Irkutsk", "Japan", "Mongolia", "Yakutsk"], "Irkutsk": ["Kamchatka", "Mongolia", "Siberia", "Yakutsk"], "Mongolia": ["China", "Irkutsk", "Japan", "Kamchatka", "Siberia"], "Japan": ["Kamchatka", "Mongolia"], "Afghanistan": ["China", "India", "Middle East", "Ukraine", "Ural"], "China": ["Afghanistan", "India", "Mongolia", "Siam", "Siberia", "Ural"], "Middle East": ["Afghanistan", "East Africa", "Egypt", "India", "S. Europe", "Ukraine"], "India": ["Afghanistan", "China", "Middle East", "Siam"], "Siam": ["China", "India", "Indonesia"], "Indonesia": ["New Guinea", "Siam", "W. Australia"], "New Guinea": ["E. Australia", "Indonesia", "W. Australia"], "W. Australia": ["E. Australia", "Indonesia", "New Guinea"], "E. Australia": ["New Guinea", "W. Australia"]};
  for (const t of MAPS.world.territories)
    assert.deepEqual(t.adjacent.map(i => MAPS.world.territories[i].name).sort(), expected[t.name], t.name);
});
ok("world territories have real-coastline shapes in canvas", () => {
  for (const t of MAPS.world.territories) {
    assert.ok(Array.isArray(t.points) && t.points.length >= 1, t.name);
    for (const shape of t.points) {
      assert.ok(shape.length >= 3, t.name);
      for (const [x, y] of shape) assert.ok(x >= -5 && x <= 1005 && y >= -5 && y <= 605, `${t.name} ${x},${y}`);
    }
    assert.ok(t.cx > 0 && t.cx < 1000 && t.cy > 0 && t.cy < 600, t.name);
  }
});
console.log(`${passed} tests passed`);
