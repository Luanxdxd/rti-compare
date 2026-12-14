// Koppelt de camera's (pan/zoom) van meerdere viewers.
//
// Hoe het werkt: als camera A verandert, kopiëren we de animatie van A
// (begin- én eindpunt, met dezelfde tijden) naar B. Daardoor bewegen ze exact gelijk.
//
// Geen feedbackloop: tijdens het kopiëren staat `syncing` aan, en het
// update-event dat B daardoor afvuurt wordt genegeerd (B stuurt niets terug naar A).
//
// Een verschil in resolutie of uitlijning zit in de transform van layer B
// (zie alignment.js), dus de camera's kunnen één op één gekopieerd worden.

export class CameraLink {
	constructor() {
		this.viewers = [];   // { viewer, handler }
		this.enabled = true;
		this.syncing = false;
		this.last = null;    // viewer die het laatst bewogen is
	}

	add(viewer) {
		const handler = () => this.onUpdate(viewer);
		viewer.camera.addEvent('update', handler);
		this.viewers.push({ viewer, handler });
	}

	clear() {
		for (const { viewer, handler } of this.viewers)
			viewer.camera.removeEvent('update', handler);
		this.viewers = [];
		this.last = null;
	}

	setEnabled(enabled) {
		this.enabled = enabled;
		// Bij opnieuw koppelen: de andere viewers springen naar de laatst bewogen viewer.
		if (enabled && this.last)
			this.onUpdate(this.last);
	}

	onUpdate(source) {
		if (this.syncing) return;
		this.last = source;
		if (!this.enabled) return;

		this.syncing = true;
		try {
			for (const { viewer } of this.viewers)
				if (viewer !== source) copyCamera(source.camera, viewer.camera);
		} finally {
			this.syncing = false;
		}
	}
}

function copyCamera(from, to) {
	to.source = from.source.copy();
	to.target = from.target.copy();
	to.easing = from.easing;
	to.emit('update'); // laat de viewer opnieuw tekenen
}
