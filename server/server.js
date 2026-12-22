import crypto from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import * as game from './game.js'
import { applyAction, createRunner, hintFor } from './play.js'

const PORT = process.env.PORT || 8080
// How long an empty room is kept, so players can refresh or reconnect
const EMPTY_ROOM_MS = 10 * 60 * 1000
const HEARTBEAT_MS = 30 * 1000
const REACTION_GAP_MS = 800
const REACTIONS = ['👏', '😂', '😮', '😭', '🔥', '🤞']
// Close code telling a client that its seat was opened somewhere else
const SEAT_TAKEN_OVER = 4001

const tables = new Map() // roomId -> { room, runner, emptyTimer }
const clients = new Map() // clientId -> { ws, roomId, playerIndex, reactedAt }
let nextClientId = 1 // The UI treats a falsy clientId as "disconnected"

const wss = new WebSocketServer({ port: PORT, maxPayload: 16 * 1024 })

wss.on('connection', (ws) => {
	const clientId = nextClientId++
	const client = { ws, roomId: null, playerIndex: null, reactedAt: 0 }
	clients.set(clientId, client)
	log('Connected')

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
		log('Disconnected')
	})
})

function handleMessage(clientId, data) {
	const client = clients.get(clientId)
	if (!client) return

	if (data.action === 'createRoom') {
		const { room, error } = game.createRoom(data.config, generateRoomId())
		if (error) return sendError(client.ws, error)
		game.limitTurns(room, data.config.turnSeconds)
		const isWatched = () => room.players.some((p) => p.clientId !== null)
		const runner = createRunner(room, () => broadcast(room), isWatched)
		tables.set(room.roomId, { room, runner, emptyTimer: null })
		log(`Room ${room.roomId} created for ${room.players.length} players`)
		return takeSeat(clientId, room, 0)
	}

	if (data.action === 'joinRoom') {
		const roomId = String(data.roomId).trim().toLowerCase()
		const room = tables.get(roomId)?.room
		if (!room) return sendError(client.ws, 'Room does not exist!')
		if (client.roomId === room.roomId) return
		// Prefer seats nobody has used, then those of people who dropped out,
		// then replace a computer player
		const order = (p) => (p.isBot ? 2 : 0) + (p.seatToken ? 1 : 0)
		const [free] = room.players
			.filter((p) => p.clientId === null)
			.sort((a, b) => order(a) - order(b))
		const seat = room.players.indexOf(free)
		if (seat === -1) return sendError(client.ws, 'Room is full!')
		const unnamed = game.renamePlayer(room, seat, data.playerName) !== null
		// Don't let a person play under a computer's name
		if (unnamed && free.isBot && !free.seatToken) {
			game.renamePlayer(room, seat, `Player ${seat + 1}`)
		}
		return takeSeat(clientId, room, seat)
	}

	if (data.action === 'rejoinRoom') {
		const room = tables.get(data.roomId)?.room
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

	const table = tables.get(client.roomId)
	if (!table) return
	const { room, runner } = table
	const { playerIndex } = client

	if (data.action === 'leaveRoom') return leaveSeat(clientId)

	// Any message shows that the person is there
	if (game.comeBack(room, playerIndex)) runner.update()
	if (data.action === 'imBack') return

	if (data.action === 'hint') {
		const hint = hintFor(room, playerIndex)
		if (hint) send(client.ws, { action: 'hint', ...hint })
		return
	}

	if (data.action === 'react') {
		const now = Date.now()
		if (!REACTIONS.includes(data.emoji)) return
		if (now - client.reactedAt < REACTION_GAP_MS) return
		client.reactedAt = now
		const { emoji } = data
		return eachPlayer(room, (ws) =>
			send(ws, { action: 'reaction', playerIndex, emoji })
		)
	}

	// Older websites still send scoring messages, which are unknown here
	const error = applyAction(room, playerIndex, data)
	if (error) sendError(client.ws, error)
	else if (error === null) runner.update()
}

function takeSeat(clientId, room, playerIndex, seatToken) {
	const client = clients.get(clientId)
	const table = tables.get(room.roomId)
	const seat = room.players[playerIndex]
	leaveSeat(clientId)

	// The same person reconnected before their old connection timed out
	const previous = clients.get(seat.clientId)
	if (previous) {
		previous.roomId = null
		previous.ws.close(SEAT_TAKEN_OVER)
	}

	seat.clientId = clientId
	game.comeBack(room, playerIndex)
	seat.seatToken = seatToken || crypto.randomUUID()
	client.roomId = room.roomId
	client.playerIndex = playerIndex
	clearTimeout(table.emptyTimer)
	log(`Room ${room.roomId}: player ${playerIndex + 1} joined`)

	send(client.ws, {
		action: 'seated',
		roomId: room.roomId,
		seatToken: seat.seatToken,
	})
	table.runner.update()
}

function leaveSeat(clientId) {
	const client = clients.get(clientId)
	const table = tables.get(client?.roomId)
	if (!table) return
	const { room } = table
	log(`Room ${room.roomId}: player ${client.playerIndex + 1} left`)
	room.players[client.playerIndex].clientId = null
	client.roomId = null
	client.playerIndex = null

	if (room.players.every((p) => p.clientId === null)) {
		table.emptyTimer = setTimeout(() => {
			table.runner.stop()
			tables.delete(room.roomId)
			log(`Room ${room.roomId} closed`)
		}, EMPTY_ROOM_MS)
	} else {
		broadcast(room)
	}
}

// Shows up in Render's Logs. Leaves out names, which belong to the players.
function log(event) {
	console.log(`${event} (${clients.size} online, ${tables.size} rooms)`)
}

function eachPlayer(room, callback) {
	room.players.forEach((player, index) => {
		const client = clients.get(player.clientId)
		if (client) callback(client.ws, index)
	})
}

function broadcast(room) {
	eachPlayer(room, (ws, index) => send(ws, game.viewFor(room, index)))
}

function send(ws, message) {
	if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message))
}

function sendError(ws, message) {
	send(ws, { action: 'error', message })
}

function generateRoomId() {
	// Leaves out 0, o, 1, i and l, which are easy to mix up when read aloud
	const characters = 'abcdefghjkmnpqrstuvwxyz23456789'
	let roomId
	do {
		roomId = Array.from(
			{ length: 4 },
			() => characters[crypto.randomInt(characters.length)]
		).join('')
	} while (tables.has(roomId))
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
