const test = require('node:test')
const assert = require('node:assert/strict')
const game = require('../game')
const bot = require('../bot')

const card = (text) => ({ suit: text[0], value: text.slice(1) })
const deck = (text) => text.split(' ').map(card)

// Repeatable "random" numbers, so these tests always play the same games
function seeded(seed) {
	return () => {
		seed = (seed * 1103515245 + 12345) % 2147483648
		return seed / 2147483648
	}
}

function randomDeck(random) {
	const cards = ['♠', '♦', '♣', '♥'].flatMap((suit) =>
		game.VALUES.map((value) => ({ id: suit + value, suit, value }))
	)
	return cards
		.map((c) => [random(), c])
		.sort((a, b) => a[0] - b[0])
		.map(([, c]) => c)
}

// Makes one move for whoever's turn it is, checking the rules accept it
function move(room, random, isBot) {
	const index = room.currentPlayerIndex
	const view = game.viewFor(room, index)
	const me = view.players[index]
	if (isBot(index)) {
		const error =
			me.target === null
				? game.setTarget(room, index, bot.chooseTarget(view))
				: game.playCard(room, index, bot.chooseCard(view))
		assert.equal(error, null)
		return
	}
	const options = me.target === null ? me.hand.length + 1 : me.hand.length
	let pick = Math.floor(random() * options)
	const attempt = () =>
		me.target === null
			? game.setTarget(room, index, pick)
			: game.playCard(room, index, me.hand[pick])
	while (attempt() !== null) pick = (pick + 1) % options
}

function playGame(random, count, numCards, isBot) {
	const playerNames = Array(count).fill('x')
	const { room } = game.createRoom({ playerNames, numCards }, 'r')
	const stats = { rounds: 0, hits: 0 }
	while (!room.gameOver) {
		game.dealCards(room, randomDeck(random))
		const { round } = room
		while (room.round === round && !room.gameOver) {
			const before = room.players.map((p) => p.fp)
			while (!game.trickComplete(room)) move(room, random, isBot)
			game.finishTrick(room)
			if (room.round !== round || room.gameOver) {
				stats.rounds += count
				room.players.forEach((p, i) => {
					if (p.fp > before[i]) stats.hits++
				})
			}
		}
	}
	return { room, stats }
}

test('bots only make legal moves, for every table size', () => {
	const random = seeded(1)
	for (let count = 2; count <= 6; count++) {
		const most = Math.floor(52 / count)
		for (const numCards of [1, 5, Math.min(most, 13), most]) {
			for (let i = 0; i < 5; i++) {
				playGame(random, count, numCards, () => true)
			}
		}
	}
})

test('bots clearly beat players who move at random', () => {
	const random = seeded(2)
	let bots = 0
	let others = 0
	for (let i = 0; i < 200; i++) {
		const { room } = playGame(random, 4, 7, (index) => index % 2 === 0)
		room.players.forEach((p, index) => {
			if (index % 2 === 0) bots += p.fp
			else others += p.fp
		})
	}
	assert.ok(bots > others * 1.5, `bots ${bots}, random players ${others}`)
})

test('bots win cheaply when they need a trick and duck when they do not', () => {
	const play = (target) => {
		const { room } = game.createRoom(
			{ playerNames: ['Bot', 'B'], numCards: 3 },
			'r'
		)
		game.dealCards(room, deck('♥3 ♥10 ♥A ♥9 ♦2 ♦3'))
		game.setTarget(room, 0, target)
		game.setTarget(room, 1, 0)
		game.playCard(room, 1, card('♥9'))
		const { suit, value } = bot.chooseCard(game.viewFor(room, 0))
		return suit + value
	}
	assert.equal(play(1), '♥10')
	assert.equal(play(0), '♥3')
})

module.exports = { playGame, seeded }
