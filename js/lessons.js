// The step-by-step course for calculating on your hands in ordinary numbers.
//
// The method: on each hand a long finger is worth 1 and the thumb is worth 5,
// so one hand shows 0 to 9. The right hand holds the ones, the left hand the
// tens (finger 10, thumb 50). Sums are done by moving fingers, not in the head.
//
// An explaining page is { tell: true, head, text, show?, fig?, rows? }:
//   head   the heading
//   text   a list of paragraphs
//   show   a sum displayed large
//   fig    numbers drawn as hands, in order
//   rows   [left, right] pairs drawn as a small table
// It asks for nothing; the learner reads it and taps Next.
//
// A practice step is { say, show?, expect, guide? }:
//   say    the instruction
//   show   the number or sum displayed large
//   expect the number the hands must show
//   guide  draw the hands for the answer from the start (otherwise only after a while)
//
// A lesson with `two: true` uses both hands.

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

// `count` results of make(), no two neighbours with the same answer.
function mixed(count, make) {
  const out = [];
  while (out.length < count) {
    const s = make();
    if (out.length && out[out.length - 1].expect === s.expect) continue;
    out.push(s);
  }
  return out;
}

const tell = (head, text, extra = {}) => ({ tell: true, head, text: [].concat(text), ...extra });
const showNum = (n, say = 'Show this number.', guide = false) => ({ say, show: String(n), expect: n, guide });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Two steps: put the first number on the hands, then change it by moving fingers.
const walk = (a, op, b, how) => [
  { say: `Show ${a}.`, show: String(a), expect: a, guide: true },
  { say: how, show: `${a} ${op} ${b}`, expect: op === '+' ? a + b : a - b, guide: true },
];
const sum = (a, b, say = 'Show the first number, add with your fingers, read your hands.') => ({ say, show: `${a} + ${b}`, expect: a + b });
const diff = (a, b, say = 'Show the first number, take away with your fingers, read your hands.') => ({ say, show: `${a} − ${b}`, expect: a - b });

// One-hand sums with enough free fingers (or adding exactly the thumb).
function plainSum() {
  for (;;) {
    const a = ri(0, 8), b = ri(1, 5);
    if (b === 5 ? a <= 4 : (a % 5) + b <= 4) return sum(a, b);
  }
}
// One-hand sums that need the thumb swap.
function swapSum() {
  for (;;) {
    const a = ri(1, 4), b = ri(1, 4);
    if (a + b >= 5) return sum(a, b);
  }
}
// Sums that cross ten.
function tenSum() {
  for (;;) {
    const a = ri(5, 9), b = ri(5, 9);
    if (a + b >= 10) return sum(a, b);
  }
}

export const LESSONS = [
  {
    title: 'Counting to four',
    blurb: 'The whole system, then one finger is one',
    steps: () => [
      tell('Let your hands hold the numbers', [
        'Many people cannot keep numbers in their head while working something out. This method does not ask you to. The numbers sit on your hands, you move fingers, and you read off the answer.',
        'It uses ordinary numbers, the same ones as on prices and clocks.',
      ]),
      tell('The whole system in four rules', 'Everything in this course follows from these four rules. The lessons take them one at a time.', {
        rows: [['1', 'A finger is worth 1'], ['2', 'The thumb is worth 5'], ['3', 'The left hand is worth ten times the right'], ['4', 'When there is no room, swap for the next bigger thing']],
      }),
      tell('Rule 1: a finger is worth 1', [
        'Use your right hand. Each of the four long fingers is worth 1. Raise as many fingers as the number you want.',
        'Keep the thumb folded in for now. It comes in the next lesson.',
      ], { fig: [1, 2, 3, 4] }),
      tell('A fist is zero', 'No fingers up means nothing: 0.', { fig: [0] }),
      tell('How the camera reads you', [
        'Hold your hand where the camera sees all of it. The bottom of the screen shows the number the camera reads from your hand.',
        'When that number is right and you hold still for a moment, you hear a beep and the next page comes. It does not matter which of the four fingers you raise, only how many.',
      ]),
      showNum(1, 'Raise one finger and hold still.', true),
      showNum(2, 'Raise two fingers.', true),
      showNum(3, 'Three fingers.', true),
      showNum(4, 'All four fingers, thumb folded in.', true),
      showNum(0, 'Make a fist: zero.', true),
      tell('Now from memory', 'Next come the numbers 0 to 4 in mixed order, with no picture. If you get stuck for a while, the picture appears.'),
      ...draw([0, 1, 2, 3, 4], 6).map((n) => showNum(n)),
    ],
  },
  {
    title: 'The thumb is five',
    blurb: 'One hand reaches nine',
    steps: () => [
      tell('Rule 2: the thumb is worth 5', [
        'Four fingers run out at 4. For 5, fold all four fingers and put the thumb out.',
        'The thumb is worth 5 all by itself.',
      ], { fig: [5] }),
      tell('Six to nine: thumb plus fingers', [
        'Keep the thumb out and start raising fingers again. Thumb and one finger is 6. Thumb and all four fingers is 9.',
        'So one hand can show every number from 0 to 9.',
      ], { fig: [6, 7, 8, 9] }),
      showNum(5, 'Thumb out, all fingers folded: five.', true),
      showNum(6, 'Thumb and one finger: 5 and 1.', true),
      showNum(7, 'Thumb and two fingers.', true),
      showNum(8, 'Thumb and three fingers.', true),
      showNum(9, 'Thumb and all four fingers: the whole hand open.', true),
      showNum(4, 'Fold the thumb in again. Four fingers without thumb is 4.', true),
      tell('Now from memory', 'Next come the numbers 0 to 9 in mixed order. Ask yourself: is it 5 or more? Then the thumb is out, and the fingers show the rest.'),
      ...draw([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 8).map((n) => showNum(n)),
    ],
  },
  {
    title: 'Adding by raising fingers',
    blurb: 'Your hand does the sum',
    steps: () => [
      tell('Adding means raising more fingers', [
        'Show the first number. Then raise one more finger for each one you add. Now read your hand: that is the answer.',
        'You do not need to know the answer beforehand. Your hand finds it.',
      ], { show: '2 + 1 = 3', fig: [2, 3] }),
      tell('It works with the thumb out too', 'Six is the thumb and one finger. Add 2 by raising two more fingers. Your hand now shows the thumb and three fingers: 8.', { show: '6 + 2 = 8', fig: [6, 8] }),
      tell('Adding five is the thumb', 'To add 5, just put the thumb out. The fingers stay exactly as they are.', { show: '3 + 5 = 8', fig: [3, 8] }),
      ...walk(2, '+', 1, 'Keep your hand up. Add 1: raise one more finger.'),
      ...walk(1, '+', 3, 'Keep your hand up. Add 3: raise three more fingers.'),
      ...walk(5, '+', 2, 'Keep the thumb out. Add 2: raise two fingers.'),
      ...walk(6, '+', 3, 'Keep your hand up. Add 3: raise three more fingers.'),
      ...walk(3, '+', 5, 'Keep your fingers up. Add 5: put the thumb out.'),
      tell('Now the whole sum in one go', 'Next you get only the sum. Do the same thing: show the first number, add with your fingers, and hold the result still.'),
      ...mixed(8, plainSum),
    ],
  },
  {
    title: 'Swapping fingers for the thumb',
    blurb: 'When you run out of fingers',
    steps: () => [
      tell('Rule 4: when there is no room, swap', [
        'You show 4 and have to add 1. All four fingers are already up.',
        'Put the thumb out and fold all four fingers. Four fingers and one more make the thumb: 5.',
      ], { show: '4 + 1 = 5', fig: [4, 5] }),
      tell('The swap', [
        'Putting the thumb out adds 5. Every finger you fold takes 1 away again.',
        'So to add 4 when there is no room: thumb out, fold one finger. That is 5 more and 1 less, which is 4 more.',
      ], { show: '3 + 4 = 7', fig: [3, 7] }),
      tell('The four swaps', 'Use these only when there are not enough fingers left to raise.', {
        rows: [['Add 4', 'thumb out, fold 1'], ['Add 3', 'thumb out, fold 2'], ['Add 2', 'thumb out, fold 3'], ['Add 1', 'thumb out, fold 4']],
      }),
      ...[[4, 1], [3, 4], [3, 2], [4, 2], [2, 3], [4, 4]].flatMap(([a, b]) => walk(a, '+', b, `Keep ${a} up. Add ${b}: thumb out, fold ${plural(5 - b, 'finger')}.`)),
      tell('Now the whole sum in one go', 'Only the sum this time. Show the first number, do the swap, and hold the result still.'),
      ...mixed(8, swapSum),
    ],
  },
  {
    title: 'Taking away',
    blurb: 'Folding fingers',
    steps: () => [
      tell('Taking away means folding fingers', 'Show the first number. Fold one finger for each one you take away. Read your hand.', { show: '4 − 1 = 3', fig: [4, 3] }),
      tell('Taking away five is the thumb', 'To take away 5, fold the thumb in. The fingers stay as they are.', { show: '8 − 5 = 3', fig: [8, 3] }),
      ...walk(4, '−', 1, 'Keep your hand up. Take away 1: fold one finger.'),
      ...walk(9, '−', 2, 'Keep your hand up. Take away 2: fold two fingers.'),
      ...walk(8, '−', 5, 'Keep your fingers up. Take away 5: fold the thumb in.'),
      tell('The swap, backwards', [
        'You show 5, the thumb alone, and have to take away 1. No finger is up to fold.',
        'Fold the thumb in and raise four fingers. That is 5 less and 4 more, which is 1 less.',
      ], { show: '5 − 1 = 4', fig: [5, 4] }),
      tell('The four swaps, backwards', 'Use these only when there are not enough raised fingers to fold.', {
        rows: [['Take 1', 'thumb in, raise 4'], ['Take 2', 'thumb in, raise 3'], ['Take 3', 'thumb in, raise 2'], ['Take 4', 'thumb in, raise 1']],
      }),
      ...[[5, 1], [6, 2], [7, 4], [5, 3]].flatMap(([a, b]) => walk(a, '−', b, `Keep ${a} up. Take away ${b}: thumb in, raise ${plural(5 - b, 'finger')}.`)),
      tell('Now on your own', 'Only the sum this time. Show the first number, take away with your fingers, and hold the result still.'),
      ...mixed(8, () => { const a = ri(1, 9); return diff(a, ri(1, a)); }),
    ],
  },
  {
    title: 'The left hand counts tens',
    blurb: 'Two hands reach ninety-nine',
    two: true,
    steps: () => [
      tell('Free both hands first', [
        'Until now one hand could hold the phone. From this lesson on you need both hands.',
        'Stand the phone up against a cup or a book with the screen facing you. Then tap Flip camera at the top of this screen, so the camera on the screen side watches your hands.',
      ]),
      tell('Rule 3: the left hand is worth ten times more', [
        'Your right hand shows the ones, up to 9. Your left hand works in exactly the same way, but everything on it is worth ten times more.',
        'On the left hand each finger is 10 and the thumb is 50.',
      ], { fig: [10, 20, 50] }),
      tell('Reading both hands', 'Read the left hand first, like a written number. Two fingers on the left and three on the right is 23.', { fig: [23] }),
      tell('Where to hold your hands', [
        'Hold the left hand on the left side of the picture and the right hand on the right side. The line down the middle separates tens from ones.',
        'A fist, or a hand that is not in the picture, counts as 0.',
      ], { fig: [37] }),
      showNum(10, 'One finger on the left hand, right hand a fist.', true),
      showNum(20, 'Two fingers on the left hand.', true),
      showNum(50, 'Left thumb alone: fifty.', true),
      showNum(23, 'Left hand 2, right hand 3.', true),
      showNum(37, 'Left hand 3. Right hand 7: thumb and two fingers.', true),
      showNum(60, 'Left hand 6: thumb and one finger. Right hand a fist.', true),
      showNum(99, 'Both hands wide open.', true),
      showNum(8, 'Only the right hand: thumb and three fingers.', true),
      tell('Now from memory', 'Next come numbers up to 99 with no picture. Do the left hand first, then the right.'),
      ...mixed(8, () => showNum(ri(10, 99))),
    ],
  },
  {
    title: 'Adding past nine',
    blurb: 'Passing a ten to the left hand',
    two: true,
    steps: () => [
      tell('When the right hand is full', [
        'The right hand shows 9 and you have to add 1. The hand is full.',
        'Close the right hand into a fist and raise one finger on the left hand. Ten ones have become one ten. This is rule 4 again, one size up.',
      ], { show: '9 + 1 = 10', fig: [9, 10] }),
      tell('The ten trick', [
        'When the right hand has no room for what you add, raise one finger on the left hand. That adds 10, which is too much, so take the extra away on the right hand.',
        'To add 8: one finger up on the left, then take 2 away on the right. That is 10 more and 2 less.',
      ], { show: '7 + 8 = 15', fig: [7, 15] }),
      tell('The ten trick for every number', 'Left hand: one finger up. Right hand: take away what is missing up to ten.', {
        rows: [['Add 9', '+10, take 1'], ['Add 8', '+10, take 2'], ['Add 7', '+10, take 3'], ['Add 6', '+10, take 4'], ['Add 5', '+10, take 5']],
      }),
      ...[[9, 1], [8, 5], [7, 8], [6, 9], [9, 9], [8, 7]].flatMap(([a, b]) => walk(a, '+', b, `Keep ${a} up. Add ${b}: one finger up on the left, take ${10 - b} away on the right.`)),
      tell('Now the whole sum in one go', 'Only the sum this time. Show the first number, use the ten trick, and hold both hands still.'),
      ...mixed(8, tenSum),
    ],
  },
  {
    title: 'Bigger sums',
    blurb: 'Tens with tens, ones with ones',
    two: true,
    steps: () => [
      tell('Tens with tens, ones with ones', [
        'Show the first number on both hands. Add the tens on the left hand, then add the ones on the right hand.',
        'For 23 + 14: the left hand goes from 2 to 3. The right hand goes from 3 to 7, using the thumb swap.',
      ], { show: '23 + 14 = 37', fig: [23, 37] }),
      ...walk(23, '+', 14, 'Keep 23 up. Left hand: one more finger. Right hand: add 4 with the thumb swap.'),
      ...walk(36, '+', 12, 'Keep 36 up. Left hand: one more finger. Right hand: two more fingers.'),
      ...walk(41, '+', 26, 'Keep 41 up. Left hand: add 2 with the thumb swap. Right hand: add 6, thumb and one finger.'),
      tell('Taking away across ten', [
        'When the right hand does not have enough to take away, fold one finger on the left hand. That takes away 10, which is too much, so add the extra back on the right hand.',
        'For 12 − 5: fold the left finger, then add 5 on the right by putting the thumb out.',
      ], { show: '12 − 5 = 7', fig: [12, 7] }),
      ...walk(12, '−', 5, 'Keep 12 up. Fold the left finger, then put the right thumb out.'),
      ...walk(21, '−', 3, 'Keep 21 up. Fold one left finger, then add 7 on the right: thumb and two fingers.'),
      tell('Everything on one page', 'This is the whole method.', {
        rows: [['Right hand', 'ones'], ['Left hand', 'tens'], ['Finger', '1 (left: 10)'], ['Thumb', '5 (left: 50)'], ['No room', 'swap for the thumb, or for the other hand']],
      }),
      ...mixed(10, () => {
        if (Math.random() < 0.65) { const a = ri(11, 80), b = ri(2, Math.min(40, 99 - a)); return sum(a, b); }
        const a = ri(11, 99); return diff(a, ri(2, Math.min(30, a)));
      }),
    ],
  },
];
