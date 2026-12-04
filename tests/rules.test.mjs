// The rules live in index.html, in the <script id="rules"> block. This file runs that block as it is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const block = /<script id="rules">([\s\S]*?)<\/script>/.exec(page)[1];
const names = 'gameOf, parseMatches, pointTable, matchPoints, standings, awards, teamKey, split, plan, spare, seat, shuffled, dinner';
const { gameOf, parseMatches, pointTable, matchPoints, standings, awards, teamKey, split, plan, spare, seat, shuffled, dinner } =
  new Function(`${block}; return { ${names} };`)();

/** `A+B v C+D` as sides, and as a match that the side at `win` won. */
const sides = (text) => text.split(' v ').map((team) => team.split('+'));
const match = (text, win = 0) => ({ sides: sides(text), win, game: gameOf(sides(text)) });
const sameNames = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());
const pairing = (teams) => teams.map(teamKey).sort().join(' v ');
/** The lineup rules leave ties to chance, so a rule is checked many times over. */
const often = (check) => Array.from({ length: 200 }, (_, run) => check(run));

// ---- Scoring ----

const TABLE = { Triples: 4, Singles: 3, Doubles: 2 };
// Doug 1, Leo 2, Linh 3, Nate 4, Rick 5. Played and Won are those ids, sorted.
const PLAYERS = [[1, 'Doug'], [2, 'Leo'], [3, 'Linh'], [4, 'Nate'], [5, 'Rick']];
const games = (rows) => parseMatches(rows, PLAYERS);
// The sheet's Matches tab on 2026-12-01, as datetime plus who played and who won.
const ROWS = [
  ['2026-11-18 20:09', '2,4,5', '2'],
  ['2026-11-18 20:09', '2,4,5', '4'],
  ['2026-11-18 20:43', '1,2,4,5', '4,5'],
  ['2026-11-18 21:09', '1,2,4,5', '1,5'],
  ['2026-11-25 19:24', '3,4,5', '5'],
  ['2026-11-25 19:59', '2,3,4,5', '4,5'],
  ['2026-11-25 20:47', '2,3,4,5', '2,5'],
  ['2026-11-25 20:47', '2,3,4,5', '3,5'],
  ['2026-11-25 23:31', '2,3,4,5', '2,5'],
  ['2026-12-01 19:19', '2,3,4,5', '4,5'],
  ['2026-12-01 19:48', '2,3,4,5', '3,5'],
  ['2026-12-01 20:07', '2,3,4,5', '2,5'],
  ['2026-12-01 20:33', '2,3,4,5', '4,5'],
  ['2026-12-01 20:52', '2,5', '5'],
];

test('a Matches row becomes a match, and a row that is not a full result is skipped', () => {
  const rows = [
    ['2026-11-18 20:43', '5, 1, 4, 2', '5,4'], // ids out of order: Nate and Rick won
    ['', '1,2', '1'], // no datetime
    ['11/18/2026 20:00', '1,2', '1'], // not YYYY-MM-DD
    ['2026-11-18 20:00', '1', '1'], // one player
    ['2026-11-18 20:00', '1,2', ''], // no winner
    ['2026-11-18 20:00', '1,2', '3'], // the winner did not play
    ['2026-11-18'], // short row
    ['2026-11-18T20:00', '1,2,3', '3'],
  ];
  assert.deepEqual(games(rows), [
    { row: 0, date: '2026-11-18', time: '20:43', sides: [['Nate', 'Rick'], ['Doug', 'Leo']], win: 0, game: 'Doubles' },
    { row: 7, date: '2026-11-18', time: '20:00', sides: [['Linh'], ['Doug'], ['Leo']], win: 0, game: 'Triples' },
  ]);
});

test('each winner gets the points on the Scoring tab and the losers split the same total', () => {
  const table = pointTable([['Triples', '4'], ['Singles', '3'], [' Doubles ', '2'], ['', ''], ['Note', 'text']]);
  assert.deepEqual(table, TABLE);
  assert.deepEqual(matchPoints(match('A v B v C', 1), table), { B: 4, A: -2, C: -2 });
  assert.deepEqual(matchPoints(match('A v B'), table), { A: 3, B: -3 });
  assert.deepEqual(matchPoints(match('A+B v C+D', 1), table), { C: 2, D: 2, A: -2, B: -2 });
});

test('every match sums to zero whatever the points, and a game the tab does not list is worth nothing', () => {
  const odd = { Triples: 5, Singles: 1.5, Doubles: 7 };
  for (const game of ['A v B v C', 'A v B', 'A+B v C+D']) {
    const total = Object.values(matchPoints(match(game), odd)).reduce((a, b) => a + b);
    assert.equal(total, 0);
  }
  assert.deepEqual(matchPoints(match('A v B v C'), odd), { A: 5, B: -2.5, C: -2.5 });
  assert.deepEqual(matchPoints(match('A v B'), { Doubles: 2 }), { A: 0, B: 0 });
});

test('standings total the score, and the wins and games for each game', () => {
  const rows = standings(games(ROWS), TABLE);
  const totals = rows.map((r) => [r.player, r.score, r.Total.wins, r.Total.played]);
  assert.deepEqual(totals, [
    ['Rick', 23, 12, 14],
    ['Doug', 0, 1, 2],
    ['Nate', -4, 5, 13],
    ['Leo', -9, 4, 13],
    ['Linh', -10, 2, 9],
  ]);
  const { Singles, Doubles, Triples } = rows[0];
  assert.deepEqual([Singles, Doubles, Triples], [{ wins: 1, played: 1 }, { wins: 10, played: 10 }, { wins: 1, played: 3 }]);
});

test('standings of one day count only that day, and equal scores are listed by name', () => {
  const day = games(ROWS).filter((m) => m.date === '2026-12-01');
  const scores = standings(day, TABLE).map((r) => [r.player, r.score]);
  assert.deepEqual(scores, [['Rick', 11], ['Nate', 0], ['Linh', -4], ['Leo', -7]]);
  const tied = standings([match('Zed+Amy v Bob+Cat')], TABLE).map((r) => r.player);
  assert.deepEqual(tied, ['Amy', 'Zed', 'Bob', 'Cat']);
});

test('the crown is the one top score and the poop the one bottom score, and a tie names nobody', () => {
  const scored = (...scores) => scores.map((score, i) => ({ player: 'ABC'[i], score }));
  assert.deepEqual(awards(standings(games(ROWS), TABLE)), { crown: 'Rick', poop: 'Linh' });
  assert.deepEqual(awards(scored(2, 2, -4)), { crown: null, poop: 'C' });
  assert.deepEqual(awards(scored(4, -2, -2)), { crown: 'A', poop: null });
  assert.deepEqual(awards(scored(3)), { crown: null, poop: null });
  assert.deepEqual(awards([]), { crown: null, poop: null });
});

// ---- The lineup ----

const SEVEN = ['Doug', 'Leo', 'Linh', 'Nate', 'Rick', 'Sam', 'Tom'];
const FOUR = SEVEN.slice(0, 4);

test('two play singles, three play triples, four play doubles, and anyone more waits', () => {
  for (const [n, shape] of [[2, [1, 1]], [3, [1, 1, 1]], [4, [2, 2]], [5, [2, 2]], [7, [2, 2]]]) {
    const here = SEVEN.slice(0, n);
    const lineup = plan(here, []);
    assert.deepEqual(lineup.sides.map((side) => side.length), shape);
    sameNames([...lineup.sides.flat(), ...lineup.bench], here);
  }
});

test('after a win the winners stay, the losers sit before anyone who waited, and the winning pair is split', () =>
  often((run) => {
    const here = SEVEN.slice(0, 5 + (run % 3));
    let history = [];
    let lineup = plan(here, history);
    for (let game = 0; game < 10; game++) {
      const win = (run + game) % 2;
      const [winners, losers, waited] = [lineup.sides[win], lineup.sides[1 - win], lineup.bench];
      history = [...history, { sides: lineup.sides, win, game: 'Doubles' }];
      lineup = plan(here, history);
      const court = lineup.sides.flat();
      assert.ok(winners.every((p) => court.includes(p)), 'a winner was sat');
      assert.ok(waited.every((p) => court.includes(p)) || !losers.some((p) => court.includes(p)), 'a loser plays while someone waits');
      assert.ok(!lineup.sides.some((side) => teamKey(side) === teamKey(winners)), 'the winning pair is together again');
    }
  }));

test('of the two losers, the one who has played more that day sits', () =>
  // Doug and Leo won, so they stay, and Nate comes in. Linh has played two games and Rick one.
  often(() => assert.deepEqual(plan(SEVEN.slice(0, 5), [match('Doug+Linh v Leo+Nate'), match('Doug+Leo v Linh+Rick')]).bench, ['Linh'])));

test('four players go through all three pairings in three games', () =>
  often((run) => {
    let history = [];
    for (let game = 0; game < 3; game++) history = [...history, { sides: plan(FOUR, history).sides, win: run % 2, game: 'Doubles' }];
    assert.equal(new Set(history.map((m) => pairing(m.sides))).size, 3);
  }));

test('a reshuffle never gives the same pairing back, nor the pair that just won', () =>
  often(() => {
    const history = [match('Doug+Leo v Linh+Nate')];
    const now = plan(FOUR, history).sides;
    const next = shuffled(FOUR, history, now);
    assert.deepEqual(next.bench, []);
    assert.notEqual(pairing(next.sides), pairing(now));
    assert.ok(!next.sides.some((side) => teamKey(side) === 'Doug+Leo'));
  }));

test('a reshuffle draws from everyone here, so a waiting player can come on', () => {
  const here = [...FOUR, 'Rick', 'Sam'];
  const now = sides('Doug+Leo v Linh+Nate');
  const cameOn = new Set();
  often(() => {
    const next = shuffled(here, [], now);
    sameNames([...next.sides.flat(), ...next.bench], here);
    assert.deepEqual(next.sides.map((side) => side.length), [2, 2]);
    assert.ok(!next.sides.some((side) => now.some((was) => teamKey(was) === teamKey(side))));
    next.sides.flat().forEach((name) => cameOn.add(name));
  });
  assert.ok(cameOn.has('Rick') && cameOn.has('Sam'));
});

test('a swap is a straight trade and nobody else moves', () => {
  const now = sides('Doug+Nate v Leo+Rick');
  const lineup = plan([...now.flat(), 'Linh', 'Sam'], [], { sides: now, out: ['Nate'], first: ['Sam'] });
  assert.deepEqual(lineup, { sides: sides('Doug+Sam v Leo+Rick'), bench: ['Linh', 'Nate'] });
});

test('sitting out gives the exact place to the waiting player with the best claim', () =>
  often(() => {
    // Leo and Rick beat Doug and Linh, then took on Sam and Tom. Nate has not played, so he is ahead of the losers.
    const now = sides('Leo+Sam v Rick+Tom');
    const lineup = plan(SEVEN, [match('Doug+Linh v Leo+Rick', 1)], { sides: now, out: ['Leo'] });
    assert.deepEqual(lineup.sides, sides('Nate+Sam v Rick+Tom'));
    assert.equal(lineup.bench.at(-1), 'Leo');
  }));

test('losers replace whoever is sitting out, unless more people are sitting out than lost', () => {
  const triples = { sides: [['Linh'], ['Doug'], ['Nate']], win: 0, game: 'Triples' };
  // One sitter and two losers: the sitter comes in and one loser sits. The court stays three.
  often(() => {
    const lineup = plan(['Linh', 'Doug', 'Nate', 'Rick'], [triples]);
    const court = lineup.sides.flat();
    assert.ok(court.includes('Linh') && court.includes('Rick'));
    assert.equal(court.length, 3);
    assert.equal(lineup.bench.length, 1);
    assert.ok(['Doug', 'Nate'].includes(lineup.bench[0]));
  });
  // One sitter and one loser: they trade places.
  const singles = { sides: [['Linh'], ['Doug']], win: 0, game: 'Singles' };
  const traded = plan(['Linh', 'Doug', 'Rick'], [singles]);
  sameNames(traded.sides.flat(), ['Linh', 'Rick']);
  assert.deepEqual(traded.bench, ['Doug']);

  // More sitters than losers. Every loser sits, and only as many sitters come in.
  // Rick and Sam have played less than Leo and Tom, so they are the ones who come in.
  const earlier = [match('Leo v Tom'), match('Leo v Tom'), match('Leo v Tom')];
  often(() => {
    const triplesCourt = plan(['Linh', 'Doug', 'Nate', 'Rick', 'Sam', 'Leo', 'Tom'], [...earlier, triples]).sides.flat();
    sameNames(triplesCourt, ['Linh', 'Rick', 'Sam']);
    const singlesCourt = plan(['Linh', 'Doug', 'Rick', 'Sam', 'Leo', 'Tom'], [...earlier, singles]).sides.flat();
    assert.equal(singlesCourt.length, 2);
    assert.ok(singlesCourt.includes('Linh'));
    assert.ok(singlesCourt.includes('Rick') || singlesCourt.includes('Sam'));
    assert.ok(!singlesCourt.includes('Leo') && !singlesCourt.includes('Tom') && !singlesCourt.includes('Doug'));
  });
});

test('with nobody waiting, sitting out leaves three for triples, and the next win brings the player back', () => {
  const three = plan(FOUR, [], { sides: sides('Doug+Leo v Linh+Nate'), out: ['Doug'] });
  assert.deepEqual([three.sides.map((side) => side.length), three.bench], [[1, 1, 1], ['Doug']]);
  const back = plan(FOUR, [{ sides: three.sides, win: 0, game: 'Triples' }]);
  assert.ok(back.sides.flat().includes('Doug'), 'the player who sat out comes back');
  assert.ok(back.sides.flat().includes(three.sides[0][0]), 'the winner stays');
  assert.equal(back.sides.flat().length, 3);
  assert.equal(back.bench.length, 1);
});

test('a late arrival leaves a full court alone, and takes a free place ahead of someone who sat out', () => {
  const full = sides('Doug+Leo v Linh+Nate');
  assert.deepEqual(plan([...FOUR, 'Rick'], [], { sides: full, first: ['Rick'] }), { sides: full, bench: ['Rick'] });
  const short = plan([...FOUR, 'Rick'], [], { sides: sides('Leo v Linh v Nate'), first: ['Rick'] });
  sameNames(short.sides.flat(), ['Leo', 'Linh', 'Nate', 'Rick']);
  assert.deepEqual(short.bench, ['Doug']);
});

test('five players set to play leave one out, and the one who just left the bench stays on', () => {
  const five = ['Doug', 'Leo', 'Linh', 'Nate', 'Rick'];
  assert.deepEqual(spare(['Doug', 'Leo', 'Linh', 'Nate'], [], () => 0), []);
  often(() => {
    const [out] = spare(five, ['Leo'], {}, Math.random);
    assert.notEqual(out, 'Leo');
    assert.ok(five.includes(out));
    const [any] = spare(five, [], {}, Math.random);
    assert.ok(five.includes(any));
  });
  assert.deepEqual(spare(five, ['Leo'], {}, () => 0), ['Doug']);
  assert.deepEqual(spare(five, [], {}, () => 0.99), ['Rick']);
  // Linh has played more than Nate or Rick, so Linh sits and the ones who played less stay.
  assert.deepEqual(spare(five, ['Doug', 'Leo'], { Linh: 4, Nate: 1, Rick: 1 }, () => 0.99), ['Linh']);
});

test('someone back from rest can sit out, and the last winning pair stays unless they just came back', () => {
  const five = ['Doug', 'Leo', 'Linh', 'Nate', 'Rick'];
  // Doug and Leo won. Rick just left the bench, so the spare is Linh or Nate.
  often(() => {
    const [out] = spare(five, ['Rick', 'Doug', 'Leo'], {}, Math.random);
    assert.ok(['Linh', 'Nate'].includes(out));
  });
  // Rick just came off rest with as many games as the others, so he can be the one who sits.
  often(() => {
    const [out] = spare(five, ['Doug', 'Leo'], {}, Math.random);
    assert.ok(['Linh', 'Nate', 'Rick'].includes(out));
  });
  assert.deepEqual(spare(five, ['Doug', 'Leo'], {}, () => 0.99), ['Rick']);
  // Rick has played less, so he stays and someone with more games sits.
  assert.deepEqual(spare(five, ['Doug', 'Leo'], { Linh: 2, Nate: 2, Rick: 0 }, () => 0), ['Linh']);
});

test('the four who stay avoid both teams from the last match and use the least-played pairing', () => {
  const history = [match('Doug+Leo v Linh+Nate'), match('Doug+Nate v Leo+Linh')];
  const lineup = seat(['Doug', 'Leo', 'Linh', 'Nate', 'Rick'], history, ['Doug', 'Leo', 'Linh', 'Nate'], () => 0);
  assert.deepEqual(lineup.bench, ['Rick']);
  assert.equal(pairing(lineup.sides), pairing(sides('Doug+Linh v Leo+Nate')));
  assert.ok(!lineup.sides.some((side) => teamKey(side) === 'Doug+Nate' || teamKey(side) === 'Leo+Linh'));
});

test('a player who leaves or rests is replaced in place by whoever is waiting', () => {
  const lineup = plan(['Doug', 'Leo', 'Linh', 'Rick'], [], { sides: sides('Doug+Leo v Linh+Nate') });
  assert.deepEqual(lineup, { sides: sides('Doug+Leo v Linh+Rick'), bench: [] });
});

// ---- Dinner ----

const PLACES = [
  { name: 'Viva', cuisine: 'Mexican', preferences: '' },
  { name: 'Lulu', cuisine: 'Thai', preferences: '' },
  { name: 'Obaltan', cuisine: 'Korean', preferences: '' },
  { name: 'Kalbi', cuisine: 'Korean', preferences: '' },
  { name: 'ReBar', cuisine: 'Bar', preferences: '-Nate, -Doug' },
];
const WITH_NATE = ['Leo', 'Nate'];
const after = (...days) => dinner(PLACES, days).name;

test('each game day takes the next cuisine, and places that share a cuisine take turns', () => {
  const picks = [1, 2, 3, 4, 5, 6].map((n) => after(...Array(n).fill(WITH_NATE)));
  assert.deepEqual(picks, ['Viva', 'Lulu', 'Obaltan', 'Viva', 'Lulu', 'Kalbi']);
});

test('a place with a preference is an option only when everyone it names is out', () => {
  const three = Array(3).fill(WITH_NATE);
  assert.equal(after(...three, ['Leo', 'Rick']), 'ReBar');
  assert.equal(after(...three, ['Leo', 'Doug']), 'Viva'); // Doug is named too.
  assert.equal(after(...three, []), 'Viva'); // Nobody is checked in yet.
});
