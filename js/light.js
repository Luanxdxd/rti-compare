// Lichtrichting: besturing met Ctrl/⌘ + klik of slepen, koppeling tussen viewers
// en een lichtbol-indicator per paneel.
//
// Licht wordt opgeslagen als [x, y] tussen -1 en 1 (zoals OpenLIME het verwacht):
// x = links/rechts, y = onder/boven, en de hoogte z = √(1 − x² − y²).
// Midden van de viewer = licht recht van boven; rand van de cirkel = strijklicht.

export const DEFAULT_LIGHT = [0.5, 0.5]; // zelfde beginlicht als de OpenLIME-export

// Voorkeuzes: strijklicht uit een richting op een bepaalde hoogte (graden boven het vlak).
// 'top' = licht komt van de bovenkant van het beeld.
export function presetLight(direction, elevationDeg) {
	const r = Math.cos(elevationDeg * Math.PI / 180);
	switch (direction) {
		case 'top': return [0, r];
		case 'right': return [r, 0];
		case 'bottom': return [0, -r];
		case 'left': return [-r, 0];
		default: return [0, 0]; // loodrecht van boven
	}
}

// Ctrl (Windows) of ⌘ Cmd (Mac). Ctrl werkt op de Mac ook, maar ⌘ is daar betrouwbaarder.
export function isLightModifier(e) {
	return e.ctrlKey || e.metaKey;
}

// Muispositie → lichtvector. De grootste cirkel die in de viewer past is de hele halve bol.
function pointerToLight(e, container) {
	const rect = container.getBoundingClientRect();
	const r = Math.min(rect.width, rect.height) / 2;
	let x = (e.clientX - rect.left - rect.width / 2) / r;
	let y = -(e.clientY - rect.top - rect.height / 2) / r; // scherm-y loopt omlaag, licht-y omhoog
	const len = Math.hypot(x, y);
	const max = 0.995; // net binnen de rand, anders wordt z precies 0
	if (len > max) {
		x *= max / len;
		y *= max / len;
	}
	return [x, y];
}

// Hoek-weergave voor mensen: hoogte boven het vlak en richting (0° = boven, met de klok mee).
export function describeLight([x, y]) {
	const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
	const elevation = Math.round(Math.asin(z) * 180 / Math.PI);
	let azimuth = Math.round(Math.atan2(x, y) * 180 / Math.PI);
	if (azimuth < 0) azimuth += 360;
	return { elevation, azimuth };
}

// OpenLIME-controller: krijgt muisacties vóór het pannen (hogere prioriteit).
// Met Ctrl/⌘ eist hij de actie op (preventDefault), zonder toets laat hij hem door.
class LightController extends OpenLIME.Controller {
	constructor(container, callbacks) {
		super({ priority: 100 });
		this.container = container;
		this.callbacks = callbacks; // { onStart, onMove, onEnd }
		this.dragging = false;
	}

	panStart(e) {
		if (!this.active || !isLightModifier(e)) return;
		this.dragging = true;
		this.callbacks.onStart(pointerToLight(e, this.container));
		e.preventDefault();
	}

	panMove(e) {
		if (!this.dragging) return;
		this.callbacks.onMove(pointerToLight(e, this.container));
	}

	panEnd(e) {
		if (!this.dragging) return;
		this.dragging = false;
		this.callbacks.onEnd();
	}

	fingerSingleTap(e) {
		if (!this.active || !isLightModifier(e)) return;
		const light = pointerToLight(e, this.container);
		this.callbacks.onStart(light);
		this.callbacks.onEnd();
		e.preventDefault();
	}
}

// Houdt het licht van alle panelen bij en koppelt ze (of niet).
// Een paneel: { viewer, layer, container, lightBall, lightText, lightGuide, light }
export class LightLink {
	constructor() {
		this.panes = [];
		this.enabled = true;
		this.last = null; // paneel waarvan het licht het laatst veranderd is
	}

	add(pane) {
		pane.light = pane.light || [...DEFAULT_LIGHT];
		const controller = new LightController(pane.container, {
			onStart: (light) => { this.showGuide(pane, true); this.set(pane, light); },
			onMove: (light) => this.set(pane, light),
			onEnd: () => this.showGuide(pane, false),
		});
		pane.viewer.addController(controller);
		pane.lightController = controller;
		this.panes.push(pane);
		this.apply(pane, pane.light);
	}

	clear() {
		this.panes = [];
		this.last = null;
	}

	setEnabled(enabled) {
		this.enabled = enabled;
		if (enabled && this.last) this.set(this.last, this.last.light);
	}

	// Licht zetten vanuit een paneel; bij koppeling krijgen alle panelen hetzelfde licht.
	set(pane, light) {
		this.last = pane;
		const targets = this.enabled ? this.panes : [pane];
		for (const p of targets) this.apply(p, light);
	}

	// Alle panelen tegelijk (voor "Reset licht" en later de voorkeuzes).
	setAll(light) {
		for (const p of this.panes) this.apply(p, light);
		this.last = this.panes[0] || null;
	}

	apply(pane, light) {
		pane.light = [...light];
		if (pane.layer && pane.layer.setLight) pane.layer.setLight(pane.light, 0);
		updateIndicator(pane);
		if (pane.lightGuide && !pane.lightGuide.hidden) updateGuideDot(pane);
	}

	showGuide(pane, visible) {
		const guide = pane.lightGuide;
		if (!guide) return;
		if (visible) {
			const rect = pane.container.getBoundingClientRect();
			const d = Math.min(rect.width, rect.height);
			guide.style.width = guide.style.height = d + 'px';
			updateGuideDot(pane);
		}
		guide.hidden = !visible;
	}
}

// Lichtbol: highlight op de plek waar het licht vandaan komt.
function updateIndicator(pane) {
	const [x, y] = pane.light;
	if (pane.lightBall) {
		const px = 50 + x * 50, py = 50 - y * 50;
		pane.lightBall.style.background =
			`radial-gradient(circle at ${px}% ${py}%, #fff 0%, #d9d9d9 12%, #6d6d6d 45%, #1d1d1d 80%)`;
		pane.lightBall.querySelector('.light-dot').style.left = px + '%';
		pane.lightBall.querySelector('.light-dot').style.top = py + '%';
	}
	if (pane.lightText) {
		const { elevation, azimuth } = describeLight(pane.light);
		pane.lightText.textContent = `elevation ${elevation}° · direction ${azimuth}°`;
	}
}

function updateGuideDot(pane) {
	const [x, y] = pane.light;
	const dot = pane.lightGuide.querySelector('.light-guide-dot');
	dot.style.left = (50 + x * 50) + '%';
	dot.style.top = (50 - y * 50) + '%';
}

// Cursor verandert in een kruisje zolang Ctrl/⌘ is ingedrukt.
export function installModifierCursor() {
	const update = (e) => document.body.classList.toggle('light-mode', isLightModifier(e));
	window.addEventListener('keydown', update);
	window.addEventListener('keyup', update);
	window.addEventListener('blur', () => document.body.classList.remove('light-mode'));
}
