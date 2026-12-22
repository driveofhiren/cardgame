import { act, fireEvent, render, screen, within } from '@testing-library/react'
import App from './App'
import { connect, hasSeat, inviteLink, invitedRoom } from './connection'

jest.mock('./connection')

let server // Lets a test act as the server
beforeEach(() => {
	localStorage.clear()
	hasSeat.mockReturnValue(false)
	invitedRoom.mockReturnValue('')
	connect.mockImplementation((onMessage, onOnline) => {
		server = {
			onMessage,
			enter: jest.fn(),
			send: jest.fn(),
			leave: jest.fn(),
			close() {},
		}
		onOnline(true)
		return server
	})
})

const card = (suit, value) => ({ id: `${suit}-${value}`, suit, value })
const player = (name, hand, target = 0) => ({
	name,
	hand,
	target,
	clientId: 1,
	isBot: false,
	points: 0,
	fp: 0,
	rank: null,
})
const state = (changes) => ({
	roomId: 'ab12',
	playerIndex: 0,
	phase: 'playing',
	currentPlayerIndex: 0,
	round: 1,
	totalRounds: 2,
	numCards: 2,
	firstBidder: 0,
	masterSuit: '♦',
	board: [],
	firstCard: null,
	gameOver: false,
	forbiddenTarget: null,
	trickWinner: null,
	lastTrick: null,
	history: [],
	rounds: [
		{ cards: 2, masterSuit: '♦' },
		{ cards: 1, masterSuit: '♣' },
	],
	players: [
		player('Me', [card('♥', '2'), card('♠', 'K')]),
		player('Friend', [{ hidden: true }, { hidden: true }]),
	],
	...changes,
})
const receive = (message) => act(() => server.onMessage(message))
const click = (name) => fireEvent.click(screen.getByRole('button', { name }))

test('joining a room: shows why it failed and lets you try again', () => {
	render(<App />)
	fireEvent.change(screen.getByLabelText('Your name'), {
		target: { value: ' Sam ' },
	})
	fireEvent.change(screen.getByLabelText('Got a room code?'), {
		target: { value: 'zz' },
	})
	click('Join')
	expect(server.enter).toHaveBeenCalledWith({
		action: 'joinRoom',
		roomId: 'zz',
		playerName: 'Sam',
	})
	expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled()

	receive({ action: 'error', message: 'Room does not exist!' })
	expect(screen.getByRole('alert')).toHaveTextContent('Room does not exist!')
	expect(screen.getByRole('button', { name: 'Join' })).toBeEnabled()
})

test('an invite link goes straight to joining that room', () => {
	invitedRoom.mockReturnValue('ab12')
	render(<App />)
	expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('AB12')
	click('Join the game')
	expect(server.enter).toHaveBeenCalledWith(
		expect.objectContaining({ action: 'joinRoom', roomId: 'ab12' })
	)
})

test('the room fills empty seats with computers when the game starts', () => {
	render(<App />)
	const seat = { ...player('Player 2', [], null), clientId: null }
	receive(
		state({
			phase: 'lobby',
			masterSuit: null,
			players: [player('Me', [], null), seat],
		})
	)
	expect(screen.getByText('ab12')).toBeInTheDocument()
	click('Start with 1 computer')
	expect(server.send.mock.calls).toEqual([
		[{ action: 'fillWithBots' }],
		[{ action: 'dealCards' }],
	])
})

test('the room code stays on screen for everyone in an online game', () => {
	render(<App />)
	inviteLink.mockImplementation((roomId) => `https://game.test/?room=${roomId}`)
	const players = [player('Host', []), player('Me', [card('♥', '2')])]
	receive(state({ playerIndex: 1, players }))
	click('Room ab12')
	const dialog = screen.getByRole('dialog', { hidden: true })
	expect(within(dialog).getByText('ab12')).toBeInTheDocument()
	expect(within(dialog).getByText('Copy link')).toBeInTheDocument()
	const { href } = within(dialog).getByText('WhatsApp').closest('a')
	expect(new URL(href).searchParams.get('text')).toBe(
		'Join my Judgement card game! Room code: AB12\nhttps://game.test/?room=ab12'
	)
	expect(within(dialog).getByText('Every seat is taken right now.')).toBeInTheDocument()
	expect(
		within(dialog)
			.getAllByRole('listitem', { hidden: true })
			.map((li) => li.textContent)
	).toEqual(['HHostJoined', 'MMeYou'])
})

test('says when a friend joins a game that has started', () => {
	render(<App />)
	const players = [player('Me', []), player('Asha', [])]
	players[1] = { ...players[1], clientId: null, isBot: true }
	receive(state({ players }))
	expect(screen.queryByText(/joined/)).toBeNull()
	receive(state({ players: [players[0], player('Sam', [])] }))
	expect(screen.getByText('Sam joined')).toBeInTheDocument()
})

test('bidding: the blocked target is explained and cannot be chosen', () => {
	render(<App />)
	const players = [player('Me', [card('♥', '2')], null), player('Friend', [])]
	receive(state({ phase: 'bidding', forbiddenTarget: 1, players }))
	expect(screen.getByRole('radio', { name: '1' })).toBeDisabled()
	expect(screen.getByText(/You bid last/)).toHaveTextContent("can't bid 1")
	expect(screen.getByRole('button', { name: 'Pick a number' })).toBeDisabled()

	receive({ action: 'hint', target: 2 })
	expect(screen.getByRole('button', { name: 'Bid 2' })).toBeEnabled()
	fireEvent.click(screen.getByRole('radio', { name: '0' }))
	click('Bid 0')
	expect(server.send).toHaveBeenCalledWith({ action: 'setTarget', target: 0 })
})

test('shows who bids when and what each player has bid', () => {
	render(<App />)
	const cards = [card('♥', '2'), card('♠', 'K')]
	const show = (asha, ravi, changes) => {
		const players = [
			player('Me', cards, null),
			player('Asha', cards, asha),
			player('Ravi', cards, ravi),
		]
		receive(state({ phase: 'bidding', firstBidder: 1, players, ...changes }))
		const track = screen.getByRole('region', { name: 'Bids this round' })
		return [
			track,
			within(track)
				.getAllByRole('listitem')
				.map((li) => li.textContent),
		]
	}
	let [track, order] = show(null, null, { currentPlayerIndex: 1 })
	expect(order).toEqual(['Asha?first', 'Ravi·2nd', 'You·last'])
	expect(track).toHaveTextContent('Nobody has bid yet, 2 tricks to win')
	expect(screen.getByText('Asha is bidding')).toBeInTheDocument()

	;[track, order] = show(1, null, { currentPlayerIndex: 2 })
	expect(order).toEqual(['Asha1first', 'Ravi?2nd', 'You·last'])
	expect(track).toHaveTextContent('1 of 2 tricks bid, 1 left')

	;[track, order] = show(1, 2, { forbiddenTarget: null })
	expect(order).toEqual(['Asha1first', 'Ravi22nd', 'You?last'])
	expect(track).toHaveTextContent('3 bid for 2 tricks, none left')
	expect(screen.getByText('Bid 2')).toBeInTheDocument()
})

test('only lets you play cards that follow suit, on your turn', () => {
	render(<App />)
	const lead = card('♥', '9')
	receive(
		state({
			firstCard: lead,
			board: [{ currentPlayerIndex: 1, card: lead }],
		})
	)
	const hand = screen.getByRole('group', { name: 'Your cards' })
	const two = within(hand).getByRole('button', { name: '2 of hearts' })
	const king = within(hand).getByRole('button', { name: 'King of spades' })
	expect(screen.getByRole('status')).toHaveTextContent('follow with hearts')
	expect(king).toBeDisabled()
	fireEvent.click(two)
	expect(server.send).toHaveBeenCalledWith({
		action: 'playCard',
		card: card('♥', '2'),
	})

	receive(state({ currentPlayerIndex: 1 }))
	expect(two).toBeDisabled()
	const status = screen.getByRole('status')
	expect(status).toHaveTextContent('All bids are in, Friend starts')
	receive(state({ currentPlayerIndex: 1, lastTrick: { board: [], winner: 1 } }))
	expect(status).toHaveTextContent('Friend is playing')
})

test('says how you are doing against your target', () => {
	render(<App />)
	const goal = (target, points, cards) => {
		const me = { ...player('Me', cards, target), points }
		// Not the first trick any more, when the bids are shown instead
		const lastTrick = { board: [], winner: 1 }
		receive(state({ lastTrick, players: [me, player('Friend', [])] }))
		return screen.getByText(/You won/).closest('p')
	}
	const cards = [card('♥', '2'), card('♠', 'K')]
	expect(goal(1, 0, cards)).toHaveTextContent('Win 1 more')
	expect(goal(1, 1, cards)).toHaveTextContent('Bid reached, win no more')
	expect(goal(0, 1, cards)).toHaveTextContent('1 too many')
	expect(goal(3, 0, cards)).toHaveTextContent('Your bid is out of reach')
})

test('a computer can cover for someone who left', () => {
	render(<App />)
	const players = [player('Me', []), { ...player('Friend', []), clientId: null }]
	receive(state({ currentPlayerIndex: 1, players }))
	expect(screen.getByRole('status')).toHaveTextContent('Friend is away')
	click('Let the computer play')
	expect(server.send).toHaveBeenCalledWith({ action: 'fillWithBots' })
})

test('shows the final result and offers another game', () => {
	render(<App />)
	const made = { target: 2, won: 2, earned: 12, total: 12 }
	const missed = { target: 1, won: 0, earned: 0, total: 0 }
	const players = [
		{ ...player('Me', []), rank: 1, fp: 12 },
		{ ...player('Friend', []), rank: 2 },
	]
	receive(
		state({
			phase: 'gameOver',
			gameOver: true,
			masterSuit: null,
			totalRounds: 1,
			rounds: [{ cards: 2, masterSuit: '♦' }],
			history: [{ round: 1, results: [made, missed] }],
			players,
		})
	)
	expect(screen.getByRole('heading', { name: 'You win!' })).toBeVisible()
	expect(screen.getByRole('cell', { name: '+12 2 of 2' })).toBeVisible()
	click('Play again')
	expect(server.send).toHaveBeenCalledWith({ action: 'playAgain' })
})

test('a solo game runs without the server and is kept for later', () => {
	jest.useFakeTimers()
	const { unmount } = render(<App />)
	click('Fewer: Rounds')
	click('Play against computers')
	const hand = () => screen.getByRole('group', { name: 'Your cards' })
	expect(within(hand()).getAllByRole('button')).toHaveLength(6)
	click('Suggest')
	click(/^Bid \d$/)
	act(() => jest.advanceTimersByTime(60000))
	expect(screen.getByRole('status')).toHaveTextContent('Your turn')
	expect(server.send).not.toHaveBeenCalled()
	unmount()

	// Opens again after a refresh, but not after going back to the start
	render(<App />)
	expect(screen.getByRole('status')).toHaveTextContent('Your turn')
	click('Menu')
	fireEvent.click(screen.getByText('Save and go to start'))
	click('Continue your game, round 1 of 6')
	expect(hand()).toBeInTheDocument()
	jest.useRealTimers()
})

test('a broken saved game does not stop the site from opening', () => {
	localStorage.setItem('judgement-solo', '{"room":{},"open":true}')
	render(<App />)
	expect(
		screen.getByRole('button', { name: 'Play against computers' })
	).toBeInTheDocument()
	expect(screen.queryByText(/Continue your game/)).toBeNull()
})

test('the turn timer counts down, and warns before time is up', () => {
	jest.useFakeTimers()
	render(<App />)
	receive(state({ turnSeconds: 15, turnMsLeft: 15000 }))
	expect(screen.getByRole('timer')).toHaveTextContent('15')
	act(() => jest.advanceTimersByTime(11000))
	expect(screen.getByRole('timer')).toHaveTextContent('4')
	expect(screen.getByRole('timer')).toHaveClass('hurry')
	receive(state({ turnSeconds: 15, turnMsLeft: null }))
	expect(screen.queryByRole('timer')).toBeNull()
	jest.useRealTimers()
})

test('says when time ran out, and lets me take my seat back', () => {
	render(<App />)
	const me = { ...player('Me', [card('♥', '2')]), missed: 0 }
	const friend = { ...player('Sam', []), missed: 0 }
	receive(state({ players: [me, friend] }))
	receive(state({ players: [me, { ...friend, missed: 1 }] }))
	expect(screen.getByText(/^Sam ran out of time/)).toBeInTheDocument()
	receive(state({ players: [{ ...me, missed: 2, isBot: true }, friend] }))
	expect(screen.getByText(/^Time is up/)).toBeInTheDocument()
	expect(screen.getByRole('button', { name: '2 of hearts' })).toBeDisabled()
	click("I'm back")
	expect(server.send).toHaveBeenCalledWith({ action: 'imBack' })
})

test('the time for each turn can be changed and is remembered', () => {
	render(<App />)
	receive(state({ phase: 'lobby', turnSeconds: 30 }))
	expect(screen.getByRole('radio', { name: '30 sec' })).toBeChecked()
	fireEvent.click(screen.getByRole('radio', { name: '1 min' }))
	expect(server.send).toHaveBeenCalledWith({
		action: 'setTurnSeconds',
		seconds: 60,
	})
	expect(localStorage['judgement-turn-seconds']).toBe('60')
})

test('stats: empty at first, then filled by the rounds I play', () => {
	render(<App />)
	click('Your stats')
	expect(screen.getByText(/^Finish a round/)).toBeInTheDocument()
	fireEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }))

	const results = [
		{ target: 1, won: 1, earned: 11, total: 11 },
		{ target: 0, won: 1, earned: 0, total: 0 },
	]
	receive(state({ gameId: 'g1' }))
	receive(
		state({
			gameId: 'g1',
			phase: 'roundOver',
			round: 2,
			history: [{ round: 1, results }],
		})
	)
	click('Menu')
	fireEvent.click(screen.getByRole('button', { name: 'Your stats', hidden: true }))
	expect(screen.getByText('100%', { selector: 'dd' })).toBeInTheDocument()
	expect(screen.getByText('1 of 1 round')).toBeInTheDocument()
})
