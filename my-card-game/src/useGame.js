import { useCallback, useEffect, useRef, useState } from 'react'
import { connect, hasSeat, invitedRoom } from './connection'
import { load } from './settings'
import { newSolo, openSolo, savedSolo } from './solo'
import { recordView } from './stats'

const REACTION_MS = 2600

// Everything the screens need to know about the current game, whether it runs
// on the server with friends or in the browser against computers.
export function useGame() {
	const [view, setView] = useState(null)
	const [mode, setMode] = useState(null) // 'solo', 'online' or null
	const [online, setOnline] = useState(false)
	const [entering, setEntering] = useState(hasSeat)
	const [notice, setNotice] = useState(null)
	const [hint, setHint] = useState(null)
	const [reactions, setReactions] = useState({}) // playerIndex -> { emoji, id }
	const remote = useRef(null)
	const solo = useRef(null)

	const notify = useCallback(
		(text) => setNotice(text ? { text, id: Math.random() } : null),
		[]
	)

	const receive = useCallback(
		(source, data) => {
			// Late messages from an online room must not disturb a solo game
			if (source === 'online' && solo.current) return
			if (data.players) {
				recordView(data)
				setView(data)
				setMode(source)
				setEntering(false)
				setHint(null)
			} else if (data.action === 'error') {
				setEntering(false)
				notify(data.message)
			} else if (data.action === 'seatLost') {
				setEntering(false)
				setView(null)
				setMode(null)
				notify(data.message)
			} else if (data.action === 'hint') {
				setHint(data)
			} else if (data.action === 'reaction') {
				const { playerIndex, emoji } = data
				const id = Math.random()
				setReactions((all) => ({ ...all, [playerIndex]: { emoji, id } }))
				setTimeout(() => {
					setReactions((all) =>
						all[playerIndex]?.id === id
							? { ...all, [playerIndex]: null }
							: all
					)
				}, REACTION_MS)
			}
		},
		[notify]
	)

	const playSolo = useCallback(
		(room) => {
			solo.current?.close()
			solo.current = true // Blocks online messages while the game opens
			solo.current = openSolo(room, (data) => receive('solo', data))
		},
		[receive]
	)

	useEffect(() => {
		remote.current = connect((data) => receive('online', data), setOnline)
		setEntering(hasSeat()) // Connecting may have given up an old seat
		const saved = savedSolo()
		if (!hasSeat() && !invitedRoom() && saved?.open) playSolo(saved.room)
		return () => {
			remote.current.close()
			solo.current?.close()
			solo.current = null
		}
	}, [receive, playSolo])

	const enterRoom = (message) => {
		notify(null)
		setEntering(true)
		remote.current.enter(message)
	}

	const startedSolo = () => {
		notify(null)
		if (entering) remote.current.leave() // Tired of waiting for the server
		setEntering(false)
	}

	return {
		view,
		mode,
		online,
		entering,
		notice,
		hint,
		reactions,
		startSolo: (options) => {
			startedSolo()
			playSolo(newSolo(options))
		},
		resumeSolo: () => {
			startedSolo()
			playSolo(savedSolo().room)
		},
		createRoom: ({ name, players, cards }) =>
			enterRoom({
				action: 'createRoom',
				config: {
					numCards: cards,
					turnSeconds: load('turn-seconds', null),
					playerNames: Array.from({ length: players }, (_, i) =>
						i === 0 ? name || 'Host' : `Player ${i + 1}`
					),
				},
			}),
		joinRoom: ({ name, roomId }) =>
			enterRoom({ action: 'joinRoom', roomId, playerName: name }),
		send: (action, data) => {
			notify(null)
			const connection = mode === 'solo' ? solo : remote
			connection.current.send({ action, ...data })
		},
		leave: () => {
			if (mode === 'solo') {
				solo.current.leave()
				solo.current = null
			} else {
				remote.current.leave()
			}
			setView(null)
			setMode(null)
			notify(null)
		},
	}
}
