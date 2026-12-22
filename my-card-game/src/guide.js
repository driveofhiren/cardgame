// Plain-language guidance for the table: whose turn it is and what to do.
import { SUIT_NAMES, cardName } from './Components/cards'

const isAway = (player) => !player.clientId && !player.isBot

// Cards I'm allowed to play right now
export function playable(view, card) {
	const { phase, players, playerIndex, currentPlayerIndex, firstCard } = view
	if (phase !== 'playing' || currentPlayerIndex !== playerIndex) return false
	if (view.trickWinner !== null) return false
	const { hand } = players[playerIndex]
	return (
		!firstCard ||
		card.suit === firstCard.suit ||
		!hand.some((c) => c.suit === firstCard.suit)
	)
}

export function statusText(view, hint) {
	const { phase, players, playerIndex, currentPlayerIndex, firstCard } = view
	const mine = currentPlayerIndex === playerIndex
	const { name } = players[currentPlayerIndex]

	if (view.trickWinner !== null) {
		return view.trickWinner === playerIndex
			? 'You win the trick'
			: `${players[view.trickWinner].name} wins the trick`
	}
	if (!mine) {
		if (isAway(players[currentPlayerIndex])) return `${name} is away`
		return phase === 'bidding'
			? `${name} is choosing a target`
			: `${name} is playing`
	}
	if (hint?.card) return `Try the ${cardName(hint.card)}`
	if (phase === 'bidding') return 'Your turn: set your target'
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
		return { text: 'Target out of reach', state: 'missed' }
	}
	if (need === 0) {
		return {
			text: left > 0 ? 'On target, win no more' : 'Target reached',
			state: 'made',
		}
	}
	return { text: `Win ${need} more`, state: 'open' }
}

export const awayPlayers = (view) => view.players.filter(isAway)
