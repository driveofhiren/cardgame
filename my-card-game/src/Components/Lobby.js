import React, { useState } from 'react'
import { FaCheck, FaLink, FaShareAlt } from 'react-icons/fa'
import { Avatar } from './ui'
import { inviteLink } from '../connection'

// navigator.clipboard only exists on https pages, so fall back to a selection
async function copyText(text) {
	if (navigator.clipboard) return navigator.clipboard.writeText(text)
	const area = document.createElement('textarea')
	area.value = text
	area.style.position = 'fixed'
	area.style.opacity = '0'
	document.body.appendChild(area)
	area.select()
	const copied = document.execCommand('copy')
	area.remove()
	if (!copied) throw new Error('Copy was blocked')
}

const Lobby = ({ game, onLeave }) => {
	const { players, playerIndex, roomId, totalRounds } = game.view
	const [copied, setCopied] = useState(false)
	const [blocked, setBlocked] = useState(false)
	const link = inviteLink(roomId)
	const empty = players.filter((p) => !p.clientId && !p.isBot).length

	const copy = async () => {
		try {
			await copyText(link)
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		} catch {
			setBlocked(true)
		}
	}
	// Cancelling the share sheet is not an error
	const share = () =>
		navigator
			.share({ title: 'Judgement', text: 'Join my card game', url: link })
			.catch(() => {})

	const start = () => {
		if (empty > 0) game.send('fillWithBots')
		game.send('dealCards')
	}

	const role = (player, index) => {
		if (index === playerIndex) return 'You'
		if (player.isBot) return 'Computer'
		return player.clientId ? 'Ready' : 'Waiting for a friend…'
	}

	return (
		<main className="lobby">
			<div className="panel">
				<p className="lobby-label">Room code</p>
				<p className="lobby-code code">{roomId.toUpperCase()}</p>
				<div className="actions">
					<button className="secondary" onClick={copy}>
						{copied ? <FaCheck /> : <FaLink />}
						{copied ? 'Link copied' : 'Copy invite link'}
					</button>
					{navigator.share && (
						<button className="secondary" onClick={share}>
							<FaShareAlt /> Share
						</button>
					)}
				</div>
				{blocked && (
					<label className="field">
						Copy this link and send it to your friends
						<input readOnly value={link} onFocus={(e) => e.target.select()} />
					</label>
				)}

				<ul className="lobby-seats">
					{players.map((player, index) => {
						const isEmpty = !player.clientId && !player.isBot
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
