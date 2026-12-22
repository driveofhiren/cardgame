import React, { useState } from 'react'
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

const InviteButton = ({ roomId }) => {
	const [label, setLabel] = useState('Copy invite link')

	const handleClick = async () => {
		const link = inviteLink(roomId)
		try {
			await copyText(link)
			setLabel('Link copied!')
			setTimeout(() => setLabel('Copy invite link'), 2000)
		} catch {
			window.prompt('Copy this link:', link)
		}
	}

	return (
		<button className="btn btn-primary btn-sm" onClick={handleClick}>
			{label}
		</button>
	)
}

export default InviteButton
