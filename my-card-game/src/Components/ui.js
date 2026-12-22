import React, { useEffect, useRef } from 'react'
import { FaRobot, FaTimes } from 'react-icons/fa'
import { THEMES } from '../settings'

export const Avatar = ({ player, index }) => (
	<span className={`avatar seat-${index}`} aria-hidden="true">
		{player.isBot ? <FaRobot /> : player.name[0].toUpperCase()}
	</span>
)

export const Stepper = ({ label, value, min, max, onChange }) => (
	<div className="stepper" role="group" aria-label={label}>
		<span>{label}</span>
		<button
			type="button"
			aria-label={`Fewer: ${label}`}
			disabled={value <= min}
			onClick={() => onChange(value - 1)}
		>
			−
		</button>
		<output>{value}</output>
		<button
			type="button"
			aria-label={`More: ${label}`}
			disabled={value >= max}
			onClick={() => onChange(value + 1)}
		>
			+
		</button>
	</div>
)

export const ThemePicker = ({ theme, onChange }) => (
	<div className="themes" role="radiogroup" aria-label="Theme">
		{THEMES.map(({ id, name }) => (
			<button
				key={id}
				type="button"
				role="radio"
				aria-checked={theme === id}
				className="theme-option"
				onClick={() => onChange(id)}
			>
				<span className="swatch" data-look={id} aria-hidden="true">
					<i />
					<i />
				</span>
				{name}
			</button>
		))}
	</div>
)

// <dialog> gives us Escape, focus handling and the backdrop for free
export const Dialog = ({ title, onClose, children, className = '' }) => {
	const ref = useRef(null)
	useEffect(() => {
		const dialog = ref.current
		if (dialog.showModal && !dialog.open) dialog.showModal()
		return () => dialog.close?.()
	}, [])
	return (
		<dialog
			ref={ref}
			className={`dialog ${className}`}
			aria-label={title}
			onCancel={(e) => {
				e.preventDefault()
				onClose()
			}}
			onClick={(e) => e.target === ref.current && onClose()}
		>
			<div className="dialog-body">
				<header>
					<h2>{title}</h2>
					<button
						type="button"
						className="icon-button"
						aria-label="Close"
						onClick={onClose}
					>
						<FaTimes />
					</button>
				</header>
				{children}
			</div>
		</dialog>
	)
}
