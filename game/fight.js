// The fight: two flocks in, a full account of what happened out.
// Follows "A fight" and "What a fight hands back" in RULES.md.
// No luck, no page code, no files. The inputs are never changed.

const MAX_TICKS = 600;
const ROWS = ['front', 'back'];

// Left side first, then front before back, then the lowest spot.
function compare(a, b) {
  if (a.side !== b.side) return a.side === 'left' ? -1 : 1;
  if (a.row !== b.row) return ROWS.indexOf(a.row) - ROWS.indexOf(b.row);
  return a.spot - b.spot;
}

function makeSide(side, flock, byId) {
  const perches = new Set();
  const placed = flock.map((p) => {
    const file = byId.get(p.bird);
    if (!file) throw new Error(`No bird file for "${p.bird}"`);
    if (!ROWS.includes(p.row) || ![0, 1, 2].includes(p.spot)) {
      throw new Error(`Bad perch for "${p.bird}": ${p.row} ${p.spot}`);
    }
    const id = `${side}-${p.row}-${p.spot}`;
    if (perches.has(id)) throw new Error(`Two birds on ${id}`);
    perches.add(id);
    return { id, side, row: p.row, spot: p.spot, file };
  });

  // Flock bonus: 3 or more from the same flock get 20% more health.
  const counts = new Map();
  for (const b of placed) counts.set(b.file.flock, (counts.get(b.file.flock) || 0) + 1);

  return placed.map((b) => {
    const full = counts.get(b.file.flock) >= 3 ? Math.round((b.file.health * 6) / 5) : b.file.health;
    const skill = b.file.skill || null;
    return {
      ...b,
      full,
      health: full,
      dodges: skill && skill.type === 'dodge' ? skill.hits : 0,
    };
  });
}

function pickTarget(attacker, enemies) {
  const want = attacker.file.reach === 'far' ? 'back' : 'front';
  const other = want === 'front' ? 'back' : 'front';
  let row = enemies.filter((e) => e.row === want);
  if (row.length === 0) row = enemies.filter((e) => e.row === other);
  let best = null;
  for (const e of row) {
    const d = Math.abs(e.spot - attacker.spot);
    const bd = best && Math.abs(best.spot - attacker.spot);
    if (!best || d < bd || (d === bd && e.spot < best.spot)) best = e;
  }
  return best;
}

function damageOf(attacker, target, startHealth) {
  let damage = attacker.file.damage;
  const a = attacker.file.skill;
  // temper: strictly under half of full health, at the start of the tick.
  if (a && a.type === 'temper' && startHealth.get(attacker) * 2 < attacker.full) damage += a.adds;
  const t = target.file.skill;
  if (t && t.type === 'guard') damage = Math.max(1, damage - t.blocks);
  return damage;
}

function sumHealth(birds) {
  return birds.reduce((n, b) => n + Math.max(0, b.health), 0);
}

export function fight(left, right, birds) {
  const byId = new Map(birds.map((b) => [b.id, b]));
  const all = [...makeSide('left', left, byId), ...makeSide('right', right, byId)].sort(compare);

  const start = all.map((b) => ({ id: b.id, bird: b.file.id, health: b.full }));
  const events = [];
  const living = (side) => all.filter((b) => b.side === side && b.health > 0);

  const ended = () => {
    const l = living('left').length;
    const r = living('right').length;
    if (l === 0 && r === 0) return 'draw';
    if (l === 0) return 'right';
    if (r === 0) return 'left';
    return null;
  };

  let winner = ended();
  if (winner) return { start, events, winner, ticks: 0 };

  for (let tick = 1; tick <= MAX_TICKS; tick++) {
    const alive = all.filter((b) => b.health > 0);
    const startHealth = new Map(alive.map((b) => [b, b.health]));

    // 1. Aim.
    const attacks = [];
    for (const a of alive) {
      if (tick % a.file.every !== 0) continue;
      const enemies = alive.filter((e) => e.side !== a.side);
      const target = pickTarget(a, enemies);
      if (target) attacks.push({ a, target });
    }

    // 2. Hit. All at once: aiming used health from the start of the tick.
    const landed = new Set();
    for (const { a, target } of attacks) {
      if (target.dodges > 0) {
        target.dodges -= 1;
        events.push({ tick, type: 'dodge', from: a.id, to: target.id });
        continue;
      }
      const damage = damageOf(a, target, startHealth);
      target.health -= damage;
      landed.add(a);
      events.push({ tick, type: 'hit', from: a.id, to: target.id, damage });
    }

    // 3. Out.
    for (const b of alive) {
      if (b.health <= 0) events.push({ tick, type: 'out', bird: b.id });
    }

    // 4. Heal.
    for (const b of alive) {
      if (b.health <= 0 || !landed.has(b)) continue;
      const s = b.file.skill;
      if (!s || s.type !== 'steal') continue;
      const amount = Math.min(s.heals, b.full - b.health);
      if (amount <= 0) continue;
      b.health += amount;
      events.push({ tick, type: 'heal', bird: b.id, amount });
    }

    winner = ended();
    if (winner) return { start, events, winner, ticks: tick };
  }

  // After 600 ticks: the larger share of starting health left wins.
  // Compare leftLeft/leftStart with rightLeft/rightStart without dividing.
  const share = (side) => [sumHealth(living(side)), all.filter((b) => b.side === side).reduce((n, b) => n + b.full, 0)];
  const [ln, ld] = share('left');
  const [rn, rd] = share('right');
  const diff = ln * rd - rn * ld;
  winner = diff > 0 ? 'left' : diff < 0 ? 'right' : 'draw';
  return { start, events, winner, ticks: MAX_TICKS };
}
