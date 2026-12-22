import React, { useState } from 'react'
import { PlayingCard } from './cards'
import { Dialog } from './ui'

const card = (suit, value) => ({ suit, value })

const Row = ({ children }) => <div className="demo-row">{children}</div>

const QUIZ = [
	{ card: card('♥', 'K'), who: 'Asha led', reply: 'Good card, but Ravi played a higher heart.' },
	{ card: card('♥', 'A'), who: 'Ravi', reply: 'Best heart, but a master card beats any heart.' },
	{ card: card('♠', '2'), who: 'You', wins: true, reply: 'Right! Even the 2 of the master suit beats an ace.' },
]

const Quiz = () => {
	const [picked, setPicked] = useState(null)
	return (
		<>
			<Row>
				{QUIZ.map(({ card, who, wins }, i) => (
					<button
						key={who}
						className={`quiz-card ${
							picked === i ? (wins ? 'right' : 'wrong') : ''
						}`}
						onClick={() => setPicked(i)}
					>
						<PlayingCard card={card} />
						{who}
					</button>
				))}
			</Row>
			<p className="quiz-reply" role="status">
				{picked === null
					? 'Spades are the master suit. Tap the card that wins.'
					: QUIZ[picked].reply}
			</p>
		</>
	)
}

const STEPS = [
	{
		title: 'Win tricks',
		text: 'Each player puts down one card, and the best card wins them all. That is one trick, and its winner starts the next. With 7 cards each there are 7 tricks. The next round has 6 cards each, then 5, down to 1.',
		demo: () => (
			<Row>
				{[card('♠', '4'), card('♠', '9'), card('♠', 'A'), card('♦', 'K')].map(
					(c) => <PlayingCard key={c.suit + c.value} card={c} />
				)}
			</Row>
		),
	},
	{
		title: 'Make your bid',
		text: "Say how many tricks you'll win. Players bid one after another and everyone sees each bid, so bidding later tells you more. The first bid moves one seat each round. The last player can't make all bids add up to the number of tricks, so someone always misses.",
		demo: () => (
			<Row>
				{[0, 1, 2, 3].map((n) => (
					<span key={n} className={`bid ${n === 2 ? 'chosen' : ''}`}>
						{n}
					</span>
				))}
			</Row>
		),
	},
	{
		title: 'Follow the suit',
		text: 'The player after the first bidder starts, and the first card decides the suit. If you have that suit, you have to play it. If you have none, play anything. Here a heart was led, so only your hearts can be played.',
		demo: () => (
			<Row>
				<PlayingCard card={card('♥', '9')} />
				<span className="demo-label">led, so play one of</span>
				<PlayingCard card={card('♥', '5')} />
				<PlayingCard card={card('♥', 'J')} />
				<PlayingCard card={card('♣', 'A')} className="dimmed" />
			</Row>
		),
	},
	{
		title: 'The master suit wins',
		text: 'Each round has a master suit: spades, then diamonds, clubs, hearts, and round again. Any master card beats any card of another suit. Otherwise the highest card of the suit that was led wins.',
		demo: Quiz,
	},
	{
		title: 'Hit your bid exactly',
		text: 'You get 10 points plus your bid, but only if you win exactly that many tricks. One too many counts as a miss too. The highest total after the last round wins.',
		demo: () => (
			<ul className="demo-scores">
				<li>Bid 2, won 2 <b className="made">+12</b></li>
				<li>Bid 0, won 0 <b className="made">+10</b></li>
				<li>Bid 2, won 3 <b className="missed">0</b></li>
			</ul>
		),
	},
]

const HowToPlay = ({ onClose }) => {
	const [step, setStep] = useState(0)
	const { title, text, demo: Demo } = STEPS[step]
	const last = step === STEPS.length - 1
	return (
		<Dialog title="How to play" onClose={onClose} className="rules">
			<div className="demo" key={step}>
				<Demo />
			</div>
			<h3>{title}</h3>
			<p>{text}</p>
			<nav>
				<button
					className="quiet"
					disabled={step === 0}
					onClick={() => setStep(step - 1)}
				>
					Back
				</button>
				<span>
					{step + 1} of {STEPS.length}
				</span>
				<button
					className="primary"
					onClick={() => (last ? onClose() : setStep(step + 1))}
				>
					{last ? 'Got it' : 'Next'}
				</button>
			</nav>
		</Dialog>
	)
}

export default HowToPlay
