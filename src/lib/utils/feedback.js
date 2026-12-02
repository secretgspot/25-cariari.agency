import { playButtonSound } from '#lib/utils/audio.js';
import { vibrateButton } from '#lib/utils/vibrate.js';

/**
 * Plays standard button click audio and haptic feedback.
 * Matches Button.svelte and LinkButton.svelte behavior.
 * @param {string} [soundPattern='click']
 * @param {string} [buzzPattern='click']
 */
export function triggerTapFeedback(soundPattern = 'click', buzzPattern = 'click') {
	playButtonSound(soundPattern);
	vibrateButton(buzzPattern);
}

/**
 * Svelte action to attach click audio and vibration feedback to any interactive element.
 * @param {HTMLElement} node
 * @param {{ sound?: string, buzz?: string }} [options]
 */
export function tapFeedback(node, options = {}) {
	let current = options;

	function handleClick() {
		triggerTapFeedback(current?.sound || 'click', current?.buzz || 'click');
	}

	node.addEventListener('click', handleClick);

	return {
		update(newOptions = {}) {
			current = newOptions;
		},
		destroy() {
			node.removeEventListener('click', handleClick);
		}
	};
}
