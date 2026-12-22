// The rounds and games played on this device, and what they add up to.
import { load, save } from './settings'

const MAX_GAMES = 500
export const RECENT_GAMES = 12

// Each game: { id, at, players, rounds: [[cards, bid, won]], playing, place,
// points }. `playing` is the round I'm in, `place` is set once it is finished.
export const savedGames = () => load('stats', [])

// Takes every view of a game and keeps the rounds I played myself. Seeing the
// same view again, such as after a refresh, changes nothing.
export function recordView(view) {
	const { gameId, history, phase, players, playerIndex, rounds } = view
	const me = players[playerIndex]
	if (!gameId) return // Older servers don't send one

	const games = savedGames()
	const known = games.find(({ id }) => id === gameId)
	const game = known ?? {
		id: gameId,
		at: Date.now(),
		players: players.length,
		rounds: [],
		playing: null,
		place: null,
		points: 0,
	}
	const before = JSON.stringify(game)

	if (game.playing !== null && history.length > game.playing) {
		const { target, won, helped } = history[game.playing].results[playerIndex]
		if (!helped) game.rounds.push([rounds[game.playing].cards, target, won])
		game.playing = null
	}
	if (phase === 'bidding' || phase === 'playing') game.playing = history.length
	if (phase === 'gameOver' && game.rounds.length > 0) {
		game.place = me.rank
		game.points = me.fp
	}

	if (JSON.stringify(game) === before) return
	const others = known
		? games
		: games.filter((g) => g.rounds.length > 0).concat(game)
	save('stats', others.slice(-MAX_GAMES))
}

const SIZES = [
	{ label: '1 to 3 cards', max: 3 },
	{ label: '4 to 6 cards', max: 6 },
	{ label: '7 to 9 cards', max: 9 },
	{ label: '10 or more', max: Infinity },
]
const FURTHEST = 3 // Bigger misses are counted together

const isHit = ([, bid, won]) => bid === won
const countHits = (rounds) => rounds.filter(isHit).length
const share = (part, whole) => Math.round((100 * part) / whole)

function longestRun(rounds) {
	let run = 0
	return rounds.reduce((best, round) => {
		run = isHit(round) ? run + 1 : 0
		return Math.max(best, run)
	}, 0)
}

export function summarize(games) {
	const rounds = games.flatMap((game) => game.rounds)
	const finished = games.filter((game) => game.place !== null)

	// How far each round ended from the bid: -3 (or worse) to +3 (or worse)
	const misses = Array.from({ length: 2 * FURTHEST + 1 }, (_, i) => ({
		off: i - FURTHEST,
		count: 0,
	}))
	rounds.forEach(([, bid, won]) => {
		const off = Math.max(-FURTHEST, Math.min(FURTHEST, won - bid))
		misses[off + FURTHEST].count++
	})

	const sizes = SIZES.map(({ label, max }, i) => {
		const min = i === 0 ? 0 : SIZES[i - 1].max
		const mine = rounds.filter(([cards]) => cards > min && cards <= max)
		const hits = countHits(mine)
		return { label, hits, total: mine.length, share: share(hits, mine.length) }
	}).filter(({ total }) => total > 0)

	return {
		rounds: rounds.length,
		hits: countHits(rounds),
		share: share(countHits(rounds), rounds.length),
		run: longestRun(rounds),
		games: finished.length,
		wins: finished.filter((game) => game.place === 1).length,
		misses,
		sizes,
		recent: finished.slice(-RECENT_GAMES).map((game) => ({
			...game,
			hits: countHits(game.rounds),
			share: share(countHits(game.rounds), game.rounds.length),
		})),
	}
}

// What the misses say about how to bid
export function bidAdvice(misses) {
	const count = (test) =>
		misses.filter(test).reduce((sum, { count: n }) => sum + n, 0)
	const over = count(({ off }) => off > 0)
	const under = count(({ off }) => off < 0)
	if (over + under < 3) return 'How far each round ended from your bid.'
	if (over >= 1.5 * under) {
		return 'You mostly miss by winning too many. Try bidding a little higher.'
	}
	if (under >= 1.5 * over) {
		return 'You mostly miss by winning too few. Try bidding a little lower.'
	}
	return 'You miss about as often by too many as by too few.'
}

// Compares hand sizes once there are enough rounds to mean something
export function sizeAdvice(sizes) {
	const enough = sizes.filter(({ total }) => total >= 3)
	if (enough.length < 2) return 'How often you hit your bid with each hand size.'
	const ranked = [...enough].sort((a, b) => b.share - a.share)
	const [best] = ranked
	const worst = ranked[ranked.length - 1]
	if (best.share === worst.share) return 'You bid equally well with every hand.'
	const name = ({ label }) =>
		label.startsWith('10') ? '10 or more cards' : label
	return `You bid best with ${name(best)}, and worst with ${name(worst)}.`
}
