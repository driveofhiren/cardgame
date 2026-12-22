import React, { useState } from 'react'
import { PlayingCard } from './cards'
import { Stepper, ThemePicker } from './ui'
import { load, save } from '../settings'
import { invitedRoom } from '../connection'
import { savedSolo } from '../solo'

const FAN = [
	{ suit: '♣', value: '7' },
	{ suit: '♦', value: 'Q' },
	{ suit: '♠', value: 'A' },
	{ suit: '♥', value: 'K' },
	{ suit: '♦', value: '10' },
]

const maxCards = (players) => Math.min(13, Math.floor(52 / players))

const Home = ({ game, theme, onTheme, onRules, onStats }) => {
	const [name, setName] = useState(load('name', ''))
	const [players, setPlayers] = useState(load('players', 4))
	const [cards, setCards] = useState(load('cards', 7))
	const [code, setCode] = useState(invitedRoom())
	const [invited, setInvited] = useState(invitedRoom() !== '')

	const changeName = (value) => {
		setName(value)
		save('name', value)
	}
	const changePlayers = (value) => {
		setPlayers(value)
		save('players', value)
		changeCards(Math.min(cards, maxCards(value)))
	}
	const changeCards = (value) => {
		setCards(value)
		save('cards', value)
	}
	const join = (e) => {
		e.preventDefault()
		game.joinRoom({ name: name.trim(), roomId: code.trim() })
	}
	const saved = savedSolo()
	const options = { name: name.trim(), players, cards }

	const waiting = game.entering && !game.online
	const nameField = (
		<label className="field">
			Your name
			<input
				type="text"
				value={name}
				onChange={(e) => changeName(e.target.value)}
				maxLength="20"
				placeholder="What should friends call you?"
				autoComplete="nickname"
			/>
		</label>
	)

	return (
		<main className="home">
			<section className="hero">
				<div className="board-art" aria-hidden="true" />
				<h1>Judgement</h1>
				<p>
					Say how many tricks you'll win. Then win exactly that many.
				</p>
				<div className="fan" aria-hidden="true">
					{FAN.map((card, i) => (
						<PlayingCard
							key={card.suit + card.value}
							card={card}
							className={`fan-${i}`}
						/>
					))}
				</div>
			</section>

			<section className="start">
				{game.notice && (
					<p className="notice" role="alert" key={game.notice.id}>
						{game.notice.text}
					</p>
				)}
				{waiting && (
					<p className="notice calm" role="status">
						Waking up the game server. This can take up to a minute if
						nobody has played for a while.
					</p>
				)}

				{invited ? (
					<form onSubmit={join}>
						<h2>
							You're invited to room{' '}
							<strong className="code">{code.toUpperCase()}</strong>
						</h2>
						{nameField}
						<button className="primary" disabled={game.entering}>
							{game.entering ? 'Joining…' : 'Join the game'}
						</button>
						<button
							type="button"
							className="quiet"
							onClick={() => setInvited(false)}
						>
							Start my own game instead
						</button>
					</form>
				) : (
					<>
						{saved && (
							<button className="secondary" onClick={game.resumeSolo}>
								Continue your game, round {saved.room.round} of{' '}
								{saved.room.totalRounds}
							</button>
						)}
						{nameField}
						<div className="steppers">
							<Stepper
								label="Players"
								value={players}
								min={2}
								max={6}
								onChange={changePlayers}
							/>
							<Stepper
								label="Rounds"
								value={cards}
								min={1}
								max={maxCards(players)}
								onChange={changeCards}
							/>
						</div>
						<p className="explain">
							{cards === 1
								? 'One round with 1 card each.'
								: `Round 1 has ${cards} cards each, then one fewer every round.`}
						</p>
						<div className="actions">
							<button
								className="primary"
								onClick={() => game.startSolo(options)}
							>
								Play against computers
							</button>
							<button
								className="secondary"
								disabled={game.entering}
								onClick={() => game.createRoom(options)}
							>
								{game.entering
									? 'Opening room…'
									: 'Play with friends'}
							</button>
						</div>
						<form className="join" onSubmit={join}>
							<label htmlFor="room-code">
								Got a room code?
							</label>
							<input
								id="room-code"
								type="text"
								className="code"
								value={code}
								onChange={(e) => setCode(e.target.value)}
								maxLength="6"
								placeholder="AB2C"
								autoCapitalize="none"
								autoComplete="off"
								required
							/>
							<button className="secondary" disabled={game.entering}>
								Join
							</button>
						</form>
					</>
				)}

				<div className="links">
					<button className="quiet" onClick={onRules}>
						How to play
					</button>
					<button className="quiet" onClick={onStats}>
						Your stats
					</button>
				</div>
				<ThemePicker theme={theme} onChange={onTheme} />
				<footer>
					Made with <span aria-label="love">❤</span> by{' '}
					<a href="https://hirengohil.vercel.app/">Hiren</a>
				</footer>
			</section>
		</main>
	)
}

export default Home
