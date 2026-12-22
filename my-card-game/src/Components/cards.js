import React from 'react'

export const SUIT_NAMES = {
	'♠': 'spades',
	'♥': 'hearts',
	'♦': 'diamonds',
	'♣': 'clubs',
}

const COURT_NAMES = { A: 'Ace', K: 'King', Q: 'Queen', J: 'Jack' }

const PATHS = {
	'♠': 'M12 1.5c4.6 4.6 9 7.6 9 12a4.6 4.6 0 0 1-7.7 3.4c.2 2 .9 3.9 2.2 5.6h-7c1.3-1.7 2-3.6 2.2-5.6A4.6 4.6 0 0 1 3 13.5c0-4.4 4.4-7.4 9-12z',
	'♥': 'M12 21.5C5.5 16.3 2 12.7 2 8.3A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 10 2.3c0 4.4-3.5 8-10 13.2z',
	'♦': 'M12 1.5 20 12l-8 10.5L4 12z',
	'♣': 'M12 1.5a4.7 4.7 0 0 1 3.9 7.3 4.7 4.7 0 1 1-2.6 8.2c.2 2 .9 3.8 2.2 5.5h-7c1.3-1.7 2-3.5 2.2-5.5a4.7 4.7 0 1 1-2.6-8.2A4.7 4.7 0 0 1 12 1.5z',
}

// Drawn, because phones turn the ♥ character into an emoji
export const Suit = ({ suit, label }) => (
	<svg
		className={`suit ${SUIT_NAMES[suit]}`}
		viewBox="0 0 24 24"
		{...(label
			? { role: 'img', 'aria-label': SUIT_NAMES[suit] }
			: { 'aria-hidden': true })}
	>
		<path d={PATHS[suit]} />
	</svg>
)

export const cardName = ({ suit, value }) =>
	`${COURT_NAMES[value] ?? value} of ${SUIT_NAMES[suit]}`

export const PlayingCard = ({ card, className = '' }) => {
	const court = 'KQJ'.includes(card.value)
	return (
		<span
			className={`card ${SUIT_NAMES[card.suit]} ${className}`}
			role="img"
			aria-label={cardName(card)}
		>
			<span className="card-index">
				{card.value}
				<Suit suit={card.suit} />
			</span>
			<span className={`card-face ${court ? 'court' : ''}`}>
				{court ? card.value : <Suit suit={card.suit} />}
			</span>
		</span>
	)
}
