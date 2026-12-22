// Small things remembered on this device. Everything works without storage.

export function load(key, fallback) {
	try {
		return JSON.parse(localStorage.getItem(`judgement-${key}`)) ?? fallback
	} catch {
		return fallback
	}
}

export function save(key, value) {
	try {
		if (value === null) localStorage.removeItem(`judgement-${key}`)
		else localStorage.setItem(`judgement-${key}`, JSON.stringify(value))
	} catch {
		// Private browsing or blocked storage
	}
}

export const THEMES = [
	{ id: 'carrom', name: 'Carrom' },
	{ id: 'peacock', name: 'Peacock' },
	{ id: 'holi', name: 'Holi' },
	{ id: 'blackout', name: 'Blackout' },
]

export function initialTheme() {
	const saved = load('theme', null)
	if (THEMES.some((theme) => theme.id === saved)) return saved
	const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
	return dark ? 'peacock' : 'carrom'
}
