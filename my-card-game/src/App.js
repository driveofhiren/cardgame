import React, { useLayoutEffect, useState } from 'react'
import '@fontsource/yatra-one/latin-400.css'
import '@fontsource/mukta/latin-400.css'
import '@fontsource/mukta/latin-600.css'
import '@fontsource/mukta/latin-800.css'
import './themes.css'
import './App.css'

import Home from './Components/Home'
import HowToPlay from './Components/HowToPlay'
import Lobby from './Components/Lobby'
import Menu from './Components/Menu'
import Stats from './Components/Stats'
import Table from './Components/Table'
import { initialTheme, save } from './settings'
import { useGame } from './useGame'

function App() {
	const game = useGame()
	const [theme, setTheme] = useState(initialTheme)
	const [dialog, setDialog] = useState(null) // 'menu', 'rules' or 'stats'

	useLayoutEffect(() => {
		document.documentElement.dataset.look = theme
		const colour = getComputedStyle(document.documentElement)
			.getPropertyValue('--bg')
			.trim()
		document.querySelector('meta[name=theme-color]')?.setAttribute('content', colour)
	}, [theme])

	const changeTheme = (id) => {
		setTheme(id)
		save('theme', id)
	}
	const leave = () => {
		setDialog(null)
		game.leave()
	}
	const openRules = () => setDialog('rules')
	const openStats = () => setDialog('stats')

	return (
		<>
			{!game.view ? (
				<Home
					game={game}
					theme={theme}
					onTheme={changeTheme}
					onRules={openRules}
					onStats={openStats}
				/>
			) : game.view.phase === 'lobby' ? (
				<Lobby game={game} onLeave={leave} />
			) : (
				<Table
					game={game}
					onMenu={() => setDialog('menu')}
					onLeave={leave}
					onStats={openStats}
				/>
			)}
			{dialog === 'rules' && <HowToPlay onClose={() => setDialog(null)} />}
			{dialog === 'stats' && <Stats onClose={() => setDialog(null)} />}
			{dialog === 'menu' && game.view && (
				<Menu
					game={game}
					theme={theme}
					onTheme={changeTheme}
					onRules={openRules}
					onStats={openStats}
					onLeave={leave}
					onClose={() => setDialog(null)}
				/>
			)}
		</>
	)
}

export default App
