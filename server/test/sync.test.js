import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const website = new URL('../../my-card-game/src/engine/', import.meta.url)

test(
	'the website has the same game code (run `npm run sync` if not)',
	{ skip: !existsSync(website) },
	() => {
		for (const file of ['game.js', 'bot.js', 'play.js']) {
			assert.equal(
				readFileSync(new URL(file, website), 'utf8'),
				readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'),
				file
			)
		}
	}
)
