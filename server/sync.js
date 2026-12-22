// Copies the shared game code to the website, which can't import from here
// because Render and Vercel each deploy only their own folder.
import { copyFileSync, mkdirSync } from 'node:fs'

const target = new URL('../my-card-game/src/engine/', import.meta.url)
mkdirSync(target, { recursive: true })
for (const file of ['game.js', 'bot.js', 'play.js']) {
	copyFileSync(new URL(file, import.meta.url), new URL(file, target))
}
