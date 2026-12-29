'use strict';

// Admin page: players with their figures, balance top-up and the math version in use.
// Prototype only: there is no login. The list refreshes by itself.

const REFRESH_MS = 2000;
const ACTIVE_MS = 60000; // a player seen within this time counts as active

const el = {
  status: document.getElementById('status'),
  versions: document.getElementById('versions'),
  count: document.getElementById('count'),
  totals: document.getElementById('totals'),
  rows: document.getElementById('rows'),
  empty: document.getElementById('empty'),
};

const amounts = new Map(); // player id -> what is typed in its top-up box

const money = (cents) => (cents / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (x) => (x === null ? '-' : `${(x * 100).toFixed(1)}%`);

function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 5) return 'now';
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} h ago`;
}

async function call(path, body) {
  const res = await fetch(path, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : undefined);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function cell(className, text) {
  const td = document.createElement('td');
  if (className) td.className = className;
  td.textContent = text;
  return td;
}

function renderVersions(math) {
  el.versions.replaceChildren(...math.versions.map((v) => {
    const label = document.createElement('label');
    label.className = `version${v.id === math.current ? ' current' : ''}`;
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'math';
    radio.checked = v.id === math.current;
    radio.addEventListener('change', () => act(() => call('/api/admin/math', { id: v.id })));
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = `${v.name} (${v.id})`;
    const desc = document.createElement('span');
    desc.className = 'desc';
    desc.textContent = v.description;
    label.append(radio, name, desc);
    if (v.id === math.current) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = 'In use';
      label.append(tag);
    }
    return label;
  }));
}

function renderPlayers(state) {
  const players = [...state.sessions].sort((a, b) => b.lastSeen - a.lastSeen);
  const active = players.filter((p) => state.now - p.lastSeen < ACTIVE_MS).length;
  el.count.textContent = `${active} active of ${players.length}`;
  el.empty.hidden = players.length > 0;

  const sum = (key) => players.reduce((total, p) => total + p[key], 0);
  const bet = sum('bet');
  const totals = [
    ['Rounds', sum('rounds').toLocaleString('en')],
    ['Free spins won', sum('freeSpinsWon').toLocaleString('en')],
    ['Bought', sum('bought').toLocaleString('en')],
    ['Bet', money(bet)],
    ['Won', money(sum('won'))],
    ['RTP', pct(bet ? sum('won') / bet : null)],
  ];
  el.totals.replaceChildren(...totals.map(([name, value]) => {
    const span = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = value;
    span.append(`${name} `, b);
    return span;
  }));

  // Keep the box being typed in: rows are rebuilt only when it is not focused.
  const typing = document.activeElement && document.activeElement.closest('.topup');
  if (typing) return;

  el.rows.replaceChildren(...players.map((p) => {
    const tr = document.createElement('tr');
    if (state.now - p.lastSeen >= ACTIVE_MS) tr.className = 'idle';

    const player = cell('player', p.player);
    const small = document.createElement('small');
    small.textContent = p.id;
    player.append(small);

    const rtp = cell(`num rtp${p.rtp === null ? '' : p.rtp > 1 ? ' high' : ' low'}`, pct(p.rtp));

    const top = document.createElement('td');
    const form = document.createElement('form');
    form.className = 'topup';
    const input = document.createElement('input');
    input.type = 'number';
    input.step = '0.01';
    input.placeholder = '100.00';
    input.value = amounts.get(p.id) || '';
    input.setAttribute('aria-label', `Amount to add to ${p.player}`);
    input.addEventListener('input', () => amounts.set(p.id, input.value));
    const button = document.createElement('button');
    button.textContent = 'Add';
    form.append(input, button);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = Math.round(Number(input.value || input.placeholder) * 100);
      amounts.delete(p.id);
      input.blur();
      act(() => call('/api/admin/topup', { sessionId: p.id, amount }));
    });
    top.append(form);

    tr.append(
      player,
      cell(`state${p.level ? ' feature' : ''}`, p.level ? `Free spins, level ${p.level}` : 'Base game'),
      cell('num', money(p.balance)),
      cell('num', p.rounds.toLocaleString('en')),
      cell('num', p.freeSpinsWon.toLocaleString('en')),
      cell('num', p.bought.toLocaleString('en')),
      cell('num', money(p.bet)),
      cell('num', money(p.won)),
      rtp,
      cell('', p.mathVersion),
      cell('', ago(state.now - p.lastSeen)),
      top,
    );
    return tr;
  }));
}

function render(state) {
  renderVersions(state.math);
  renderPlayers(state);
  el.status.className = 'status';
  el.status.textContent = `Updated ${new Date().toLocaleTimeString()}`;
}

function fail(err) {
  el.status.className = 'status error';
  el.status.textContent = err.message === 'Failed to fetch' ? 'Server not reachable' : err.message;
}

// Runs an admin action and shows the state it returns.
function act(run) {
  return run().then(render, fail);
}

const refresh = () => act(() => call('/api/admin/state'));
refresh();
setInterval(refresh, REFRESH_MS);
