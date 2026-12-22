import test from 'node:test'
import assert from 'node:assert/strict'
import * as game from '../game.js'

const card = (text) => ({ suit: text[0], value: text.slice(1) })
const deck = (text) => text.split(' ').map(card)

function newRoom(players = 3, numCards = 3) {
	const playerNames = Array.from({ length: players }, (_, i) => `P${i + 1}`)
	return game.createRoom({ playerNames, numCards }, 'abcd').room
}

test('createRoom rejects impossible games', () => {
	const create = (count, numCards) =>
		game.createRoom({ playerNames: Array(count).fill('x'), numCards }, 'r')
	assert.match(create(1, 3).error, /2 to 6 players/)
	assert.match(create(7, 3).error, /2 to 6 players/)
	assert.match(create(6, 9).error, /1 to 8 rounds/) // 54 cards needed
	assert.match(create(3, 0).error, /rounds/)
	assert.match(create(3, 'abc').error, /rounds/)
	assert.match(game.createRoom(undefined, 'r').error, /players/)
	assert.ok(create(6, 8).room)
	assert.ok(create(3, '4').room, 'number inputs send strings')
})

test('trickWinner follows lead suit and master suit', () => {
	const winner = (cards, master) =>
		game.trickWinner(
			deck(cards).map((c, i) => ({ currentPlayerIndex: i, card: c })),
			master
		)
	assert.equal(winner('♥9 ♥10 ♥2', '♠'), 1, '10 beats 9')
	assert.equal(winner('♥2 ♦A ♣K', '♠'), 0, 'off-suit cards never win')
	assert.equal(winner('♥A ♠2 ♥K', '♠'), 1, 'lowest master beats the ace')
	assert.equal(winner('♠2 ♥A ♠3', '♠'), 2, 'highest master wins')
	assert.equal(winner('♦3 ♥A ♠A ♦4', '♣'), 3)
})

test('the last bidder cannot make targets add up to the card count', () => {
	const room = newRoom(3, 3)
	assert.match(game.setTarget(room, 0, 1), /Deal/)
	game.dealCards(room)
	assert.match(game.setTarget(room, 1, 1), /not your turn/)
	assert.match(game.setTarget(room, 0, 4), /0 to 3/)
	assert.match(game.setTarget(room, 0, 1.5), /0 to 3/)
	assert.match(game.setTarget(room, 0, '1'), /0 to 3/)
	assert.equal(game.setTarget(room, 0, 1), null)
	assert.equal(game.setTarget(room, 1, 1), null)
	assert.match(game.setTarget(room, 2, 1), /can't choose 1/)
	assert.equal(room.players[2].target, null)
	assert.equal(game.setTarget(room, 2, 2), null)
	assert.equal(room.currentPlayerIndex, 1, 'player after first bidder leads')
})

test('playCard enforces turns, ownership and following suit', () => {
	const room = newRoom(2, 2)
	game.dealCards(room, deck('♥2 ♠3 ♥A ♣5'))
	assert.match(game.playCard(room, 0, card('♥2')), /target first/)
	game.setTarget(room, 0, 0)
	game.setTarget(room, 1, 1)
	assert.match(game.playCard(room, 0, card('♥2')), /not your turn/)
	assert.match(game.playCard(room, 1, card('♥2')), /don't have/)
	assert.match(game.playCard(room, 1, undefined), /don't have/)
	assert.equal(game.playCard(room, 1, card('♥A')), null)
	assert.match(game.playCard(room, 0, card('♠3')), /follow ♥/)
	assert.equal(game.playCard(room, 0, card('♥2')), null)
	assert.match(game.playCard(room, 1, card('♣5')), /next hand/)
	assert.match(game.dealCards(room), /already dealt/)
})

test('scores a full game, ranks ties equally and can be replayed', () => {
	const room = newRoom(3, 1)
	game.dealCards(room, deck('♥2 ♥3 ♥4'))
	for (const [player, target] of [[0, 0], [1, 0], [2, 0]]) {
		assert.equal(game.setTarget(room, player, target), null)
	}
	assert.match(game.playAgain(room), /not finished/)
	for (const [player, c] of [[1, '♥3'], [2, '♥4'], [0, '♥2']]) {
		assert.equal(game.playCard(room, player, card(c)), null)
	}
	assert.ok(game.trickComplete(room))
	game.finishTrick(room)
	assert.deepEqual(room.players.map((p) => p.fp), [10, 10, 0])
	assert.deepEqual(room.players.map((p) => p.rank), [1, 1, 2])
	assert.equal(room.gameOver, true)
	assert.equal(room.round, 1)
	const made = { target: 0, won: 0, earned: 10, total: 10, helped: false }
	const missed = { target: 0, won: 1, earned: 0, total: 0, helped: false }
	assert.deepEqual(room.history, [
		{ round: 1, results: [made, made, missed] },
	])
	assert.equal(room.lastTrick.winner, 2)
	assert.match(game.dealCards(room), /over/)

	assert.equal(game.playAgain(room), null)
	assert.equal(room.gameOver, false)
	assert.deepEqual(room.players.map((p) => p.fp), [0, 0, 0])
	assert.deepEqual(room.history, [])
})

test('viewFor hides other hands and seat tokens', () => {
	const room = newRoom(2, 2)
	room.players[1].seatToken = 'secret'
	game.dealCards(room, deck('♥2 ♠3 ♥A ♣5'))
	const view = game.viewFor(room, 0)
	assert.equal(view.players[0].hand.length, 2)
	assert.deepEqual(view.players[1].hand, [{ hidden: true }, { hidden: true }])
	assert.ok(!JSON.stringify(view).includes('secret'))
})

test('viewFor describes the phase, the rounds and the blocked target', () => {
	const room = newRoom(2, 2)
	const view = () => game.viewFor(room, 0)
	assert.equal(view().phase, 'lobby')
	assert.deepEqual(view().rounds, [
		{ cards: 2, masterSuit: '♠' },
		{ cards: 1, masterSuit: '♦' },
	])
	game.dealCards(room, deck('♥2 ♠3 ♥A ♣5'))
	assert.equal(view().phase, 'bidding')
	assert.equal(view().forbiddenTarget, null)
	assert.equal(view().firstBidder, 0)
	game.setTarget(room, 0, 0)
	assert.equal(view().forbiddenTarget, 2)
	game.setTarget(room, 1, 1)
	assert.equal(view().phase, 'playing')
	game.playCard(room, 1, card('♥A'))
	assert.equal(view().trickWinner, null)
	game.playCard(room, 0, card('♥2'))
	assert.equal(view().trickWinner, 1)
	game.finishTrick(room)
	game.playCard(room, 1, card('♣5'))
	game.playCard(room, 0, card('♠3'))
	game.finishTrick(room)
	assert.equal(view().phase, 'roundOver')
	assert.equal(view().firstBidder, 1)
})
