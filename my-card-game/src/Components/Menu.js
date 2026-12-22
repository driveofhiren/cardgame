import React, { useState } from 'react'
import { TurnLimit } from './TurnClock'
import { Dialog, ThemePicker } from './ui'
import { save } from '../settings'
import { setSoundOn, soundOn } from '../sound'

const Menu = ({ game, theme, onTheme, onRules, onStats, onLeave, onClose }) => {
	const { view, mode } = game
	const [name, setName] = useState(view.players[view.playerIndex].name)
	const [sound, setSound] = useState(soundOn())
	const [leaving, setLeaving] = useState(false)

	const rename = (e) => {
		e.preventDefault()
		save('name', name.trim())
		game.send('updatePlayerName', { newName: name })
		onClose()
	}
	// A solo game is saved, so there is nothing to lose by leaving it
	const leave = () => (mode === 'solo' ? onLeave() : setLeaving(true))

	return (
		<Dialog title="Menu" onClose={onClose}>
			<form className="rename" onSubmit={rename}>
				<label htmlFor="my-name">Your name</label>
				<input
					id="my-name"
					type="text"
					value={name}
					onChange={(e) => setName(e.target.value)}
					maxLength="20"
					autoComplete="nickname"
					required
				/>
				<button className="secondary">Save</button>
			</form>
			<TurnLimit game={game} />
			<h3>Theme</h3>
			<ThemePicker theme={theme} onChange={onTheme} />
			<label className="switch">
				<input
					type="checkbox"
					role="switch"
					checked={sound}
					onChange={(e) => {
						setSound(e.target.checked)
						setSoundOn(e.target.checked)
					}}
				/>
				Sound
			</label>
			<div className="actions">
				<button className="secondary" onClick={onRules}>
					How to play
				</button>
				<button className="secondary" onClick={onStats}>
					Your stats
				</button>
			</div>
			{leaving ? (
				<div className="leaving" role="alert">
					<p>
						Your friends will carry on without you. You can come back with
						the room code {view.roomId.toUpperCase()}.
					</p>
					<div className="actions">
						<button className="secondary" onClick={() => setLeaving(false)}>
							Stay
						</button>
						<button className="danger" onClick={onLeave}>
							Leave
						</button>
					</div>
				</div>
			) : (
				<button className="quiet" onClick={leave}>
					{mode === 'solo' ? 'Save and go to start' : 'Leave game'}
				</button>
			)}
		</Dialog>
	)
}

export default Menu
