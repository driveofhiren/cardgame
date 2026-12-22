import { bidAdvice, recordView, savedGames, sizeAdvice, summarize } from './stats'

beforeEach(() => localStorage.clear())

const rounds = [{ cards: 3 }, { cards: 2 }, { cards: 1 }]
const result = (target, won, helped = false) => ({
	results: [{ target, won, helped }, { target: 0, won: 0, helped }],
})
// What I see of a game after `history` rounds
const view = (phase, history, me = {}) => ({
	gameId: 'g1',
	phase,
	history,
	rounds,
	playerIndex: 0,
	players: [{ isBot: false, rank: null, fp: 0, ...me }, {}],
})
const one = [result(1, 1)]
const two = [...one, result(0, 2)]
const three = [...two, result(1, 1)]

test('keeps each round once, even when a view is seen again', () => {
	recordView(view('lobby', []))
	recordView(view('bidding', []))
	recordView(view('playing', []))
	recordView(view('roundOver', one))
	recordView(view('roundOver', one)) // A refresh
	recordView(view('bidding', one))
	recordView(view('roundOver', two))
	recordView(view('playing', two))
	const end = view('gameOver', three, { rank: 1, fp: 22 })
	recordView(end)
	recordView(end)

	const [game, ...more] = savedGames()
	expect(more).toEqual([])
	expect(game).toMatchObject({
		rounds: [
			[3, 1, 1],
			[2, 0, 2],
			[1, 1, 1],
		],
		place: 1,
		points: 22,
		players: 2,
	})
	expect(summarize([game])).toMatchObject({ rounds: 3, hits: 2, run: 1, wins: 1 })
})

test('leaves out rounds that somebody else played', () => {
	const covered = [one[0], result(0, 2, true)]
	recordView(view('playing', one)) // Joined in the second round
	recordView(view('roundOver', covered)) // The computer played a turn for me
	recordView(view('playing', covered))
	recordView(view('gameOver', [...covered, result(1, 1)], { rank: 2, fp: 11 }))
	expect(savedGames()[0].rounds).toEqual([[1, 1, 1]])
})

test('catches up after a lost connection', () => {
	recordView(view('playing', []))
	recordView(view('playing', two)) // Only the round I was in is surely mine
	expect(savedGames()[0].rounds).toEqual([[3, 1, 1]])
})

test('works with a server that sends no game id', () => {
	recordView({ ...view('playing', []), gameId: undefined })
	expect(savedGames()).toEqual([])
})

test('sums up hits, misses, runs and hand sizes', () => {
	const game = (place, ...played) => ({ id: place, place, rounds: played })
	const stats = summarize([
		game(2, [13, 2, 2], [7, 1, 1], [3, 0, 5]),
		game(1, [2, 1, 1], [1, 1, 0]),
		game(null, [1, 0, 0]),
	])
	expect(stats).toMatchObject({ rounds: 6, hits: 4, share: 67, run: 2 })
	expect(stats).toMatchObject({ games: 2, wins: 1 })
	expect(stats.misses.map(({ count }) => count)).toEqual([0, 0, 1, 4, 0, 0, 1])
	expect(stats.sizes.map(({ label, share }) => [label, share])).toEqual([
		['1 to 3 cards', 50],
		['7 to 9 cards', 100],
		['10 or more', 100],
	])
	expect(stats.recent.map(({ share }) => share)).toEqual([67, 50])
})

test('advice waits until there is enough to go on', () => {
	const misses = (under, exact, over) => [
		{ off: -1, count: under },
		{ off: 0, count: exact },
		{ off: 1, count: over },
	]
	expect(bidAdvice(misses(0, 9, 2))).toMatch(/How far/)
	expect(bidAdvice(misses(1, 0, 4))).toMatch(/higher/)
	expect(bidAdvice(misses(4, 0, 1))).toMatch(/lower/)
	expect(bidAdvice(misses(4, 0, 4))).toMatch(/as often/)
	const size = (label, share, total) => ({ label, share, total })
	expect(sizeAdvice([size('a', 50, 9), size('b', 90, 2)])).toMatch(/How often/)
	expect(sizeAdvice([size('a', 50, 9), size('b', 90, 3)])).toBe(
		'You bid best with b, and worst with a.'
	)
})
