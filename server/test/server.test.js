const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawn } = require('node:child_process')
const WebSocket = require('ws')

let server
let url

test.before(async () => {
	server = spawn('node', [path.join(__dirname, '../server.js')], {
		env: { ...process.env, PORT: '0' },
		stdio: ['ignore', 'pipe', 'ignore'],
	})
	const [line] = await require('node:events').once(server.stdout, 'data')
	url = `ws://localhost:${String(line).match(/port (\d+)/)[1]}`
})
test.after(() => server.kill())

// A client that remembers the latest state and lets tests wait for a condition
async function connect() {
	const ws = new WebSocket(url)
	const client = { ws, state: null, seat: null, error: null, messages: [] }
	const waiting = new Set()
	ws.on('message', (raw) => {
		const data = JSON.parse(raw)
		client.messages.push(data)
		if (data.players) client.state = data
		else if (data.action === 'seated') client.seat = data
		else client.error = data
		waiting.forEach((check) => check())
	})
	client.send = (message) => ws.send(JSON.stringify(message))
	client.until = (condition) =>
		new Promise((resolve, reject) => {
			const timer = setTimeout(
				() => reject(new Error(`Timed out: ${condition}`)),
				15000
			)
			const check = () => {
				if (!condition(client)) return
				clearTimeout(timer)
				waiting.delete(check)
				resolve(client)
			}
			waiting.add(check)
			check()
		})
	await require('node:events').once(ws, 'open')
	return client
}

async function startRoom(count, numCards) {
	const host = await connect()
	const playerNames = Array.from({ length: count }, (_, i) => `P${i + 1}`)
	host.send({ action: 'createRoom', config: { playerNames, numCards } })
	await host.until((c) => c.state)
	const clients = [host]
	while (clients.length < count) {
		const client = await connect()
		client.send({ action: 'joinRoom', roomId: host.state.roomId })
		clients.push(await client.until((c) => c.state))
	}
	return clients
}

const closeAll = (clients) => clients.forEach((c) => c.ws.terminate())

test('bad messages do not crash the server', async () => {
	const client = await connect()
	client.ws.send('not json')
	client.ws.send('null')
	client.send({ action: 'joinRoom' })
	client.send({ action: 'joinRoom', roomId: 'constructor' })
	client.send({ action: 'createRoom' })
	client.send({ action: 'dealCards' })
	client.send({ action: 'rejoinRoom' })
	await client.until((c) => c.error?.action === 'seatLost')
	closeAll([client, ...(await startRoom(2, 1))])
})

test('joining: codes ignore case and spaces, full rooms are refused', async () => {
	const clients = await startRoom(2, 1)
	const { roomId } = clients[0].state
	const late = await connect()
	late.send({ action: 'joinRoom', roomId: ` ${roomId.toUpperCase()} ` })
	await late.until((c) => c.error)
	assert.equal(late.error.message, 'Room is full!')
	late.send({ action: 'joinRoom', roomId: 'nope!' })
	await late.until((c) => c.error.message === 'Room does not exist!')
	closeAll([...clients, late])
})

test('a dropped player gets the same seat and hand back', async () => {
	const clients = await startRoom(3, 3)
	clients[0].send({ action: 'dealCards' })
	await clients[1].until((c) => c.state.masterSuit)
	const { seat, state } = clients[1]
	clients[1].ws.terminate()
	await clients[0].until((c) => c.state.players[1].clientId === null)

	const back = await connect()
	back.send({ ...seat, action: 'rejoinRoom' })
	await back.until((c) => c.state)
	assert.equal(back.state.playerIndex, 1)
	assert.deepEqual(back.state.players[1].hand, state.players[1].hand)

	// The same seat opened twice: the newest wins and the old one is told why
	const again = await connect()
	const closed = require('node:events').once(back.ws, 'close')
	again.send({ ...seat, action: 'rejoinRoom' })
	assert.equal((await closed)[0], 4001)
	assert.ok(again.state === null || again.state.playerIndex === 1)
	closeAll([...clients, back, again])
})

test('new players do not take the seat of someone who just dropped', async () => {
	const host = await connect()
	host.send({
		action: 'createRoom',
		config: { playerNames: ['A', 'B', 'C'], numCards: 1 },
	})
	await host.until((c) => c.state)
	const b = await connect()
	b.send({ action: 'joinRoom', roomId: host.state.roomId })
	await b.until((c) => c.state)
	b.ws.terminate()
	await host.until(
		(c) => c.messages.length > 3 && c.state.players[1].clientId === null
	)
	const c = await connect()
	c.send({ action: 'joinRoom', roomId: host.state.roomId })
	await c.until((x) => x.state)
	assert.equal(c.state.playerIndex, 2)
	closeAll([host, c])
})

// Plays any legal move for a person whenever it is their turn
function autoPlay(client) {
	const act = () => {
		const s = client.state
		const me = s.players[s.playerIndex]
		if (s.gameOver || s.board.length === s.players.length) return
		if (!s.masterSuit) return client.send({ action: 'dealCards' })
		if (s.currentPlayerIndex !== s.playerIndex) return
		if (me.target === null) {
			// One of these is always allowed
			client.send({ action: 'setTarget', target: 0 })
			client.send({ action: 'setTarget', target: 1 })
		} else {
			me.hand.forEach(({ suit, value }) =>
				client.send({ action: 'playCard', card: { suit, value } })
			)
		}
	}
	client.ws.on('message', act)
	act()
}

async function hostRoom(count, numCards) {
	const host = await connect()
	const playerNames = Array.from({ length: count }, (_, i) => `P${i + 1}`)
	host.send({ action: 'createRoom', config: { playerNames, numCards } })
	return host.until((c) => c.state)
}

test('one person can play a whole game against computers', async () => {
	const host = await hostRoom(3, 2)
	host.send({ action: 'fillWithBots' })
	await host.until((c) => c.state.players.every((p) => p.isBot || p.clientId))
	autoPlay(host)
	await host.until((c) => c.state.gameOver)
	const { players } = host.state
	assert.equal(players.reduce((sum, p) => sum + p.points, 0), 1)
	host.send({ action: 'fillWithBots' })
	await host.until((c) => c.error?.message === 'There are no empty seats.')
	closeAll([host])
})

test('a friend who joins late replaces a computer', async () => {
	const host = await hostRoom(2, 1)
	host.send({ action: 'fillWithBots' })
	await host.until((c) => c.state.players[1].isBot)
	const friend = await connect()
	friend.send({ action: 'joinRoom', roomId: host.state.roomId })
	await friend.until((c) => c.state)
	assert.equal(friend.state.playerIndex, 1)
	assert.equal(friend.state.players[1].isBot, false)
	const third = await connect()
	third.send({ action: 'joinRoom', roomId: host.state.roomId })
	await third.until((c) => c.error?.message === 'Room is full!')
	closeAll([host, friend, third])
})

test('a computer covers for a dropped player until they return', async () => {
	const [host, friend] = await startRoom(2, 3)
	const { seat } = friend
	friend.ws.terminate()
	await host.until((c) => c.state.players[1].clientId === null)
	host.send({ action: 'fillWithBots' })
	host.send({ action: 'dealCards' })
	host.send({ action: 'setTarget', target: 0 })
	await host.until((c) => c.state.players[1].target !== null)

	const back = await connect()
	back.send({ ...seat, action: 'rejoinRoom' })
	await back.until((c) => c.state)
	assert.equal(back.state.playerIndex, 1)
	assert.equal(back.state.players[1].isBot, false)
	assert.ok(back.state.players[1].hand[0].suit)
	closeAll([host, back])
})

// Everyone plays random legal and illegal moves until the game ends
for (const count of [2, 6]) {
	test(`a full ${count}-player game finishes with valid scores`, async () => {
		const clients = await startRoom(count, 2)
		clients.forEach(autoPlay)
		await Promise.all(clients.map((c) => c.until((x) => x.state.gameOver)))

		const { players, round, totalRounds } = clients[0].state
		assert.equal(round, totalRounds)
		assert.equal(players.reduce((sum, p) => sum + p.points, 0), 1)
		assert.ok(players.some((p) => p.rank === 1))
		clients.forEach((c) => {
			c.messages
				.filter((m) => m.players)
				.forEach((m) =>
					m.players.forEach((p, i) => {
						if (i === m.playerIndex) return
						assert.ok(p.hand.every((x) => x.hidden && !x.suit))
					})
				)
		})
		closeAll(clients)
	})
}
