# RTI Compare

Vergelijk twee RTI-opnames (OpenLIME-exports) van hetzelfde object, bijvoorbeeld
om te zien of glas in een maand verder is gedegradeerd.

## Starten

De tool moet via een kleine lokale server draaien (niet door `index.html` dubbel te klikken).
Die server haalt ook de bestanden van S3 op, zodat er geen CORS-instelling nodig is.

### Windows
1. Dubbelklik op **`start-windows.bat`**.
2. Er opent een zwart venster (dat is de server) en je browser opent `http://localhost:8000`.
3. Stoppen: sluit het zwarte venster.

### Mac
Eenmalig (alleen de eerste keer):
1. Open **Terminal** (via Spotlight: ⌘ + spatie, typ "Terminal").
2. Typ `chmod +x ` (met een spatie erachter), sleep het bestand **`start-mac.command`** in het
   Terminal-venster en druk op Enter.

Daarna elke keer:
1. Dubbelklik op **`start-mac.command`**. Geeft de Mac een waarschuwing over een onbekende
   ontwikkelaar: klik met rechts op het bestand → **Open** → **Open**.
2. De browser opent `http://localhost:8000`. Stoppen: sluit het Terminal-venster.

Lukt dat niet: open Terminal, typ `python3 ` en sleep `server.py` erin, druk op Enter.

## Gebruik

1. Vul bij **A** en **B** een label en de URL van een OpenLIME-export in
   (de map, of de `index.html` erin) en klik **Load**.
2. Kies **Side by side** (naast elkaar) of **Curtain**.

| Bediening | Doet |
|---|---|
| Slepen | pannen |
| Scrollwiel | zoomen rond de muis |
| Ctrl + klik/slepen (Mac: ⌘) | lichtrichting; midden = van boven, rand = strijklicht |
| Curtain-hendel slepen | curtain verschuiven (ook met pijltjestoetsen) |

- **Link view / Link light**: A en B bewegen en belichten samen (standaard aan).
- **Raking light from Top/Right/Bottom/Left at …°**: vaste lichtrichtingen (strijklicht),
  zodat je steeds exact hetzelfde licht vergelijkt. **Overhead** = recht van boven.
- **Align B…**: verschuif, schaal of draai B als de opnames niet precies op elkaar
  liggen. Controleer met de curtain. Wordt per paar opnames onthouden.
- **Screenshot (PNG)**: A en B naast elkaar met dezelfde uitsnede en hetzelfde licht,
  met labels, lichtrichting, uitlijning en datum.
- De tool onthoudt in deze browser je laatste URL's, labels en uitlijningen.

## Online zetten (later)

Zet de map in **dezelfde S3-bucket** als de RTI-exports (bijvoorbeeld `Luan_test/compare/`),
met dezelfde openbare leesrechten als de exports. Laat `server.py` en de startbestanden weg.
Open dan `https://beyondsurface.s3.eu-central-1.amazonaws.com/Luan_test/compare/index.html`.
Omdat tool en data dan op hetzelfde adres staan, is er geen CORS nodig.

Exports uit een **andere** bucket of website werken online alleen als daar CORS aan staat.

## Bestanden

| Bestand | Rol |
|---|---|
| `index.html`, `style.css` | de pagina |
| `js/app.js` | knoppen, modi, laden |
| `js/loader.js` | URL → exportmap, autodetectie layout/normals |
| `js/viewer.js` | OpenLIME-viewer met eigen besturing |
| `js/sync.js` | koppeling pan/zoom |
| `js/light.js` | lichtbesturing, voorkeuzes, lichtbol |
| `js/curtain.js` | curtain (één viewer, twee layers) |
| `js/alignment.js` | uitlijning van B |
| `js/screenshot.js` | PNG-export |
| `js/settings.js` | onthouden van instellingen |
| `lib/openlime.min.js` | OpenLIME v1.2.6, **exact de build uit de exports** (GPL-3.0, zie `lib/LICENSE-openlime.txt`). Niet vervangen door de npm-versie "1.2.6": die heeft een extra kleurconversie waardoor RTI's donkerder worden. |
| `server.py` | lokale server + doorgeefluik naar S3 |
