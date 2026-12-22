import React, { useState, useEffect, useRef } from 'react'
import './Card.css'
import './Default.css'
import { Card } from './Card'
import { Setup } from './Setup'
import 'bootstrap/dist/css/bootstrap.min.css'
import { FaPencilAlt, FaCheck } from 'react-icons/fa'
import Scoreboard from './Scoreboard'
import RenderBoard from './RenderBoard'
import InviteButton from './InviteButton'
import { connect } from '../connection'

export const Deck = () => {
	const [gameState, setGameState] = useState(null)
	const [online, setOnline] = useState(false)
	const [error, setError] = useState(null)
	const [target, setTarget] = useState('')
	const [showRules, setShowRules] = useState(false)
	const [editingName, setEditingName] = useState(false)
	const [newName, setNewName] = useState('')
	const connection = useRef(null)

	useEffect(() => {
		connection.current = connect((data) => {
			if (data.players) {
				setGameState(data)
				setError(null)
			} else if (data.action === 'error') {
				setError(data.message)
			} else if (data.action === 'seatLost') {
				setGameState(null)
				setError(data.message)
			}
		}, setOnline)
		return () => connection.current.close()
	}, [])

	const sendMessage = (action) => {
		setError(null)
		connection.current.send(action)
	}

	const enterRoom = (message) => {
		setError(null)
		connection.current.enter(message)
	}

	const leaveGame = () => {
		connection.current.leave()
		setGameState(null)
		setError(null)
	}

	if (!gameState) {
		return <Setup onStartGame={enterRoom} online={online} error={error} />
	}

	const { players, playerIndex, currentPlayerIndex, roomId } = gameState
	const me = players[playerIndex]
	const currentPlayer = players[currentPlayerIndex]
	const isMyTurn = playerIndex === currentPlayerIndex
	const trickComplete = gameState.board.length === players.length
	const cardsDealt = gameState.masterSuit !== null
	const bidding = players.some((p) => p.target === null)
	const isEmpty = (player) => !player.clientId && !player.isBot
	const emptySeats = players.filter(isEmpty).length

	const statusText = () => {
		if (!online) return 'Connection lost. Reconnecting…'
		if (gameState.gameOver) return null
		if (!cardsDealt) {
			return emptySeats > 0
				? `Waiting for ${emptySeats} more player${
						emptySeats > 1 ? 's' : ''
				  } to join`
				: `Ready to deal round ${gameState.round}`
		}
		if (trickComplete) return null
		if (isEmpty(currentPlayer)) {
			return `Waiting for ${currentPlayer.name} to come back`
		}
		if (bidding) {
			return isMyTurn
				? 'Your turn: set your target'
				: `${currentPlayer.name} is choosing a target`
		}
		return isMyTurn
			? 'Your turn: play a card'
			: `${currentPlayer.name} is playing`
	}

	const resultText = () => {
		const winners = players.filter((p) => p.rank === 1)
		const names = winners.map((p) => p.name).join(', ')
		return winners.length > 1
			? `It's a tie! The winners are ${names} with ${winners[0].fp} points`
			: `The winner is ${names} with ${winners[0].fp} points!`
	}

	const canPlayCard = (card) => {
		if (!isMyTurn || bidding || trickComplete) return false
		const lead = gameState.firstCard?.suit
		return (
			!lead || card.suit === lead || !me.hand.some((c) => c.suit === lead)
		)
	}

	const handleSetTarget = (e) => {
		e.preventDefault()
		sendMessage({ action: 'setTarget', target: Number(target) })
		setTarget('')
	}

	const handleNameChange = (e) => {
		e.preventDefault()
		if (newName.trim()) {
			sendMessage({ action: 'updatePlayerName', newName })
		}
		setEditingName(false)
	}

	const startEditing = () => {
		setNewName(me.name)
		setEditingName(true)
	}

	const renderTargetSetting = () => {
		if (!cardsDealt || !isMyTurn || me.target !== null) return null
		return (
			<form className="text-center mt-4" onSubmit={handleSetTarget}>
				<h5 className="text-warning mb-3">
					{me.name}, Set Your Target:
				</h5>
				<div className="d-inline-flex align-items-center">
					<input
						type="number"
						aria-label="Target"
						value={target}
						onChange={(e) => setTarget(e.target.value)}
						min="0"
						max={me.hand.length}
						required
						className="form-control form-control-lg me-2"
						style={{ width: '100px' }}
						autoFocus
					/>
					<button className="btn btn-lg btn-danger">Set Target</button>
				</div>
			</form>
		)
	}

	const renderMyHand = () => (
		<div className="player-container">
			<div className="player-name-container">
				{editingName ? (
					<form
						className="edit-name-container"
						onSubmit={handleNameChange}
					>
						<input
							type="text"
							aria-label="Your name"
							value={newName}
							onChange={(e) => setNewName(e.target.value)}
							maxLength="20"
							className="name-input"
							autoFocus
						/>
						<button className="save-icon" title="Save Name">
							<FaCheck />
						</button>
					</form>
				) : (
					<>
						<h4 className="player-name">{me.name}</h4>
						<button
							onClick={startEditing}
							className="edit-icon"
							title="Edit Name"
						>
							<FaPencilAlt />
						</button>
					</>
				)}
			</div>

			<div className="hand">
				{me.hand.map((card) => (
					<button
						key={card.id}
						className="card-button"
						onClick={() => sendMessage({ action: 'playCard', card })}
						disabled={!canPlayCard(card)}
						style={{ opacity: canPlayCard(card) ? 1 : 0.5 }}
					>
						<Card suit={card.suit} value={card.value} />
					</button>
				))}
			</div>
		</div>
	)

	return (
		<div className="container-fluid">
			{gameState.gameOver && (
				<div className="alert alert-success text-center">
					<h4>{resultText()}</h4>
					<button
						className="btn btn-primary me-2"
						onClick={() => sendMessage({ action: 'playAgain' })}
					>
						Play Again
					</button>
					<button
						className="btn btn-outline-secondary"
						onClick={leaveGame}
					>
						Leave Room
					</button>
				</div>
			)}

			<div className="grid-container">
				{/* Left column */}
				<div className="players-hand-column">
					<p
						className={`turn-status ${
							online && cardsDealt && isMyTurn ? 'my-turn' : ''
						}`}
						role="status"
					>
						{statusText()}
					</p>
					{error && (
						<p className="game-error" role="alert">
							{error}
						</p>
					)}
					{renderMyHand()}
					{renderTargetSetting()}
					<RenderBoard gameState={gameState} />
				</div>

				{/* Right column */}
				<div className="other-things-column">
					<div className="room-info">
						<h3>Room ID: {roomId}</h3>
						{emptySeats > 0 && !gameState.gameOver && (
							<div className="empty-seat-actions">
								<InviteButton roomId={roomId} />
								<button
									className="btn btn-outline-light btn-sm"
									onClick={() =>
										sendMessage({ action: 'fillWithBots' })
									}
								>
									Fill empty seats with computers
								</button>
							</div>
						)}
					</div>

					{gameState.masterSuit && (
						<div className="master-suit">
							<Card value={null} suit={gameState.masterSuit} />
							<span>Master suit</span>
						</div>
					)}

					<div className="text-center">
						{!cardsDealt && !gameState.gameOver && (
							<button
								className="btn btn-primary deal-button"
								onClick={() => sendMessage({ action: 'dealCards' })}
							>
								Deal Cards
							</button>
						)}
						<div
							id="labels"
							className="d-flex flex-column align-items-center"
						>
							<div className="mt-3">
								<h2>Scoreboard</h2>
							</div>
							<h6>
								Round {gameState.round}/{gameState.totalRounds}
							</h6>
							<Scoreboard gameState={gameState} />
							<button onClick={() => setShowRules(!showRules)}>
								{showRules ? 'Hide Rules' : 'Show Rules'}
							</button>
							{showRules && (
								<div
									className={`rules-panel ${
										showRules ? 'open' : ''
									}`}
								>
									<div className="rules-content">
										<h1>Judgement - Game Rules</h1>

										<section>
											<p>
												The objective of{' '}
												<strong>Judgement</strong> is to
												earn points by predicting the
												number of rounds you can win.
												Points are awarded based on how
												close your prediction (target)
												is to your actual performance.
											</p>
										</section>

										<section>
											<h2>Setting Targets</h2>
											<ul>
												<li>
													At the start of the game,
													players are dealt a hand of
													cards. Each player sets a
													target for how many rounds
													they believe they can
													win.{' '}
												</li>
												<li>
													Players take turns setting a
													target. The last player to
													set a target cannot choose a
													number that would make the
													sum equal to the total
													number of cards.
												</li>
											</ul>
										</section>

										<section>
											<h2>Playing Cards</h2>
											<ul>
												<li>
													Players play one card per
													round. The first card played
													in each round determines the
													lead suit.
												</li>
												<li>
													Players must follow the lead
													suit if possible. If not,
													they can play any card.
												</li>
												<li>
													If no lead suit exists, the
													first player to play chooses
													any card.
												</li>
											</ul>
										</section>

										<section>
											<h2>Master Suit</h2>
											<p>
												A <strong>Master Suit</strong>{' '}
												is automatically selected at the
												start of each round and is
												stronger than the other suits.
											</p>
										</section>

										<section>
											<h2>Winning a Round</h2>
											<p>
												The player who plays the
												highest-ranked card of the lead
												suit earns CP, unless a card
												from the Master Suit is played.
											</p>
										</section>

										<section>
											<h2>Scoring</h2>
											<ul>
												<li>
													If a player wins exactly the
													number they predicted, they
													score points equal to their
													target, plus a bonus of 10
													points.
												</li>
												<li>
													Players are ranked based on
													their total points at the
													end of the game.
												</li>
											</ul>
										</section>

										<section>
											<h2>End of the Game</h2>
											<p>
												The game continues until the
												number of cards per hand
												decreases to 1. Ties are
												possible.
											</p>
										</section>
									</div>
								</div>
							)}
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}
