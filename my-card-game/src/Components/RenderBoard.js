import React from 'react'
import { Card } from './Card'

const RenderBoard = ({ gameState }) => {
	return (
		<div className="board-container">
			<div className="board">
				{gameState.board.map((play) => (
					<div key={play.currentPlayerIndex} className="card-container">
						<div className="player-name-small">
							{gameState.players[play.currentPlayerIndex].name}
						</div>
						<Card suit={play.card.suit} value={play.card.value} />
					</div>
				))}
			</div>
		</div>
	)
}

export default RenderBoard
