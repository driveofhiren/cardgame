import React, { useEffect, useRef, useState } from 'react'
import {
	FaBars,
	FaHistory,
	FaRegLightbulb,
	FaRegSmile,
	FaTrophy,
} from 'react-icons/fa'
import { PlayingCard, Suit, SUIT_NAMES, cardName } from './cards'
import { Avatar, Dialog } from './ui'
import { FinalResult, RoundResult } from './Results'
import Scorecard from './Scorecard'
import { awayPlayers, playable, progress, statusText } from '../guide'
import { play } from '../sound'

const REACTIONS = ['👏', '😂', '😮', '😭', '🔥', '🤞']

// Seats go clockwise from me at the bottom. x and y run from -1 to 1.
function place(view, index) {
	const count = view.players.length
	const steps = (index - view.playerIndex + count) % count
	const angle = Math.PI / 2 + (2 * Math.PI * steps) / count
	return { x: Math.cos(angle).toFixed(3), y: Math.sin(angle).toFixed(3) }
}
const placeStyle = ({ x, y }) => ({ '--x': x, '--y': y })

const Seat = ({ view, index, reaction }) => {
	const player = view.players[index]
	const active = view.trickWinner === null && view.currentPlayerIndex === index
	const { state } = progress(view, index)
	const away = !player.clientId && !player.isBot
	return (
		<li
			className={`seat ${active ? 'active' : ''} ${away ? 'away' : ''}`}
			style={placeStyle(place(view, index))}
			aria-current={active || undefined}
		>
			<Avatar player={player} index={index} />
			<span className="seat-name">{player.name}</span>
			<span className={`tally ${state}`}>
				{away
					? 'Away'
					: player.target === null
					? active
						? 'Thinking…'
						: 'No target'
					: `${player.points} of ${player.target}`}
			</span>
			{reaction && (
				<span className="reaction" key={reaction.id}>
					{reaction.emoji}
				</span>
			)}
		</li>
	)
}

const Board = ({ view, reactions }) => {
	const { board, trickWinner, masterSuit, players, playerIndex } = view
	const winner = trickWinner === null ? null : place(view, trickWinner)
	return (
		<div className="table">
			<div className={`centre ${SUIT_NAMES[masterSuit]}`}>
				<Suit suit={masterSuit} />
				{board.length === 0 && <span>beats every suit</span>}
			</div>
			<ul className="seats" aria-label="Other players">
				{players.map(
					(_, index) =>
						index !== playerIndex && (
							<Seat
								key={index}
								view={view}
								index={index}
								reaction={reactions[index]}
							/>
						)
				)}
			</ul>
			<ul
				className={`board ${winner ? 'done' : ''}`}
				aria-label="Cards on the table"
				style={winner ? { '--wx': winner.x, '--wy': winner.y } : undefined}
			>
				{board.map(({ card, currentPlayerIndex: seat }) => (
					<li
						key={card.id}
						className={seat === trickWinner ? 'winner' : ''}
						style={placeStyle(place(view, seat))}
					>
						<PlayingCard card={card} />
						<span className="sr-only">from {players[seat].name}</span>
					</li>
				))}
			</ul>
			{reactions[playerIndex] && (
				<span className="reaction mine" key={reactions[playerIndex].id}>
					{reactions[playerIndex].emoji}
				</span>
			)}
		</div>
	)
}

const BidPanel = ({ view, hint, onHint, onBid }) => {
	const { players, numCards, forbiddenTarget } = view
	const [picked, setPicked] = useState(null)
	const choice = picked ?? hint?.target ?? null
	const total = players.reduce((sum, p) => sum + (p.target ?? 0), 0)
	return (
		<form
			className="bid-panel"
			onSubmit={(e) => {
				e.preventDefault()
				onBid(choice)
			}}
		>
			<p>
				How many of the {numCards} trick{numCards > 1 ? 's' : ''} will you
				win? <span>Targets so far add up to {total}.</span>
			</p>
			<div className="bids" role="radiogroup" aria-label="Your target">
				{Array.from({ length: numCards + 1 }, (_, n) => (
					<button
						key={n}
						type="button"
						role="radio"
						aria-checked={choice === n}
						disabled={n === forbiddenTarget}
						className="bid"
						onClick={() => setPicked(n)}
					>
						{n}
					</button>
				))}
			</div>
			{forbiddenTarget !== null && (
				<p className="blocked">
					You bid last, so you can't choose {forbiddenTarget}: targets may
					not add up to {numCards}.
				</p>
			)}
			<div className="actions">
				<button type="button" className="secondary" onClick={onHint}>
					<FaRegLightbulb /> Suggest
				</button>
				<button className="primary" disabled={choice === null}>
					{choice === null ? 'Pick a number' : `Set target: ${choice}`}
				</button>
			</div>
		</form>
	)
}

const Hand = ({ view, hint, onPlay }) => {
	const { hand } = view.players[view.playerIndex]
	// Long hands take two rows on a phone, so every card is easy to tap
	const half = hand.length > 8 ? Math.ceil(hand.length / 2) : hand.length
	const rows = [hand.slice(0, half), hand.slice(half)]
	const canPlay = hand.map((card) => playable(view, card))
	const myTurn = canPlay.includes(true)
	return (
		<div
			className={`hand ${view.phase === 'bidding' ? 'dealing' : ''}`}
			role="group"
			aria-label="Your cards"
		>
			{rows.map(
				(row, r) =>
					row.length > 0 && (
						<ul key={r}>
							{row.map((card, c) => {
								const i = r * half + c
								const hinted =
									hint?.card?.suit === card.suit &&
									hint.card.value === card.value
								return (
									<li key={card.id} style={{ '--i': i }}>
										<button
											className={`hand-card ${
												myTurn && !canPlay[i] ? 'dimmed' : ''
											} ${hinted ? 'hinted' : ''}`}
											aria-label={cardName(card)}
											disabled={!canPlay[i]}
											onClick={() => onPlay(card)}
										>
											<PlayingCard card={card} />
										</button>
									</li>
								)
							})}
						</ul>
					)
			)}
		</div>
	)
}

const LastTrick = ({ view, onClose }) => (
	<Dialog title="Last trick" onClose={onClose}>
		<div className="last-trick">
			{view.lastTrick.board.map(({ card, currentPlayerIndex: seat }) => (
				<div key={card.id} className={seat === view.lastTrick.winner ? 'winner' : ''}>
					<PlayingCard card={card} />
					{view.players[seat].name}
				</div>
			))}
		</div>
		<p>
			{view.lastTrick.winner === view.playerIndex
				? 'You won it.'
				: `${view.players[view.lastTrick.winner].name} won it.`}
		</p>
	</Dialog>
)

// Plays a sound for whatever changed since the last view
function useSounds(view) {
	const last = useRef(null)
	useEffect(() => {
		const before = last.current
		last.current = view
		if (!before) return
		const me = view.playerIndex
		const waitsForMe = (v) =>
			['bidding', 'playing'].includes(v.phase) &&
			v.trickWinner === null &&
			v.currentPlayerIndex === me
		if (view.history.length > before.history.length) {
			const { results } = view.history[view.history.length - 1]
			play(results[me].earned > 0 ? 'made' : 'missed')
		} else if (view.trickWinner === me && before.trickWinner === null) {
			play('trick')
		} else if (waitsForMe(view) && !waitsForMe(before)) {
			play('turn')
		} else if (view.board.length > before.board.length) {
			play('card')
		}
	}, [view])
}

const Table = ({ game, onMenu, onLeave }) => {
	const { view, mode, hint, notice, reactions, send } = game
	const [panel, setPanel] = useState(null) // 'score', 'last' or 'react'
	useSounds(view)

	const { phase, players, playerIndex, round, totalRounds, masterSuit } = view
	const live = phase === 'bidding' || phase === 'playing'
	const myTurn =
		live && view.trickWinner === null && view.currentPlayerIndex === playerIndex
	const myBid = myTurn && phase === 'bidding'
	const me = players[playerIndex]
	const mine = progress(view, playerIndex)
	const away = awayPlayers(view)
	const wanted = players.reduce((sum, p) => sum + (p.target ?? 0), 0)

	useEffect(() => {
		document.title = myTurn ? 'Your turn! Judgement' : 'Judgement'
		return () => {
			document.title = 'Judgement'
		}
	}, [myTurn])

	return (
		<div className={`game ${live ? 'live' : 'over'}`}>
			<main className="play">
				<header className="topbar">
					<button
						className="icon-button"
						aria-label="Menu"
						onClick={onMenu}
					>
						<FaBars />
					</button>
					<h1>
						{phase === 'gameOver'
							? 'Final result'
							: phase === 'roundOver'
							? `Round ${round - 1} of ${totalRounds}`
							: `Round ${round} of ${totalRounds}`}
					</h1>
					{live && (
						<span className="master">
							Master <Suit suit={masterSuit} />{' '}
							<b>{SUIT_NAMES[masterSuit]}</b>
						</span>
					)}
					{live && (
						<button
							className="icon-button score-button"
							aria-label="Scorecard"
							onClick={() => setPanel('score')}
						>
							<FaTrophy /> {me.fp}
						</button>
					)}
				</header>

				{mode === 'online' && !game.online && (
					<p className="notice calm" role="status">
						Connection lost. Reconnecting…
					</p>
				)}
				{live && away.length > 0 && (
					<p className="notice calm">
						{away.map((p) => p.name).join(' and ')}{' '}
						{away.length > 1 ? 'have' : 'has'} left.
						<button onClick={() => send('fillWithBots')}>
							Let the computer play
						</button>
					</p>
				)}

				{live && (
					<>
						<Board view={view} reactions={reactions} />
						<section className="dock">
							<div className={myBid ? undefined : 'status'}>
								<p
									className={
										myBid
											? 'sr-only' // The panel below asks for the target
											: `turn-status ${myTurn ? 'mine' : ''}`
									}
									role="status"
								>
									{statusText(view, hint)}
								</p>
								<div className="tools">
									{view.lastTrick && (
										<button
											className="icon-button"
											aria-label="Last trick"
											title="Last trick"
											onClick={() => setPanel('last')}
										>
											<FaHistory />
										</button>
									)}
									{mode === 'online' && !myBid && (
										<button
											className="icon-button"
											aria-label="React"
											aria-expanded={panel === 'react'}
											onClick={() =>
												setPanel(panel === 'react' ? null : 'react')
											}
										>
											<FaRegSmile />
										</button>
									)}
									{myTurn && phase === 'playing' && (
										<button
											className="icon-button"
											onClick={() => send('hint')}
										>
											<FaRegLightbulb /> Hint
										</button>
									)}
								</div>
							</div>
							{panel === 'react' && (
								<div className="reactions">
									{REACTIONS.map((emoji) => (
										<button
											key={emoji}
											aria-label={`React ${emoji}`}
											onClick={() => {
												send('react', { emoji })
												setPanel(null)
											}}
										>
											{emoji}
										</button>
									))}
								</div>
							)}
							{notice && (
								<p className="notice" role="alert" key={notice.id}>
									{notice.text}
								</p>
							)}
							{myBid && (
								<BidPanel
									key={round}
									view={view}
									hint={hint}
									onHint={() => send('hint')}
									onBid={(target) => send('setTarget', { target })}
								/>
							)}
							{me.target !== null && (
								<p className={`goal ${mine.state}`}>
									<span>
										You won <b>{me.points}</b> of <b>{me.target}</b>
									</span>
									<strong>{mine.text}</strong>
									{phase === 'playing' && (
										<span className="wanted">
											All targets: {wanted} for {view.numCards} trick
											{view.numCards > 1 && 's'}
										</span>
									)}
								</p>
							)}
							<Hand
								view={view}
								hint={hint}
								onPlay={(card) => send('playCard', { card })}
							/>
						</section>
					</>
				)}
				{phase === 'roundOver' && (
					<RoundResult view={view} onNext={() => send('dealCards')} />
				)}
				{phase === 'gameOver' && (
					<FinalResult
						view={view}
						onAgain={() => send('playAgain')}
						onLeave={onLeave}
					/>
				)}
			</main>

			<aside aria-label="Scorecard">
				<h2>Scorecard</h2>
				<Scorecard view={view} />
			</aside>

			{panel === 'score' && (
				<Dialog title="Scorecard" onClose={() => setPanel(null)}>
					<Scorecard view={view} />
				</Dialog>
			)}
			{panel === 'last' && view.lastTrick && (
				<LastTrick view={view} onClose={() => setPanel(null)} />
			)}
		</div>
	)
}

export default Table
