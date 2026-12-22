// Connection to the game server. Reconnects by itself and reclaims the same seat.

const SERVER_URL =
	process.env.REACT_APP_SERVER_URL ||
	(process.env.NODE_ENV === 'production'
		? 'wss://cardgame-26r1.onrender.com'
		: `ws://${window.location.hostname}:8080`)

const SEAT_KEY = 'judgement-seat'
const SEAT_TAKEN_OVER = 4001 // Sent by the server when the seat opens elsewhere

// sessionStorage survives a refresh but is separate for every tab
const loadSeat = () => JSON.parse(sessionStorage.getItem(SEAT_KEY))
const clearSeat = () => sessionStorage.removeItem(SEAT_KEY)

export const hasSeat = () => loadSeat() !== null

// The room code from an invite link such as /?room=ab12
export const invitedRoom = () =>
	new URLSearchParams(window.location.search).get('room') || ''

export const inviteLink = (roomId) =>
	`${window.location.origin}${window.location.pathname}?room=${roomId}`

// onMessage gets every server message, onOnline gets true or false
export function connect(onMessage, onOnline) {
	let socket
	let retryTimer
	let retries = 0
	let pending = null // A create/join request the server has not answered yet

	const seat = loadSeat()
	if (seat && invitedRoom() && invitedRoom() !== seat.roomId) clearSeat()

	const open = () => {
		socket = new WebSocket(SERVER_URL)
		socket.onopen = () => {
			retries = 0
			onOnline(true)
			const seat = loadSeat()
			if (pending) socket.send(pending)
			else if (seat) {
				socket.send(JSON.stringify({ ...seat, action: 'rejoinRoom' }))
			}
		}
		socket.onmessage = (event) => {
			pending = null
			const { action, ...data } = JSON.parse(event.data)
			if (action === 'seated') {
				sessionStorage.setItem(SEAT_KEY, JSON.stringify(data))
				return
			}
			if (action === 'seatLost') clearSeat()
			onMessage({ action, ...data })
		}
		socket.onclose = ({ code }) => {
			onOnline(false)
			if (code === SEAT_TAKEN_OVER) {
				clearSeat()
				onMessage({
					action: 'seatLost',
					message: 'You opened this game in another tab.',
				})
			}
			retryTimer = setTimeout(open, Math.min(1000 * 2 ** retries++, 8000))
		}
	}
	open()

	return {
		// Creating or joining waits for the connection; game moves do not
		enter(message) {
			pending = JSON.stringify(message)
			if (socket.readyState === WebSocket.OPEN) socket.send(pending)
		},
		send(message) {
			if (socket.readyState === WebSocket.OPEN) {
				socket.send(JSON.stringify(message))
			}
		},
		leave() {
			clearSeat()
			// A room may be on its way, and closing the connection gives it up too
			if (pending && socket.readyState === WebSocket.OPEN) socket.close()
			else this.send({ action: 'leaveRoom' })
			pending = null
			// Otherwise a refresh would go back to the invite for this room
			window.history.replaceState(null, '', window.location.pathname)
		},
		close() {
			clearTimeout(retryTimer)
			socket.onclose = null
			socket.close()
		},
	}
}
