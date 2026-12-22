// Judgement rules. Pure game logic with no networking.
// Shared with the website: edit it in server/, then run `npm run sync` there.
// Every action returns an error message for the player, or null if it was applied.

const VALUES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
// The master suit cycles through this order, one per round
const MASTER_SUITS = ['♠', '♦', '♣', '♥']

const MIN_PLAYERS = 2
const MAX_PLAYERS = 6
const MAX_NAME_LENGTH = 20

// Seconds each turn may take in a room with friends
const TURN_LIMITS = [15, 30, 60]
const DEFAULT_TURN_LIMIT = 30
// Turns in a row someone can miss before the computer plays on for them
const MISSED_TURNS = 2

const BOT_NAMES = ['Asha', 'Ravi', 'Meera', 'Kabir', 'Zoya', 'Dev']

const cleanName = (name) => String(name ?? '').trim().slice(0, MAX_NAME_LENGTH)

// Returns { error } or { room }
function createRoom(config, roomId) {
	const names = Array.isArray(config?.playerNames) ? config.playerNames : []
	const count = names.length
	if (count < MIN_PLAYERS || count > MAX_PLAYERS) {
		return { error: `Choose ${MIN_PLAYERS} to ${MAX_PLAYERS} players.` }
	}

	const maxCards = Math.floor(52 / count)
	const numCards = Number(config.numCards)
	if (!Number.isInteger(numCards) || numCards < 1 || numCards > maxCards) {
		return { error: `With ${count} players, choose 1 to ${maxCards} rounds.` }
	}

	const room = {
		roomId,
		players: names.map((name, i) => ({
			name: cleanName(name) || `P${i + 1}`,
			clientId: null, // Set while someone is connected to this seat
			seatToken: null, // Secret that lets the same person reclaim the seat
			isBot: false, // The computer plays this seat
			missed: 0, // Turns in a row that ran out of time
		})),
		totalRounds: numCards, // Hands go from numCards down to 1
		turnSeconds: null, // No limit, until the server sets one
		turnEndsAt: null, // Set while someone's time is running
	}
	startGame(room)
	return { room }
}

function startGame(room) {
	Object.assign(room, {
		gameId: Math.random().toString(36).slice(2),
		round: 1,
		numCards: room.totalRounds,
		currentPlayerIndex: 0,
		board: [],
		firstCard: null,
		masterSuit: null,
		gameOver: false,
		lastTrick: null, // { board, winner } of the previous trick
		history: [], // One entry per finished round, for the scorecard
	})
	room.players.forEach((player) => {
		Object.assign(player, {
			hand: [],
			points: 0,
			fp: 0,
			target: null,
			rank: null,
			helped: false, // The computer made a move for this seat this round
		})
	})
}

const handsEmpty = (room) => room.players.every((p) => p.hand.length === 0)
const trickComplete = (room) => room.board.length === room.players.length
const nextPlayer = (room) => (room.currentPlayerIndex + 1) % room.players.length

function shuffledDeck() {
	const deck = MASTER_SUITS.flatMap((suit) =>
		VALUES.map((value) => ({ id: `${suit}-${value}`, suit, value }))
	)
	for (let i = deck.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1))
		;[deck[i], deck[j]] = [deck[j], deck[i]]
	}
	return deck
}

function sortHand(hand) {
	return hand.sort(
		(a, b) =>
			MASTER_SUITS.indexOf(a.suit) - MASTER_SUITS.indexOf(b.suit) ||
			VALUES.indexOf(a.value) - VALUES.indexOf(b.value)
	)
}

const masterSuitOf = (round) => MASTER_SUITS[(round - 1) % MASTER_SUITS.length]

// The first bid moves one seat along every round
const firstBidderOf = (room) => (room.round - 1) % room.players.length

// lobby -> bidding -> playing -> roundOver -> bidding ... -> gameOver
function phaseOf(room) {
	if (room.gameOver) return 'gameOver'
	if (!room.masterSuit) return room.history.length > 0 ? 'roundOver' : 'lobby'
	return room.players.some((p) => p.target === null) ? 'bidding' : 'playing'
}

// The last bidder may not make the targets add up to the number of tricks.
// Returns that number, or null while it doesn't apply.
function forbiddenTarget(room) {
	const { players } = room
	const cards = players[room.currentPlayerIndex].hand.length
	const others = players.filter((p) => p.target !== null)
	if (cards === 0 || others.length !== players.length - 1) return null
	const left = cards - others.reduce((sum, p) => sum + p.target, 0)
	return left >= 0 ? left : null
}

function dealCards(room, deck = shuffledDeck()) {
	if (room.gameOver) return 'The game is over.'
	if (!handsEmpty(room) || room.board.length > 0) {
		return 'Cards are already dealt.'
	}
	room.players.forEach((player, i) => {
		player.hand = sortHand(
			deck.slice(i * room.numCards, (i + 1) * room.numCards)
		)
	})
	room.masterSuit = masterSuitOf(room.round)
	room.lastTrick = null
	return null
}

function setTarget(room, playerIndex, target) {
	const player = room.players[playerIndex]
	const cards = player.hand.length
	if (cards === 0) return 'Deal the cards first.'
	if (playerIndex !== room.currentPlayerIndex) return 'It is not your turn.'
	if (player.target !== null) return 'Your target is already set.'
	if (!Number.isInteger(target) || target < 0 || target > cards) {
		return `Choose a target from 0 to ${cards}.`
	}
	if (target === forbiddenTarget(room)) {
		return `You can't choose ${target}: the targets can't add up to ${cards}.`
	}

	player.target = target
	room.currentPlayerIndex = nextPlayer(room)
	// Once everyone has set a target, the player after the first bidder leads
	if (room.players.every((p) => p.target !== null)) {
		room.currentPlayerIndex = nextPlayer(room)
	}
	return null
}

function playCard(room, playerIndex, card) {
	if (room.players.some((p) => p.target === null)) {
		return 'Everyone has to set a target first.'
	}
	if (trickComplete(room)) return 'Wait for the next hand.'
	if (playerIndex !== room.currentPlayerIndex) return 'It is not your turn.'

	const { hand } = room.players[playerIndex]
	const index = hand.findIndex(
		(c) => c.suit === card?.suit && c.value === card?.value
	)
	if (index === -1) return "You don't have that card."
	const lead = room.firstCard?.suit
	if (lead && hand[index].suit !== lead && hand.some((c) => c.suit === lead)) {
		return `You have to follow ${lead}.`
	}

	const [played] = hand.splice(index, 1)
	room.firstCard = room.firstCard ?? played
	room.board.push({ currentPlayerIndex: playerIndex, card: played })
	if (!trickComplete(room)) room.currentPlayerIndex = nextPlayer(room)
	return null
}

// Highest master suit card wins, otherwise the highest card of the lead suit
function trickWinner(board, masterSuit) {
	const strength = ({ suit, value }) => {
		const rank = VALUES.indexOf(value)
		if (suit === masterSuit) return 200 + rank
		if (suit === board[0].card.suit) return 100 + rank
		return rank
	}
	return board.reduce((best, play) =>
		strength(play.card) > strength(best.card) ? play : best
	).currentPlayerIndex
}

// Clears a completed trick, and scores the round if it was the last one
function finishTrick(room) {
	const winner = trickWinner(room.board, room.masterSuit)
	room.players[winner].points++
	room.lastTrick = { board: room.board, winner }
	room.board = []
	room.firstCard = null
	room.currentPlayerIndex = winner
	if (handsEmpty(room)) finishRound(room)
}

function finishRound(room) {
	const results = room.players.map((player) => {
		const { target, points: won, helped } = player
		const earned = won === target ? target + 10 : 0
		player.fp += earned
		player.helped = false
		return { target, won, earned, total: player.fp, helped }
	})
	room.history.push({ round: room.round, results })
	const scores = [...new Set(room.players.map((p) => p.fp))].sort(
		(a, b) => b - a
	)
	room.players.forEach((player) => {
		player.rank = scores.indexOf(player.fp) + 1
	})

	room.masterSuit = null
	if (room.numCards === 1) {
		room.gameOver = true
		return
	}
	room.numCards--
	room.round++
	room.currentPlayerIndex = firstBidderOf(room)
	room.players.forEach((player) => {
		player.target = null
		player.points = 0
	})
}

function playAgain(room) {
	if (!room.gameOver) return 'This game is not finished yet.'
	startGame(room)
	return null
}

function renamePlayer(room, playerIndex, name) {
	const cleaned = cleanName(name)
	if (!cleaned) return 'Enter a name.'
	room.players[playerIndex].name = cleaned
	return null
}

// The computer takes every seat that nobody is connected to
function fillWithBots(room) {
	const empty = room.players.filter((p) => p.clientId === null && !p.isBot)
	if (empty.length === 0) return 'There are no empty seats.'
	empty.forEach((player) => {
		player.isBot = true
		// Keep the name of a person the computer is only covering for
		if (player.seatToken) return
		const taken = room.players.map((p) => p.name)
		player.name = BOT_NAMES.find((n) => !taken.includes(n)) ?? player.name
	})
	return null
}

// A room with friends always has a limit, so only its length can be chosen
function limitTurns(room, seconds) {
	room.turnSeconds = TURN_LIMITS.includes(seconds)
		? seconds
		: DEFAULT_TURN_LIMIT
}

function setTurnSeconds(room, seconds) {
	if (!room.turnSeconds) return 'This game has no time limit.'
	if (!TURN_LIMITS.includes(seconds)) {
		return `Choose ${TURN_LIMITS.join(', ')} seconds.`
	}
	room.turnSeconds = seconds
	return null
}

// Changes whenever a bid or a card is played, or the limit is changed
const turnId = ({ round, players, turnSeconds }) =>
	[
		round,
		players.filter((p) => p.target !== null).length,
		players.reduce((sum, p) => sum + p.hand.length, 0),
		turnSeconds,
	].join('/')

function missTurn(room, playerIndex) {
	const player = room.players[playerIndex]
	player.missed++
	if (player.clientId === null || player.missed >= MISSED_TURNS) {
		player.isBot = true
	}
}

// The person in this seat is there. Returns whether the computer was covering.
function comeBack(room, playerIndex) {
	const player = room.players[playerIndex]
	const covered = player.isBot
	player.isBot = false
	player.missed = 0
	return covered
}

// What one player is allowed to see. Other hands are replaced by placeholders,
// so only the number of cards is visible, and seat tokens are never included.
function viewFor(room, playerIndex) {
	return {
		roomId: room.roomId,
		gameId: room.gameId,
		playerIndex,
		phase: phaseOf(room),
		round: room.round,
		totalRounds: room.totalRounds,
		numCards: room.numCards,
		currentPlayerIndex: room.currentPlayerIndex,
		board: room.board,
		firstCard: room.firstCard,
		masterSuit: room.masterSuit,
		gameOver: room.gameOver,
		firstBidder: firstBidderOf(room),
		forbiddenTarget: forbiddenTarget(room),
		trickWinner: trickComplete(room)
			? trickWinner(room.board, room.masterSuit)
			: null,
		lastTrick: room.lastTrick,
		history: room.history,
		turnSeconds: room.turnSeconds,
		// Time left instead of a clock time, because clocks differ
		turnMsLeft: room.turnEndsAt
			? Math.max(0, room.turnEndsAt - Date.now())
			: null,
		// What every round of this game looks like
		rounds: Array.from({ length: room.totalRounds }, (_, i) => ({
			cards: room.totalRounds - i,
			masterSuit: masterSuitOf(i + 1),
		})),
		players: room.players.map((p, i) => ({
			name: p.name,
			clientId: p.clientId,
			isBot: p.isBot,
			missed: p.missed,
			points: p.points,
			fp: p.fp,
			target: p.target,
			rank: p.rank,
			hand:
				i === playerIndex ? p.hand : p.hand.map(() => ({ hidden: true })),
		})),
	}
}

export {
	VALUES,
	TURN_LIMITS,
	shuffledDeck,
	createRoom,
	dealCards,
	setTarget,
	playCard,
	trickWinner,
	trickComplete,
	finishTrick,
	playAgain,
	renamePlayer,
	fillWithBots,
	limitTurns,
	setTurnSeconds,
	turnId,
	missTurn,
	comeBack,
	viewFor,
}
