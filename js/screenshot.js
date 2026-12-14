// Screenshot: A en B naast elkaar in één PNG, met labels, lichtrichting en datum.
//
// WebGL wist zijn beeld na elke frame. Daarom laten we de viewer eerst direct
// opnieuw tekenen en kopiëren we het beeld meteen daarna, in dezelfde stap.

import { describeLight } from './light.js';

function grab(viewer) {
	viewer.draw(performance.now());
	const src = viewer.canvasElement;
	const copy = document.createElement('canvas');
	copy.width = src.width;
	copy.height = src.height;
	copy.getContext('2d').drawImage(src, 0, 0);
	return copy;
}

// Naast elkaar: elke viewer apart vastleggen.
export function captureSide(viewers) {
	return viewers.map(grab);
}

// Curtain: curtain even helemaal naar rechts (alleen A) en naar links (alleen B).
export function captureCurtain(viewer, curtain) {
	const split = curtain.split;
	curtain.split = 1;
	const a = grab(viewer);
	curtain.split = 0;
	const b = grab(viewer);
	curtain.split = split;
	viewer.redraw();
	return [a, b];
}

// items: [{ image, label, light }], footer: extra regel tekst (bv. uitlijning)
export function compose(items, footer = '') {
	const w = Math.max(...items.map(i => i.image.width));
	const h = Math.max(...items.map(i => i.image.height));
	const unit = Math.max(12, Math.round(w / 60)); // tekstgrootte schaalt mee met de afbeelding
	const gap = Math.round(unit / 2);
	const footerH = unit * 3.2;

	const out = document.createElement('canvas');
	out.width = items.length * w + (items.length - 1) * gap;
	out.height = h + footerH;
	const ctx = out.getContext('2d');
	ctx.fillStyle = '#111';
	ctx.fillRect(0, 0, out.width, out.height);

	items.forEach((item, i) => {
		const x = i * (w + gap);
		ctx.drawImage(item.image, x, 0);

		// Label linksboven op het beeld.
		ctx.font = `600 ${unit}px system-ui, sans-serif`;
		const pad = unit * 0.4;
		const tw = ctx.measureText(item.label).width;
		ctx.fillStyle = 'rgba(0,0,0,0.6)';
		ctx.fillRect(x + pad, pad, tw + 2 * pad, unit * 1.5);
		ctx.fillStyle = '#fff';
		ctx.textBaseline = 'middle';
		ctx.fillText(item.label, x + 2 * pad, pad + unit * 0.75);

		// Lichtrichting onder het beeld.
		const { elevation, azimuth } = describeLight(item.light);
		ctx.font = `${unit * 0.85}px system-ui, sans-serif`;
		ctx.fillStyle = '#e8e8e8';
		ctx.fillText(`${item.label} — light: elevation ${elevation}°, direction ${azimuth}°`, x + pad, h + unit * 1.0);
	});

	ctx.font = `${unit * 0.7}px system-ui, sans-serif`;
	ctx.fillStyle = '#9a9a9a';
	const stamp = new Date().toLocaleString('en-GB');
	ctx.fillText(`RTI Compare · ${stamp}${footer ? ' · ' + footer : ''}`, unit * 0.4, h + unit * 2.3);

	return out;
}

export function download(canvas, name) {
	canvas.toBlob((blob) => {
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = name;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}, 'image/png');
}
