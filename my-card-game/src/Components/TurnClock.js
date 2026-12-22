import React, { useEffect, useRef, useState } from 'react'
import { TURN_LIMITS } from '../engine/game.js'
import { save } from '../settings'
import { play } from '../sound'

const HURRY_SECONDS = 5

// Counts down the turn being played. Shows nothing while no clock is running.
export const TurnClock = ({ view, mine }) => {
	const { turnMsLeft, turnSeconds } = view
	const [left, setLeft] = useState(null)
	const reminded = useRef(false)

	useEffect(() => {
		if (turnMsLeft == null) return setLeft(null)
		const end = Date.now() + turnMsLeft
		const tick = () =>
			setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)))
		tick()
		const timer = setInterval(tick, 200)
		return () => clearInterval(timer)
	}, [view, turnMsLeft])

	const hurry = left !== null && left <= HURRY_SECONDS
	useEffect(() => {
		if (hurry && mine && !reminded.current) play('turn')
		reminded.current = hurry
	}, [hurry, mine])

	if (left === null) return null
	return (
		<span
			className={`clock ${hurry ? 'hurry' : ''}`}
			style={{ '--left': left / turnSeconds }}
			role="timer"
			aria-label={`${left} seconds left`}
		>
			{left}
		</span>
	)
}

// How long every turn in this room may take. Anyone in the room can change it.
export const TurnLimit = ({ game }) => {
	const { turnSeconds } = game.view
	if (!turnSeconds) return null
	const choose = (seconds) => {
		save('turn-seconds', seconds)
		game.send('setTurnSeconds', { seconds })
	}
	return (
		<div className="turn-limit">
			<h3 id="turn-limit">Time for each turn</h3>
			<div className="segments" role="radiogroup" aria-labelledby="turn-limit">
				{TURN_LIMITS.map((seconds) => (
					<button
						key={seconds}
						type="button"
						role="radio"
						aria-checked={seconds === turnSeconds}
						onClick={() => choose(seconds)}
					>
						{seconds < 60 ? `${seconds} sec` : `${seconds / 60} min`}
					</button>
				))}
			</div>
			<p className="explain">
				Out of time? The computer plays that turn.
			</p>
		</div>
	)
}
