// The step-by-step course for two-finger base 4. Every step asks for one
// answer, entered as hand shapes: fist 0, index 1, thumb 2, both 3.
//
// A step is { say, show?, expect, guide?, dots? }:
//   say    the instruction
//   show   the number or sum displayed large
//   expect the answer as a string of base 4 digits
//   guide  highlight the shape to make from the start (otherwise only after two misses)
//   dots   a number, or [a, b] for a sum, drawn as dots in groups of four

const q = (n) => n.toString(4);
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// `count` items from `pool`, shuffled, never the same item twice in a row.
function draw(pool, count) {
  const out = [];
  let last = null;
  while (out.length < count) {
    const item = pool[ri(0, pool.length - 1)];
    if (pool.length > 1 && item === last) continue;
    out.push(item); last = item;
  }
  return out;
}

const sum = (a, b, extra = {}) => ({ show: `${q(a)} + ${q(b)}`, expect: q(a + b), dots: [a, b], ...extra });
const diff = (a, b, extra = {}) => ({ show: `${q(a)} − ${q(b)}`, expect: q(a - b), ...extra });
const times = (a, b, extra = {}) => ({ show: `${q(a)} × ${q(b)}`, expect: q(a * b), ...extra });

const CARRY = [[1, 3], [3, 1], [2, 2], [2, 3], [3, 2], [3, 3]];
const NO_CARRY = [[1, 1], [1, 2], [2, 1], [0, 3], [3, 0], [0, 1], [2, 0], [0, 0], [1, 0], [0, 2]];

export const LESSONS = [
  {
    title: 'Four hand shapes',
    blurb: 'Fist, index finger, thumb, both',
    steps: () => [
      { say: 'Make a fist and hold it still. A fist is 0.', show: '0', expect: '0', guide: true },
      { say: 'Point your index finger up. That is 1.', show: '1', expect: '1', guide: true },
      { say: 'Fold the index finger and stick your thumb out. That is 2.', show: '2', expect: '2', guide: true },
      { say: 'Thumb and index finger together. That is 3.', show: '3', expect: '3', guide: true },
      ...draw(['0', '1', '2', '3'], 8).map((d) => ({ say: 'Show this number.', show: d, expect: d })),
    ],
  },
  {
    title: 'Counting past 3',
    blurb: 'Groups of four: 10, 11, 12, 13, 20',
    steps: () => [
      { say: 'Count the dots. Show 1.', show: '1', expect: '1', dots: 1 },
      { say: 'One more. Show 2.', show: '2', expect: '2', dots: 2 },
      { say: 'One more. Show 3.', show: '3', expect: '3', dots: 3 },
      { say: 'One more fills a group of four. Four is written 10: one group, no loose dots. Show 1, then 0.', show: '10', expect: '10', dots: 4, guide: true },
      { say: 'One group and one loose dot is 11. Show 1, then 1. Lower your hand in between.', show: '11', expect: '11', dots: 5, guide: true },
      { say: 'One group and two loose dots.', show: '12', expect: '12', dots: 6 },
      { say: 'One group and three loose dots.', show: '13', expect: '13', dots: 7 },
      { say: 'Two full groups, no loose dots.', show: '20', expect: '20', dots: 8, guide: true },
      { say: 'Two groups and one.', show: '21', expect: '21', dots: 9 },
      { say: 'Three full groups.', show: '30', expect: '30', dots: 12 },
      ...draw([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 6).map((n) => ({ say: 'How many dots? Groups first, then loose dots.', expect: q(n), dots: n })),
    ],
  },
  {
    title: 'Adding small numbers',
    blurb: 'Sums that stay under four',
    steps: () => [
      sum(1, 1, { say: 'One and one more. Count the dots and show the answer.', guide: true }),
      sum(1, 2, { say: 'Add the two colours together.' }),
      sum(2, 1, { say: 'The order does not matter.' }),
      sum(0, 3, { say: 'Adding nothing changes nothing.' }),
      ...draw(NO_CARRY, 8).map(([a, b]) => sum(a, b, { say: 'Add them.' })),
    ],
  },
  {
    title: 'Adding past four',
    blurb: 'The six sums that fill a group',
    steps: () => [
      sum(3, 1, { say: 'Three and one fill a group of four. The answer is 10: show 1, then 0.', guide: true }),
      sum(2, 2, { say: 'Two and two also make one full group.', guide: true }),
      sum(2, 3, { say: 'One full group and one left over: 11.', guide: true }),
      sum(3, 2, { say: 'Same dots, other order.' }),
      sum(3, 3, { say: 'One full group and two left over: 12.', guide: true }),
      sum(1, 3, { say: 'And one more you already know.' }),
      ...draw(CARRY, 10).map(([a, b]) => ({ show: `${q(a)} + ${q(b)}`, expect: q(a + b), say: 'Try it without the dots.' })),
    ],
  },
  {
    title: 'Taking away',
    blurb: 'Subtracting, also out of a group',
    steps: () => [
      diff(3, 1, { say: 'Three take away one.', dots: 3, guide: true }),
      diff(3, 2, { say: 'Three take away two.', dots: 3 }),
      diff(2, 2, { say: 'Nothing left is 0: a fist.', dots: 2 }),
      diff(4, 1, { say: '10 is one group of four. Take one away and three are left.', dots: 4, guide: true }),
      diff(4, 2, { say: 'Four take away two.', dots: 4 }),
      diff(5, 2, { say: '11 is five dots. Take two away.', dots: 5 }),
      diff(6, 3, { say: '12 is six dots. Take three away.', dots: 6 }),
      ...Array.from({ length: 8 }, () => { const a = ri(1, 6), b = ri(0, Math.min(3, a)); return diff(a, b, { say: 'Take away.' }); }),
    ],
  },
  {
    title: 'Two-digit sums',
    blurb: 'Ones first, carry a group',
    steps: () => [
      { show: '11 + 11', expect: '22', say: 'Add the right-hand digits, then the left-hand digits. Nothing to carry here.', guide: true },
      { show: '12 + 11', expect: '23', say: 'Again: right digits, then left digits.' },
      { show: '13 + 1', expect: '20', say: 'Three and one fill a group, so the left digit goes up by one.', guide: true },
      { show: '12 + 12', expect: '30', say: 'Two and two is 10: write 0, carry 1.', guide: true },
      { show: '23 + 12', expect: '101', say: 'Carry twice: the answer has three digits.', guide: true },
      ...Array.from({ length: 8 }, () => {
        if (Math.random() < 0.6) { const a = ri(4, 15), b = ri(1, 15); return { show: `${q(a)} + ${q(b)}`, expect: q(a + b), say: 'Add.' }; }
        const a = ri(5, 15), b = ri(1, a - 1); return { show: `${q(a)} − ${q(b)}`, expect: q(a - b), say: 'Take away.' };
      }),
    ],
  },
  {
    title: 'Times 2 and 3',
    blurb: 'Only three facts to remember',
    steps: () => [
      times(2, 2, { say: 'Two twos fill one group of four: 10.', dots: [2, 2], guide: true }),
      times(2, 3, { say: 'Two threes are six: one group and two, 12.', dots: [3, 3], guide: true }),
      times(3, 3, { say: 'Three threes are nine: two groups and one, 21.', dots: 9, guide: true }),
      times(3, 2, { say: 'The order does not matter.' }),
      ...draw([[2, 2], [2, 3], [3, 2], [3, 3], [1, 3], [2, 1], [3, 1]], 9).map(([a, b]) => times(a, b, { say: 'Multiply.' })),
    ],
  },
  {
    title: 'Everything together',
    blurb: 'A mixed review',
    steps: () => Array.from({ length: 14 }, () => {
      const r = Math.random();
      if (r < 0.35) { const [a, b] = CARRY[ri(0, 5)]; return { show: `${q(a)} + ${q(b)}`, expect: q(a + b), say: 'Add.' }; }
      if (r < 0.6) { const a = ri(1, 6), b = ri(0, Math.min(3, a)); return diff(a, b, { say: 'Take away.' }); }
      if (r < 0.8) { const a = ri(2, 3), b = ri(2, 3); return times(a, b, { say: 'Multiply.' }); }
      const a = ri(4, 15), b = ri(1, 15); return { show: `${q(a)} + ${q(b)}`, expect: q(a + b), say: 'Add.' };
    }),
  },
];
