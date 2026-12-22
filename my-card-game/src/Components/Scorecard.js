import React from 'react'
import { Suit } from './cards'
import { Avatar } from './ui'

// Best score first. Before the first round ends everyone is level.
export const standings = (players) =>
	players
		.map((player, index) => ({ player, index }))
		.sort((a, b) => b.player.fp - a.player.fp)

const Scorecard = ({ view }) => {
	const { players, playerIndex, rounds, round, history, phase } = view
	const best = Math.max(1, ...players.map((p) => p.fp))
	const live = phase === 'bidding' || phase === 'playing'

	const cell = (roundIndex, seat) => {
		const result = history[roundIndex]?.results[seat]
		if (result) {
			const made = result.earned > 0
			return (
				<td key={seat} className={made ? 'made' : 'missed'}>
					<b>{made ? `+${result.earned}` : '0'}</b>
					<small>
						{result.won} of {result.target}
					</small>
				</td>
			)
		}
		const player = players[seat]
		if (live && roundIndex === round - 1 && player.target !== null) {
			return (
				<td key={seat} className="live">
					<b>…</b>
					<small>
						{player.points} of {player.target}
					</small>
				</td>
			)
		}
		return <td key={seat} />
	}

	return (
		<div className="scorecard">
			<ol className="standings">
				{standings(players).map(({ player, index }) => (
					<li
						key={index}
						className={index === playerIndex ? 'me' : ''}
					>
						<Avatar player={player} index={index} />
						<span className="standing-name">
							{player.name}
							{index === playerIndex &&
								player.name !== 'You' &&
								' (you)'}
						</span>
						<b>{player.fp}</b>
						<span className="bar">
							<i
								className={`seat-${index}`}
								style={{ width: `${(100 * player.fp) / best}%` }}
							/>
						</span>
					</li>
				))}
			</ol>

			<table>
				<caption>
					Points each round, with tricks won of the target
				</caption>
				<thead>
					<tr>
						<th scope="col">Cards</th>
						{players.map((player, index) => (
							<th scope="col" key={index} title={player.name}>
								<Avatar player={player} index={index} />
								<span className="sr-only">{player.name}</span>
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rounds.map(({ cards, masterSuit }, i) => (
						<tr
							key={cards}
							className={i === round - 1 ? 'current' : ''}
						>
							<th scope="row">
								<span>
									{cards} <Suit suit={masterSuit} label />
								</span>
							</th>
							{players.map((_, seat) => cell(i, seat))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}

export default Scorecard
