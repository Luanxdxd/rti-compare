// Een OpenLIME-viewer met onze eigen besturing (zonder UIBasic):
//   slepen = pannen, scrollwiel = zoomen rond de cursor.
// De lichtbesturing (Ctrl/⌘ + slepen) zit in light.js.

export function createViewer(container) {
	// autofit uit: anders springt het beeld terug naar "passend" bij elke venstergrootte-
	// wijziging. Wij passen het beeld zelf in (resetView) of zetten een bewaarde view terug.
	const viewer = new OpenLIME.Viewer(container, { background: 'black', autofit: false });
	viewer.camera.maxFixedZoom = 4;

	// Alleen zonder modificatietoets (0) pannen, zodat Ctrl/⌘ vrij blijft voor het licht.
	const panzoom = new OpenLIME.ControllerPanZoom(viewer.camera, {
		priority: -1000,
		activeModifiers: [0],
	});
	viewer.addController(panzoom);
	viewer.panzoom = panzoom;

	return viewer;
}

// Toevoegen en wachten tot de layer klaar is (of mislukt).
export function addLayer(viewer, id, layer) {
	return new Promise((resolve, reject) => {
		layer.addEvent('ready', () => resolve(layer));
		viewer.addLayer(id, layer);
		// OpenLIME meldt fouten niet via een event; het zet layer.status of
		// layer.layout.status op een foutmelding.
		const isFailure = (s) => s instanceof Error || (typeof s === 'string' && s.startsWith('Failed'));
		const timer = setInterval(() => {
			const failed = [layer.status, layer.layout && layer.layout.status].find(isFailure);
			if (layer.status === 'ready') clearInterval(timer);
			else if (failed) {
				clearInterval(timer);
				reject(failed instanceof Error ? failed : new Error(failed));
			}
		}, 250);
	});
}

// Viewer opruimen: browsers staan maar een beperkt aantal WebGL-contexts tegelijk toe.
export function destroyViewer(viewer) {
	if (!viewer) return;
	viewer.resizeObserver.disconnect();
	const ext = viewer.canvas.gl && viewer.canvas.gl.getExtension('WEBGL_lose_context');
	if (ext) ext.loseContext();
	viewer.containerElement.replaceChildren();
}

// Wacht tot de viewer zijn afmetingen kent (de camera heeft dan een viewport).
function whenViewport(viewer) {
	if (viewer.camera.viewport) return Promise.resolve();
	return new Promise((resolve) => viewer.addEvent('resize', () => resolve()));
}

export async function resetView(viewer, dt = 250) {
	await whenViewport(viewer);
	viewer.camera.fitCameraBox(dt);
}

// Huidige view uitlezen: verschuiving (x, y, in schermpixels vanaf het midden),
// zoom (z) en rotatie (a).
export function getView(viewer) {
	if (!viewer || !viewer.camera.viewport) return null;
	const { x, y, z, a } = viewer.camera.getCurrentTransform(performance.now());
	return { x, y, z, a };
}

export async function setView(viewer, view) {
	await whenViewport(viewer);
	viewer.camera.setPosition(0, view.x, view.y, view.z, view.a);
}
