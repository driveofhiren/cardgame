// Runs a game: applies what players do, and plays out what happens by itself.
// Used by the server for online rooms and by the website for solo games.
// Shared with the website: edit it in server/, then run `npm run sync` there.

import * as game from './game.js'
import * as bot from './bot.js'

// How long a finished trick stays on the table before it is cleared
const TRICK_PAUSE_MS = 1700
// Computer players wait a moment so people can follow the game
const BOT_DELAY_MS = 900
// ...and longer before the first card, so everyone can read all the bids
const BIDS_PAUSE_MS = 2500

const ACTIONS = new Map([
	['dealCards', (room) => game.dealCards(room)],
	['setTarget', (room, seat, { target }) => game.setTarget(room, seat, target)],
	['playCard', (room, seat, { card }) => game.playCard(room, seat, card)],
	[
		'updatePlayerName',
		(room, seat, { newName }) => game.renamePlayer(room, seat, newName),
	],
	['playAgain', (room) => game.playAgain(room)],
	['fillWithBots', (room) => game.fillWithBots(room)],
])

// Returns null if it was applied, a message for the player if it was refused,
// or undefined if there is no such action
export function applyAction(room, seat, data) {
	return ACTIONS.get(data.action)?.(room, seat, data)
}

// What the computer would do in this seat, or null if it isn't their turn
export function hintFor(room, seat) {
	const view = game.viewFor(room, seat)
	if (view.currentPlayerIndex !== seat || game.trickComplete(room)) return null
	if (view.phase === 'bidding') return { target: bot.chooseTarget(view) }
	if (view.phase === 'playing') return { card: bot.chooseCard(view) }
	return null
}

// onChange runs after every change. Bots pause while isWatched() is false.
export function createRunner(room, onChange, isWatched = () => true) {
	let trickTimer = null
	let botTimer = null

	const botToMove = () => {
		const player = room.players[room.currentPlayerIndex]
		return player.isBot && player.hand.length > 0 && isWatched()
	}

	const botDelay = () => {
		const bidsAreIn = room.players.every((p) => p.target !== null)
		const firstCard = room.board.length === 0 && !room.lastTrick
		return bidsAreIn && firstCard ? BIDS_PAUSE_MS : BOT_DELAY_MS
	}

	const playBotTurn = () => {
		// The person may have come back, or everyone left, while the bot waited
		if (!botToMove() || game.trickComplete(room)) return
		const seat = room.currentPlayerIndex
		const { target, card } = hintFor(room, seat)
		const error = card
			? game.playCard(room, seat, card)
			: game.setTarget(room, seat, target)
		if (error) console.error(`Computer move refused: ${error}`)
		else update()
	}

	const update = () => {
		onChange()
		if (game.trickComplete(room)) {
			trickTimer ??= setTimeout(() => {
				trickTimer = null
				game.finishTrick(room)
				update()
			}, TRICK_PAUSE_MS)
		} else if (botToMove()) {
			botTimer ??= setTimeout(() => {
				botTimer = null
				playBotTurn()
			}, botDelay())
		}
	}

	const stop = () => {
		clearTimeout(trickTimer)
		clearTimeout(botTimer)
		trickTimer = botTimer = null
	}

	return { update, stop }
}
