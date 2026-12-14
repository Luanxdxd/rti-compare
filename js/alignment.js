// Handmatige uitlijning van opname B ten opzichte van A.
//
// OpenLIME geeft elke layer een "transform": eerst draaien (a) en schalen (z) rond
// het midden van het beeld, daarna verschuiven (x, y). Die zetten we op layer B.
// Eenheden: verschuiving in beeldpixels van A, schaal in %, rotatie in graden.

export const NO_ALIGNMENT = { dx: 0, dy: 0, scale: 100, rotation: 0 };

// Transform voor layer B. baseScale corrigeert een verschil in resolutie (breedte A / breedte B).
export function alignmentTransform(align, baseScale = 1) {
	return new OpenLIME.Transform({
		x: align.dx,
		y: align.dy,
		z: baseScale * align.scale / 100,
		a: align.rotation,
	});
}

export function isAligned(align) {
	return align.dx !== 0 || align.dy !== 0 || align.scale !== 100 || align.rotation !== 0;
}

export function describeAlignment(align) {
	return `B shifted ${align.dx}, ${align.dy} px · scale ${align.scale}% · rotation ${align.rotation}°`;
}

// Koppelt de invoervelden van het uitlijnpaneel aan een callback.
export class AlignmentPanel {
	constructor(onChange) {
		this.onChange = onChange;
		this.inputs = {
			dx: document.getElementById('align-dx'),
			dy: document.getElementById('align-dy'),
			scale: document.getElementById('align-scale'),
			rotation: document.getElementById('align-rotation'),
		};
		for (const input of Object.values(this.inputs))
			input.addEventListener('input', () => this.onChange(this.read()));
		document.getElementById('align-reset').addEventListener('click', () => {
			this.write(NO_ALIGNMENT);
			this.onChange(this.read());
		});
	}

	read() {
		const num = (input, fallback) => {
			const v = parseFloat(input.value);
			return Number.isFinite(v) ? v : fallback;
		};
		return {
			dx: num(this.inputs.dx, 0),
			dy: num(this.inputs.dy, 0),
			scale: Math.max(1, num(this.inputs.scale, 100)),
			rotation: num(this.inputs.rotation, 0),
		};
	}

	write(align) {
		for (const key of Object.keys(this.inputs))
			this.inputs[key].value = align[key];
	}
}
