// The step-by-step course for two-finger base 4. Every step asks for one
// answer, entered as hand shapes: fist 0, index 1, thumb 2, both 3.
//
// An explaining page is { tell: true, head, text, show?, dots?, hands?, rows? }:
//   head   the heading
//   text   one paragraph, or a list of paragraphs
//   hands  a string of digits drawn as hand shapes
//   rows   [left, right] pairs drawn as a small table
// It asks for nothing; the learner reads it and taps Next.
//
// A practice step is { say, show?, expect, guide?, dots? }:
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

const tell = (head, text, extra = {}) => ({ tell: true, head, text: [].concat(text), ...extra });
const sum = (a, b, extra = {}) => ({ show: `${q(a)} + ${q(b)}`, expect: q(a + b), dots: [a, b], ...extra });
const diff = (a, b, extra = {}) => ({ show: `${q(a)} − ${q(b)}`, expect: q(a - b), ...extra });
const times = (a, b, extra = {}) => ({ show: `${q(a)} × ${q(b)}`, expect: q(a * b), ...extra });

const CARRY = [[1, 3], [3, 1], [2, 2], [2, 3], [3, 2], [3, 3]];
const NO_CARRY = [[1, 1], [1, 2], [2, 1], [0, 3], [3, 0], [0, 1], [2, 0], [0, 0], [1, 0], [0, 2]];

export const LESSONS = [
  {
    title: 'Four hand shapes',
    blurb: 'What the system is, and its four digits',
    steps: () => [
      tell('Calculating with two fingers', [
        'This course teaches a way to write any number, and to add, take away and multiply, using only your index finger and your thumb.',
        'It goes slowly. Each page explains one idea. Then you try that idea with your hand before anything new comes.',
      ]),
      tell('Two fingers make four shapes', [
        'Each of the two fingers is either folded or out. That gives exactly four hand shapes.',
        'Each shape stands for one digit: 0, 1, 2 or 3. These four digits are all the system has.',
      ], { hands: '0123' }),
      tell('How to show a shape', [
        'Hold one hand up with the palm towards the camera. Keep your middle, ring and little finger folded the whole time.',
        'Make the shape and hold it still. A bar fills under the matching picture at the bottom, then you hear a beep. That shape is now entered.',
      ]),
      tell('First shape: the fist', 'With both fingers folded you have a fist. A fist means 0, nothing.', { hands: '0' }),
      { say: 'Make a fist and hold it still. A fist is 0.', show: '0', expect: '0', guide: true },
      tell('The index finger is worth 1', 'Point your index finger straight up and keep the thumb folded in. That is 1.', { hands: '1' }),
      { say: 'Point your index finger up. That is 1.', show: '1', expect: '1', guide: true },
      tell('The thumb is worth 2', [
        'Fold the index finger down and stick your thumb out to the side. That is 2.',
        'So the two fingers are not worth the same: index finger 1, thumb 2.',
      ], { hands: '2' }),
      { say: 'Fold the index finger and stick your thumb out. That is 2.', show: '2', expect: '2', guide: true },
      tell('Both together are 3', 'Index finger and thumb out at once: 1 and 2 together make 3. You never have to memorise this shape, you can add it up.', { hands: '3' }),
      { say: 'Thumb and index finger together. That is 3.', show: '3', expect: '3', guide: true },
      tell('Now from memory', 'Next you get the four digits in mixed order, with no hints. If you miss twice, the right shape lights up at the bottom.', { hands: '0123' }),
      ...draw(['0', '1', '2', '3'], 8).map((d) => ({ say: 'Show this number.', show: d, expect: d })),
    ],
  },
  {
    title: 'Counting past 3',
    blurb: 'Why four is written 10',
    steps: () => [
      tell('You already know this idea', [
        'Everyday numbers have ten digits, 0 to 9. After 9 the digits run out, so we write 10. That means one group of ten and no loose ones.',
        'The two-finger system does the same thing. It just runs out sooner.',
      ]),
      tell('Here the digits run out after 3', [
        'With only 0, 1, 2 and 3, the next number after 3 needs a new place. Four things are written 10.',
        'Read it as "one, zero", not "ten". It means one full group of four and no loose ones.',
      ], { show: '10', dots: 4 }),
      tell('Two places', [
        'The right digit counts loose ones. The left digit counts full groups of four.',
        'So 13 means one group of four and three loose ones. That is seven things.',
      ], { show: '13', dots: 7 }),
      tell('How to enter two digits', [
        'Show the left digit first and wait for the beep. Then show the right digit.',
        'When the same digit comes twice, as in 11, lower your hand for a moment in between.',
      ], { hands: '13' }),
      tell('Count along', 'On the next pages you count dots one at a time. Watch what happens when the fourth dot arrives.'),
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
      tell('The first fifteen numbers', 'Left: the everyday number. Right: the same amount in the two-finger system. You do not need to memorise this. Count groups, then loose ones.', {
        rows: [['4', '10'], ['5', '11'], ['6', '12'], ['7', '13'], ['8', '20'], ['12', '30'], ['15', '33']],
      }),
      ...draw([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 6).map((n) => ({ say: 'How many dots? Groups first, then loose dots.', expect: q(n), dots: n })),
    ],
  },
  {
    title: 'Adding small numbers',
    blurb: 'Sums that stay under four',
    steps: () => [
      tell('Adding is putting together', [
        'A sum shows two amounts. The white dots are the first number, the blue dots are the second.',
        'Count all the dots together. That is the answer.',
      ], { show: '1 + 2', dots: [1, 2] }),
      tell('Small sums stay in one shape', 'As long as the total is 3 or less, the answer is a single hand shape. This lesson has only sums like that.'),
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
      tell('When a sum reaches four', [
        'Four loose dots always close up into one full group. That is the only new rule in this lesson.',
        'Three and one make four: one group, nothing left over. So 3 + 1 = 10.',
      ], { show: '3 + 1 = 10', dots: [3, 1] }),
      tell('When there is some left over', [
        'Three and three make six dots. Four of them close into a group and two stay loose.',
        'One group and two loose is written 12.',
      ], { show: '3 + 3 = 12', dots: [3, 3] }),
      tell('Only six sums cross four', 'These are all of them. Once you know these, you know the whole addition table.', {
        rows: [['1 + 3', '10'], ['2 + 2', '10'], ['2 + 3', '11'], ['3 + 3', '12']],
      }),
      sum(3, 1, { say: 'Three and one fill a group of four. The answer is 10: show 1, then 0.', guide: true }),
      sum(2, 2, { say: 'Two and two also make one full group.', guide: true }),
      sum(2, 3, { say: 'One full group and one left over: 11.', guide: true }),
      sum(3, 2, { say: 'Same dots, other order.' }),
      sum(3, 3, { say: 'One full group and two left over: 12.', guide: true }),
      sum(1, 3, { say: 'And one more you already know.' }),
      tell('Now without the dots', 'The same six sums come back with no dots to count. If you get stuck, picture the dots: fill one group of four, then see what is left.'),
      ...draw(CARRY, 10).map(([a, b]) => ({ show: `${q(a)} + ${q(b)}`, expect: q(a + b), say: 'Try it without the dots.' })),
    ],
  },
  {
    title: 'Taking away',
    blurb: 'Subtracting, also out of a group',
    steps: () => [
      tell('Taking away', 'The dots show the first number. Take away as many as the second number says, and count what is left.', { show: '3 − 1', dots: 3 }),
      diff(3, 1, { say: 'Three take away one.', dots: 3, guide: true }),
      diff(3, 2, { say: 'Three take away two.', dots: 3 }),
      diff(2, 2, { say: 'Nothing left is 0: a fist.', dots: 2 }),
      tell('Taking away from a group', [
        'When the first number has two digits, open the group up again. 10 is four loose dots.',
        'Four take away one leaves three. So 10 − 1 = 3.',
      ], { show: '10 − 1 = 3', dots: 4 }),
      diff(4, 1, { say: '10 is one group of four. Take one away and three are left.', dots: 4, guide: true }),
      diff(4, 2, { say: 'Four take away two.', dots: 4 }),
      diff(5, 2, { say: '11 is five dots. Take two away.', dots: 5 }),
      diff(6, 3, { say: '12 is six dots. Take three away.', dots: 6 }),
      tell('Now without the dots', 'Picture the dots yourself: how many are there, how many go, how many stay.'),
      ...Array.from({ length: 8 }, () => { const a = ri(1, 6), b = ri(0, Math.min(3, a)); return diff(a, b, { say: 'Take away.' }); }),
    ],
  },
  {
    title: 'Two-digit sums',
    blurb: 'Ones first, carry a group',
    steps: () => [
      tell('Bigger numbers, column by column', [
        'Add two-digit numbers one column at a time, the way you learned at school. Start with the right-hand digits, then do the left-hand digits.',
        'Work the whole answer out in your head first. Then show it, left digit first.',
      ], { show: '11 + 11 = 22' }),
      { show: '11 + 11', expect: '22', say: 'Add the right-hand digits, then the left-hand digits. Nothing to carry here.', guide: true },
      { show: '12 + 11', expect: '23', say: 'Again: right digits, then left digits.' },
      tell('Carrying a group', [
        'If the right-hand digits add up to four or more, a new group has formed. Keep what is left over on the right and add 1 to the left column.',
        'Example, 12 + 12. Right: 2 + 2 = 10, so write 0 and carry 1. Left: 1 + 1 + 1 = 3. Answer 30.',
      ], { show: '12 + 12 = 30', dots: [6, 6] }),
      { show: '13 + 1', expect: '20', say: 'Three and one fill a group, so the left digit goes up by one.', guide: true },
      { show: '12 + 12', expect: '30', say: 'Two and two is 10: write 0, carry 1.', guide: true },
      tell('A third place', [
        'The left column can fill up too. Four groups of four close into one big group of sixteen, which gets its own place.',
        'So after 33 comes 100: one big group, no groups of four, no loose ones.',
      ], { show: '33 + 1 = 100', dots: 16 }),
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
      tell('Multiplying is adding again and again', [
        '2 × 3 means two lots of three. That is 3 + 3, which you already know is 12.',
        'Anything times 0 is 0. Anything times 1 stays the same.',
      ], { show: '2 × 3 = 12', dots: [3, 3] }),
      tell('The whole times table', 'Apart from times 0 and times 1, there are only three facts to learn.', {
        rows: [['2 × 2', '10'], ['2 × 3', '12'], ['3 × 3', '21']],
      }),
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
    steps: () => [
      tell('Everything on one page', 'This is the whole system. The last lesson mixes all of it.', {
        rows: [['Shapes', 'fist 0 · index 1 · thumb 2 · both 3'], ['Places', 'right: loose ones · left: groups of four'], ['Adding', 'four loose ones become one group'], ['Entering', 'left digit first, hold until the beep']],
      }),
      ...Array.from({ length: 14 }, () => {
      const r = Math.random();
      if (r < 0.35) { const [a, b] = CARRY[ri(0, 5)]; return { show: `${q(a)} + ${q(b)}`, expect: q(a + b), say: 'Add.' }; }
      if (r < 0.6) { const a = ri(1, 6), b = ri(0, Math.min(3, a)); return diff(a, b, { say: 'Take away.' }); }
      if (r < 0.8) { const a = ri(2, 3), b = ri(2, 3); return times(a, b, { say: 'Multiply.' }); }
      const a = ri(4, 15), b = ri(1, 15); return { show: `${q(a)} + ${q(b)}`, expect: q(a + b), say: 'Add.' };
    }),
    ],
  },
];
