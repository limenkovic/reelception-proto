'use strict';

// Tuning screen. The left side edits a parameter set ({ paytable, mechanics }); Apply sends
// it to the server, which simulates the base game and the free spins separately and
// returns the stats shown on the right. Sets can be saved, loaded, and pushed live.

const COUNTS = [3, 4, 5];
const $ = (id) => document.getElementById(id);

const state = {
  symbols: {}, // symbol -> display name
  applied: null, // the parameter set the stats on screen belong to
  inputs: {}, // symbol -> { count -> input }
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

// The parameter set as it stands in the form, or null if a field is not a whole number.
function readParams() {
  const paytable = {};
  for (const [symbol, row] of Object.entries(state.inputs)) {
    paytable[symbol] = {};
    for (const count of COUNTS) {
      const value = Number(row[count].value);
      if (row[count].value.trim() === '' || !Number.isInteger(value) || value < 0) return null;
      paytable[symbol][count] = value;
    }
  }
  const mechanics = {};
  for (const field of mechanicsFields()) {
    let value;
    if (field.type === 'checkbox') value = field.checked;
    else if (field.type === 'number') {
      value = Number(field.value);
      if (field.value.trim() === '' || !Number.isInteger(value) || value < 1) return null;
    } else value = field.value;
    setPath(mechanics, field.dataset.key, value);
  }
  return { paytable, mechanics };
}

// The mechanics controls: each names the choice it edits in data-key ("spins.base.3").
const mechanicsFields = () => [...document.querySelectorAll('#tab-mechanics [data-key]')];
const getPath = (object, key) => key.split('.').reduce((o, part) => (o == null ? o : o[part]), object);
function setPath(object, key, value) {
  const parts = key.split('.');
  let at = object;
  for (const part of parts.slice(0, -1)) at = at[part] = at[part] || {};
  at[parts[parts.length - 1]] = value;
}
const fieldValue = (field) => (field.type === 'checkbox' ? field.checked : field.type === 'number' ? Number(field.value) : field.value);

// Marks the fields that differ from what the stats were run with.
function markChanges() {
  let changed = false;
  for (const [symbol, row] of Object.entries(state.inputs)) {
    for (const count of COUNTS) {
      const differs = !state.applied || Number(row[count].value) !== state.applied.paytable[symbol][count];
      row[count].classList.toggle('changed', differs);
      changed = changed || differs;
    }
  }
  for (const field of mechanicsFields()) {
    const differs = !state.applied || fieldValue(field) !== getPath(state.applied.mechanics, field.dataset.key);
    if (field.type === 'checkbox') field.parentElement.classList.toggle('changed-box', differs);
    else field.classList.toggle('changed', differs);
    changed = changed || differs;
  }
  document.querySelector('.stats').classList.toggle('stale', Boolean(state.applied) && changed);
}

function showParams(params) {
  for (const field of mechanicsFields()) {
    const value = getPath(params.mechanics, field.dataset.key);
    if (field.type === 'checkbox') field.checked = Boolean(value);
    else field.value = value;
  }
  for (const [symbol, row] of Object.entries(state.inputs)) {
    for (const count of COUNTS) row[count].value = params.paytable[symbol][count];
  }
  markChanges();
}

function buildPaytable() {
  $('paytable').replaceChildren(...Object.entries(state.symbols).map(([symbol, name]) => {
    const tr = document.createElement('tr');
    const label = document.createElement('td');
    label.textContent = name;
    tr.append(label);
    state.inputs[symbol] = {};
    for (const count of COUNTS) {
      const td = document.createElement('td');
      td.className = 'num';
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = '1';
      input.required = true;
      input.addEventListener('input', markChanges);
      state.inputs[symbol][count] = input;
      td.append(input);
      tr.append(td);
    }
    return tr;
  }));
}

function showSaved(names, selected) {
  $('saved').replaceChildren(...names.map((name) => new Option(name, name)));
  if (selected) $('saved').value = selected;
  $('load').disabled = names.length === 0;
}

const pct = (x) => `${(100 * x).toFixed(2)}%`;

function showStats(stats) {
  $('rtp-total').textContent = pct(stats.rtp.total);
  $('rtp-base').textContent = pct(stats.rtp.base);
  $('rtp-fs').textContent = pct(stats.rtp.freeSpins);
  $('fs-every').textContent = stats.freeSpinsEvery ? `${stats.freeSpinsEvery.toFixed(1)} spins` : 'never';
  $('hit').textContent = pct(stats.baseHitRate);
  $('sample').textContent = `Simulated on ${stats.sample.baseSpins.toLocaleString('en')} base game spins and ${stats.sample.features.toLocaleString('en')} free spins features, in ${stats.seconds.toFixed(1)} s. Free spins RTP is the average feature (${stats.averageFeature.toFixed(1)} x bet) times how often one starts.`;
}

async function apply() {
  const params = readParams();
  if (!params) return setStatus('Every payout must be a whole number, 0 or more, and every number of spins 1 or more.', true);
  $('apply').disabled = true;
  document.querySelector('.stats').classList.add('running');
  setStatus('Simulating…');
  try {
    showStats(await api('/api/tune/simulate', params));
    state.applied = params;
    markChanges();
    setStatus('');
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    $('apply').disabled = false;
    document.querySelector('.stats').classList.remove('running');
  }
  return undefined;
}

async function init() {
  const data = await api('/api/tune/state');
  state.symbols = data.symbols;
  buildPaytable();
  showParams(data.live);
  showSaved(data.saved);

  for (const field of mechanicsFields()) field.addEventListener(field.type === 'number' ? 'input' : 'change', markChanges);
  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => {
      for (const other of document.querySelectorAll('.tab')) other.classList.toggle('current', other === tab);
      for (const body of document.querySelectorAll('.tab-body')) body.hidden = body.id !== `tab-${tab.dataset.tab}`;
    });
  }
  $('apply').addEventListener('click', apply);

  $('revert').addEventListener('click', async () => {
    try { showParams((await api('/api/tune/state')).live); setStatus('Showing the live values.'); } catch (err) { setStatus(err.message, true); }
  });

  $('push').addEventListener('click', async () => {
    const params = readParams();
    if (!params) return setStatus('Every payout must be a whole number, 0 or more, and every number of spins 1 or more.', true);
    if (!window.confirm('Make the game use this paytable and these free spins mechanics for every round from now on?')) return undefined;
    try { await api('/api/tune/push', params); setStatus('Pushed: the game now runs on these values.'); } catch (err) { setStatus(err.message, true); }
    return undefined;
  });

  $('save').addEventListener('click', async () => {
    const params = readParams();
    const name = $('save-name').value.trim();
    if (!params) return setStatus('Every payout must be a whole number, 0 or more, and every number of spins 1 or more.', true);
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
