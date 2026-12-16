// Arithmetic problem generation. Every answer is a non-negative integer.

const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const TIERS = {
  1: { name: 'Tier 1', blurb: 'Single-digit + and −', windowBeats: 4, restBeats: 1 },
  2: { name: 'Tier 2', blurb: 'Two-digit + and −, times tables', windowBeats: 8, restBeats: 1 },
  3: { name: 'Tier 3', blurb: 'Mixed and two-step', windowBeats: 8, restBeats: 0 },
};

function tier1() {
  if (Math.random() < 0.5) {
    const a = ri(0, 9), b = ri(0, Math.min(9, 10 - a));
    return { text: `${a} + ${b}`, answer: a + b, near: [1, 2] };
  }
  const a = ri(1, 10), b = ri(0, Math.min(9, a));
  return { text: `${a} − ${b}`, answer: a - b, near: [1, 2] };
}

function tier2() {
  const r = Math.random();
  if (r < 0.35) {
    const a = ri(11, 89), b = ri(4, 99 - a);
    return { text: `${a} + ${b}`, answer: a + b, near: [1, 2, 10] };
  }
  if (r < 0.7) {
    const a = ri(21, 99), b = ri(4, a - 3);
    return { text: `${a} − ${b}`, answer: a - b, near: [1, 2, 10] };
  }
  const a = ri(2, 9), b = ri(2, 12);
  const [x, y] = Math.random() < 0.5 ? [a, b] : [b, a];
  return { text: `${x} × ${y}`, answer: a * b, near: [a, b, 1, 10] };
}

function tier3() {
  const kind = pick(['mulsub', 'muladd', 'summul', 'div', 'divadd', 'addsub', 'big']);
  switch (kind) {
    case 'mulsub': {
      const a = ri(3, 9), b = ri(3, 9), c = ri(2, Math.min(19, a * b));
      return { text: `(${a} × ${b}) − ${c}`, answer: a * b - c, near: [1, 2, 10, a] };
    }
    case 'muladd': {
      const a = ri(3, 9), b = ri(3, 12), c = ri(3, 29);
      return { text: `(${a} × ${b}) + ${c}`, answer: a * b + c, near: [1, 2, 10, a] };
    }
    case 'summul': {
      const a = ri(2, 9), b = ri(2, 9), c = ri(3, 9);
      return { text: `(${a} + ${b}) × ${c}`, answer: (a + b) * c, near: [c, 1, 10] };
    }
    case 'div': {
      const b = ri(3, 12), q = ri(3, 12);
      return { text: `${b * q} ÷ ${b}`, answer: q, near: [1, 2] };
    }
    case 'divadd': {
      const b = ri(3, 9), q = ri(3, 12), c = ri(5, 40);
      return { text: `(${b * q} ÷ ${b}) + ${c}`, answer: q + c, near: [1, 2, 10] };
    }
    case 'addsub': {
      const a = ri(20, 80), b = ri(11, 60), c = ri(5, Math.min(49, a + b));
      return { text: `${a} + ${b} − ${c}`, answer: a + b - c, near: [1, 2, 10] };
    }
    default: {
      const a = ri(12, 19), b = ri(3, 9);
      return { text: `${a} × ${b}`, answer: a * b, near: [b, 10, a] };
    }
  }
}

// ------------------------------------------------------------------ base 4
// Same shape as the decimal tiers, but every number is written in base 4
// (digits 0-3) so it can be answered with two fingers.
const q = (n) => n.toString(4);
export const TIER_BLURBS_BASE4 = {
  1: 'Base 4: single-digit + and −',
  2: 'Base 4: two-digit + and −, times 2 and 3',
  3: 'Base 4: mixed and two-step',
};

function b4tier1() {
  if (Math.random() < 0.5) {
    const a = ri(0, 3), b = ri(0, 3);
    return { text: `${q(a)} + ${q(b)}`, answer: a + b, near: [1, 2] };
  }
  const a = ri(1, 6), b = ri(0, Math.min(3, a));
  return { text: `${q(a)} − ${q(b)}`, answer: a - b, near: [1, 2] };
}

function b4tier2() {
  const r = Math.random();
  if (r < 0.4) {
    const a = ri(4, 15), b = ri(1, 15);
    return { text: `${q(a)} + ${q(b)}`, answer: a + b, near: [1, 2, 4] };
  }
  if (r < 0.75) {
    const a = ri(5, 31), b = ri(1, Math.min(15, a - 1));
    return { text: `${q(a)} − ${q(b)}`, answer: a - b, near: [1, 2, 4] };
  }
  const a = ri(2, 3), b = ri(2, 7);
  const [x, y] = Math.random() < 0.5 ? [a, b] : [b, a];
  return { text: `${q(x)} × ${q(y)}`, answer: a * b, near: [a, 1, 4] };
}

function b4tier3() {
  switch (pick(['mulsub', 'summul', 'addsub', 'big'])) {
    case 'mulsub': {
      const a = ri(2, 3), b = ri(2, 7), c = ri(1, Math.min(7, a * b));
      return { text: `(${q(a)} × ${q(b)}) − ${q(c)}`, answer: a * b - c, near: [1, 2, 4, a] };
    }
    case 'summul': {
      const a = ri(1, 3), b = ri(1, 3), c = ri(2, 3);
      return { text: `(${q(a)} + ${q(b)}) × ${q(c)}`, answer: (a + b) * c, near: [c, 1, 4] };
    }
    case 'addsub': {
      const a = ri(4, 31), b = ri(4, 31), c = ri(1, Math.min(15, a + b));
      return { text: `${q(a)} + ${q(b)} − ${q(c)}`, answer: a + b - c, near: [1, 2, 4] };
    }
    default: {
      const a = ri(2, 3), b = ri(4, 15);
      return { text: `${q(b)} × ${q(a)}`, answer: a * b, near: [a, 4, 1] };
    }
  }
}

const GEN = { 1: tier1, 2: tier2, 3: tier3 };
const GEN4 = { 1: b4tier1, 2: b4tier2, 3: b4tier3 };
let lastText = '';

// `answer` is always a plain number; `label` is how it is written in `base`.
export function nextProblem(tier, base = 10) {
  let p;
  do { p = (base === 4 ? GEN4 : GEN)[tier](); } while (p.text === lastText);
  lastText = p.text;
  p.base = base;
  p.label = p.answer.toString(base);
  p.digits = p.label.length;
  return p;
}

// Plausible wrong answers for strike mode: off-by-small, off-by-ten, one
// factor too many. Returns `count` options, shuffled, containing the answer.
export function answerOptions(p, count = 4) {
  const set = new Set([p.answer]);
  const max = p.answer <= 10 && p.near.length === 2 ? 10 : Infinity;
  let guard = 0;
  while (set.size < count && guard++ < 200) {
    const d = pick(p.near) * (Math.random() < 0.5 ? -1 : 1);
    let v = p.answer + d;
    if (guard > 60) v = p.answer + ri(-9, 9);
    if (v >= 0 && v <= max) set.add(v);
  }
  for (let v = 0; set.size < count; v++) set.add(v);
  const arr = [...set];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
