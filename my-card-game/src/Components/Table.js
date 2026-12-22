import React, { useEffect, useRef, useState } from 'react'
import {
	FaBars,
	FaHistory,
	FaRegLightbulb,
	FaRegSmile,
	FaShareAlt,
	FaTrophy,
} from 'react-icons/fa'
import { PlayingCard, Suit, SUIT_NAMES, cardName } from './cards'
import { Avatar, Dialog } from './ui'
import Invite from './Invite'
import { FinalResult, RoundResult } from './Results'
import Scorecard from './Scorecard'
import Seats from './Seats'
import { TurnClock } from './TurnClock'
import {
	awayPlayers,
	bidOrder,
	bidSummary,
	playable,
	progress,
	showsBids,
	statusText,
} from '../guide'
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
	const bidding = showsBids(view)
	return (
		<li
			className={`seat ${active ? 'active' : ''} ${away ? 'away' : ''}`}
			style={placeStyle(place(view, index))}
			aria-current={active || undefined}
		>
			<Avatar player={player} index={index} />
			<span className="seat-name">{player.name}</span>
			<span
				className={`tally ${bidding ? 'bid-made' : state}`}
				key={bidding ? player.target : 'tricks'}
			>
				{away
					? 'Away'
					: player.target === null
					? active
						? 'Bidding…'
						: 'No bid yet'
					: bidding
					? `Bid ${player.target}`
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

const Board = ({ view, reactions, clock, className }) => {
	const { board, trickWinner, masterSuit, players, playerIndex } = view
	const winner = trickWinner === null ? null : place(view, trickWinner)
	return (
		<div className={`table ${className}`}>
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
			{clock}
		</div>
	)
}

// Who bids when, and what everyone has bid so far
const BidTrack = ({ view }) => {
	const { players, playerIndex, currentPlayerIndex, phase } = view
	const order = bidOrder(view)
	return (
		<section className="bid-track" aria-label="Bids this round">
			<p>
				<b>Bids in order</b> <span>{bidSummary(view)}</span>
			</p>
			<ol>
				{order.map((seat, i) => {
					const { name, target } = players[seat]
					const now = phase === 'bidding' && seat === currentPlayerIndex
					return (
						<li
							key={seat}
							className={target !== null ? 'done' : now ? 'now' : ''}
							aria-current={now || undefined}
						>
							<span className="bid-name">
								{seat === playerIndex ? 'You' : name}
							</span>
							<b key={target}>
								{target ?? (now ? '?' : <span aria-label="not yet">·</span>)}
							</b>
							<small>
								{i === 0
									? 'first'
									: i === order.length - 1
									? 'last'
									: `${i + 1}${['nd', 'rd'][i - 1] ?? 'th'}`}
							</small>
						</li>
					)
				})}
			</ol>
		</section>
	)
}

const BidPanel = ({ view, hint, onHint, onBid }) => {
	const { numCards, forbiddenTarget } = view
	const [picked, setPicked] = useState(null)
	const choice = picked ?? hint?.target ?? null
	return (
		<form
			className="bid-panel"
			onSubmit={(e) => {
				e.preventDefault()
				onBid(choice)
			}}
		>
			<div className="bid-question">
				<p>
					{numCards === 1
						? 'There is only 1 trick. Will you win it?'
						: `How many of the ${numCards} tricks will you win?`}
				</p>
				<TurnClock view={view} mine />
			</div>
			<div className="bids" role="radiogroup" aria-label="Your bid">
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
					You bid last, so you can't bid {forbiddenTarget}: all bids together
					may not add up to {numCards}.
				</p>
			)}
			<div className="actions">
				<button type="button" className="secondary" onClick={onHint}>
					<FaRegLightbulb /> Suggest
				</button>
				<button className="primary" disabled={choice === null}>
					{choice === null ? 'Pick a number' : `Bid ${choice}`}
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

const bidsMade = (view) => view.players.filter((p) => p.target !== null).length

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
		} else if (
			view.board.length > before.board.length ||
			bidsMade(view) > bidsMade(before)
		) {
			play('card')
		}
	}, [view])
}

// Someone took a seat or ran out of time, compared with the last view
function newsFrom(view, before) {
	const { players, playerIndex } = view
	const names = (test) =>
		players
			.filter((p, i) => test(p, before.players[i], i))
			.map((p) => p.name)
			.join(' and ')
	const joined = names(
		(p, old, i) => i !== playerIndex && p.clientId && !old.clientId
	)
	if (joined) return `${joined} joined`
	const slow = players.findIndex((p, i) => p.missed > before.players[i].missed)
	if (slow === -1) return null
	return slow === playerIndex
		? 'Time is up, so the computer played for you'
		: `${players[slow].name} ran out of time, so the computer played`
}

// Shows the news for a few seconds
function useNews(view) {
	const last = useRef(view)
	const [news, setNews] = useState(null)
	useEffect(() => {
		const text = newsFrom(view, last.current)
		last.current = view
		if (text) setNews({ text })
	}, [view])
	useEffect(() => {
		if (!news) return
		const timer = setTimeout(() => setNews(null), 4000)
		return () => clearTimeout(timer)
	}, [news])
	return news?.text
}

const Table = ({ game, onMenu, onLeave, onStats }) => {
	const { view, mode, hint, notice, reactions, send } = game
	const [panel, setPanel] = useState(null) // 'score', 'last', 'react' or 'invite'
	useSounds(view)
	const news = useNews(view)

	const { phase, players, playerIndex, round, totalRounds, masterSuit } = view
	const live = phase === 'bidding' || phase === 'playing'
	const me = players[playerIndex]
	const myTurn =
		live &&
		!me.isBot &&
		view.trickWinner === null &&
		view.currentPlayerIndex === playerIndex
	const myBid = myTurn && phase === 'bidding'
	const mine = progress(view, playerIndex)
	const away = awayPlayers(view)
	const freeSeats = players.filter((p) => !p.clientId).length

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
					<div className="topbar-title">
						<h1>
							{phase === 'gameOver'
								? 'Final result'
								: phase === 'roundOver'
								? `Round ${round - 1} of ${totalRounds}`
								: `Round ${round} of ${totalRounds}`}
						</h1>
						{mode === 'online' && (
							<button
								className="room-code"
								onClick={() => setPanel('invite')}
							>
								Room <b className="code">{view.roomId}</b> <FaShareAlt />
							</button>
						)}
					</div>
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

				{news && (
					<p className="toast" role="status">
						{news}
					</p>
				)}
				{mode === 'online' && !game.online && (
					<p className="notice calm" role="status">
						Connection lost. Reconnecting…
					</p>
				)}
				{live && me.isBot && (
					<p className="notice calm">
						The computer is playing for you.
						<button onClick={() => send('imBack')}>I'm back</button>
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
						<Board
							view={view}
							reactions={reactions}
							clock={!myBid && <TurnClock view={view} mine={myTurn} />}
							className={
								// Makes room, because I need to see my cards to bid
								myBid ? `compact ${view.numCards > 8 ? 'long' : ''}` : ''
							}
						/>
						<section className={`dock ${myBid ? 'my-bid' : ''}`}>
							<div className={myBid ? undefined : 'status'}>
								<p
									className={
										myBid
											? 'sr-only' // The panel below asks for the bid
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
							{showsBids(view) && <BidTrack view={view} />}
							{myBid && (
								<BidPanel
									key={round}
									view={view}
									hint={hint}
									onHint={() => send('hint')}
									onBid={(target) => send('setTarget', { target })}
								/>
							)}
							{me.target !== null && !showsBids(view) && (
								<p className={`goal ${mine.state}`}>
									<span>
										You won <b>{me.points}</b> of <b>{me.target}</b>
									</span>
									<strong>{mine.text}</strong>
									<span className="wanted">{bidSummary(view)}</span>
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
						onStats={onStats}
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
			{panel === 'invite' && (
				<Dialog title="Your room" onClose={() => setPanel(null)}>
					<Invite roomId={view.roomId} />
					<Seats view={view} />
					<p>
						{freeSeats === 0
							? 'Every seat is taken right now.'
							: 'Friends can join any time. They take over a seat from a computer or from someone who left.'}
					</p>
				</Dialog>
			)}
			{panel === 'last' && view.lastTrick && (
				<LastTrick view={view} onClose={() => setPanel(null)} />
			)}
		</div>
	)
}

export default Table
