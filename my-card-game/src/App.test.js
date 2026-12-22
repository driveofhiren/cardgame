import { act, fireEvent, render, screen, within } from '@testing-library/react'
import App from './App'
import { connect, hasSeat, invitedRoom } from './connection'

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
	expect(screen.getByText('AB12')).toBeInTheDocument()
	click('Start with 1 computer')
	expect(server.send.mock.calls).toEqual([
		[{ action: 'fillWithBots' }],
		[{ action: 'dealCards' }],
	])
})

test('bidding: the blocked target is explained and cannot be chosen', () => {
	render(<App />)
	const players = [player('Me', [card('♥', '2')], null), player('Friend', [])]
	receive(state({ phase: 'bidding', forbiddenTarget: 1, players }))
	expect(screen.getByRole('radio', { name: '1' })).toBeDisabled()
	expect(screen.getByText(/You bid last/)).toHaveTextContent("can't choose 1")
	expect(screen.getByRole('button', { name: 'Pick a number' })).toBeDisabled()

	receive({ action: 'hint', target: 2 })
	expect(screen.getByRole('button', { name: 'Set target: 2' })).toBeEnabled()
	fireEvent.click(screen.getByRole('radio', { name: '0' }))
	click('Set target: 0')
	expect(server.send).toHaveBeenCalledWith({ action: 'setTarget', target: 0 })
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
	expect(screen.getByRole('status')).toHaveTextContent('Friend is playing')
})

test('says how you are doing against your target', () => {
	render(<App />)
	const goal = (target, points, cards) => {
		const me = { ...player('Me', cards, target), points }
		receive(state({ players: [me, player('Friend', [])] }))
		return screen.getByText(/You won/).closest('p')
	}
	const cards = [card('♥', '2'), card('♠', 'K')]
	expect(goal(1, 0, cards)).toHaveTextContent('Win 1 more')
	expect(goal(1, 1, cards)).toHaveTextContent('On target, win no more')
	expect(goal(0, 1, cards)).toHaveTextContent('1 too many')
	expect(goal(3, 0, cards)).toHaveTextContent('Target out of reach')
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
	click(/^Set target: \d$/)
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
