// The rules live in index.html, in the <script id="rules"> block. This file runs that block as it is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const block = /<script id="rules">([\s\S]*?)<\/script>/.exec(page)[1];
const names = 'gameOf, parsePlayers, parseMatches, pointTable, parsePlaces, parseBalls, matchPoints, standings, awards, teamKey, split, plan, shuffled, halves, nextBall, objectors, dinnerOrder, dinner';
const { gameOf, parsePlayers, parseMatches, pointTable, parsePlaces, parseBalls, matchPoints, standings, awards, teamKey, split, plan, shuffled, halves, nextBall, objectors, dinnerOrder, dinner } =
  new Function(`${block}; return { ${names} };`)();

/** `A+B v C+D` as sides, and as a match that the side at `win` won. */
const sides = (text) => text.split(' v ').map((team) => team.split('+'));
const match = (text, win = 0) => ({ sides: sides(text), win, game: gameOf(sides(text)) });
const sameNames = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());
const pairing = (teams) => teams.map(teamKey).sort().join(' v ');
/** A rule is checked many times over, with a different date wherever the draw itself has to vary. */
const often = (check) => Array.from({ length: 200 }, (_, run) => check(run));

// ---- Scoring ----

const TABLE = { Triples: 4, Singles: 3, Doubles: 2 };
// The sheet's Matches tab on 2026-12-01.
const ROWS = [
  ['2026-11-18', '20:09', 'Leo', 'Nate', 'Rick', 'Side 1'],
  ['2026-11-18', '20:09', 'Rick', 'Nate', 'Leo', 'Side 2'],
  ['2026-11-18', '20:43', 'Leo+Doug', 'Rick+Nate', '', 'Side 2'],
  ['2026-11-18', '21:09', 'Nate+Leo', 'Rick+Doug', '', 'Side 2'],
  ['2026-11-25', '19:24', 'Rick', 'Nate', 'Linh', 'Side 1'],
  ['2026-11-25', '19:59', 'Rick+Nate', 'Leo+Linh', '', 'Side 1'],
  ['2026-11-25', '20:47', 'Leo+Rick', 'Nate+Linh', '', 'Side 1'],
  ['2026-11-25', '20:47', 'Rick+Linh', 'Nate+Leo', '', 'Side 1'],
  ['2026-11-25', '23:31', 'Leo+Rick', 'Linh+Nate', '', 'Side 1'],
  ['2026-12-01', '19:19', 'Rick+Nate', 'Leo+Linh', '', 'Side 1'],
  ['2026-12-01', '19:48', 'Rick+Linh', 'Nate+Leo', '', 'Side 1'],
  ['2026-12-01', '20:07', 'Nate+Linh', 'Leo+Rick', '', 'Side 2'],
  ['2026-12-01', '20:33', 'Nate+Rick', 'Linh+Leo', '', 'Side 1'],
  ['2026-12-01', '20:52', 'Rick', 'Leo', '', 'Side 1'],
];

test('a Matches row becomes a match, and a row that is not a full result is skipped', () => {
  const rows = [
    ['2026-11-18', '20:43', 'Leo+Doug', ' Rick + Nate ', '', 'side 2'],
    ['', '20:00', 'A', 'B', '', 'Side 1'], // no date
    ['11/18/2026', '20:00', 'A', 'B', '', 'Side 1'], // not YYYY-MM-DD
    ['2026-11-18', '20:00', 'A', '', '', 'Side 1'], // one side
    ['2026-11-18', '20:00', 'A', 'B', '', ''], // no winner
    ['2026-11-18', '20:00', 'A', 'B', '', 'Side 3'], // the winner is not one of the sides
    ['2026-11-18'], // short row
    ['2026-11-18', '', 'A', 'B', 'C', 'Side 3', ' Red + Black '],
  ];
  assert.deepEqual(parseMatches(rows), [
    { row: 0, date: '2026-11-18', time: '20:43', ...match('Leo+Doug v Rick+Nate', 1), ball: '' },
    { row: 7, date: '2026-11-18', time: '', ...match('A v B v C', 2), ball: 'Red + Black' },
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
  const rows = standings(parseMatches(ROWS), TABLE);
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
  const day = parseMatches(ROWS).filter((m) => m.date === '2026-12-01');
  const scores = standings(day, TABLE).map((r) => [r.player, r.score]);
  assert.deepEqual(scores, [['Rick', 11], ['Nate', 0], ['Linh', -4], ['Leo', -7]]);
  const tied = standings([match('Zed+Amy v Bob+Cat')], TABLE).map((r) => r.player);
  assert.deepEqual(tied, ['Amy', 'Zed', 'Bob', 'Cat']);
});

test('the crown is the one top score and the poop the one bottom score, and a tie names nobody', () => {
  const scored = (...scores) => scores.map((score, i) => ({ player: 'ABC'[i], score }));
  assert.deepEqual(awards(standings(parseMatches(ROWS), TABLE)), { crown: 'Rick', poop: 'Linh' });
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
  for (let n = 0; n < 200; n++) {
    const next = shuffled(here, [], now, `2026-06-${n}`);
    sameNames([...next.sides.flat(), ...next.bench], here);
    assert.deepEqual(next.sides.map((side) => side.length), [2, 2]);
    assert.ok(!next.sides.some((side) => now.some((was) => teamKey(was) === teamKey(side))));
    next.sides.flat().forEach((name) => cameOn.add(name));
  }
  assert.ok(cameOn.has('Rick') && cameOn.has('Sam'));
});

test('one date always picks the same players, so sitting out and playing again puts them back', () => {
  const day = '2026-12-04';
  const here = SEVEN.slice(0, 5);
  const first = plan(here, [], { day });
  const name = first.sides.flat()[0];
  const watched = plan(here, [], { sides: first.sides, out: [name], day });
  assert.ok(!watched.sides.flat().includes(name));
  const again = plan(here, [], { first: [name], day });
  assert.deepEqual(again, first);
  assert.deepEqual(plan(here, [], { day }), plan(here, [], { day }));
  assert.deepEqual(shuffled(here, [], first.sides, day), shuffled(here, [], first.sides, day));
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

test('with nobody waiting, sitting out leaves three for triples, and the next win brings the player back', () => {
  const three = plan(FOUR, [], { sides: sides('Doug+Leo v Linh+Nate'), out: ['Doug'] });
  assert.deepEqual([three.sides.map((side) => side.length), three.bench], [[1, 1, 1], ['Doug']]);
  sameNames(plan(FOUR, [{ sides: three.sides, win: 0, game: 'Triples' }]).sides.flat(), FOUR);
});

test('a late arrival leaves a full court alone, and takes a free place ahead of someone who sat out', () => {
  const full = sides('Doug+Leo v Linh+Nate');
  assert.deepEqual(plan([...FOUR, 'Rick'], [], { sides: full, first: ['Rick'] }), { sides: full, bench: ['Rick'] });
  const short = plan([...FOUR, 'Rick'], [], { sides: sides('Leo v Linh v Nate'), first: ['Rick'] });
  sameNames(short.sides.flat(), ['Leo', 'Linh', 'Nate', 'Rick']);
  assert.deepEqual(short.bench, ['Doug']);
});

test('a player who leaves or rests is replaced in place by whoever is waiting', () => {
  const lineup = plan(['Doug', 'Leo', 'Linh', 'Rick'], [], { sides: sides('Doug+Leo v Linh+Nate') });
  assert.deepEqual(lineup, { sides: sides('Doug+Leo v Linh+Rick'), bench: [] });
});

// ---- Balls ----

const BALLS = ['Red', 'Purple', 'Green', 'Blue', 'Red + Black'];
/** A match today played with `ball`. */
const with_ = (text, ball) => ({ ...match(text), ball });
/** Every ball `nextBall` can return for these, found by trying it with many random numbers. */
const picks = (...args) => [...new Set(often((run) => nextBall(...args, () => run / 200)))].sort();

test('a ball named X + Y is half X and half Y', () => {
  assert.deepEqual(halves('Red + Black'), ['Red', 'Black']);
  assert.deepEqual(halves(' Purple '), ['Purple']);
});

test('the next ball is never the ball just played while there is another', () => {
  assert.deepEqual(picks(['Red', 'Blue'], [], ['A', 'B'], 'Red'), ['Blue']);
  assert.deepEqual(picks(['Red'], [with_('A v B', 'Red')], ['A', 'B'], 'Red'), ['Red']);
  assert.equal(nextBall([], [], ['A', 'B'], ''), undefined);
});

test('the day goes through every ball before it plays one again', () => {
  const day = [];
  let ball = 'Red';
  for (let n = 0; n < BALLS.length; n++) {
    day.push(with_('A+B v C+D', ball));
    ball = nextBall(BALLS, day, ['A', 'B', 'C', 'D'], ball);
  }
  sameNames(day.map((m) => m.ball), BALLS);
});

test('the next ball is the one the fewest players on court have played with today', () => {
  // Only Green is new to all of B, C and D.
  const day = [with_('A v B', 'Red'), with_('B v C', 'Purple'), with_('A v D', 'Blue'), with_('C v D', 'Red + Black'), with_('A v E', 'Green')];
  assert.deepEqual(picks(BALLS, day, ['B', 'C', 'D'], 'Red'), ['Green']);
});

test('then the ball played least today, and a tie after that is random', () => {
  // A and B have played Red and Blue twice each, and C neither, so they tie.
  const day = [with_('A v B', 'Red'), with_('A v B', 'Red'), with_('A v B', 'Blue'), with_('A v B', 'Blue')];
  assert.deepEqual(picks(['Red', 'Blue', 'Green'], day, ['A', 'B', 'C'], 'Green'), ['Blue', 'Red']);
  // A ball nobody has used wins.
  assert.deepEqual(picks(['Red', 'Blue', 'Green', 'Pink'], day, ['A', 'B', 'C'], 'Green'), ['Pink']);
  // Both are new to E and F, and Blue has been played less.
  assert.deepEqual(picks(['Red', 'Blue', 'Green'], [with_('A v B', 'Red'), with_('C v D', 'Red'), with_('A v C', 'Blue')], ['E', 'F'], 'Green'), ['Blue']);
  // A Rainbow result logs no ball, so it counts for none.
  assert.deepEqual(picks(['Red', 'Blue'], [with_('A v B', '')], ['A', 'B'], ''), ['Blue', 'Red']);
});

// ---- The sheet ----

test('each tab is read into clean values, with a default for every missing cell', () => {
  assert.deepEqual(parsePlayers([[' Doug ', 'Bench'], ['Leo'], ['', 'Rest']]), [{ name: 'Doug', status: 'Bench' }, { name: 'Leo', status: '' }]);
  assert.deepEqual(parsePlaces([['ReBar', 'Bar', ' Nate,Doug ', 'abc'], ['Lulu']]), [
    { name: 'ReBar', cuisine: 'Bar', haters: ['Nate', 'Doug'], where: 'abc', cocktails: false },
    { name: 'Lulu', cuisine: '', haters: [], where: '', cocktails: false },
  ]);
  assert.deepEqual(parseBalls([[' Red '], ['Red + Black'], ['']]), ['Red', 'Red + Black']);
});

test('a column is found by its header wherever it is, and a missing one reads as empty', () => {
  // The sheet on 2026-12-10, with Cocktails added before Haters.
  const head = ['Name', 'Cuisine', 'Cocktails', ' haters ', 'Place ID', ''];
  assert.deepEqual(parsePlaces([['ReBar Kitchen', 'Sports Bar', 'Yes', 'Nate', 'abc', '']], head), [
    { name: 'ReBar Kitchen', cuisine: 'Sports Bar', haters: ['Nate'], where: 'abc', cocktails: true },
  ]);
  assert.deepEqual(parsePlaces([['Lulu', 'Turkish']], ['Cuisine', 'Name']), [{ name: 'Turkish', cuisine: 'Lulu', haters: [], where: '', cocktails: false }]);
  assert.deepEqual(parseBalls([['Red', 'Yes'], ['Pink', '']], ['Balls', 'In Play']), ['Red', 'Pink']);
  assert.deepEqual(parsePlayers([['Side 1', 'Doug']], ['Status', 'Players']), [{ name: 'Doug', status: 'Side 1' }]);
  const [match] = parseMatches([['Side 2', 'Leo', 'Nate', '2026-11-18', '20:09']], ['Winner', 'Side 1', 'Side 2', 'Date', 'Time']);
  assert.deepEqual([match.date, match.sides, match.win, match.ball], ['2026-11-18', [['Leo'], ['Nate']], 1, '']);
  assert.deepEqual(pointTable([['4', 'Triples']], ['Winner', 'Game']), { Triples: 4 });
});

test('the group\'s balls stand in when the Balls tab is missing or empty', (t) => {
  t.mock.method(console, 'error', () => {});
  assert.equal(parseBalls(undefined).length, 7);
  assert.equal(parseBalls([]).length, 7);
  assert.equal(console.error.mock.callCount(), 2);
});

// ---- Dinner ----

const PLACES = [
  { name: 'Viva', cuisine: 'Mexican', haters: [] },
  { name: 'Lulu', cuisine: 'Thai', haters: [] },
  { name: 'Obaltan', cuisine: 'Korean', haters: ['Doug'] },
  { name: 'Kalbi', cuisine: 'Korean', haters: [] },
  { name: 'ReBar', cuisine: 'Bar', haters: ['Nate', 'Doug'] },
];
const EVERYONE = ['Leo', 'Nate', 'Doug'];
/** The Wednesday `n` weeks after 2026-01-07, and the Thursday after it with `thursday`. */
const gameDay = (n, thursday = false) => new Date(Date.UTC(2026, 0, 7 + 7 * n + (thursday ? 1 : 0))).toISOString().slice(0, 10);
const WEEKS = Array.from({ length: 200 }, (_, n) => n);
const named = (list) => list.map((p) => p.name);

test('with no game day before, each week starts one cuisine later, and places that share a cuisine take turns', () => {
  // With no haters in the way, the pick is the first place of the week's order.
  const free = PLACES.map((p) => ({ ...p, haters: [] }));
  const picks = WEEKS.slice(0, 8).map((n) => dinner(free, EVERYONE, gameDay(n)).name);
  const from = picks.indexOf('Viva');
  const cycle = ['Viva', 'Lulu', picks[(from + 2) % 4], 'ReBar'];
  assert.deepEqual(picks.slice(from, from + 4), cycle);
  // The Korean places take turns, one each time the cuisine comes around.
  assert.deepEqual(picks.filter((name) => ['Obaltan', 'Kalbi'].includes(name)).sort(), ['Kalbi', 'Obaltan']);
  // Over many weeks every place gets the same number of turns for its cuisine.
  const turns = Object.groupBy(WEEKS.map((n) => dinner(free, EVERYONE, gameDay(n)).name), (name) => name);
  assert.deepEqual([turns.Viva.length, turns.Lulu.length, turns.ReBar.length, turns.Obaltan.length, turns.Kalbi.length], [50, 50, 50, 25, 25]);
});

test('with no game day before, a Wednesday and its Thursday share a place', () => {
  for (const n of WEEKS) {
    assert.deepEqual(named(dinnerOrder(PLACES, gameDay(n))), named(dinnerOrder(PLACES, gameDay(n, true))));
    assert.equal(named(dinnerOrder(PLACES, gameDay(n))).sort().join(), named(PLACES).sort().join());
    assert.equal(dinner(PLACES, EVERYONE, gameDay(n)), dinner(PLACES, EVERYONE, gameDay(n, true)));
  }
});

test('a place someone here rules out takes no turn, and a shut one passes its turn to the next', () => {
  const open = PLACES.filter((p) => !p.haters.length);
  for (const n of WEEKS) {
    const date = gameDay(n);
    // Everyone is here: the two places with a hater are out, and the other three take the weeks in turn.
    const order = dinnerOrder(open, date);
    assert.equal(dinner(PLACES, EVERYONE, date), order[0]);
    assert.equal(dinner(PLACES, EVERYONE, date, [order[0]]), order[1]);
    // Nobody is checked in yet: every hater counts.
    assert.equal(dinner(PLACES, [], date), order[0]);
    assert.equal(dinner(PLACES, EVERYONE, date, PLACES), undefined);
  }
  // The cuisines left take one week each, so no place comes up two weeks running.
  const picks = WEEKS.map((n) => dinner(PLACES, EVERYONE, gameDay(n)).name);
  assert.ok(picks.every((name, n) => n === 0 || name !== picks[n - 1]));
  const turns = Object.values(Object.groupBy(picks, (name) => name)).map((weeks) => weeks.length);
  assert.equal(turns.length, 3);
  assert.ok(Math.max(...turns) - Math.min(...turns) <= 1);
});

test('a place whose haters are all out comes first, the one with the most haters before the rest', () => {
  for (const n of WEEKS) {
    const date = gameDay(n);
    assert.equal(dinner(PLACES, ['Leo', 'Rick'], date).name, 'ReBar'); // Nate and Doug are both out.
    assert.equal(dinner(PLACES, ['Leo', 'Nate'], date).name, 'Obaltan'); // Only Doug is out, and ReBar names Nate too.
    assert.equal(dinner(PLACES, ['Leo', 'Rick'], date, [PLACES[4]]).name, 'Obaltan'); // ReBar is shut.
    assert.notEqual(dinner(PLACES, ['Leo', 'Doug'], date).haters.length, 1);
  }
});

/** The places for a run of weekly game days from week `n`, each with the players `who[i]`, every day knowing the ones before it. */
const run = (places, n, who) => {
  const days = who.map((here, i) => ({ date: gameDay(n + i), here }));
  return days.map((day, i) => dinner(places, day.here, day.date, [], days.slice(0, i)));
};

test('the cuisine that has waited longest takes the turn, and within it the place that has', () => {
  const free = PLACES.map((p) => ({ ...p, haters: [] }));
  for (const n of WEEKS.slice(0, 50)) {
    const picks = run(free, n, Array(16).fill(EVERYONE));
    // Four cuisines: each comes up once in any four game days running, so a cuisine returns every fourth.
    picks.forEach((pick, i) => i >= 4 && assert.equal(pick.cuisine, picks[i - 4].cuisine));
    assert.equal(new Set(picks.slice(0, 4).map((p) => p.cuisine)).size, 4);
    // The two Korean places take turns, so each returns every eighth.
    const korean = named(picks.filter((p) => p.cuisine === 'Korean'));
    assert.equal(korean.length, 4);
    assert.ok(korean[0] !== korean[1] && korean[0] === korean[2] && korean[1] === korean[3]);
  }
});

test('a rare place is first when its haters are out, and then waits its turn while they stay out', () => {
  const OUT = ['Leo', 'Rick']; // Nate and Doug are both out, so ReBar is the rare chance.
  for (const n of WEEKS.slice(0, 50)) {
    const picks = named(run(PLACES, n, Array(12).fill(OUT)));
    assert.equal(picks[0], 'ReBar');
    // It never comes up two game days running, and it does come up again.
    assert.ok(picks.every((name, i) => i === 0 || name !== picks[i - 1]));
    assert.ok(picks.slice(1).includes('ReBar'));
    // Having three times the pull, it still does not crowd the others out: every place gets a turn.
    assert.equal(new Set(picks).size, PLACES.length);
    // One day with both out, after days with everyone, gets ReBar.
    assert.equal(named(run(PLACES, n, [EVERYONE, EVERYONE, EVERYONE, OUT])).at(-1), 'ReBar');
    // A Wednesday and the Thursday after it do not share a place when both are played.
    const wednesday = dinner(PLACES, EVERYONE, gameDay(n));
    assert.notEqual(dinner(PLACES, EVERYONE, gameDay(n, true), [], [{ date: gameDay(n), here: EVERYONE }]), wednesday);
    // With one place left, it comes up again.
    assert.equal(run([PLACES[0]], n, [EVERYONE, EVERYONE])[1], PLACES[0]);
  }
});

test('only the players who are here rule a place out, and everyone it names until someone is checked in', () => {
  const bar = PLACES.at(-1);
  assert.deepEqual(objectors(bar, ['Leo', 'Nate', 'Doug']), ['Nate', 'Doug']);
  assert.deepEqual(objectors(bar, ['Leo', 'Doug']), ['Doug']);
  assert.deepEqual(objectors(bar, ['Leo', 'Rick']), []);
  assert.deepEqual(objectors(bar, []), ['Nate', 'Doug']);
  assert.deepEqual(objectors(PLACES[0], []), []);
});
