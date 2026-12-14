// Laden van een OpenLIME RTI-export vanaf een URL.
// Doet hetzelfde als de index.html van een export, maar met absolute paden
// opgebouwd vanaf de basis-URL die de gebruiker invoert.

let proxyAvailable = null;

// Draait de pagina via server.py? Dan kunnen we S3 via /proxy/ ophalen (geen CORS nodig).
async function hasProxy() {
	if (proxyAvailable === null) {
		try {
			const r = await fetch('/proxy/__ping');
			proxyAvailable = r.ok && (await r.text()) === 'ok';
		} catch {
			proxyAvailable = false;
		}
	}
	return proxyAvailable;
}

// "…/19-10+glass/index.html" of "…/19-10+glass" → "https://…/19-10+glass/"
export function normalizeBaseUrl(input) {
	let url = new URL(input.trim(), location.href);
	url.search = '';
	url.hash = '';
	let path = url.pathname;
	if (/\.html?$/i.test(path))
		path = path.slice(0, path.lastIndexOf('/') + 1);
	if (!path.endsWith('/'))
		path += '/';
	url.pathname = path;
	return url.href;
}

// Basis-URL zoals de browser hem moet ophalen:
// zelfde domein → direct; ander domein + server.py → via proxy; anders direct (vereist CORS).
export async function resolveFetchBase(baseUrl) {
	const url = new URL(baseUrl);
	if (url.origin === location.origin)
		return url.href;
	if (await hasProxy())
		return location.origin + '/proxy/' + url.host + url.pathname;
	return url.href;
}

async function exists(url) {
	try {
		let r = await fetch(url, { method: 'HEAD' });
		if (r.status === 405) // server kent HEAD niet: probeer GET
			r = await fetch(url);
		return r.status === 200;
	} catch {
		return false; // netwerkfout of CORS-blokkade
	}
}

// Zelfde volgorde als de export: tarzoom → deepzoom → itarzoom → image.
export async function detectLayout(base) {
	if (await exists(base + 'plane_0.tzi')) return 'tarzoom';
	if (await exists(base + 'plane_0.dzi')) return 'deepzoom';
	if (await exists(base + 'planes.tzi')) return 'itarzoom';
	if (await exists(base + 'plane_0.jpg')) return 'image';
	return null;
}

export async function detectNormals(base, layout) {
	const file = { tarzoom: 'normals.tzi', deepzoom: 'normals.dzi', image: 'normals.jpg' }[layout];
	return file ? exists(base + file) : false;
}

// Laadt een RTI en geeft { layer, info } terug. Gooit een Error met uitleg als het mislukt.
// options.transform: optionele OpenLIME.Transform voor latere uitlijning (offset/schaal).
export async function loadRti(inputUrl, options = {}) {
	const baseUrl = normalizeBaseUrl(inputUrl);
	const base = await resolveFetchBase(baseUrl);

	const infoResponse = await fetch(base + 'info.json').catch(() => null);
	if (!infoResponse || !infoResponse.ok) {
		const reason = infoResponse ? `HTTP ${infoResponse.status}` :
			'network error (no connection, or blocked by CORS – start the tool via server.py)';
		throw new Error(`Could not load info.json: ${reason}\n${baseUrl}info.json`);
	}
	const info = await infoResponse.json();

	const layout = await detectLayout(base);
	if (!layout)
		throw new Error('No RTI found at this location (no plane_0.tzi/.dzi, planes.tzi or plane_0.jpg).');
	const normals = await detectNormals(base, layout);

	const layerOptions = { layout, type: 'rti', url: base + 'info.json', normals };
	if (options.transform)
		layerOptions.transform = options.transform;
	const layer = new OpenLIME.Layer(layerOptions);

	return { layer, info, baseUrl, layout, normals };
}
