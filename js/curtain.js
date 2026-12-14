// Curtain: één viewer met twee layers. Layer A tekent alleen links van de
// scheidingslijn, layer B alleen rechts. Dat gebeurt met WebGL-"scissor":
// de GPU tekent alleen binnen een rechthoek, dus elke layer rekent alleen zijn eigen deel.
//
// We passen OpenLIME zelf niet aan; we "pakken" de draw-functie van elke layer in.

export class Curtain {
	constructor(viewer, handleEl, split = 0.5) {
		this.viewer = viewer;
		this.handle = handleEl;
		this.split = split; // 0 = helemaal links, 1 = helemaal rechts
		this.installHandle();
		this.updateHandle();
	}

	// side: 'left' of 'right'
	clip(layer, side) {
		const gl = this.viewer.canvas.gl;
		const originalDraw = layer.draw.bind(layer);
		layer.draw = (transform, viewport) => {
			const splitX = Math.round(viewport.x + this.split * viewport.dx);
			const x = side === 'left' ? viewport.x : splitX;
			const w = side === 'left' ? splitX - viewport.x : viewport.x + viewport.dx - splitX;
			if (w <= 0) return true; // deze kant is helemaal dichtgeschoven
			gl.enable(gl.SCISSOR_TEST);
			gl.scissor(x, viewport.y, w, viewport.dy);
			try {
				return originalDraw(transform, viewport);
			} finally {
				gl.disable(gl.SCISSOR_TEST);
			}
		};
	}

	setSplit(split) {
		this.split = Math.min(1, Math.max(0, split));
		this.updateHandle();
		this.viewer.redraw();
		if (this.onChange) this.onChange(this.split);
	}

	updateHandle() {
		this.handle.style.left = (this.split * 100) + '%';
		this.handle.setAttribute('aria-valuenow', Math.round(this.split * 100));
	}

	// Alleen de hendel versleept de curtain; slepen op het beeld blijft pannen.
	installHandle() {
		const h = this.handle;
		const container = this.viewer.containerElement;
		const move = (e) => {
			const rect = container.getBoundingClientRect();
			this.setSplit((e.clientX - rect.left) / rect.width);
		};
		this.onPointerDown = (e) => {
			if (e.button !== 0) return;
			h.setPointerCapture(e.pointerId);
			h.classList.add('dragging');
			move(e);
			e.preventDefault();
		};
		this.onPointerMove = (e) => { if (h.hasPointerCapture(e.pointerId)) move(e); };
		this.onPointerUp = (e) => {
			if (h.hasPointerCapture(e.pointerId)) h.releasePointerCapture(e.pointerId);
			h.classList.remove('dragging');
		};
		// Toetsenbord: pijltjes verschuiven 1%, met Shift 10%.
		this.onKeyDown = (e) => {
			const step = e.shiftKey ? 0.1 : 0.01;
			if (e.key === 'ArrowLeft') this.setSplit(this.split - step);
			else if (e.key === 'ArrowRight') this.setSplit(this.split + step);
			else return;
			e.preventDefault();
		};
		h.addEventListener('pointerdown', this.onPointerDown);
		h.addEventListener('pointermove', this.onPointerMove);
		h.addEventListener('pointerup', this.onPointerUp);
		h.addEventListener('pointercancel', this.onPointerUp);
		h.addEventListener('keydown', this.onKeyDown);
	}

	destroy() {
		const h = this.handle;
		h.removeEventListener('pointerdown', this.onPointerDown);
		h.removeEventListener('pointermove', this.onPointerMove);
		h.removeEventListener('pointerup', this.onPointerUp);
		h.removeEventListener('pointercancel', this.onPointerUp);
		h.removeEventListener('keydown', this.onKeyDown);
	}
}
