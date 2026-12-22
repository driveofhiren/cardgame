import { act, fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { connect } from './connection'

jest.mock('./connection')

let server // Lets a test act as the server
beforeEach(() => {
	connect.mockImplementation((onMessage, onOnline) => {
		server = { onMessage, enter: jest.fn(), send: jest.fn(), close() {} }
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
	points: 0,
	fp: 0,
	rank: null,
})
const state = (changes) => ({
	roomId: 'ab12',
	playerIndex: 0,
	currentPlayerIndex: 0,
	round: 2,
	totalRounds: 4,
	numCards: 3,
	masterSuit: '♦',
	board: [],
	firstCard: null,
	gameOver: false,
	players: [
		player('Me', [card('♥', '2'), card('♠', 'K')]),
		player('Friend', [{ hidden: true }]),
	],
	...changes,
})
const receive = (message) => act(() => server.onMessage(message))

test('shows why joining failed and lets you try again', () => {
	render(<App />)
	fireEvent.click(screen.getByText('Join a Game'))
	fireEvent.change(screen.getByRole('textbox'), { target: { value: 'zz' } })
	fireEvent.click(screen.getByText('Join Game'))
	expect(server.enter).toHaveBeenCalledWith({ action: 'joinRoom', roomId: 'zz' })

	receive({ action: 'error', message: 'Room does not exist!' })
	expect(screen.getByRole('alert')).toHaveTextContent('Room does not exist!')
	expect(screen.getByText('Join Game')).toBeInTheDocument()
})

test('only lets you play cards that follow suit, on your turn', () => {
	render(<App />)
	const lead = card('♥', '9')
	const board = [{ currentPlayerIndex: 1, card: lead }]
	receive(state({ firstCard: lead, board }))
	const [two, king] = screen
		.getAllByRole('button')
		.filter((b) => b.className === 'card-button')
	expect(king).toBeDisabled()
	fireEvent.click(two)
	expect(server.send).toHaveBeenCalledWith(
		expect.objectContaining({ action: 'playCard', card: card('♥', '2') })
	)
	expect(screen.getByText('Round 2/4')).toBeInTheDocument()

	receive(state({ currentPlayerIndex: 1 }))
	expect(two).toBeDisabled()
	expect(screen.getByRole('status')).toHaveTextContent('Friend is playing')
})

test('computers can fill empty seats', () => {
	render(<App />)
	const fill = 'Fill empty seats with computers'
	const seat = { ...player('P2', [], null), clientId: null }
	const players = [player('Me', [], null), seat]
	receive(state({ masterSuit: null, players }))
	expect(screen.getByRole('status')).toHaveTextContent(
		'Waiting for 1 more player to join'
	)
	fireEvent.click(screen.getByText(fill))
	expect(server.send).toHaveBeenCalledWith({ action: 'fillWithBots' })

	const withBot = [players[0], { ...seat, isBot: true }]
	receive(state({ masterSuit: null, players: withBot }))
	expect(screen.queryByText(fill)).toBeNull()
	expect(screen.getByTitle('Computer player')).toBeInTheDocument()
	expect(screen.getByRole('status')).toHaveTextContent('Ready to deal')
})

test('offers another game in the same room when the game is over', () => {
	render(<App />)
	const players = [player('Me', []), player('Friend', [])]
	players[0].rank = 1
	players[0].fp = 12
	players[1].rank = 2
	receive(state({ gameOver: true, masterSuit: null, players }))
	expect(screen.getByText('The winner is Me with 12 points!')).toBeVisible()
	expect(screen.queryByText('Deal Cards')).toBeNull()
	fireEvent.click(screen.getByText('Play Again'))
	expect(server.send).toHaveBeenCalledWith({ action: 'playAgain' })
})
