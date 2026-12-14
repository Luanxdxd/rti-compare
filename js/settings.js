// Onthoudt instellingen in de browser (laatste URL's, labels, uitlijning per paar,
// curtain-positie). Dit blijft alleen op deze computer en in deze browser bewaard.
// Werkt de opslag niet (bv. privévenster), dan werkt de tool gewoon zonder.

const KEY = 'rti-compare-settings';

export function loadSettings() {
	try {
		return JSON.parse(localStorage.getItem(KEY)) || {};
	} catch {
		return {};
	}
}

export function saveSettings(settings) {
	try {
		localStorage.setItem(KEY, JSON.stringify(settings));
	} catch {
		// opslag niet beschikbaar: niet erg
	}
}
