import { MAPS, PLAYER_COLORS, SYMBOLS, territoriesOf, reinforcements, tradeValue, isValidSet, rollDice, resolveBattle, connectedOwn, checkWinner, initialArmies, shuffle, NEUTRAL_COLOR, WORLD_SEA_ROUTES } from "./engine.js?v=20261231-wf00007";
import { clampView, zoomBy, panBy, pinchView, doubleTapWidth, annotationScale, focusView, nearestWithin, viewPoint, HOME_VIEW } from "./view.js?v=20261231-wf00007";

const $ = id => document.getElementById(id);
const SAVE_KEY = "worldfall-save-v1", STATS_KEY = "worldfall-stats-v1";
let state = null, selected = null, targetSel = null, cardSel = new Set(), pendingMove = null, fortifyAmt = 1;
let view = { x: 0, y: 0, w: 1000 };
let soundOn = localStorage.getItem("worldfall-sound") !== "off";
let audio = null;
function beep(f = 440, d = 0.08) {
  if (!soundOn) return;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; g.gain.value = 0.06; o.connect(g); g.connect(audio.destination);
    o.start(); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d); o.stop(audio.currentTime + d);
  } catch {}
}
const map = () => MAPS[state.mapId];
const cur = () => state.players[state.turn];
const tName = id => map().territories[id].name;
function log(msg) { state.log.unshift(msg); state.log = state.log.slice(0, 40); }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {} }
function stats() { try { return JSON.parse(localStorage.getItem(STATS_KEY)) || { games: 0, wins: {} }; } catch { return { games: 0, wins: {} }; } }

// ---------- setup ----------
function renderNameFields() {
  const n = +$("count-select").value;
  $("name-fields").innerHTML = Array.from({ length: n }, (_, i) =>
    `<div class="name-row"><span class="dot" style="background:${PLAYER_COLORS[i]}"></span><input id="name-${i}" value="Player ${i + 1}" maxlength="18" aria-label="Player ${i + 1} name"/></div>`).join("");
}
$("count-select").addEventListener("change", renderNameFields);
$("map-select").addEventListener("change", () => { const w = $("map-select").value === "world"; $("target-input").value = w ? 28 : 16; $("setup-mode").value = w ? "classic" : "random"; });
$("win-select").addEventListener("change", () => { $("target-wrap").hidden = $("win-select").value !== "target"; });
renderNameFields();
if (localStorage.getItem(SAVE_KEY)) $("resume-btn").hidden = false;
$("resume-btn").addEventListener("click", () => {
  try { state = JSON.parse(localStorage.getItem(SAVE_KEY)); showGame(); } catch {}
});

$("start-btn").addEventListener("click", () => {
  const mapId = $("map-select").value, m = MAPS[mapId], n = +$("count-select").value;
  const players = Array.from({ length: n }, (_, i) => ({
    name: ($(`name-${i}`).value.trim() || `Player ${i + 1}`), color: PLAYER_COLORS[i], cards: [], alive: true,
  }));
  if (n === 2) players.push({ name: "Neutral", color: NEUTRAL_COLOR, cards: [], alive: true, neutral: true });
  const total = initialArmies(mapId, n);
  const deck = shuffle([...m.territories.map((t, i) => ({ territory: t.id, symbol: SYMBOLS[i % 3] })),
    { territory: null, symbol: "wild" }, { territory: null, symbol: "wild" }]);
  const classic = $("setup-mode").value === "classic";
  let owners, armies, pools, phase;
  if (classic) {
    owners = new Array(m.territories.length).fill(-1);
    armies = new Array(m.territories.length).fill(0);
    pools = players.map(() => total);
    phase = "claim";
  } else {
    const dealt = shuffle(m.territories.map(t => t.id));
    owners = new Array(m.territories.length); armies = new Array(m.territories.length).fill(1);
    dealt.forEach((tid, i) => { owners[tid] = i % players.length; });
    pools = players.map((_, i) => Math.max(0, total - owners.filter(o => o === i).length));
    phase = "setup";
  }
  state = { mapId, players, owners, armies, deck, discard: [], turn: 0, phase, pools,
    deployLeft: 0, tradeCount: 0, captured: false, fortified: false, winner: null,
    winMode: $("win-select").value, target: Math.min(m.territories.length, Math.max(5, +$("target-input").value || 16)),
    log: [], returnPhase: null, lastDice: null, claimSlot: 0, lastPlaced: null };
  log(`New game on ${m.name}. ${players[0].name} goes first.${n === 2 ? " A neutral army holds the third share and only defends." : ""}`);
  if (!classic && $("auto-place").checked) {
    players.forEach((_, pi) => {
      const mine = m.territories.filter(t => owners[t.id] === pi).map(t => t.id);
      for (let k = 0; k < pools[pi]; k++) armies[mine[Math.floor(Math.random() * mine.length)]]++;
    });
    state.pools = players.map(() => 0);
    beginTurn(0);
  }
  selected = targetSel = null; cardSel.clear(); pendingMove = null;
  showGame(); beep(523);
});

// Classic setup helpers (claim in turn order; 2-player neutral auto-claims/places).
const neutralIdx = () => state.players.findIndex(pl => pl.neutral);
function autoPlaceFor(pi, count) {
  const mine = map().territories.filter(t => state.owners[t.id] === pi).map(t => t.id);
  const k = Math.min(count, state.pools[pi]);
  for (let i = 0; i < k && mine.length; i++) state.armies[mine[Math.floor(Math.random() * mine.length)]]++;
  state.pools[pi] -= k;
}
function finishSetupIfDone() {
  if (state.players.some((pl, i) => !pl.neutral && state.pools[i] > 0)) return false;
  const ni = neutralIdx();
  if (ni >= 0 && state.pools[ni] > 0) autoPlaceFor(ni, state.pools[ni]);
  log("Setup complete. " + state.players[0].name + " takes the first turn.");
  beginTurn(0);
  return true;
}
function advancePlacement(from) {
  if (finishSetupIfDone()) return;
  let next = from;
  do { next = (next + 1) % state.players.length; }
  while (state.players[next].neutral || state.pools[next] === 0);
  state.turn = next;
}
function afterHumanPlacement(p, placed) {
  const ni = neutralIdx();
  // Neutral places once per round (after Player 1), matching its equal pool.
  if (ni >= 0 && p === 0 && state.pools[ni] > 0) autoPlaceFor(ni, placed);
  advancePlacement(p);
}
function claimTerritory(id) {
  const p = state.turn;
  state.owners[id] = p; state.armies[id] = 1; state.pools[p]--; state.lastPlaced = { id, player: p, delta: 1 }; beep(560);
  log(`${cur().name} claims ${tName(id)}.`);
  // Advance the claim rotation, auto-claiming for the neutral army.
  while (state.owners.includes(-1)) {
    state.claimSlot = (state.claimSlot + 1) % state.players.length;
    const slot = state.claimSlot;
    if (!state.players[slot].neutral) { state.turn = slot; render(); return; }
    const open = map().territories.filter(t => state.owners[t.id] === -1).map(t => t.id);
    const pick = open[Math.floor(Math.random() * open.length)];
    state.owners[pick] = slot; state.armies[pick] = 1; state.pools[slot]--;
    log(`Neutral claims ${tName(pick)}.`);
  }
  state.phase = "setup"; state.turn = 0;
  log(`All territories claimed. ${cur().name}, place one starting army at a time in turn order.`);
  render();
}

function showGame() { $("setup").hidden = true; $("game").hidden = false; render(); }
$("new-game-btn").addEventListener("click", () => {
  if (confirm("Abandon this game and start a new one?")) { localStorage.removeItem(SAVE_KEY); location.reload(); }
});

// ---------- turn flow ----------
function beginTurn(p) {
  state.turn = p; state.captured = false; state.fortified = false; selected = targetSel = null; cardSel.clear();
  const w = checkWinner(state);
  if (w !== null) return endGame(w);
  state.deployLeft = reinforcements(map(), state.owners, p);
  state.phase = "trade";
  log(`${cur().name}'s turn — ${state.deployLeft} reinforcements coming.`);
}
function endGame(w) {
  state.winner = w; state.phase = "over";
  log(`🏆 ${state.players[w].name} wins Worldfall!`);
  const s = stats(); s.games++; s.wins[state.players[w].name] = (s.wins[state.players[w].name] || 0) + 1;
  localStorage.setItem(STATS_KEY, JSON.stringify(s));
  localStorage.removeItem(SAVE_KEY); beep(784, 0.25);
}
function endTurn() {
  if (state.captured) {
    if (!state.deck.length && state.discard.length) { state.deck = shuffle(state.discard); state.discard = []; }
    const card = state.deck.pop();
    if (card) { cur().cards.push(card); log(`${cur().name} draws a territory card.`); }
  }
  let next = state.turn;
  do { next = (next + 1) % state.players.length; } while (state.players[next].neutral || territoriesOf(state, next) === 0);
  beep(392); beginTurn(next); render();
}

// ---------- actions ----------
function onTerritory(id) {
  if (!state || state.winner !== null || pendingMove) return;
  const p = state.turn, own = state.owners[id] === p;
  if (state.phase === "claim") {
    if (state.owners[id] === -1) claimTerritory(id);
    return;
  }
  if (state.phase === "setup") {
    if (own && state.pools[p] > 0) {
      state.armies[id]++; state.pools[p]--; state.lastPlaced = { id, player: p, delta: 1 }; beep(500);
      afterHumanPlacement(p, 1);
      render();
    }
    return;
  }
  if (state.phase === "deploy") {
    if (own) { selected = id; render(); autoZoomTo(id); }
    return;
  }
  if (state.phase === "attack") {
    if (own && state.armies[id] > 1) { selected = id; targetSel = null; render(); autoZoomTo(id); return; }
    else if (!own && selected !== null && map().territories[selected].adjacent.includes(id)) targetSel = id;
    render(); return;
  }
  if (state.phase === "fortify") {
    if (own && selected === null && state.armies[id] > 1) { selected = id; fortifyAmt = state.armies[id] - 1; }
    else if (own && selected !== null && id !== selected && connectedOwn(map(), state.owners, p, selected, id)) targetSel = id;
    else if (own) { selected = id; targetSel = null; fortifyAmt = Math.max(1, state.armies[id] - 1); }
    render(); if (selected === id && targetSel === null) autoZoomTo(id);
  }
}

function battle(diceCount) {
  const from = selected, to = targetSel, p = state.turn, defender = state.owners[to];
  const atk = rollDice(Math.min(diceCount, state.armies[from] - 1));
  const def = rollDice(Math.min(2, state.armies[to]));
  const { atkLoss, defLoss } = resolveBattle(atk, def);
  state.armies[from] -= atkLoss; state.armies[to] -= defLoss;
  state.lastDice = { atk, def };
  log(`${cur().name} attacks ${tName(to)} from ${tName(from)}: ${atk.join(",")} vs ${def.join(",")} — attacker loses ${atkLoss}, defender loses ${defLoss}.`);
  beep(defLoss > atkLoss ? 660 : 220);
  if (state.armies[to] <= 0) {
    state.owners[to] = p; state.captured = true;
    const min = atk.length, max = state.armies[from] - 1;
    pendingMove = { from, to, min: Math.min(min, max), max, chosen: Math.min(min, max) };
    log(`${cur().name} captures ${tName(to)}!`);
    if (territoriesOf(state, defender) === 0) {
      state.players[defender].alive = false;
      const taken = state.players[defender].cards.splice(0);
      cur().cards.push(...taken);
      log(`💀 ${state.players[defender].name} is eliminated. ${cur().name} takes ${taken.length} card(s).`);
    }
    const w = checkWinner(state);
    if (w !== null && state.winMode === "domination") { state.armies[to] = pendingMove.chosen; state.armies[from] -= pendingMove.chosen; pendingMove = null; endGame(w); }
  }
  if (state.armies[from] <= 1 && !pendingMove) { selected = null; targetSel = null; }
  render();
}
function blitz() {
  let guard = 0;
  while (selected !== null && targetSel !== null && state.armies[selected] > 1 && state.owners[targetSel] !== state.turn && guard++ < 200) {
    battle(3);
    if (pendingMove || state.winner !== null) break;
  }
}
function confirmMove() {
  const { from, to, chosen } = pendingMove;
  state.armies[from] -= chosen; state.armies[to] = chosen;
  log(`${cur().name} moves ${chosen} armies into ${tName(to)}.`);
  pendingMove = null; selected = state.armies[to] > 1 ? to : null; targetSel = null;
  if (cur().cards.length >= 6) { state.returnPhase = "attack"; state.phase = "trade"; state.deployLeft = 0; log(`${cur().name} must trade cards down.`); }
  render();
}
function tradeCards() {
  const idx = [...cardSel].sort((a, b) => b - a);
  const symbols = idx.map(i => cur().cards[i].symbol);
  if (!isValidSet(symbols)) return;
  const value = tradeValue(state.tradeCount); state.tradeCount++;
  let bonusTerritory = null;
  for (const i of idx) { const c = cur().cards.splice(i, 1)[0]; state.discard.push(c);
    if (c.territory !== null && state.owners[c.territory] === state.turn) bonusTerritory = c.territory; }
  if (bonusTerritory !== null) { state.armies[bonusTerritory] += 2; log(`+2 armies on ${tName(bonusTerritory)} from its card.`); }
  state.deployLeft += value;
  log(`${cur().name} trades a set for ${value} armies.`);
  cardSel.clear(); beep(587);
  if (state.returnPhase && cur().cards.length < 5) { state.phase = state.returnPhase; state.returnPhase = null; }
  render();
}

// ---------- rendering ----------
const DICE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
function validTargets() {
  if (state.phase === "claim") return new Set(map().territories.filter(t => state.owners[t.id] === -1).map(t => t.id));
  if (state.phase === "setup") return new Set(map().territories.filter(t => state.owners[t.id] === state.turn).map(t => t.id));
  if (state.phase === "deploy") return new Set(map().territories.filter(t => state.owners[t.id] === state.turn).map(t => t.id));
  if (selected === null) {
    if (state.phase === "attack" || state.phase === "fortify")
      return new Set(map().territories.filter(t => state.owners[t.id] === state.turn && state.armies[t.id] > 1).map(t => t.id));
    return new Set();
  }
  if (state.phase === "attack") return new Set(map().territories[selected].adjacent.filter(t => state.owners[t] !== state.turn));
  if (state.phase === "fortify") return new Set(map().territories.filter(t => t.id !== selected && connectedOwn(map(), state.owners, state.turn, selected, t.id)).map(t => t.id));
  return new Set();
}
function renderMap() {
  const valid = validTargets();
  const svg = $("map");
  const m = map(), world = m.id === "world";
  applyView();
  const zs = annotationScale(view.w) * (svg.clientWidth && svg.clientWidth < 640 ? 1.25 : 1);
  let backdrop = "";
  if (world) {
    const byName = Object.fromEntries(m.territories.map(t => [t.name, t]));
    const routes = WORLD_SEA_ROUTES.map(([a, b]) => {
      if (a === "Alaska") return `<path class="sea-route" d="M122,80 L0,80 M905,84 L1000,84"/>`;
      const A = byName[a], B = byName[b];
      return `<line class="sea-route" x1="${A.cx}" y1="${A.cy}" x2="${B.cx}" y2="${B.cy}"/>`;
    }).join("");
    let grat = "";
    for (let y = 60; y < 600; y += 60) grat += `<line class="graticule" x1="0" y1="${y}" x2="1000" y2="${y}"/>`;
    for (let x = 80; x < 1000; x += 80) grat += `<line class="graticule" x1="${x}" y1="0" x2="${x}" y2="600"/>`;
    backdrop = `<defs><linearGradient id="ocean" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0a2648"/><stop offset="1" stop-color="#123f6e"/></linearGradient></defs>
      <rect x="-200" y="-200" width="1400" height="1000" fill="url(#ocean)"/>${grat}${routes}`;
  }
  svg.innerHTML = backdrop + m.territories.map(t => {
    const owner = state.players[state.owners[t.id]];
    const shapes = Array.isArray(t.points[0][0]) ? t.points : [t.points];
    const cls = t.id === selected || t.id === targetSel ? "selected" : valid.has(t.id) ? "valid" : "";
    const fill = t.regionColor || "#334155"; // same continent map in every phase; owner is the badge color
    const title = owner ? `${t.name} (${t.region}) — ${owner.name}, ${state.armies[t.id]} armies` : `${t.name} (${t.region}) — unclaimed`;
    const label = t.label || t.name;
    const lcls = label.length > 10 ? "tlabel small" : "tlabel";
    const lx = t.lx ?? t.cx, ly = t.ly ?? t.cy - 14;
    const leader = Math.abs(lx - t.cx) > 20 || Math.abs(ly - t.cy) > 20
      ? `<line class="leader" x1="${t.cx}" y1="${t.cy + 6}" x2="${lx}" y2="${ly}"/>` : "";
    const fs = (label.length > 10 ? 11.5 : 13.5) * zs;
    const badgeY = t.cy + 12 * zs;
    const last = state.lastPlaced && state.lastPlaced.id === t.id
      ? `<circle class="last-placed" cx="${t.cx}" cy="${badgeY}" r="${(21 * zs).toFixed(1)}"/><text class="last-delta" font-size="${(15 * zs).toFixed(1)}" x="${t.cx + 24 * zs}" y="${badgeY - 14 * zs}">+${state.lastPlaced.delta}</text>` : "";
    return shapes.map(s => `<polygon points="${s.map(p => p.join(",")).join(" ")}" fill="${fill}" fill-opacity="0.92" class="${cls}" data-id="${t.id}"><title>${title}</title></polygon>`).join("") + leader + `
    <text class="${lcls}" font-size="${fs.toFixed(1)}" x="${lx}" y="${ly + 4 * zs}">${label}</text>
    <circle class="badge" style="fill:${owner ? owner.color : "#475569"}" cx="${t.cx}" cy="${badgeY}" r="${(14 * zs).toFixed(1)}"/><text class="army" font-size="${(19 * zs).toFixed(1)}" x="${t.cx}" y="${t.cy + 18 * zs}">${owner ? state.armies[t.id] : "?"}</text>${last}`;
  }).join("");
  const legend = $("continent-legend");
  if (legend) {
    legend.hidden = !world;
    if (world) legend.innerHTML = m.regions.map(r =>
      `<span class="legend-chip"><span class="dot" style="background:${r.color}"></span>${r.name} +${r.bonus}</span>`).join("")
      + `<span class="legend-chip">Army badge color = owner</span>`;
  }
}
function btn(label, fn, main = false, disabled = false) {
  return `<button class="${main ? "main" : ""}" data-act="${label}" ${disabled ? "disabled" : ""}>${label}</button>`;
}
const actions = {};
function renderActions() {
  const bar = $("action-bar"); Object.keys(actions).forEach(k => delete actions[k]);
  const p = state.turn, name = cur().name;
  let prompt = "", btns = [];
  const add = (label, fn, main, disabled) => { actions[label] = fn; btns.push(btn(label, fn, main, disabled)); };

  if (state.winner !== null) {
    prompt = `🏆 ${state.players[state.winner].name} wins!`;
    add("Start a new game", () => location.reload(), true);
  } else if (pendingMove) {
    const { from, to, min, max, chosen } = pendingMove;
    prompt = `${name}, how many armies move from ${tName(from)} into ${tName(to)}? (${chosen})`;
    add("Move one fewer army", () => { pendingMove.chosen = Math.max(min, chosen - 1); render(); }, false, chosen <= min);
    add("Move one more army", () => { pendingMove.chosen = Math.min(max, chosen + 1); render(); }, false, chosen >= max);
    add(`Move ${chosen} armies into ${tName(to)}`, confirmMove, true);
  } else if (state.phase === "claim") {
    const open = state.owners.filter(o => o === -1).length;
    prompt = `${name}: tap an unclaimed territory to claim it (${open} left). Players claim in turn order${neutralIdx() >= 0 ? "; the neutral army claims after you both" : ""}.`;
    add("Claim a random territory for me", () => {
      const ids = map().territories.filter(t => state.owners[t.id] === -1).map(t => t.id);
      claimTerritory(ids[Math.floor(Math.random() * ids.length)]);
    }, true);
  } else if (state.phase === "setup") {
    prompt = `${name}: tap one of your territories (your badge color, dashed outline) to place an army (${state.pools[p]} left). Continent colors stay put; placement rotates in turn order${neutralIdx() >= 0 ? "; neutral armies are placed automatically each round" : ""}.`;
    add("Auto-place my remaining armies", () => {
      const placed = state.pools[p];
      autoPlaceFor(p, placed);
      afterHumanPlacement(p, placed);
      render();
    }, true);
  } else if (state.phase === "trade") {
    const forced = cur().cards.length >= 5;
    prompt = forced ? `${name}, you hold ${cur().cards.length} cards — you must trade a set (next set pays ${tradeValue(state.tradeCount)}).`
      : `${name}: trade a card set for ${tradeValue(state.tradeCount)} armies, or deploy your ${state.deployLeft} reinforcements.`;
    add(`Trade the selected set for ${tradeValue(state.tradeCount)} armies`, tradeCards, true,
      !(cardSel.size === 3 && isValidSet([...cardSel].map(i => cur().cards[i].symbol))));
    if (!forced) add(state.returnPhase ? "Back to attacking" : `Deploy ${state.deployLeft} reinforcements`, () => {
      state.phase = state.returnPhase || "deploy"; state.returnPhase = null; render();
    });
  } else if (state.phase === "deploy") {
    prompt = selected === null ? `${name}: tap one of your territories to deploy (${state.deployLeft} left).`
      : `${name}: deploy armies on ${tName(selected)} (${state.deployLeft} left).`;
    if (selected !== null) {
      add(`Add 1 army to ${tName(selected)}`, () => deploy(1), true);
      add(`Add 5 armies to ${tName(selected)}`, () => deploy(5), false, state.deployLeft < 5);
      add(`Add all ${state.deployLeft} armies to ${tName(selected)}`, () => deploy(state.deployLeft));
    }
  } else if (state.phase === "attack") {
    const dice = state.lastDice ? `<div class="dice">${state.lastDice.atk.map(d => DICE[d]).join("")} vs ${state.lastDice.def.map(d => DICE[d]).join("")}</div>` : "";
    if (selected === null) prompt = `${name}: tap one of your territories with 2+ armies to attack from.${dice}`;
    else if (targetSel === null) prompt = `${name}: tap a highlighted enemy next to ${tName(selected)} to attack it.${dice}`;
    else {
      const maxDice = Math.min(3, state.armies[selected] - 1);
      prompt = `${name}: attack ${tName(targetSel)} (${state.armies[targetSel]} armies) from ${tName(selected)} (${state.armies[selected]} armies)?${dice}`;
      for (let d = 1; d <= maxDice; d++) add(`Roll ${d} ${d === 1 ? "die" : "dice"}`, () => battle(d), d === maxDice);
      add("Blitz — keep rolling until it falls or I stop", blitz);
    }
    add("Done attacking — fortify", () => { state.phase = "fortify"; selected = targetSel = null; render(); });
    add("End my turn", endTurn);
  } else if (state.phase === "fortify") {
    if (selected === null) prompt = `${name}: tap a territory to move armies from, or end your turn.`;
    else if (targetSel === null) prompt = `${name}: tap a highlighted territory of yours to move armies to.`;
    else {
      const max = state.armies[selected] - 1;
      fortifyAmt = Math.min(fortifyAmt, max);
      prompt = `${name}: move ${fortifyAmt} armies from ${tName(selected)} to ${tName(targetSel)}?`;
      add("Move one fewer army", () => { fortifyAmt = Math.max(1, fortifyAmt - 1); render(); }, false, fortifyAmt <= 1);
      add("Move one more army", () => { fortifyAmt = Math.min(max, fortifyAmt + 1); render(); }, false, fortifyAmt >= max);
      add(`Move ${fortifyAmt} armies to ${tName(targetSel)} and end turn`, () => {
        state.armies[selected] -= fortifyAmt; state.armies[targetSel] += fortifyAmt; state.lastPlaced = { id: targetSel, player: state.turn, delta: fortifyAmt };
        log(`${name} fortifies ${tName(targetSel)} with ${fortifyAmt} armies.`);
        selected = targetSel = null; endTurn();
      }, true);
    }
    add("End my turn without fortifying", endTurn);
  }
  bar.innerHTML = `<div class="prompt">${prompt}</div><div class="action-btns">${btns.join("")}</div>`;
  bar.querySelectorAll("button[data-act]").forEach(b => b.addEventListener("click", () => actions[b.dataset.act]?.()));
}
function deploy(n) {
  n = Math.min(n, state.deployLeft);
  state.armies[selected] += n; state.deployLeft -= n; state.lastPlaced = { id: selected, player: state.turn, delta: n }; beep(500);
  if (state.deployLeft === 0) { state.phase = "attack"; selected = targetSel = null; log(`${cur().name} finishes deploying and may attack.`); }
  render();
}
function renderCards() {
  const bar = $("cards-bar");
  if (!state || state.phase !== "trade") { bar.innerHTML = ""; return; }
  const icons = { infantry: "♟ Infantry", cavalry: "♞ Cavalry", artillery: "♜ Artillery", wild: "★ Wild" };
  bar.innerHTML = cur().cards.map((c, i) =>
    `<button class="card ${cardSel.has(i) ? "sel" : ""}" data-i="${i}">${icons[c.symbol]}${c.territory !== null ? " · " + tName(c.territory) : ""}</button>`).join("")
    || `<span style="color:var(--muted)">${cur().name} holds no cards.</span>`;
  bar.querySelectorAll(".card").forEach(el => el.addEventListener("click", () => {
    const i = +el.dataset.i;
    cardSel.has(i) ? cardSel.delete(i) : cardSel.size < 3 && cardSel.add(i);
    render();
  }));
}
function render() {
  if (!state) return;
  const banner = $("turn-banner");
  const phaseText = { claim: "Claim territories", setup: "Place starting armies", trade: "Trade cards", deploy: `Deploy ${state.deployLeft} armies`, attack: "Attack", fortify: "Fortify", over: "Game over" }[state.phase];
  banner.style.background = state.winner !== null ? state.players[state.winner].color : cur().color;
  banner.innerHTML = state.winner !== null ? `🏆 ${state.players[state.winner].name} wins Worldfall!`
    : `${cur().name}'s turn<small>${phaseText} · ${territoriesOf(state, state.turn)} territories${state.winMode === "target" ? ` · target ${state.target}` : ""} · pass the phone to ${cur().name}</small>`;
  $("players-bar").innerHTML = state.players.map((pl, i) =>
    `<span class="player-chip ${i === state.turn && state.winner === null ? "active" : ""} ${territoriesOf(state, i) === 0 ? "dead" : ""}" style="background:${pl.color}">${pl.name} · ${territoriesOf(state, i)} terr · ${pl.cards.length} cards</span>`).join("");
  const hint = $("rotate-hint");
  if (hint) hint.hidden = !(state.mapId === "world" && !localStorage.getItem("worldfall-rotate-dismissed"));
  renderMap(); renderActions(); renderCards(); renderMapStatus();
  $("log").innerHTML = state.log.map(l => `<div>${l}</div>`).join("");
  if (state.winner === null) save();
}


// Territories a tap can meaningfully act on right now (forgiving taps).
function actionableIds() {
  if (!state || state.winner !== null || pendingMove) return [];
  const p = state.turn, ts = map().territories;
  if (state.phase === "claim") return ts.filter(t => state.owners[t.id] === -1).map(t => t.id);
  if (state.phase === "setup" || state.phase === "deploy") return ts.filter(t => state.owners[t.id] === p).map(t => t.id);
  if (state.phase === "attack") return ts.filter(t =>
    (state.owners[t.id] === p && state.armies[t.id] > 1) ||
    (selected !== null && state.owners[t.id] !== p && ts[selected].adjacent.includes(t.id))).map(t => t.id);
  if (state.phase === "fortify") return ts.filter(t => state.owners[t.id] === p).map(t => t.id);
  return [];
}
// Exact polygon hit wins; otherwise nearest actionable territory within
// ~48 screen px, so small European territories are tappable at full map.
function resolveTap(e, hitId) {
  const ids = actionableIds();
  if (hitId !== null && ids.includes(hitId)) return hitId;
  if (!ids.length) return hitId;
  const f = mapFrac(e), pt = viewPoint(view, f.fx, f.fy);
  const maxDist = 48 * view.w / f.rectW;
  const near = nearestWithin(pt, ids.map(id => ({ id, x: map().territories[id].cx, y: map().territories[id].cy })), maxDist);
  return near ? near.id : hitId;
}
// Ease to frame a selected territory + neighbors, only from far out so
// manual pinch framing is never fought.
let viewAnim = null;
function autoZoomTo(id) {
  if (view.w <= 560) return;
  const t = map().territories[id];
  const pts = [t, ...t.adjacent.map(n => map().territories[n])].map(u => ({ x: u.cx, y: u.cy }));
  animateView(focusView(pts));
}
function animateView(to) {
  if (viewAnim) cancelAnimationFrame(viewAnim);
  const from = { ...view }, t0 = performance.now(), dur = 380;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    view = clampView({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e });
    applyView();
    viewAnim = k < 1 ? requestAnimationFrame(step) : null;
    if (!viewAnim) renderMap();
  };
  viewAnim = requestAnimationFrame(step);
}

// ---------- map gestures: pinch / drag-pan / double-tap / wheel ----------
// Tap fires onTerritory only if the pointer barely moved; a second tap
// within 280ms cancels the pending tap and zooms instead.
function applyView() { $("map").setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.w * 0.6}`); }
const pointers = new Map();
let gesture = null, pendingTap = null, lastTap = null, inertia = null, wheelTimer = null;
const TAP_SLOP = 9; // px
function mapFrac(e) {
  const r = $("map").getBoundingClientRect();
  return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height, rectW: r.width };
}
function stopInertia() { if (inertia) cancelAnimationFrame(inertia); inertia = null; }
function startInertia(vx, vy) {
  stopInertia();
  let last = performance.now();
  const step = now => {
    const dt = Math.min(50, now - last); last = now;
    view = panBy(view, vx * dt, vy * dt, $("map").clientWidth);
    applyView();
    const decay = Math.pow(0.94, dt / 16.7);
    vx *= decay; vy *= decay;
    inertia = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : null;
    if (!inertia) renderMap(); // rescale labels/badges at rest
  };
  inertia = requestAnimationFrame(step);
}
$("zoom-in").addEventListener("click", () => { stopInertia(); view = zoomBy(view, 0.5, 0.5, 0.66); renderMap(); });
$("zoom-out").addEventListener("click", () => { stopInertia(); view = zoomBy(view, 0.5, 0.5, 1.5); renderMap(); });
$("zoom-reset").addEventListener("click", () => { stopInertia(); view = { ...HOME_VIEW }; renderMap(); });
const mapEl = $("map");
mapEl.addEventListener("pointerdown", e => {
  stopInertia(); if (viewAnim) { cancelAnimationFrame(viewAnim); viewAnim = null; }
  mapEl.setPointerCapture?.(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    const poly = e.target.closest?.("polygon");
    gesture = { kind: "maybe-tap", startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY,
      lastT: performance.now(), vx: 0, vy: 0, territory: poly ? +poly.dataset.id : null };
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const mid = { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 };
    gesture = { kind: "pinch", startView: { ...view },
      startDist: Math.hypot(a.x - b.x, a.y - b.y), startMid: mapFrac(mid) };
    if (pendingTap) { clearTimeout(pendingTap.timer); pendingTap = null; }
  }
});
mapEl.addEventListener("pointermove", e => {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.kind === "pinch" && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const mid = { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 };
    view = pinchView(gesture.startView, gesture.startDist, gesture.startMid,
      Math.hypot(a.x - b.x, a.y - b.y), mapFrac(mid));
    applyView();
    return;
  }
  if (gesture.kind === "maybe-tap" || gesture.kind === "pan") {
    if (Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) > TAP_SLOP) gesture.kind = "pan";
    if (gesture.kind === "pan") {
      const now = performance.now(), dt = Math.max(1, now - gesture.lastT);
      gesture.vx = 0.7 * gesture.vx + 0.3 * ((e.clientX - gesture.lastX) / dt);
      gesture.vy = 0.7 * gesture.vy + 0.3 * ((e.clientY - gesture.lastY) / dt);
      view = panBy(view, e.clientX - gesture.lastX, e.clientY - gesture.lastY, mapEl.clientWidth);
      applyView();
    }
    gesture.lastX = e.clientX; gesture.lastY = e.clientY; gesture.lastT = performance.now();
  }
});
function endPointer(e) {
  const wasPinch = gesture?.kind === "pinch";
  pointers.delete(e.pointerId);
  if (pointers.size > 0) { if (wasPinch) gesture = { kind: "dead" }; return; }
  const g = gesture; gesture = null;
  if (!g || g.kind === "dead") { if (wasPinch) renderMap(); return; }
  if (g.kind === "pinch") { renderMap(); return; }
  if (g.kind === "pan") {
    if (Math.hypot(g.vx, g.vy) > 0.25 && view.w < 1000) startInertia(g.vx, g.vy);
    else renderMap();
    return;
  }
  // Tap: check for double-tap before firing the territory action.
  const now = performance.now();
  if (lastTap && now - lastTap.t < 280 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
    if (pendingTap) { clearTimeout(pendingTap.timer); pendingTap = null; }
    lastTap = null;
    const f = mapFrac(e), target = doubleTapWidth(view.w);
    view = target >= 1000 ? { ...HOME_VIEW } : zoomBy(view, f.fx, f.fy, target / view.w);
    renderMap();
    return;
  }
  lastTap = { t: now, x: e.clientX, y: e.clientY };
  const id = resolveTap(e, g.territory);
  if (id !== null) {
    pendingTap = { timer: setTimeout(() => { pendingTap = null; lastTap = null; onTerritory(id); }, 280) };
  }
}
mapEl.addEventListener("pointerup", endPointer);
mapEl.addEventListener("pointercancel", e => { pointers.delete(e.pointerId); if (!pointers.size) gesture = null; });
mapEl.addEventListener("wheel", e => {
  e.preventDefault(); stopInertia();
  const f = mapFrac(e);
  view = zoomBy(view, f.fx, f.fy, Math.exp(e.deltaY * 0.0016));
  applyView();
  clearTimeout(wheelTimer); wheelTimer = setTimeout(renderMap, 140);
}, { passive: false });

$("rotate-dismiss")?.addEventListener("click", () => {
  localStorage.setItem("worldfall-rotate-dismissed", "1"); $("rotate-hint").hidden = true;
});

// header
$("rules-btn").addEventListener("click", () => $("rules-dialog").showModal());
$("stats-btn").addEventListener("click", () => {
  const s = stats();
  $("stats-body").innerHTML = `<p>Games finished: ${s.games}</p>` +
    (Object.entries(s.wins).map(([n, w]) => `<p>${n}: ${w} win${w === 1 ? "" : "s"}</p>`).join("") || "<p>No wins yet.</p>");
  $("stats-dialog").showModal();
});
document.querySelectorAll(".close-dialog").forEach(b => b.addEventListener("click", () => b.closest("dialog").close()));
$("theme-btn").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next; localStorage.setItem("worldfall-theme", next);
});
if (localStorage.getItem("worldfall-theme")) document.documentElement.dataset.theme = localStorage.getItem("worldfall-theme");
$("sound-btn").addEventListener("click", () => {
  soundOn = !soundOn; localStorage.setItem("worldfall-sound", soundOn ? "on" : "off");
  $("sound-btn").textContent = soundOn ? "♪" : "∅"; if (soundOn) beep(660);
});
$("sound-btn").textContent = soundOn ? "♪" : "∅";
