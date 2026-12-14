import { loadRti } from './loader.js';
import { createViewer, addLayer, destroyViewer, resetView, getView, setView } from './viewer.js';
import { CameraLink } from './sync.js';
import { LightLink, DEFAULT_LIGHT, installModifierCursor, presetLight } from './light.js';
import { Curtain } from './curtain.js';
import { NO_ALIGNMENT, AlignmentPanel, alignmentTransform, isAligned, describeAlignment } from './alignment.js';
import { captureSide, captureCurtain, compose, download } from './screenshot.js';
import { loadSettings, saveSettings } from './settings.js';

const $ = (id) => document.getElementById(id);

// Invoer per opname.
const sources = ['a', 'b'].map((key) => ({
	key,
	id: key.toUpperCase(),
	urlInput: $('url-' + key),
	labelInput: $('label-' + key),
}));

// Panelen voor "naast elkaar": één viewer per opname.
const sidePanes = sources.map((src) => ({
	source: src,
	labelEl: $('pane-label-' + src.key),
	statusEl: $('status-' + src.key),
	container: $('viewer-' + src.key),
	lightBall: $('light-ball-' + src.key),
	lightText: $('light-text-' + src.key),
	lightGuide: $('light-guide-' + src.key),
	viewer: null,
	layer: null,
	light: [...DEFAULT_LIGHT],
}));

// Paneel voor "curtain": één viewer met beide opnames.
const curtainPane = {
	labelEls: [$('pane-label-c-a'), $('pane-label-c-b')],
	statusEl: $('status-c'),
	container: $('viewer-c'),
	lightBall: $('light-ball-c'),
	lightText: $('light-text-c'),
	lightGuide: $('light-guide-c'),
	viewer: null,
	layer: null,   // "gecombineerde layer": licht zetten op beide layers tegelijk
	layers: [],
	light: [...DEFAULT_LIGHT],
};

const settings = loadSettings();

const state = {
	mode: 'side',   // 'side' of 'curtain'
	split: settings.split ?? 0.5,  // positie van de curtain
	align: { ...NO_ALIGNMENT },    // uitlijning van B
};

const cameraLink = new CameraLink();
const lightLink = new LightLink();
let curtain = null;

function setStatus(pane, text, isError = false) {
	pane.statusEl.textContent = text;
	pane.statusEl.classList.toggle('error', isError);
}

function activeViewers() {
	return state.mode === 'side' ? sidePanes.map(p => p.viewer) : [curtainPane.viewer];
}

// Geladen layers [A, B] in de huidige modus (null als niet geladen).
function activeLayers() {
	const layers = state.mode === 'side' ? sidePanes.map(p => p.layer) : curtainPane.layers;
	return [0, 1].map(i => (layers[i] && layers[i].status === 'ready') ? layers[i] : null);
}

// ---------- Uitlijning ----------

// Uitlijning wordt per combinatie van twee URL's onthouden.
function pairKey() {
	return sources.map(s => s.urlInput.value.trim()).join(' | ');
}

// Zet de transform op layer B: resolutieverschil + handmatige uitlijning.
function applyAlignment() {
	const [layerA, layerB] = activeLayers();
	if (!layerB) return;
	const baseScale = (layerA && layerA.layout.width && layerB.layout.width)
		? layerA.layout.width / layerB.layout.width : 1;
	layerB.setTransform(alignmentTransform(state.align, baseScale));
	for (const viewer of activeViewers()) if (viewer) viewer.redraw();
}

const alignPanel = new AlignmentPanel((align) => {
	state.align = align;
	applyAlignment();
	settings.alignments = settings.alignments || {};
	settings.alignments[state.loadedPair || pairKey()] = align;
	saveSettings(settings);
});

$('toggle-align').addEventListener('click', () => {
	const panel = $('align-panel');
	panel.hidden = !panel.hidden;
	$('toggle-align').setAttribute('aria-expanded', String(!panel.hidden));
	$('toggle-align').classList.toggle('active', !panel.hidden);
});

// ---------- Naast elkaar ----------

async function loadSidePane(pane, light) {
	pane.viewer = createViewer(pane.container);
	pane.layer = null;
	pane.light = [...light];
	pane.labelEl.textContent = '';
	setStatus(pane, 'Loading…');

	const { layer } = await loadRti(pane.source.urlInput.value);
	pane.layer = layer;
	cameraLink.add(pane.viewer);
	lightLink.add(pane);
	await addLayer(pane.viewer, pane.source.id, layer);
	pane.labelEl.textContent = pane.source.labelInput.value;
	setStatus(pane, '');
}

async function loadSide(light) {
	const results = await Promise.allSettled(sidePanes.map(p => loadSidePane(p, light)));
	results.forEach((result, i) => {
		if (result.status === 'rejected') {
			console.error(result.reason);
			setStatus(sidePanes[i], result.reason.message, true);
		}
	});
	return sidePanes.filter(p => p.layer && p.layer.status === 'ready').map(p => p.viewer);
}

// ---------- Curtain ----------

async function loadCurtain(light) {
	const pane = curtainPane;
	pane.viewer = createViewer(pane.container);
	pane.layers = [];
	pane.light = [...light];
	pane.labelEls.forEach(el => el.textContent = '');
	setStatus(pane, 'Loading…');

	curtain = new Curtain(pane.viewer, $('curtain-handle'), state.split);
	curtain.onChange = (split) => {
		state.split = split;
		settings.split = split;
		saveSettings(settings);
	};

	// Beide opnames in dezelfde viewer: A links van de lijn, B rechts.
	const results = await Promise.allSettled(sources.map(async (src, i) => {
		const { layer } = await loadRti(src.urlInput.value);
		curtain.clip(layer, i === 0 ? 'left' : 'right');
		await addLayer(pane.viewer, src.id, layer);
		pane.labelEls[i].textContent = src.labelInput.value;
		return layer;
	}));

	const errors = [];
	results.forEach((result, i) => {
		if (result.status === 'fulfilled') pane.layers[i] = result.value;
		else {
			console.error(result.reason);
			errors.push(`${sources[i].id}: ${result.reason.message}`);
		}
	});
	setStatus(pane, errors.join('\n\n'), errors.length > 0);

	pane.layer = { setLight: (l, dt) => pane.layers.forEach(layer => layer && layer.setLight(l, dt)) };
	lightLink.add(pane);

	return pane.layers.some(Boolean) ? [pane.viewer] : [];
}

// ---------- Laden / modus wisselen ----------

function teardown() {
	cameraLink.clear();
	lightLink.clear();
	if (curtain) { curtain.destroy(); curtain = null; }
	for (const pane of sidePanes) { destroyViewer(pane.viewer); pane.viewer = null; pane.layer = null; }
	destroyViewer(curtainPane.viewer);
	curtainPane.viewer = null;
	curtainPane.layers = [];
}

let loading = false;
const busyButtons = () => [document.querySelector('.load-button'), $('reset-view'), $('reset-light'),
	$('mode-side'), $('mode-curtain'), $('screenshot')];

async function loadAll({ keepView = false } = {}) {
	if (loading) return;
	loading = true;
	busyButtons().forEach(b => b.disabled = true);

	// View en licht onthouden, zodat ze na het wisselen van modus gelijk blijven.
	const view = keepView ? activeViewers().map(getView).find(Boolean) : null;
	const lightPane = lightLink.last || lightLink.panes[0];
	const light = lightPane ? lightPane.light : DEFAULT_LIGHT;

	teardown();
	updateModeUi();
	state.loadedPair = pairKey();

	const ready = state.mode === 'side' ? await loadSide(light) : await loadCurtain(light);
	applyAlignment();

	for (const viewer of ready) {
		if (view) await setView(viewer, view);
		else await resetView(viewer, 0);
	}

	busyButtons().forEach(b => b.disabled = false);
	$('reset-view').disabled = $('reset-light').disabled = ready.length === 0;
	$('screenshot').disabled = activeLayers().some(l => !l);
	updateModeUi();
	loading = false;
}

function setMode(mode) {
	if (mode === state.mode || loading) return;
	state.mode = mode;
	rememberInputs();
	restoreAlignment(); // voor het geval de URL's intussen zijn aangepast
	loadAll({ keepView: true });
}

function updateModeUi() {
	const curtainMode = state.mode === 'curtain';
	$('side-view').hidden = curtainMode;
	$('curtain-view').hidden = !curtainMode;
	$('mode-side').classList.toggle('active', !curtainMode);
	$('mode-curtain').classList.toggle('active', curtainMode);
	document.body.classList.toggle('curtain-mode', curtainMode);
	// In curtain-modus zijn beeld en licht vanzelf gekoppeld (één viewer).
	$('link-view').disabled = $('link-light').disabled = curtainMode;
}

// ---------- Screenshot ----------

function takeScreenshot() {
	const labels = sources.map(s => s.labelInput.value || s.id);
	let images, lights;
	if (state.mode === 'side') {
		images = captureSide(sidePanes.map(p => p.viewer));
		lights = sidePanes.map(p => p.light);
	} else {
		images = captureCurtain(curtainPane.viewer, curtain);
		lights = [curtainPane.light, curtainPane.light];
	}
	const items = images.map((image, i) => ({ image, label: labels[i], light: lights[i] }));
	const out = compose(items, isAligned(state.align) ? describeAlignment(state.align) : '');

	const d = new Date();
	const pad = (n) => String(n).padStart(2, '0');
	const name = `rti-compare_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.png`;
	download(out, name);
}

// ---------- Knoppen ----------

function rememberInputs() {
	sources.forEach(s => {
		settings['url' + s.id] = s.urlInput.value.trim();
		settings['label' + s.id] = s.labelInput.value;
	});
	saveSettings(settings);
}

// Bij een (nieuw) paar opnames: de bewaarde uitlijning van dat paar terugzetten.
function restoreAlignment() {
	state.align = { ...NO_ALIGNMENT, ...((settings.alignments || {})[pairKey()] || {}) };
	alignPanel.write(state.align);
}

$('load-form').addEventListener('submit', (e) => {
	e.preventDefault();
	rememberInputs();
	restoreAlignment();
	loadAll();
});

$('mode-side').addEventListener('click', () => setMode('side'));
$('mode-curtain').addEventListener('click', () => setMode('curtain'));

$('reset-view').addEventListener('click', () => {
	for (const viewer of activeViewers()) if (viewer) resetView(viewer);
});
$('reset-light').addEventListener('click', () => lightLink.setAll(DEFAULT_LIGHT));

for (const button of document.querySelectorAll('.light-preset')) {
	button.addEventListener('click', () => {
		const elevation = parseFloat($('preset-elevation').value);
		lightLink.setAll(presetLight(button.dataset.dir, elevation));
	});
}

$('screenshot').addEventListener('click', takeScreenshot);

$('link-view').addEventListener('change', (e) => cameraLink.setEnabled(e.target.checked));
$('link-light').addEventListener('change', (e) => lightLink.setEnabled(e.target.checked));

sources.forEach((src, i) => {
	src.labelInput.addEventListener('input', () => {
		const sidePane = sidePanes[i];
		if (sidePane.layer) sidePane.labelEl.textContent = src.labelInput.value;
		if (curtainPane.layers[i]) curtainPane.labelEls[i].textContent = src.labelInput.value;
		rememberInputs();
	});
});

// Op de Mac opent Ctrl + klik normaal een rechtermuismenu; dat willen we hier niet.
for (const container of [...sidePanes.map(p => p.container), curtainPane.container])
	container.addEventListener('contextmenu', (e) => e.preventDefault());

installModifierCursor();

// Laatst gebruikte URL's en labels terugzetten (anders blijven de voorbeelden staan).
// De oude Nederlandse standaardlabels slaan we over, zodat de Engelse verschijnen.
const OLD_DEFAULT_LABELS = ['Opname A – 19 okt', 'Opname B – 19 nov'];
sources.forEach(s => {
	const label = settings['label' + s.id];
	if (settings['url' + s.id]) s.urlInput.value = settings['url' + s.id];
	if (label !== undefined && !OLD_DEFAULT_LABELS.includes(label)) s.labelInput.value = label;
});
restoreAlignment();
loadAll();
