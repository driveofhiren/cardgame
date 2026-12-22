import React, { useState } from 'react'
import { FaTrophy } from 'react-icons/fa'
import { Dialog } from './ui'
import { bidAdvice, savedGames, sizeAdvice, summarize } from '../stats'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
const ordinal = (n) => `${n}${['st', 'nd', 'rd'][n - 1] ?? 'th'}`
const day = (time) =>
	new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

// A chart whose marks explain themselves in the line above it when they are
// pointed at, tapped or focused
const Chart = ({ title, summary, children }) => {
	const [detail, setDetail] = useState(null)
	const explain = (text) => ({
		type: 'button',
		'aria-label': text,
		onMouseEnter: () => setDetail(text),
		// A tapped mark keeps its text: browsers send a stray leave after a tap
		onMouseLeave: (e) =>
			e.currentTarget !== document.activeElement && setDetail(null),
		onFocus: () => setDetail(text),
		onBlur: () => setDetail(null),
		onClick: () => setDetail(text),
	})
	return (
		<section className="chart">
			<h3>{title}</h3>
			<p className={detail ? 'detail' : ''}>{detail ?? summary}</p>
			{children(explain)}
		</section>
	)
}

const missName = (off) =>
	off === 0 ? 'Exact' : `${Math.abs(off)}${Math.abs(off) === 3 ? '+' : ''}`

function missDetail({ off, count }, rounds) {
	const times = `${plural(count, 'round')} of ${rounds}`
	if (off === 0) return `Exactly your bid: ${times}`
	const tricks = plural(Math.abs(off), 'trick')
	const more = Math.abs(off) === 3 ? ' or more' : ''
	return `${tricks}${more} too ${off < 0 ? 'few' : 'many'}: ${times}`
}

const Misses = ({ misses, rounds }) => {
	const most = Math.max(...misses.map(({ count }) => count))
	return (
		<Chart title="How close are your bids?" summary={bidAdvice(misses)}>
			{(explain) => (
				<>
					<ul className="columns labelled">
						{misses.map((miss) => (
							<li key={miss.off}>
								<button {...explain(missDetail(miss, rounds))}>
									<span className="plot">
										<b>{miss.count || ''}</b>
										<i
											className={miss.off === 0 ? 'main' : ''}
											style={{ '--size': miss.count / most }}
										/>
									</span>
									{missName(miss.off)}
								</button>
							</li>
						))}
					</ul>
					<p className="ends" aria-hidden="true">
						<span>← Won too few</span>
						<span>Won too many →</span>
					</p>
				</>
			)}
		</Chart>
	)
}

const HandSizes = ({ sizes }) => (
	<Chart title="Which hands do you bid best?" summary={sizeAdvice(sizes)}>
		{(explain) => (
			<ul className="meters">
				{sizes.map(({ label, hits, total, share }) => (
					<li key={label}>
						<button
							{...explain(
								`${label}: ${share}% hit, ${hits} of ${plural(total, 'bid')}`
							)}
						>
							<span>{label}</span>
							<span className="meter">
								<i style={{ width: `${share}%` }} />
							</span>
							<b>
								{hits} of {total}
							</b>
						</button>
					</li>
				))}
			</ul>
		)}
	</Chart>
)

const RecentGames = ({ recent }) => (
	<Chart
		title={`Your last ${recent.length} games`}
		summary="Bids hit in each game. The newest is on the right."
	>
		{(explain) => (
			<>
				<div className="axis" aria-hidden="true">
					<span>100%</span>
					<span>50%</span>
					<span>0%</span>
				</div>
				<ul className="columns games">
					{recent.map((game) => (
						<li key={game.id}>
							<button
								{...explain(
									`${day(game.at)}: ${ordinal(game.place)} of ${
										game.players
									}, ${game.hits} of ${plural(game.rounds.length, 'bid')} hit`
								)}
							>
								<span className="plot">
									{game.place === 1 && <FaTrophy />}
									<i
										className={game.place === 1 ? 'main' : ''}
										style={{ '--size': game.share / 100 }}
									/>
								</span>
							</button>
						</li>
					))}
				</ul>
				<p className="legend">
					<span className="main">
						<FaTrophy /> Won
					</span>
					<span>Didn't win</span>
				</p>
				<details>
					<summary>Show these games as a table</summary>
					<table>
						<thead>
							<tr>
								<th scope="col">Date</th>
								<th scope="col">Place</th>
								<th scope="col">Bids hit</th>
								<th scope="col">Points</th>
							</tr>
						</thead>
						<tbody>
							{[...recent].reverse().map((game) => (
								<tr key={game.id}>
									<td>{day(game.at)}</td>
									<td>
										{ordinal(game.place)} of {game.players}
									</td>
									<td>
										{game.hits} of {game.rounds.length}
									</td>
									<td>{game.points}</td>
								</tr>
							))}
						</tbody>
					</table>
				</details>
			</>
		)}
	</Chart>
)

const Stats = ({ onClose }) => {
	const [stats] = useState(() => summarize(savedGames()))
	return (
		<Dialog title="Your stats" className="stats" onClose={onClose}>
			{stats.rounds === 0 ? (
				<p>
					Finish a round and your numbers show up here: how often you hit
					your bid, which hands you bid best, and the games you win.
				</p>
			) : (
				<>
					<dl className="figures">
						<div className="headline">
							<dt>Bids hit</dt>
							<dd>{stats.share}%</dd>
							<dd>
								{stats.hits} of {plural(stats.rounds, 'round')}
							</dd>
						</div>
						<div>
							<dt>Games won</dt>
							<dd>{stats.wins}</dd>
							<dd>of {stats.games}</dd>
						</div>
						<div>
							<dt>Best run</dt>
							<dd>{stats.run}</dd>
							<dd>in a row</dd>
						</div>
					</dl>
					<Misses misses={stats.misses} rounds={stats.rounds} />
					<HandSizes sizes={stats.sizes} />
					{stats.recent.length > 1 && <RecentGames recent={stats.recent} />}
					<p className="explain">
						Saved on this device only. Rounds the computer played for you
						don't count.
					</p>
				</>
			)}
		</Dialog>
	)
}

export default Stats
