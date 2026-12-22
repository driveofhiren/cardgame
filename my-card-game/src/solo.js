// A game against computers that runs entirely in the browser, so it starts
// at once and doesn't need the server. Same interface as an online connection.
import * as game from './engine/game.js'
import { applyAction, createRunner, hintFor } from './engine/play.js'
import { load, save } from './settings'

const MY_SEAT = 0

// The game saved on this device: { room, open }, or null. `open` is false
// once the player has gone back to the start screen.
export function savedSolo() {
	const saved = load('solo', null)
	try {
		game.viewFor(saved.room, MY_SEAT)
		return saved
	} catch {
		return null // Nothing saved, or saved by a different version
	}
}

export function newSolo({ name, players, cards }) {
	const playerNames = Array.from({ length: players }, (_, i) =>
		i === MY_SEAT ? name || 'You' : `Player ${i + 1}`
	)
	const { room } = game.createRoom({ playerNames, numCards: cards }, 'solo')
	room.players[MY_SEAT].clientId = 1
	game.fillWithBots(room)
	game.dealCards(room)
	return room
}

export function openSolo(room, onMessage) {
	const runner = createRunner(room, () => {
		save('solo', { room, open: true })
		// Copied like a real message, so the screen can't change the game itself
		onMessage(JSON.parse(JSON.stringify(game.viewFor(room, MY_SEAT))))
	})
	runner.update()

	return {
		send(message) {
			if (message.action === 'hint') {
				const hint = hintFor(room, MY_SEAT)
				if (hint) onMessage({ action: 'hint', ...hint })
				return
			}
			const error = applyAction(room, MY_SEAT, message)
			if (error) onMessage({ action: 'error', message: error })
			else runner.update()
		},
		leave() {
			runner.stop()
			save('solo', room.gameOver ? null : { room, open: false })
		},
		close: runner.stop,
	}
}
