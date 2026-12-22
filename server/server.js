const crypto = require('crypto')
const WebSocket = require('ws')
const game = require('./game')

const PORT = process.env.PORT || 8080
// How long a finished trick stays on the table before it is cleared
const TRICK_PAUSE_MS = 1200
// How long an empty room is kept, so players can refresh or reconnect
const EMPTY_ROOM_MS = 10 * 60 * 1000
const HEARTBEAT_MS = 30 * 1000
// Close code telling a client that its seat was opened somewhere else
const SEAT_TAKEN_OVER = 4001

const rooms = new Map() // roomId -> room
const clients = new Map() // clientId -> { ws, roomId, playerIndex }
let nextClientId = 1 // The UI treats a falsy clientId as "disconnected"

const wss = new WebSocket.Server({ port: PORT, maxPayload: 16 * 1024 })

wss.on('connection', (ws) => {
	const clientId = nextClientId++
	const client = { ws, roomId: null, playerIndex: null }
	clients.set(clientId, client)

	ws.isAlive = true
	ws.on('pong', () => {
		ws.isAlive = true
	})
	ws.on('error', (err) => console.error(`Client ${clientId}:`, err.message))

	ws.on('message', (message) => {
		// One bad message must never take down everyone else's game
		try {
			handleMessage(clientId, JSON.parse(message))
		} catch (err) {
			console.error(`Client ${clientId} sent a bad message:`, err.message)
		}
	})

	ws.on('close', () => {
		leaveSeat(clientId)
		clients.delete(clientId)
	})
})

function handleMessage(clientId, data) {
	const client = clients.get(clientId)
	if (!client) return

	if (data.action === 'createRoom') {
		const { room, error } = game.createRoom(data.config, generateRoomId())
		if (error) return sendError(client.ws, error)
		rooms.set(room.roomId, room)
		return takeSeat(clientId, room, 0)
	}

	if (data.action === 'joinRoom') {
		const room = rooms.get(String(data.roomId).trim().toLowerCase())
		if (!room) return sendError(client.ws, 'Room does not exist!')
		if (client.roomId === room.roomId) return
		// Prefer seats nobody has used over those of people who dropped out
		const free = room.players.filter((p) => p.clientId === null)
		const seat = room.players.indexOf(
			free.find((p) => p.seatToken === null) ?? free[0]
		)
		if (seat === -1) return sendError(client.ws, 'Room is full!')
		return takeSeat(clientId, room, seat)
	}

	if (data.action === 'rejoinRoom') {
		const room = rooms.get(data.roomId)
		const seat = data.seatToken
			? room?.players.findIndex((p) => p.seatToken === data.seatToken)
			: undefined
		if (seat === undefined || seat === -1) {
			return send(client.ws, {
				action: 'seatLost',
				message: 'That game is no longer available.',
			})
		}
		return takeSeat(clientId, room, seat, data.seatToken)
	}

	const room = rooms.get(client.roomId)
	if (!room) return
	const { playerIndex } = client

	if (data.action === 'leaveRoom') return leaveSeat(clientId)

	let error
	if (data.action === 'dealCards') error = game.dealCards(room)
	else if (data.action === 'setTarget')
		error = game.setTarget(room, playerIndex, data.target)
	else if (data.action === 'playCard')
		error = game.playCard(room, playerIndex, data.card)
	else if (data.action === 'updatePlayerName')
		error = game.renamePlayer(room, playerIndex, data.newName)
	else if (data.action === 'playAgain') error = game.playAgain(room)
	else return // Older clients still send scoring messages; the server does it now

	if (error) return sendError(client.ws, error)
	broadcast(room)

	if (data.action === 'playCard' && game.trickComplete(room)) {
		setTimeout(() => {
			game.finishTrick(room)
			broadcast(room)
		}, TRICK_PAUSE_MS)
	}
}

function takeSeat(clientId, room, playerIndex, seatToken) {
	const client = clients.get(clientId)
	const seat = room.players[playerIndex]
	leaveSeat(clientId)

	// The same person reconnected before their old connection timed out
	const previous = clients.get(seat.clientId)
	if (previous) {
		previous.roomId = null
		previous.ws.close(SEAT_TAKEN_OVER)
	}

	seat.clientId = clientId
	seat.seatToken = seatToken || crypto.randomUUID()
	client.roomId = room.roomId
	client.playerIndex = playerIndex
	clearTimeout(room.emptyTimer)

	send(client.ws, {
		action: 'seated',
		roomId: room.roomId,
		seatToken: seat.seatToken,
	})
	broadcast(room)
}

function leaveSeat(clientId) {
	const client = clients.get(clientId)
	const room = rooms.get(client?.roomId)
	if (!room) return
	room.players[client.playerIndex].clientId = null
	client.roomId = null
	client.playerIndex = null

	if (room.players.every((p) => p.clientId === null)) {
		room.emptyTimer = setTimeout(
			() => rooms.delete(room.roomId),
			EMPTY_ROOM_MS
		)
	} else {
		broadcast(room)
	}
}

function broadcast(room) {
	room.players.forEach((player, index) => {
		const client = clients.get(player.clientId)
		if (client) send(client.ws, game.viewFor(room, index))
	})
}

function send(ws, message) {
	if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message))
}

function sendError(ws, message) {
	send(ws, { action: 'error', message })
}

function generateRoomId() {
	const characters = 'abcdefghijklmnopqrstuvwxyz0123456789'
	let roomId
	do {
		roomId = Array.from(
			{ length: 4 },
			() => characters[Math.floor(Math.random() * characters.length)]
		).join('')
	} while (rooms.has(roomId))
	return roomId
}

// Phones often vanish without closing the connection; free their seats
const heartbeat = setInterval(() => {
	wss.clients.forEach((ws) => {
		if (!ws.isAlive) return ws.terminate()
		ws.isAlive = false
		ws.ping()
	})
}, HEARTBEAT_MS)
wss.on('close', () => clearInterval(heartbeat))

wss.on('listening', () => {
	console.log(`Judgement is live on port ${wss.address().port}`)
})
