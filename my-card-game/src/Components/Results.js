import React from 'react'
import { FaCheck, FaTimes } from 'react-icons/fa'
import { Suit } from './cards'
import { Avatar } from './ui'
import { standings } from './Scorecard'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

function myHeadline({ target, won, earned }) {
	if (earned > 0) return `You made it! +${earned} points`
	const off = Math.abs(won - target)
	return `Missed by ${off}, no points this round`
}

export const RoundResult = ({ view, onNext }) => {
	const { players, playerIndex, history, rounds, round } = view
	const { results, round: finished } = history[history.length - 1]
	const next = rounds[round - 1]
	return (
		<section className="result" aria-label={`Round ${finished} result`}>
			<h2>{myHeadline(results[playerIndex])}</h2>
			<ul>
				{results.map(({ target, won, earned, total }, i) => (
					<li key={i} className={earned > 0 ? 'made' : 'missed'}>
						<Avatar player={players[i]} index={i} />
						<strong>{players[i].name}</strong>
						<span>
							Won {won} of {target}
						</span>
						<b>
							{earned > 0 ? <FaCheck /> : <FaTimes />}
							{earned > 0 ? `+${earned}` : '0'}
						</b>
						<em>{total}</em>
					</li>
				))}
			</ul>
			<button className="primary" onClick={onNext} autoFocus>
				Deal round {round}
			</button>
			<p>
				Next: {plural(next.cards, 'card')} each, master suit{' '}
				<Suit suit={next.masterSuit} label />
			</p>
		</section>
	)
}

export const FinalResult = ({ view, onAgain, onLeave, onStats }) => {
	const { players, playerIndex, history } = view
	const winners = players.filter((p) => p.rank === 1)
	const iWon = players[playerIndex].rank === 1
	const names = winners.map((p) => p.name).join(' and ')
	const exact = (seat) =>
		history.filter((h) => h.results[seat].earned > 0).length

	return (
		<section className="result final" aria-label="Final result">
			{iWon && (
				<div className="confetti" aria-hidden="true">
					{Array.from({ length: 24 }, (_, i) => (
						<i key={i} style={{ '--i': i }} />
					))}
				</div>
			)}
			<h2>
				{winners.length > 1
					? `It's a tie: ${names}`
					: iWon
					? 'You win!'
					: `${names} wins`}
			</h2>
			<ol className="podium">
				{standings(players)
					.slice(0, 3)
					.map(({ player, index }) => (
						<li key={index} className={`rank-${player.rank}`}>
							<Avatar player={player} index={index} />
							<strong>{player.name}</strong>
							<b>{player.fp}</b>
							<span>
								{exact(index)} of {history.length} bids hit
							</span>
						</li>
					))}
			</ol>
			<div className="actions">
				<button className="primary" onClick={onAgain} autoFocus>
					Play again
				</button>
				<button className="secondary" onClick={onLeave}>
					Back to start
				</button>
			</div>
			<button className="quiet" onClick={onStats}>
				Your stats
			</button>
		</section>
	)
}
