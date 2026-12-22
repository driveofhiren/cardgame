import React from 'react'
import Invite from './Invite'
import Seats from './Seats'
import { TurnLimit } from './TurnClock'

const Lobby = ({ game, onLeave }) => {
	const { players, roomId, totalRounds } = game.view
	const empty = players.filter((p) => !p.clientId && !p.isBot).length

	const start = () => {
		if (empty > 0) game.send('fillWithBots')
		game.send('dealCards')
	}

	return (
		<main className="lobby">
			<div className="panel">
				<Invite roomId={roomId} />

				<Seats view={game.view} />

				<TurnLimit game={game} />

				<button className="primary" onClick={start}>
					{empty === 0
						? 'Start the game'
						: `Start with ${empty} computer${empty > 1 ? 's' : ''}`}
				</button>
				<p className="explain">
					{totalRounds} round{totalRounds > 1 ? 's' : ''}. Friends who join
					late take over a computer's seat.
				</p>
				{game.notice && (
					<p className="notice" role="alert" key={game.notice.id}>
						{game.notice.text}
					</p>
				)}
				{!game.online && (
					<p className="notice calm" role="status">
						Connection lost. Reconnecting…
					</p>
				)}
				<button className="quiet" onClick={onLeave}>
					Leave room
				</button>
			</div>
		</main>
	)
}

export default Lobby
