// Computer players. Each function gets the same view a person in that seat
// gets from game.viewFor, so a bot can never look at anyone else's cards.

const { VALUES, shuffledDeck, trickWinner } = require('./game')

const rank = (card) => VALUES.indexOf(card.value)

// Rough chance that a card takes a trick against hands we can't see
function winChance(card, { players, playerIndex, masterSuit }) {
	const { hand } = players[playerIndex]
	const opponents = players.length - 1
	const unseen = 52 - hand.length
	const unseenIn = (suit) => 13 - hand.filter((c) => c.suit === suit).length

	const higherInHand = hand.filter(
		(c) => c.suit === card.suit && rank(c) > rank(card)
	).length
	const higherUnseen = 12 - rank(card) - higherInHand
	const dealtShare = Math.min(1, (opponents * hand.length) / unseen)
	const unbeaten = (1 - dealtShare) ** higherUnseen
	if (card.suit === masterSuit) return unbeaten

	// An opponent can also win with a master card if they can't follow suit
	const hasNone = (suit) => (1 - unseenIn(suit) / unseen) ** hand.length
	const canCut = hasNone(card.suit) * (1 - hasNone(masterSuit))
	return unbeaten * (1 - canCut) ** opponents
}

const strength = (hand, view) =>
	hand.reduce((sum, card) => sum + winChance(card, view), 0)

// winChance is only good for comparing cards: it assumes that every higher card
// gets played against yours. So measure what a typical hand scores, because we
// know what that really wins: an equal share of the tricks.
const typicalStrengths = new Map()
function typicalStrength(playerCount, cards) {
	const key = `${playerCount}-${cards}`
	if (!typicalStrengths.has(key)) {
		const samples = 300
		let total = 0
		for (let i = 0; i < samples; i++) {
			const hand = shuffledDeck().slice(0, cards)
			const players = Array(playerCount).fill({ hand })
			total += strength(hand, { players, playerIndex: 0, masterSuit: '♠' })
		}
		typicalStrengths.set(key, total / samples)
	}
	return typicalStrengths.get(key)
}

function chooseTarget(view) {
	const { players, playerIndex } = view
	const { hand } = players[playerIndex]
	const equalShare = hand.length / players.length
	const expected =
		(equalShare * strength(hand, view)) /
		typicalStrength(players.length, hand.length)

	// The last bidder may not make the targets add up to the number of cards
	const others = players.filter((p) => p.target !== null)
	const isLast = others.length === players.length - 1
	const forbidden = isLast
		? hand.length - others.reduce((sum, p) => sum + p.target, 0)
		: null

	return Array.from({ length: hand.length + 1 }, (_, target) => target)
		.filter((target) => target !== forbidden)
		.reduce((best, target) =>
			Math.abs(target - expected) < Math.abs(best - expected)
				? target
				: best
		)
}

function chooseCard(view) {
	const { players, playerIndex, board, firstCard, masterSuit } = view
	const me = players[playerIndex]
	const lead = firstCard?.suit
	const canFollow = me.hand.some((c) => c.suit === lead)
	const legal = me.hand
		.filter((c) => !canFollow || c.suit === lead)
		.sort((a, b) => winChance(a, view) - winChance(b, view))
	const weakest = legal[0]
	const strongest = legal[legal.length - 1]
	const wantsTrick = me.points < me.target

	if (board.length === 0) return wantsTrick ? strongest : weakest

	const isWinning = (card) =>
		trickWinner(
			[...board, { currentPlayerIndex: playerIndex, card }],
			masterSuit
		) === playerIndex
	const winning = legal.filter(isWinning)
	const losing = legal.filter((c) => !isWinning(c))
	const playsLast = board.length === players.length - 1

	if (wantsTrick) {
		if (winning.length === 0) return weakest
		// Nobody can answer the last card, so win as cheaply as possible
		return playsLast ? winning[0] : winning[winning.length - 1]
	}
	// Get rid of the most dangerous card that doesn't win
	if (losing.length > 0) return losing[losing.length - 1]
	return playsLast ? strongest : weakest
}

module.exports = { chooseTarget, chooseCard }
