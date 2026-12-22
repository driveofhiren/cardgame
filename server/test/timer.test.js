import test from 'node:test'
import assert from 'node:assert/strict'
import * as game from '../game.js'
import { applyAction, createRunner } from '../play.js'

// A running room where time only passes when the test says so
function start(t, { people = 2, cards = 3, seconds = 15 } = {}) {
	t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
	const playerNames = Array.from({ length: people }, (_, i) => `P${i + 1}`)
	const { room } = game.createRoom({ playerNames, numCards: cards }, 'test')
	room.players.forEach((player, i) => {
		player.clientId = i + 1
	})
	game.limitTurns(room, seconds)
	const isWatched = () => room.players.some((p) => p.clientId !== null)
	const runner = createRunner(room, () => {}, isWatched)
	const wait = (s) => {
		for (let i = 0; i < s * 10; i++) t.mock.timers.tick(100)
	}
	const act = (seat, action, data) => {
		assert.equal(applyAction(room, seat, { action, ...data }), null)
		runner.update()
	}
	act(0, 'dealCards')
	t.after(runner.stop)
	return { room, runner, wait, act }
}
const secondsLeft = (room) => game.viewFor(room, 0).turnMsLeft / 1000

test('the computer plays one turn for someone who takes too long', (t) => {
	const { room, wait } = start(t)
	assert.equal(secondsLeft(room), 15)
	wait(14)
	assert.equal(secondsLeft(room), 1)
	assert.equal(room.players[0].target, null)
	wait(2)
	assert.notEqual(room.players[0].target, null)
	assert.equal(room.players[0].missed, 1)
	assert.equal(room.players[0].isBot, false)
	assert.equal(room.currentPlayerIndex, 1)
	assert.equal(secondsLeft(room), 15)
})

test('other changes do not give someone more time', (t) => {
	const { room, wait, act } = start(t)
	wait(10)
	act(0, 'updatePlayerName', { newName: 'Slow' })
	act(1, 'updatePlayerName', { newName: 'Bored' })
	assert.equal(secondsLeft(room), 5)
	act(1, 'setTurnSeconds', { seconds: 30 })
	assert.equal(secondsLeft(room), 30)
})

test('after two missed turns the computer plays on until they are back', (t) => {
	const { room, runner, wait, act } = start(t, { cards: 5 })
	wait(16) // Seat 0 misses the bid
	act(1, 'setTarget', { target: room.players[0].target === 5 ? 1 : 0 })
	// Seat 1 leads, because the player after the first bidder starts
	while (!room.players[0].isBot) {
		if (room.currentPlayerIndex === 1 && !game.trickComplete(room)) {
			const { hand } = room.players[1]
			const lead = room.firstCard?.suit
			act(1, 'playCard', {
				card: hand.find((c) => c.suit === lead) ?? hand[0],
			})
		}
		wait(2)
	}
	assert.equal(room.players[0].missed, 2)
	// From here on nobody waits for seat 0: its cards follow at computer speed
	const cards = room.players[0].hand.length
	while (room.currentPlayerIndex !== 0 || game.trickComplete(room)) wait(0.1)
	assert.equal(secondsLeft(room), 0)
	wait(1)
	assert.equal(room.players[0].hand.length, cards - 1)

	assert.equal(game.comeBack(room, 0), true)
	assert.equal(game.comeBack(room, 0), false)
	runner.update()
	assert.equal(room.players[0].missed, 0)
})

test('someone who left only gets one turn of time, then the computer covers', (t) => {
	const { room, wait } = start(t)
	room.players[0].clientId = null
	wait(16)
	assert.equal(room.players[0].isBot, true)
	assert.equal(room.currentPlayerIndex, 1)
})

test('time stands still while the room is empty', (t) => {
	const { room, runner, wait } = start(t)
	room.players.forEach((player) => {
		player.clientId = null
	})
	wait(60)
	assert.equal(room.players[0].target, null)
	assert.equal(room.players[0].missed, 0)
	room.players[0].clientId = 5
	runner.update()
	assert.equal(secondsLeft(room), 15)
})

test('a game where everyone is slow still reaches the end of the round', (t) => {
	const { room, wait } = start(t, { people: 6, cards: 8, seconds: 60 })
	wait(6 * 2 * 61 + 8 * 6 * 3)
	assert.equal(room.history.length, 1)
	assert.ok(room.history[0].results.every(({ helped }) => helped))
	assert.equal(game.viewFor(room, 0).turnMsLeft, null)
})

test('a room always has a limit, and solo games never do', () => {
	const config = { playerNames: ['A', 'B'], numCards: 2 }
	const { room } = game.createRoom(config, 'test')
	assert.equal(game.viewFor(room, 0).turnMsLeft, null)
	assert.match(game.setTurnSeconds(room, 30), /no time limit/)
	for (const odd of [undefined, null, 0, 1e9, 'x']) {
		game.limitTurns(room, odd)
		assert.equal(room.turnSeconds, 30)
		assert.match(game.setTurnSeconds(room, odd), /Choose/)
	}
	assert.equal(game.setTurnSeconds(room, 60), null)
	assert.equal(room.turnSeconds, 60)
})
