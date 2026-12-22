// Short sounds made in the browser, so there are no audio files to download.
import { load, save } from './settings'

// [frequency, start in seconds] for each note
const SOUNDS = {
	card: [[190, 0]],
	turn: [[523, 0], [784, 0.11]],
	trick: [[659, 0], [880, 0.09]],
	made: [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3]],
	missed: [[330, 0], [247, 0.16]],
}

let context = null

export const soundOn = () => load('sound', true)
export const setSoundOn = (on) => save('sound', on)

export function play(name) {
	// Browsers only allow sound after the first tap on the page
	if (!soundOn() || !window.AudioContext) return
	if (navigator.userActivation?.hasBeenActive === false) return
	context ??= new AudioContext()
	SOUNDS[name].forEach(([frequency, start]) => {
		const from = context.currentTime + start
		const note = context.createOscillator()
		const volume = context.createGain()
		note.type = 'triangle'
		note.frequency.value = frequency
		volume.gain.setValueAtTime(0.12, from)
		volume.gain.exponentialRampToValueAtTime(0.001, from + 0.18)
		note.connect(volume).connect(context.destination)
		note.start(from)
		note.stop(from + 0.2)
	})
}
