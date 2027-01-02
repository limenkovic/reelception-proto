'use strict';

// Tuning screen. The left side edits a parameter set ({ paytable, spins, baseReels });
// Apply sends it to the server, which simulates the base game and the free spins
// separately and returns the stats shown on the right. Sets can be saved, loaded, and
// pushed live.

const COUNTS = [3, 4, 5];
const $ = (id) => document.getElementById(id);
const BAD_INPUT = 'Payouts and symbol counts must be whole numbers, 0 or more; spins 1 or more; weights 0 or more. A reel needs at least 12 symbols besides scatters, and three for every scatter.';

const state = {
  symbols: {}, // paying symbol -> display name
  reelSymbols: {}, // symbol that can sit on a base reel -> display name
  applied: null, // the parameter set the stats on screen belong to
  stats: null, // the stats on screen
  view: 'hit', // which matrix the right side shows: hit | rtp
  scale: 'log', // y axis of the chart: log | linear
  chunk: 200, // scatter chart: base spins per chunk
  machine: null, // { cores, defaultCores, sizes, defaultSize } of the server
  sim: { cores: 1, baseSpins: 1e6 }, // how the simulation runs, see the settings dialog
  fsView: 'levels', // free spins tab: levels | rtp | wins | mult | wild
  multLevel: 'all', // multiplier sub-tab: all | 1 | 2 | 3
  multGroup: 'win', // multiplier sub-tab: buckets by spin win or by multiplier applied (win | mult)
  winsView: 'size', // cumulative tab: winning spins by win size or by winning lines (size | lines)
  inputs: {}, // symbol -> { count -> input }
  // Base reel sets as edited: [{ id, name, weight, seed, counts: [{ symbol: n } per reel] }].
  // seed null = the strips the game has now.
  reels: [],
  reel: 0, // index of the reel set whose counts are shown
  fsReels: [], // free spins reel sets: [{ id, name, weights: { 1, 2, 3 }, seed, counts }]
  fsReel: 0, // the one whose counts are on screen
  fsSymbols: {},
};

async function api(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function setStatus(text, isError = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', isError);
}

const copy = (value) => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const whole = (value, least = 0) => Number.isInteger(value) && value >= least;

// The parameter set as it stands in the form, or null if a field is not valid.
function readParams() {
  const paytable = {};
  for (const [symbol, row] of Object.entries(state.inputs)) {
    paytable[symbol] = {};
    for (const count of COUNTS) {
      const value = Number(row[count].value);
      if (row[count].value.trim() === '' || !whole(value)) return null;
      paytable[symbol][count] = value;
    }
  }
  const spins = {};
  for (const field of mechanicsFields()) {
    const value = Number(field.value);
    if (field.value.trim() === '' || !whole(value, 1)) return null;
    setPath(spins, field.dataset.key, value);
  }
  for (const set of state.reels) {
    if (!(set.weight >= 0)) return null;
    for (const reel of set.counts) {
      if (!Object.values(reel).every((n) => whole(n))) return null;
    }
  }
  if (!state.reels.some((set) => set.weight > 0)) return null;
  const multipliers = {};
  for (const input of multInputs()) {
    const weight = Number(input.value);
    if (input.value.trim() === '' || !whole(weight)) return null;
    (multipliers[input.dataset.level] = multipliers[input.dataset.level] || {})[input.dataset.value] = weight;
  }
  if (Object.values(multipliers).some((row) => !Object.values(row).some((w) => w > 0))) return null;
  for (const set of state.fsReels) {
    if (!Object.values(set.weights).every((w) => w >= 0)) return null;
    for (const reel of set.counts) {
      if (!Object.values(reel).every((n) => whole(n))) return null;
    }
  }
  if (LEVELS.some((level) => !state.fsReels.some((set) => set.weights[level] > 0))) return null;
  if (state.fsReels.some((set) => !Object.values(set.opens).every((n) => whole(n) && n <= 10000))) return null;
  return { paytable, spins, baseReels: copy(state.reels), multipliers, fsReels: copy(state.fsReels) };
}

// Multiplier weights: one row per value, one input per level.
const LEVELS = [1, 2, 3];
const openInputs = () => [...document.querySelectorAll('#open-rows input')];
// The R weights: one row per free spins reel set, one input per level.
function renderOpens() {
  $('open-rows').replaceChildren(...state.fsReels.map((set, i) => {
    const tr = document.createElement('tr');
    tr.append(cell(set.name));
    for (const level of LEVELS) {
      const input = numberInput(set.opens[level], (field) => { set.opens[level] = field.value.trim() === '' ? NaN : Number(field.value); });
      input.max = 10000;
      input.dataset.set = i;
      input.dataset.level = level;
      tr.append(cell(input, 'num'));
    }
    return tr;
  }));
}
const multInputs = () => [...document.querySelectorAll('#mult-rows input')];
function buildMultipliers(values) {
  $('mult-rows').replaceChildren(...values.map((value) => {
    const tr = document.createElement('tr');
    tr.append(cell(`x${value}`));
    for (const level of LEVELS) {
      const td = document.createElement('td');
      td.className = 'num';
      const input = document.createElement('input');
      Object.assign(input, { type: 'number', min: 0, step: 1 });
      input.dataset.level = level;
      input.dataset.value = value;
      input.addEventListener('input', () => { multShares(); markChanges(); });
      const share = document.createElement('span');
      share.className = 'share';
      td.append(input, share);
      tr.append(td);
    }
    return tr;
  }));
}
// The share of each value in its level's draws, and the average value per level.
function multShares() {
  const averages = [];
  for (const level of LEVELS) {
    const inputs = multInputs().filter((input) => Number(input.dataset.level) === level);
    const total = inputs.reduce((sum, input) => sum + (Number(input.value) || 0), 0);
    let mean = 0;
    for (const input of inputs) {
      const weight = Number(input.value) || 0;
      input.nextSibling.textContent = total && weight ? `${(100 * weight / total).toFixed(1)}%` : '–';
      if (total) mean += (Number(input.dataset.value) * weight) / total;
    }
    averages.push(total ? `x${mean.toFixed(2)}` : '–');
  }
  $('mult-average').replaceChildren(cell('Average'), ...averages.map((text) => cell(text, 'num')));
}

// The spins inputs: each names the value it edits in data-key ("base.3").
const mechanicsFields = () => [...document.querySelectorAll('#tab-mechanics [data-key]')];
const getPath = (object, key) => key.split('.').reduce((o, part) => (o == null ? o : o[part]), object);
function setPath(object, key, value) {
  const parts = key.split('.');
  let at = object;
  for (const part of parts.slice(0, -1)) at = at[part] = at[part] || {};
  at[parts[parts.length - 1]] = value;
}

// Marks the fields that differ from what the stats were run with.
function markChanges() {
  let changed = false;
  const mark = (input, differs) => {
    input.classList.toggle('changed', differs);
    changed = changed || differs;
  };
  for (const [symbol, row] of Object.entries(state.inputs)) {
    for (const count of COUNTS) mark(row[count], !state.applied || Number(row[count].value) !== state.applied.paytable[symbol][count]);
  }
  for (const field of mechanicsFields()) mark(field, !state.applied || Number(field.value) !== getPath(state.applied.spins, field.dataset.key));
  for (const input of openInputs()) mark(input, !state.applied || state.fsReels[input.dataset.set].opens[input.dataset.level] !== state.applied.fsReels[input.dataset.set].opens[input.dataset.level]);
  for (const input of multInputs()) mark(input, !state.applied || Number(input.value) !== state.applied.multipliers[input.dataset.level][input.dataset.value]);
  const was = state.applied && state.applied.baseReels;
  for (const input of document.querySelectorAll('#reelsets input')) {
    const i = Number(input.dataset.set);
    mark(input, !was || state.reels[i].weight !== was[i].weight);
  }
  for (const input of document.querySelectorAll('#reel-counts input')) {
    const { reel, symbol } = input.dataset;
    mark(input, !was || state.reels[state.reel].counts[reel][symbol] !== was[state.reel].counts[reel][symbol]);
  }
  const fsWas = state.applied && state.applied.fsReels;
  for (const input of document.querySelectorAll('#fs-reelsets input')) {
    const { set, level } = input.dataset;
    mark(input, !fsWas || state.fsReels[set].weights[level] !== fsWas[set].weights[level]);
  }
  for (const input of document.querySelectorAll('#fs-reel-counts input')) {
    const { reel, symbol } = input.dataset;
    mark(input, !fsWas || state.fsReels[state.fsReel].counts[reel][symbol] !== fsWas[state.fsReel].counts[reel][symbol]);
  }
  if (fsWas && !same(state.fsReels.map((s) => s.counts), fsWas.map((s) => s.counts))) changed = true;
  // A set edited while another is on screen still counts.
  if (was && !same(state.reels.map((s) => s.counts), was.map((s) => s.counts))) changed = true;
  document.querySelector('.stats').classList.toggle('stale', Boolean(state.applied) && changed);
}

function showParams(params) {
  for (const field of mechanicsFields()) field.value = getPath(params.spins, field.dataset.key);
  for (const input of multInputs()) input.value = params.multipliers[input.dataset.level][input.dataset.value];
  multShares();
  for (const [symbol, row] of Object.entries(state.inputs)) {
    for (const count of COUNTS) row[count].value = params.paytable[symbol][count];
  }
  state.reels = copy(params.baseReels);
  state.reel = Math.min(state.reel, state.reels.length - 1);
  state.fsReels = copy(params.fsReels);
  renderOpens();
  renderFsSets();
  renderFsCounts();
  renderReelSets();
  renderReelCounts();
  markChanges();
}

function numberInput(value, onInput) {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = '1';
  input.required = true;
  if (value !== undefined) input.value = value;
  input.addEventListener('input', () => { if (onInput) onInput(input); markChanges(); });
  return input;
}

function cell(text, className = '') {
  const td = document.createElement('td');
  if (className) td.className = className;
  if (text instanceof Node) td.append(text); else td.textContent = text;
  return td;
}

function buildPaytable() {
  $('paytable').replaceChildren(...Object.entries(state.symbols).map(([symbol, name]) => {
    const tr = document.createElement('tr');
    tr.append(cell(name));
    state.inputs[symbol] = {};
    for (const count of COUNTS) {
      const input = numberInput();
      state.inputs[symbol][count] = input;
      tr.append(cell(input, 'num'));
    }
    return tr;
  }));
}

// The list of base reel sets: name (click to edit its counts), weight, share of spins.
function renderReelSets() {
  $('reelsets').replaceChildren(...state.reels.map((set, i) => {
    const tr = document.createElement('tr');
    tr.className = i === state.reel ? 'current' : '';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'set-name';
    name.textContent = set.name;
    name.addEventListener('click', () => { state.reel = i; renderReelSets(); renderReelCounts(); markChanges(); });
    const weight = numberInput(set.weight, (input) => { set.weight = input.value.trim() === '' ? NaN : Number(input.value); renderShares(); });
    weight.step = 'any';
    weight.dataset.set = i;
    const share = cell('', 'num share');
    tr.append(cell(name), cell(weight, 'num'), share);
    return tr;
  }));
  renderShares();
}

function renderShares() {
  const total = state.reels.reduce((sum, set) => sum + (set.weight > 0 ? set.weight : 0), 0);
  document.querySelectorAll('#reelsets .share').forEach((td, i) => {
    const weight = state.reels[i].weight;
    td.textContent = total > 0 && weight >= 0 ? `${((100 * weight) / total).toFixed(2)}%` : '–';
  });
}

// The symbol counts of the selected reel set: one row per symbol, one column per reel.
function renderReelCounts() {
  const set = state.reels[state.reel];
  $('reel-title').textContent = `${set.name}: symbols per reel`;
  $('reel-counts').replaceChildren(...Object.entries(state.reelSymbols).map(([symbol, name]) => {
    const tr = document.createElement('tr');
    tr.append(cell(name));
    set.counts.forEach((reel, index) => {
      const input = numberInput(reel[symbol], (field) => {
        reel[symbol] = field.value.trim() === '' ? NaN : Number(field.value);
        renderReelLengths();
      });
      input.dataset.reel = index;
      input.dataset.symbol = symbol;
      tr.append(cell(input, 'num'));
    });
    return tr;
  }));
  renderReelLengths();
}

function renderReelLengths() {
  const set = state.reels[state.reel];
  $('reel-lengths').replaceChildren(cell('Strip length'), ...set.counts.map((reel) => {
    const total = Object.values(reel).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
    return cell(String(total), 'num');
  }));
}

// Free spins reel sets: name (click to edit its counts) and a weight per level.
function renderFsSets() {
  $('fs-reelsets').replaceChildren(...state.fsReels.map((set, i) => {
    const tr = document.createElement('tr');
    tr.className = i === state.fsReel ? 'current' : '';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'set-name';
    name.textContent = set.name;
    name.addEventListener('click', () => { state.fsReel = i; renderFsSets(); renderFsCounts(); markChanges(); });
    tr.append(cell(name));
    for (const level of LEVELS) {
      const weight = numberInput(set.weights[level], (input) => { set.weights[level] = input.value.trim() === '' ? NaN : Number(input.value); renderFsShares(); });
      weight.step = 'any';
      weight.dataset.set = i;
      weight.dataset.level = level;
      const share = document.createElement('span');
      share.className = 'share';
      const td = cell(weight, 'num');
      td.append(share);
      tr.append(td);
    }
    return tr;
  }));
  renderFsShares();
}

function renderFsShares() {
  for (const level of LEVELS) {
    const total = state.fsReels.reduce((sum, set) => sum + (set.weights[level] > 0 ? set.weights[level] : 0), 0);
    document.querySelectorAll(`#fs-reelsets input[data-level="${level}"]`).forEach((input, i) => {
      const weight = state.fsReels[i].weights[level];
      input.nextSibling.textContent = total > 0 && weight >= 0 ? `${((100 * weight) / total).toFixed(1)}%` : '–';
    });
  }
}

// The symbol counts of the selected free spins set.
function renderFsCounts() {
  const set = state.fsReels[state.fsReel];
  $('fs-reel-title').textContent = `${set.name}: symbols per reel`;
  $('fs-reel-counts').replaceChildren(...Object.entries(state.fsSymbols).map(([symbol, name]) => {
    const tr = document.createElement('tr');
    tr.append(cell(name));
    set.counts.forEach((reel, index) => {
      const input = numberInput(reel[symbol], (field) => {
        reel[symbol] = field.value.trim() === '' ? NaN : Number(field.value);
        renderFsLengths();
      });
      input.dataset.reel = index;
      input.dataset.symbol = symbol;
      tr.append(cell(input, 'num'));
    });
    return tr;
  }));
  renderFsLengths();
}

// Strip lengths, and how many multiplier symbols a spin shows on average.
function renderFsLengths() {
  const set = state.fsReels[state.fsReel];
  const lengths = set.counts.map((reel) => Object.values(reel).reduce((sum, n) => sum + (n > 0 ? n : 0), 0));
  $('fs-reel-lengths').replaceChildren(cell('Strip length'), ...lengths.map((n) => cell(String(n), 'num')));
  const shown = set.counts.map((reel, i) => (lengths[i] ? (3 * (reel.CASH > 0 ? reel.CASH : 0)) / lengths[i] : 0));
  const td = cell(`Multiplier symbols per spin: ${shown.reduce((a, b) => a + b, 0).toFixed(2)}`);
  td.colSpan = 6;
  $('fs-reel-cash').replaceChildren(td);
}

function showSaved(names, selected) {
  $('saved').replaceChildren(...names.map((name) => new Option(name, name)));
  if (selected) $('saved').value = selected;
  $('load').disabled = names.length === 0;
}

const pct = (x, digits = 2) => `${(100 * x).toFixed(digits)}%`;
const oneIn = (rate) => (rate > 0 ? `1:${(1 / rate).toLocaleString('en', { maximumFractionDigits: 1 / rate < 100 ? 1 : 0 })}` : '–');

function showStats(stats) {
  state.stats = stats;
  $('rtp-total').textContent = pct(stats.rtp.total);
  $('rtp-base').textContent = pct(stats.rtp.base);
  $('rtp-fs').textContent = pct(stats.rtp.freeSpins);
  $('fs-every').textContent = stats.freeSpinsEvery ? `${stats.freeSpinsEvery.toFixed(1)} spins` : 'never';
  $('hit').textContent = pct(stats.baseHitRate);
  $('volatility').textContent = stats.volatility;
  $('sd').textContent = `${stats.sd.toFixed(1)} x bet`;
  // Hovering a headline figure shows its 95% confidence interval.
  const tip = (id, text) => { $(id).closest('.stat').title = text; };
  const range = (pair, show) => (pair ? `95% confidence interval: ${show(pair[0])} to ${show(pair[1])}` : '');
  tip('rtp-total', range(stats.ci.total, pct));
  tip('rtp-base', range(stats.ci.base, pct));
  tip('rtp-fs', range(stats.ci.freeSpins, pct));
  tip('fs-every', range(stats.ci.freeSpinsEvery, (x) => `${x.toFixed(1)} spins`));
  tip('hit', range(stats.ci.baseHitRate, pct));
  const sdRange = range(stats.ci.sd, (x) => `${x.toFixed(1)} x bet`);
  tip('sd', `${sdRange} (approximate). Standard deviation of one paid round (the spin plus any free spins it starts), in bets.`);
  tip('volatility', `SD, ${sdRange}. Bands by the standard deviation per spin: low under 5, medium 5 to 10, high 10 to 15, very high above 15. Rough bands in common use; there is no official scale.`);
  $('sample').textContent = `Simulated on ${stats.sample.baseSpins.toLocaleString('en')} base game spins and ${stats.sample.features.toLocaleString('en')} free spins features, on ${stats.sample.cores} ${stats.sample.cores === 1 ? 'core' : 'cores'} in ${stats.seconds.toFixed(1)} s.`;
  $('sample').title = `Free spins RTP is the average feature (${stats.averageFeature.toFixed(1)} x bet) times how often one starts.`;
  showMatrix();
}

// The table of the active view and its chart underneath.
function showMatrix() {
  for (const tab of document.querySelectorAll('.stat-tab')) tab.classList.toggle('current', tab.dataset.view === state.view);
  for (const button of document.querySelectorAll('[data-scale]')) button.classList.toggle('current', button.dataset.scale === state.scale);
  for (const button of document.querySelectorAll('.wins-btn')) button.classList.toggle('current', button.dataset.wins === state.winsView);
  $('wins-pick').hidden = state.view !== 'wins';
  for (const tab of document.querySelectorAll('.fs-tab')) tab.classList.toggle('current', tab.dataset.fs === state.fsView);
  $('fs-tabs').hidden = state.view !== 'fs';
  const head = (...titles) => $('matrix-head').replaceChildren(...titles.map((title, i) => {
    const th = document.createElement('th');
    if (i) th.className = 'num';
    th.textContent = title;
    return th;
  }));
  const row = (...cells) => {
    const tr = document.createElement('tr');
    tr.append(cell(cells[0]), ...cells.slice(1).map((text) => cell(text, 'num')));
    return tr;
  };
  const stats = state.stats;
  $('legend').hidden = state.view === 'wins' || state.view === 'scatter' || state.view === 'fs';
  $('legend-scatter').hidden = state.view !== 'scatter';
  $('chunk-pick').hidden = state.view !== 'scatter';
  const wildView = state.view === 'fs' && state.fsView === 'wild';
  const multView = (state.view === 'fs' && state.fsView === 'mult') || wildView;
  $('level-pick').hidden = !multView;
  $('group-pick').hidden = !multView;
  $('legend-mult').hidden = !multView;

  if (state.view === 'fs' && state.fsView === 'levels') {
    // How many features open the upper levels.
    $('matrix-hint').textContent = 'Free spins: how many features open level 2 and level 3, once or more than once. A level is opened again when play has dropped back and the R lands again.';
    $('chart-axis').textContent = stats ? `Features, by their path through the levels (${stats.freeSpins.paths.different.toLocaleString('en')} different paths; hover a path to see it)` : '';
    head('Features that', 'Features', 'Share of features', '1 in x features', '1 in x base spins');
    if (!stats) return;
    const fs = stats.freeSpins;
    const perSpin = stats.sample.baseSpins / stats.baseScatter.features; // base spins per feature
    const line = (label, n) => row(label, n.toLocaleString('en'), pct(n / fs.features), oneIn(n / fs.features), oneIn(n / fs.features / perSpin));
    $('matrix').replaceChildren(
      line('reach level 2 at least once', fs.visits[2].any),
      line('reach level 2 more than once', fs.visits[2].many),
      line('reach level 3 at least once', fs.visits[3].any),
      line('reach level 3 more than once', fs.visits[3].many),
      row('Level 2 openings per feature', (fs.visits[2].opened / fs.features).toFixed(2), '', '', ''),
      row('Level 3 openings per feature', (fs.visits[3].opened / fs.features).toFixed(2), '', '', ''),
    );
    // One bar per path through the levels, most common first: "1232" is level 1, up
    // to level 2, up to level 3 and back to level 2, where the feature ended.
    const groups = fs.paths.top.map((p) => ({
      label: p.path,
      path: p.path,
      tip: `${p.features.toLocaleString('en')} features, ${pct(p.features / fs.features)} (${oneIn(p.features / fs.features)})`,
      bars: [{ className: 's3', value: p.features, title: '' }],
    }));
    if (fs.paths.other) groups.push({ label: 'Other', bars: [{ className: 's5', value: fs.paths.other, title: `All other paths: ${fs.paths.other.toLocaleString('en')} features, ${pct(fs.paths.other / fs.features)}` }] });
    drawChart(groups);
    return;
  }

  if (multView) {
    // Where the free spins RTP comes from, by the origin of the multiplier: each
    // winning spin's win is split between the parts of its multiplier in proportion.
    const byWin = state.multGroup === 'win';
    // The same view serves the multiplier and the wilds.
    const what = wildView
      ? { none: 'No wilds', fresh: 'Landed on the spin', other: 'number of wilds', unit: '', noun: 'wilds', average: 'Average wilds' }
      : { none: 'No multiplier', fresh: 'From the symbols of the spin', other: 'multiplier applied', unit: 'x', noun: 'multiplier', average: 'Average multiplier' };
    $('group-other').textContent = what.other;
    $('legend-none').textContent = what.none;
    $('legend-fresh').textContent = what.fresh;
    $('matrix-hint').textContent = wildView
      ? `Free spins, winning spins only, grouped by ${byWin ? 'the win of the spin (in bets)' : 'the number of wilds on the board'}. The wilds on the board are of three kinds: those that landed on the spin, those frozen in the level 2 lock and those locked on level 3. The RTP of each spin is split between the kinds by their numbers; a win on a board without wilds counts as "no wilds". A bar is the RTP of the bucket, striped by origin.`
      : `Free spins, winning spins only, grouped by ${byWin ? 'the win of the spin (in bets)' : 'the multiplier applied to the win'}. The multiplier of a spin is the sum of three parts: the multiplier symbols that landed on it, what the level 2 lock held and what the level 3 lock held. The RTP of each spin is split between those parts in proportion; a win without a multiplier counts as "no multiplier". A bar is the RTP of the bucket, striped by origin.`;
    $('chart-axis').textContent = `RTP of the bucket, % of the bet, by origin of the ${what.noun}`;
    head(byWin ? 'Spin win, x bet' : wildView ? 'Wilds on the board' : 'Multiplier applied', 'Winning spins', 'RTP', what.none, wildView ? 'Landed' : 'From symbols', 'Level 2 lock', 'Level 3 lock', what.average);
    if (!stats) return;
    const fsStats = stats.freeSpins;
    const per = wildView ? (byWin ? fsStats.wildWins : fsStats.wilds) : (byWin ? fsStats.spinWins : fsStats.multipliers);
    const levels = state.multLevel === 'all' ? [1, 2, 3] : [Number(state.multLevel)];
    const keys = ['spins', 'rtp', 'fresh', 'silver', 'gold', 'rtpFresh', 'rtpSilver', 'rtpGold'];
    const buckets = per[1].map((b, i) => {
      const out = { from: b.from, to: b.to, ...Object.fromEntries(keys.map((key) => [key, 0])) };
      for (const l of levels) for (const key of keys) out[key] += per[l][i][key];
      out.rtpNone = Math.max(0, out.rtp - out.rtpFresh - out.rtpSilver - out.rtpGold);
      return out;
    });
    const all = { name: 'All winning spins', ...Object.fromEntries([...keys, 'rtpNone'].map((key) => [key, buckets.reduce((sum, b) => sum + b[key], 0)])) };
    const name = (b) => b.name || (byWin
      ? (b.to === null ? `over ${b.from.toLocaleString('en')}` : `${b.from} – ${b.to.toLocaleString('en')}`)
      : wildView
        ? (b.to === 0 ? 'none' : b.to === null ? `${b.from} and more` : b.from === b.to ? String(b.from) : `${b.from} – ${b.to}`)
        : (b.to === 1 ? 'x1 (none)' : b.to === null ? `over x${b.from - 1}` : `x${b.from} – x${b.to}`));
    // A part: its RTP and its share of the bucket.
    const part = (b, key) => (b[key] > 0 ? `${pct(b[key])} (${b.rtp ? (100 * b[key] / b.rtp).toFixed(0) : 0}%)` : '–');
    const mean = (b) => (b.spins && b.fresh + b.silver + b.gold > 0 ? `${what.unit}${((b.fresh + b.silver + b.gold) / b.spins).toFixed(wildView ? 2 : 1)}` : '–');
    $('matrix').replaceChildren(...[...buckets, all].map((b) => row(name(b), b.spins.toLocaleString('en'), pct(b.rtp), part(b, 'rtpNone'), part(b, 'rtpFresh'), part(b, 'rtpSilver'), part(b, 'rtpGold'), mean(b))));
    const stripes = [['s0', 'rtpNone', what.none.toLowerCase()], ['s3', 'rtpFresh', what.fresh.toLowerCase()], ['s4', 'rtpSilver', 'level 2 lock'], ['s5', 'rtpGold', 'level 3 lock']];
    drawChart(buckets.map((b) => ({
      label: byWin ? (b.to === null ? `>${b.from.toLocaleString('en')}` : `≤${b.to.toLocaleString('en')}`) : wildView ? (b.to === 0 ? '0' : b.to === null ? `${b.from}+` : b.from === b.to ? String(b.from) : `${b.from}–${b.to}`) : (b.to === 1 ? 'x1' : b.to === null ? `>x${b.from - 1}` : `x${b.from}–${b.to}`),
      bars: [{
        value: 100 * b.rtp,
        title: `${name(b)}: RTP ${pct(b.rtp)}`,
        stripes: stripes.map(([className, key, text]) => ({ className, value: b[key], title: `${name(b)}: ${part(b, key)} ${text}` })),
      }],
    })));
    return;
  }

  if (state.view === 'fs' && state.fsView === 'wins') {
    // Features by the size of the whole feature win.
    $('matrix-hint').textContent = 'Free spins: how many features paid a total win of this size, in bets. The RTP column is what the features of that size return. The 70th percentile is the win that 70% of features stay under; the row below it is what the other 30% pay.';
    $('chart-axis').textContent = 'Features, by total win';
    head('Feature win, x bet', 'Features', 'Share of features', '1 in x features', 'RTP');
    if (!stats) return;
    const range = (b) => (b.to === null ? `${b.from.toLocaleString('en')} and over` : b.from === 0 ? `under ${b.to}` : `${b.from.toLocaleString('en')} – ${b.to.toLocaleString('en')}`);
    const total = stats.freeSpins.features;
    $('matrix').replaceChildren(
      ...stats.featureWins.map((b) => row(range(b), b.features.toLocaleString('en'), pct(b.features / total), oneIn(b.features / total), pct(b.rtp))),
      row('Average feature', `${stats.averageFeature.toFixed(1)} x bet`, '', '', pct(stats.rtp.freeSpins)),
      row(`${Math.round(100 * stats.featureTop.percentile)}th percentile`, `${stats.featureTop.value.toFixed(1)} x bet`, '', '', ''),
      row(`Top ${Math.round(100 * (1 - stats.featureTop.percentile))}% of features pay`, `${stats.featureTop.topAverage.toFixed(1)} x bet on average`, `${pct(stats.featureTop.topShare, 1)} of the RTP`, '', pct(stats.featureTop.topRtp)),
    );
    drawChart(stats.featureWins.map((b) => ({
      label: b.to === null ? `≥${b.from.toLocaleString('en')}` : `<${b.to.toLocaleString('en')}`,
      bars: [{ className: 's3', value: b.features, title: `${range(b)} x bet: ${b.features.toLocaleString('en')} features, ${pct(b.features / total)}` }],
    })));
    return;
  }

  if (state.view === 'fs') {
    // Where the free spins RTP comes from.
    $('matrix-hint').textContent = 'Free spins RTP, split two ways: by the level the spins were played on, and by the highest level the feature reached (the whole feature win). Each split adds up to the free spins RTP.';
    $('chart-axis').textContent = 'RTP, % of the bet';
    head('', 'Per feature', 'Average win', 'RTP', 'Share of free spins RTP');
    if (!stats) return;
    const fs = stats.freeSpins;
    const total = stats.rtp.freeSpins;
    const share = (x) => (total ? pct(x / total, 1) : '–');
    const win = (x) => `${x.toFixed(1)} x bet`;
    const title = (text) => { const tr = row(text, '', '', '', ''); tr.className = 'section'; return tr; };
    const levels = [1, 2, 3];
    $('matrix').replaceChildren(
      title('Spins played on'),
      ...levels.map((l) => row(`Level ${l}`, `${fs.levels[l].spins.toFixed(2)} spins`, win(fs.levels[l].win), pct(fs.levels[l].rtp), share(fs.levels[l].rtp))),
      title('Features whose highest level was'),
      ...levels.map((l) => row(`Level ${l}`, `${pct(fs.byTop[l].features / fs.features, 1)} of features`, win(fs.byTop[l].averageWin), pct(fs.byTop[l].rtp), share(fs.byTop[l].rtp))),
      row('Free spins in all', '', win(stats.averageFeature), pct(total), ''),
    );
    drawChart([
      ...levels.map((l) => ({ label: `On level ${l}`, bars: [{ className: 's3', value: 100 * fs.levels[l].rtp, title: `Spins on level ${l}: ${pct(fs.levels[l].rtp)}` }] })),
      ...levels.map((l) => ({ label: `Top level ${l}`, bars: [{ className: 's5', value: 100 * fs.byTop[l].rtp, title: `Features that reached level ${l} at most: ${pct(fs.byTop[l].rtp)}` }] })),
    ]);
    return;
  }

  if (state.view === 'scatter') {
    $('matrix-hint').textContent = 'Base game scatters. An anticipation is a spin where two scatters have landed before the last reel, so the remaining reels are held back. The chart splits the base game into chunks of spins and counts the free spins wins in each.';
    $('chart-axis').textContent = stats ? `${Math.floor(stats.sample.baseSpins / state.chunk).toLocaleString('en')} chunks of ${state.chunk.toLocaleString('en')} base game spins in a row, by the number of free spins wins in the chunk` : '';
    head('Measure', 'Value');
    if (!stats) return;
    const sc = stats.baseScatter;
    const per = (n) => (sc.features ? (n / sc.features).toFixed(2) : '–');
    const spins = (n) => (n === null ? '–' : `${n.toLocaleString('en', { maximumFractionDigits: 1 })} spins`);
    $('matrix').replaceChildren(
      row('Anticipations between two free spins', per(sc.anticipations)),
      row('… of which without a trigger', per(sc.anticipations - sc.anticipationHits)),
      row('Anticipation', oneIn(sc.anticipations / stats.sample.baseSpins)),
      row('Anticipations that trigger', sc.anticipations ? pct(sc.anticipationHits / sc.anticipations) : '–'),
      row('Spins between features, average', `${spins(sc.meanGap)} (ideal ${sc.idealGap.toFixed(1)})`),
      row('Spins between features, median', spins(sc.medianGap)),
      row('9 in 10 features come within', spins(sc.gap90)),
      row('Longest wait', spins(sc.longestGap)),
    );
    // One bar per number of features in a chunk of base spins.
    const chunks = chunkCounts(sc.triggerAt, stats.sample.baseSpins, state.chunk, sc.chance);
    drawChart(chunks.bars.map(({ n, count, ideal }) => ({
      label: chunks.bars.length <= 40 || n % chunks.step === 0 ? String(n) : '',
      ref: ideal,
      bars: [{ className: 's3', value: count, title: `${n} free spins ${n === 1 ? 'win' : 'wins'}: ${count.toLocaleString('en')} chunks, ${pct(count / chunks.total)} (ideal ${ideal.toFixed(0)})` }],
    })), chunks.bars.length > 40);
    return;
  }

  if (state.view === 'wins' && state.winsView === 'lines') {
    // Winning spins by the number of lines that paid.
    $('matrix-hint').textContent = 'Base game, winning spins only: how many lines paid on the spin.';
    $('chart-axis').textContent = 'Winning spins, by the number of winning lines';
    head('Winning lines', 'Spins', 'Share of winning spins', '1 in x spins');
    if (!stats) return;
    const total = stats.baseLines.reduce((sum, b) => sum + b.spins, 0);
    const average = total ? stats.baseLines.reduce((sum, b) => sum + b.lines * b.spins, 0) / total : 0;
    $('matrix').replaceChildren(
      ...stats.baseLines.map((b) => row(String(b.lines), b.spins.toLocaleString('en'), total ? pct(b.spins / total) : '–', oneIn(b.spins / stats.sample.baseSpins))),
      row('Average', average.toFixed(2), '', ''),
    );
    drawChart(stats.baseLines.map((b) => ({
      label: String(b.lines),
      bars: [{ className: 's3', value: b.spins, title: `${b.lines} ${b.lines === 1 ? 'line' : 'lines'}: ${b.spins.toLocaleString('en')} spins` }],
    })));
    return;
  }

  if (state.view === 'wins') {
    // Winning spins by the size of the whole win.
    $('matrix-hint').textContent = 'Base game, winning spins only: how many spins paid a win of this size, all lines of the spin together, in bets.';
    $('chart-axis').textContent = 'Winning spins';
    head('Win, x bet', 'Spins', 'Share of winning spins', '1 in x spins');
    if (!stats) return;
    const total = stats.baseWins.reduce((sum, b) => sum + b.spins, 0);
    const range = (b) => (b.to === null ? `over ${b.from}` : `${b.from} – ${b.to}`);
    $('matrix').replaceChildren(...stats.baseWins.map((b) => row(range(b), b.spins.toLocaleString('en'), total ? pct(b.spins / total) : '–', oneIn(b.spins / stats.sample.baseSpins))));
    drawChart(stats.baseWins.map((b) => ({
      label: b.to === null ? `>${b.from}` : `≤${b.to}`,
      bars: [{ className: 's3', value: b.spins, title: `${range(b)} x bet: ${b.spins.toLocaleString('en')} spins` }],
    })));
    return;
  }

  const hit = state.view === 'hit';
  $('matrix-hint').textContent = hit
    ? 'Base game, line wins: one in how many spins pays a line of this symbol and length. A line that mixes wilds with a symbol counts for that symbol.'
    : 'Base game: share of the bet returned by line wins of this symbol and length. The cells add up to the base game RTP.';
  $('chart-axis').textContent = hit ? 'Line wins per 100 spins' : 'RTP, % of bet';
  head('Symbol', 'x3', 'x4', 'x5');
  if (!stats) return;
  const value = (symbol, count) => stats.baseSymbols[symbol][count][hit ? 'hitRate' : 'rtp'];
  $('matrix').replaceChildren(...Object.entries(state.symbols).map(([symbol, name]) =>
    row(name, ...COUNTS.map((count) => (hit ? oneIn(value(symbol, count)) : pct(value(symbol, count)))))));
  // Chart: the same values in percent (line wins per 100 spins, or RTP in % of the bet).
  drawChart(Object.entries(state.symbols).map(([symbol, name]) => ({
    label: name,
    bars: COUNTS.map((count) => {
      const x = value(symbol, count);
      return { className: `s${count}`, value: 100 * x, title: `${name} x${count}: ${hit ? `${(100 * x).toFixed(3)} per 100 spins (${oneIn(x)})` : pct(x, 3)}` };
    }),
  })));
}

// Splits `spins` base spins into chunks of `size` in a row and counts the chunks by how
// many features they hold (triggerAt lists the spins that started one). `ideal` is what
// a fixed `chance` per spin gives for the same number of chunks: a binomial
// distribution. Returns the bars from the fewest to the most features worth showing.
function chunkCounts(triggerAt, spins, size, chance) {
  const total = Math.floor(spins / size);
  const perChunk = new Array(total).fill(0);
  for (const spin of triggerAt) if (spin < total * size) perChunk[Math.floor(spin / size)]++;
  const counts = [];
  for (const n of perChunk) counts[n] = (counts[n] || 0) + 1;
  // Binomial in logs, so that large chunks do not underflow.
  const logIdeal = (n) => {
    let log = n * Math.log(chance) + (size - n) * Math.log(1 - chance);
    for (let i = 0; i < n; i++) log += Math.log((size - i) / (i + 1));
    return log;
  };
  const bars = [];
  for (let n = 0; n <= Math.min(size, counts.length + 50); n++) {
    const ideal = total * Math.exp(logIdeal(n));
    bars.push({ n, count: counts[n] || 0, ideal });
  }
  const shown = (bar) => bar.count > 0 || bar.ideal >= 0.5;
  const from = bars.findIndex(shown);
  const to = bars.length - [...bars].reverse().findIndex(shown);
  const kept = from < 0 ? bars.slice(0, 1) : bars.slice(from, to);
  return { total, bars: kept, step: [5, 10, 20, 50, 100].find((x) => kept.length / x <= 12) || 200 };
}

// Bar chart: groups is [{ label, bars: [{ className, value, title }] }], one group per
// label on the x axis; a group may carry `ref`, a reference value, and the references
// are joined into a curve over the bars. The y axis follows state.scale. `dense` packs
// many groups side by side and shows only the labels that are not empty.
// A small drawing of a path through the levels ("12321"): one step per digit, the
// level as the height.
function pathSvg(path) {
  const ns = 'http://www.w3.org/2000/svg';
  const step = Math.max(14, Math.min(34, 220 / path.length));
  const width = step * path.length + 30;
  const y = (level) => 74 - (level - 1) * 26;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', 92);
  const add = (name, attrs, text) => {
    const node = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text) node.textContent = text;
    svg.append(node);
  };
  for (const level of [1, 2, 3]) {
    add('line', { x1: 22, x2: width, y1: y(level), y2: y(level), class: 'level-line' });
    add('text', { x: 2, y: y(level) + 4, class: 'level-name' }, `L${level}`);
  }
  // Each level is a flat step; a vertical line joins it to the next.
  const points = [];
  [...path].forEach((digit, i) => {
    points.push(`${24 + i * step},${y(Number(digit))}`, `${24 + (i + 1) * step},${y(Number(digit))}`);
  });
  add('polyline', { points: points.join(' '), class: 'level-path' });
  return svg;
}

// Shows the drawing of a path next to the element while the pointer is on it.
function hoverPath(element, group) {
  element.addEventListener('mouseenter', () => {
    const tip = $('path-tip');
    const title = document.createElement('div');
    title.className = 'path-name';
    title.textContent = [...group.path].map((l) => `Level ${l}`).join(' → ');
    const text = document.createElement('div');
    text.textContent = group.tip;
    tip.replaceChildren(pathSvg(group.path), title, text);
    tip.hidden = false;
    const at = element.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(window.innerWidth - box.width - 8, at.left + at.width / 2 - box.width / 2)) + window.scrollX}px`;
    tip.style.top = `${at.top - box.height - 8 + window.scrollY}px`;
  });
  element.addEventListener('mouseleave', () => { $('path-tip').hidden = true; });
}

function drawChart(groups, dense = false) {
  $('path-tip').hidden = true;
  $('chart').classList.toggle('dense', dense);
  $('chart-labels').classList.toggle('dense', dense);
  const axis = yAxis(groups.flatMap((group) => group.bars.map((bar) => bar.value).concat(group.ref > 0 ? [group.ref] : [])), state.scale);
  $('yaxis').replaceChildren(...axis.ticks.map((tick) => {
    const label = document.createElement('span');
    label.textContent = tickText(tick);
    label.style.bottom = `${axis.at(tick)}%`;
    return label;
  }));
  const lines = axis.ticks.map((tick) => {
    const line = document.createElement('div');
    line.className = 'gridline';
    line.style.bottom = `${axis.at(tick)}%`;
    return line;
  });
  $('chart').replaceChildren(...lines, ...groups.map((group) => {
    const bars = document.createElement('div');
    bars.className = 'bars';
    for (const item of group.bars) {
      const bar = document.createElement('i');
      bar.className = item.className || '';
      // A striped bar: its parts bottom to top, each as tall as its share.
      if (item.stripes) {
        bar.classList.add('striped');
        for (const stripe of item.stripes) {
          if (!(stripe.value > 0)) continue;
          const part = document.createElement('b');
          part.className = stripe.className;
          part.style.flexGrow = (1000 * stripe.value) / item.stripes.reduce((sum, x) => sum + (x.value > 0 ? x.value : 0), 0);
          part.title = stripe.title;
          bar.append(part);
        }
      }
      bar.style.height = `${item.value > 0 ? Math.max(axis.at(item.value), 0.8) : 0}%`;
      bar.title = item.title;
      bars.append(bar);
    }
    if (group.path) hoverPath(bars, group);
    return bars;
  }));
  $('chart-labels').replaceChildren(...groups.map((group, i) => {
    if (dense && !group.label) return null;
    const label = document.createElement('span');
    label.textContent = group.label;
    if (dense) label.style.left = `${(100 * (i + 0.5)) / groups.length}%`;
    if (group.path) hoverPath(label, group);
    return label;
  }).filter(Boolean));
  // Reference curve: a line through the reference value of each group, at its centre.
  if (groups.some((group) => group.ref !== undefined)) {
    const box = $('chart').getBoundingClientRect();
    const points = [...$('chart').querySelectorAll('.bars')].map((bars, i) => {
      const r = bars.getBoundingClientRect();
      const y = groups[i].ref > 0 || state.scale === 'linear' ? axis.at(groups[i].ref) : null;
      return y === null ? null : [r.left + r.width / 2 - box.left, box.height * (1 - Math.min(y, 100) / 100)];
    }).filter(Boolean);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'curve');
    const line = document.createElementNS(ns, 'polyline');
    line.setAttribute('points', points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
    svg.append(line);
    for (const [x, y] of dense ? [] : points) {
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      dot.setAttribute('r', '3');
      svg.append(dot);
    }
    $('chart').append(svg);
  }
}

const tickText = (tick) => (tick >= 1 ? tick.toLocaleString('en') : String(Number(tick.toPrecision(3))));

// Y axis for the chart values: round tick values and at(v), the height of v in percent
// of the plot. Linear runs from 0; logarithmic covers whole decades around the values.
function yAxis(values, scale) {
  const positive = values.filter((v) => v > 0);
  const most = positive.length ? Math.max(...positive) : 1;
  if (scale === 'log') {
    const hi = Math.ceil(Math.log10(most) - 1e-9);
    const lo = Math.min(Math.floor(Math.log10(Math.min(...positive, most)) + 1e-9), hi - 1);
    const ticks = [];
    for (let e = lo; e <= hi; e++) ticks.push(10 ** e);
    return { ticks, at: (v) => (v > 0 ? Math.max(0, (100 * (Math.log10(v) - lo)) / (hi - lo)) : 0) };
  }
  // About five steps of 1, 2 or 5 times a power of ten.
  const rough = most / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const top = Math.ceil(most / step - 1e-9) * step;
  const ticks = [];
  for (let t = 0; t <= top + step / 2; t += step) ticks.push(Number(t.toPrecision(12)));
  return { ticks, at: (v) => (100 * v) / top };
}

// Simulation settings: cores and sample size, kept in this browser.
const SIM_KEY = 'reelception.tune.sim';
function setupSettings(machine) {
  state.machine = machine;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SIM_KEY)) || {}; } catch (err) { /* defaults */ }
  const okCores = (n) => Number.isInteger(n) && n >= 1 && n <= machine.cores;
  state.sim = {
    cores: okCores(saved.cores) ? saved.cores : machine.defaultCores,
    baseSpins: machine.sizes.includes(saved.baseSpins) ? saved.baseSpins : machine.defaultSize,
  };
  $('sim-cores').max = machine.cores;
  $('sim-cores').value = state.sim.cores;
  $('sim-size').replaceChildren(...machine.sizes.map((size) => new Option(`${size / 1e6}M`, size)));
  $('sim-size').value = state.sim.baseSpins;
  const note = () => {
    $('sim-note').textContent = `This machine has ${machine.cores} cores; the default is half of them. Free spins are simulated on a tenth of the sample: ${(state.sim.baseSpins / 10).toLocaleString('en')} features. Changing the sample size runs the simulation again when you press Done; the number of cores applies from the next run.`;
  };
  const read = () => {
    const cores = Number($('sim-cores').value);
    $('sim-cores').classList.toggle('bad', !okCores(cores));
    if (okCores(cores)) state.sim.cores = cores;
    state.sim.baseSpins = Number($('sim-size').value);
    localStorage.setItem(SIM_KEY, JSON.stringify(state.sim));
    note();
  };
  $('sim-cores').addEventListener('input', read);
  $('sim-size').addEventListener('change', read);
  // A changed sample size runs the simulation again when the dialog closes (Done, or Esc).
  let sizeWhenOpened = state.sim.baseSpins;
  $('gear').addEventListener('click', () => { sizeWhenOpened = state.sim.baseSpins; $('settings').showModal(); });
  $('settings-close').addEventListener('click', () => $('settings').close());
  $('settings').addEventListener('close', () => { if (state.sim.baseSpins !== sizeWhenOpened && !$('apply').disabled) apply(); });
  note();
}

const newSeed = () => 1 + Math.floor(Math.random() * 1e9);

// Runs the simulation. A reel set whose counts changed since the last run gets a new
// shuffle; with `shuffleAll` every set does.
async function apply(shuffleAll = false) {
  const was = state.applied && state.applied.baseReels;
  state.reels.forEach((set, i) => {
    if (shuffleAll === true || (was && !same(set.counts, was[i].counts))) set.seed = newSeed();
  });
  const fsWas = state.applied && state.applied.fsReels;
  state.fsReels.forEach((set, i) => {
    if (shuffleAll === true || (fsWas && !same(set.counts, fsWas[i].counts))) set.seed = newSeed();
  });
  const params = readParams();
  if (!params) return setStatus(BAD_INPUT, true);
  $('apply').disabled = true;
  $('shuffle').disabled = true;
  document.querySelector('.stats').classList.add('running');
  setStatus('Simulating…');
  try {
    showStats(await api('/api/tune/simulate', { ...params, sim: state.sim }));
    state.applied = params;
    markChanges();
    setStatus('');
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    $('apply').disabled = false;
    $('shuffle').disabled = false;
    document.querySelector('.stats').classList.remove('running');
  }
  return undefined;
}

async function init() {
  const data = await api('/api/tune/state');
  state.symbols = data.symbols;
  state.reelSymbols = data.reelSymbols;
  state.fsSymbols = data.fsSymbols;
  setupSettings(data.machine);
  buildPaytable();
  buildMultipliers(data.multiplierValues);
  showParams(data.live);
  showSaved(data.saved);
  showMatrix();

  for (const field of mechanicsFields()) field.addEventListener('input', markChanges);
  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => {
      for (const other of document.querySelectorAll('.tab')) other.classList.toggle('current', other === tab);
      for (const body of document.querySelectorAll('.tab-body')) body.hidden = body.id !== `tab-${tab.dataset.tab}`;
    });
  }
  for (const tab of document.querySelectorAll('.mech-tab')) {
    tab.addEventListener('click', () => {
      for (const other of document.querySelectorAll('.mech-tab')) other.classList.toggle('current', other === tab);
      $('mech-awards').hidden = tab.dataset.mech !== 'awards';
      $('mech-multipliers').hidden = tab.dataset.mech !== 'multipliers';
    });
  }
  for (const tab of document.querySelectorAll('.stat-tab')) {
    tab.addEventListener('click', () => { state.view = tab.dataset.view; showMatrix(); });
  }
  for (const button of document.querySelectorAll('[data-scale]')) {
    button.addEventListener('click', () => { state.scale = button.dataset.scale; showMatrix(); });
  }
  for (const tab of document.querySelectorAll('.fs-tab')) {
    tab.addEventListener('click', () => { state.fsView = tab.dataset.fs; showMatrix(); });
  }
  for (const button of document.querySelectorAll('.wins-btn')) {
    button.addEventListener('click', () => { state.winsView = button.dataset.wins; showMatrix(); });
  }
  $('mult-level').addEventListener('change', () => { state.multLevel = $('mult-level').value; showMatrix(); });
  $('mult-group').addEventListener('change', () => { state.multGroup = $('mult-group').value; showMatrix(); });
  $('chunk').value = state.chunk;
  $('chunk').addEventListener('input', () => {
    const size = Number($('chunk').value);
    const ok = Number.isInteger(size) && size >= 10 && size <= 20000;
    $('chunk').classList.toggle('bad', !ok);
    if (ok) { state.chunk = size; showMatrix(); }
  });
  window.addEventListener('resize', showMatrix); // the reference curve is drawn in pixels
  $('apply').addEventListener('click', () => apply());
  $('shuffle').addEventListener('click', () => apply(true));

  $('revert').addEventListener('click', async () => {
    try { showParams((await api('/api/tune/state')).live); setStatus('Showing the live values.'); } catch (err) { setStatus(err.message, true); }
  });

  $('push').addEventListener('click', async () => {
    const params = readParams();
    if (!params) return setStatus(BAD_INPUT, true);
    if (!window.confirm('Make the game use this paytable, these free spins settings and these reels for every round from now on?')) return undefined;
    try { await api('/api/tune/push', params); setStatus('Pushed: the game now runs on these values.'); } catch (err) { setStatus(err.message, true); }
    return undefined;
  });

  $('save').addEventListener('click', async () => {
    const params = readParams();
    const name = $('save-name').value.trim();
    if (!params) return setStatus(BAD_INPUT, true);
    if (!name) return setStatus('Give the set a name first.', true);
    try {
      const result = await api('/api/tune/save', { name, params });
      showSaved(result.saved, result.name);
      setStatus(`Saved as "${result.name}".`);
    } catch (err) { setStatus(err.message, true); }
    return undefined;
  });

  $('load').addEventListener('click', async () => {
    const name = $('saved').value;
    if (!name) return;
    try {
      showParams(await api(`/api/tune/load?name=${encodeURIComponent(name)}`));
      $('save-name').value = name;
      setStatus(`Loaded "${name}". Press Apply to see its stats.`);
    } catch (err) { setStatus(err.message, true); }
  });

  apply();
}

init().catch((err) => setStatus(err.message, true));
