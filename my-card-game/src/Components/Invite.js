import React, { useState } from 'react'
import { FaCheck, FaLink, FaShareAlt, FaWhatsapp } from 'react-icons/fa'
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

// The room code with ways to send it to friends
const Invite = ({ roomId }) => {
	const [copied, setCopied] = useState(false)
	const [blocked, setBlocked] = useState(false)
	const link = inviteLink(roomId)
	const message = `Join my Judgement card game! Room code: ${roomId.toUpperCase()}`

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
			.share({ title: 'Judgement', text: message, url: link })
			.catch(() => {})

	return (
		<div className="invite">
			<p className="invite-label">Room code</p>
			<p className="invite-code code">{roomId}</p>
			<div className="actions">
				<button type="button" className="secondary" onClick={copy}>
					{copied ? <FaCheck /> : <FaLink />}
					{copied ? 'Copied' : 'Copy link'}
				</button>
				<a
					className="secondary"
					href={`https://wa.me/?text=${encodeURIComponent(
						`${message}\n${link}`
					)}`}
					target="_blank"
					rel="noreferrer"
				>
					<FaWhatsapp /> WhatsApp
				</a>
				{/* The phone's own share menu, which many laptops don't have */}
				{navigator.share && (
					<button type="button" className="secondary" onClick={share}>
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
		</div>
	)
}

export default Invite
