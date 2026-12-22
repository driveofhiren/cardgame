import React from 'react'
import { Avatar } from './ui'

// Everyone in the room: who joined, which seats are free or played by computers
const Seats = ({ view }) => {
	const { players, playerIndex, phase } = view

	const role = (player, index) => {
		if (index === playerIndex) return 'You'
		if (player.isBot) {
			return player.clientId ? 'Computer plays for them' : 'Computer'
		}
		if (player.clientId) return 'Joined'
		return phase === 'lobby' ? 'Waiting…' : 'Left'
	}

	return (
		<ul className="room-seats" aria-label="Players in this room">
			{players.map((player, index) => {
				const isEmpty =
					phase === 'lobby' && !player.clientId && !player.isBot
				return (
					<li key={index} className={isEmpty ? 'empty' : ''}>
						{isEmpty ? (
							<span className="avatar" />
						) : (
							<Avatar player={player} index={index} />
						)}
						<strong>{isEmpty ? 'Empty seat' : player.name}</strong>
						<span>{role(player, index)}</span>
					</li>
				)
			})}
		</ul>
	)
}

export default Seats
