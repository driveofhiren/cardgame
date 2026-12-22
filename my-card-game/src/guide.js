// Plain-language guidance for the table: whose turn it is and what to do.
import { SUIT_NAMES, cardName } from './Components/cards'

const isAway = (player) => !player.clientId && !player.isBot

// Cards I'm allowed to play right now
export function playable(view, card) {
	const { phase, players, playerIndex, currentPlayerIndex, firstCard } = view
	if (phase !== 'playing' || currentPlayerIndex !== playerIndex) return false
	if (view.trickWinner !== null || players[playerIndex].isBot) return false
	const { hand } = players[playerIndex]
	return (
		!firstCard ||
		card.suit === firstCard.suit ||
		!hand.some((c) => c.suit === firstCard.suit)
	)
}

// Bids stay on show until the first card, so the last ones can be read too
export const showsBids = (view) =>
	view.phase === 'bidding' ||
	(view.phase === 'playing' && view.board.length === 0 && !view.lastTrick)

export function statusText(view, hint) {
	const { phase, players, playerIndex, currentPlayerIndex, firstCard } = view
	const mine = currentPlayerIndex === playerIndex
	const { name } = players[currentPlayerIndex]
	const covered = players[playerIndex].isBot

	if (view.trickWinner !== null) {
		return view.trickWinner === playerIndex
			? 'You win the trick'
			: `${players[view.trickWinner].name} wins the trick`
	}
	if (mine && covered) return 'The computer is playing for you'
	if (!mine) {
		if (isAway(players[currentPlayerIndex])) return `${name} is away`
		if (phase === 'bidding') return `${name} is bidding`
		return showsBids(view)
			? `All bids are in, ${name} starts`
			: `${name} is playing`
	}
	if (hint?.card) return `Try the ${cardName(hint.card)}`
	if (phase === 'bidding') return 'Your turn to bid'
	if (!firstCard) return 'Your turn: lead any card'
	const suit = SUIT_NAMES[firstCard.suit]
	const canFollow = players[playerIndex].hand.some(
		(c) => c.suit === firstCard.suit
	)
	return canFollow
		? `Your turn: follow with ${suit}`
		: `Your turn: no ${suit}, so play anything`
}

// How a player is doing against their target: { text, state }
export function progress(view, index) {
	const { target, points, hand } = view.players[index]
	if (target === null) return { text: '', state: 'open' }
	const need = target - points
	const inPlay = view.board.some((play) => play.currentPlayerIndex === index)
	// A finished trick is already decided, even while it is still on the table
	const left = hand.length + (inPlay && view.trickWinner === null ? 1 : 0)
	if (need < 0) return { text: `${-need} too many`, state: 'missed' }
	if (need > left && view.trickWinner !== index) {
		return { text: 'Your bid is out of reach', state: 'missed' }
	}
	if (need === 0) {
		return {
			text: left > 0 ? 'Bid reached, win no more' : 'Bid reached',
			state: 'made',
		}
	}
	return { text: `Win ${need} more`, state: 'open' }
}

// Seats in the order they bid this round
export const bidOrder = ({ players, firstBidder }) =>
	players.map((_, i) => (firstBidder + i) % players.length)

// How the bids made so far compare with the tricks there are to win
export function bidSummary({ players, numCards }) {
	const made = players.filter((p) => p.target !== null)
	const total = made.reduce((sum, p) => sum + p.target, 0)
	const tricks = `${numCards} trick${numCards > 1 ? 's' : ''}`
	if (made.length === 0) return `Nobody has bid yet, ${tricks} to win`
	if (made.length === players.length) return `All bids: ${total} for ${tricks}`
	const free = numCards - total
	return free > 0
		? `${total} of ${tricks} bid, ${free} left`
		: `${total} bid for ${tricks}, none left`
}

export const awayPlayers = (view) => view.players.filter(isAway)
