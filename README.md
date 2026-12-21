# Supermarkt Dungeon

Isometrischer 2D-Vertical-Slice als Browser-Roguelike. Der wöchentliche Einkauf wird zum nächtlichen Dungeon-Crawl: Einkaufsliste = Quest, Waren = Items, Gänge = Level, Kasse = Ziel.

## Spiel starten

Einfach `index.html` im Browser öffnen. Es gibt keine externen Abhängigkeiten, kein Package-Install und keinen Build-Schritt.

Alternativ lokal served:

```bash
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen.

## Steuerung

- **WASD / Pfeiltasten:** bewegen
- **Maus:** zielen
- **Linksklick:** Konservendose werfen
- **Shift:** kurzer Dash mit kurzer Unverwundbarkeit
- **1:** Tiefkühlpizza als Schild aktivieren
- **2:** Energydrink für Tempo-Boost nutzen
- **3:** Tee heilt ein Herz
- **4:** Seife reduziert Lärm
- **E:** an Kasse 1 interagieren / Scan-Sequenz starten
- **Esc:** Pause
- **R / Enter:** nach Sieg oder Niederlage einen neuen Run starten

Die Item-Leiste am unteren Rand ist ebenfalls klickbar.

## Vertical Slice

- Prozedural erzeugter 15×15-Laden mit festen Ankern für Eingang, Kasse und Kühltheke
- Immer drei unterschiedliche Produkte auf der Einkaufsliste
- Sechs Produkte mit Effekten: Dose, Pizza, Energydrink, Tee, Seife und Milch
- Drei Gegnertypen: patrouillierender Hausmeister mit Sichtkegel, robuster Putztrolley und schneller Kühlschatten
- Lärmsystem: Wurf, Schritte, Scans und falsches Tippverhalten locken Gegner an
- Optionales Tippspiel am Eingang mit Run-Buff oder Lärm-Falle
- Kasse 1 als finale Stressphase: drei Münzen Barzahlung, vollständige Liste und sieben Scans unter Gegnerdruck
- Dynamische Regalverschiebungen mit erneuter Lösbarkeitsprüfung nach jeder Verschiebung
- Vier würfelbare Ladenregeln: Regalumzug, Flackerlicht, Nebel und Mitternachtssale
- Sieg, Niederlage, schneller Neustart und lokal gespeicherter Meta-Progress über `localStorage`
- Treuepunkte, entdeckte Produktstats und ab fünf Treuepunkten der leise erste Scan
- Canvas-2D-Isometrie, Low-Poly-/Liminal-Look, Partikel, Screenshake, Hitstop, Lichteffekte, Floating Text und synthetischer Web-Audio-Sound

## Tests

```bash
node tests/logic.test.js
node --check logic.js
node --check game.js
```

Die Logiktests prüfen 150 prozedurale Läden auf erreichbare Kasse und Waren, reproduzierbare Seeds, Wegfindung, Items, Dosen, Kassen-flow, Sieg, Treffer und Lösbarkeit nach Regalverschiebungen.

## Screenshots

- [Startbildschirm](docs/title-screen.png)
- [Gameplay und isometrischer Laden](docs/gameplay.png)

## Bewusst noch nicht enthalten

Echtes 3D mit Three.js/WebGL, voll ausgearbeitete Boss-Begegnungen, Warenkorbkapazität als eigenes Stress-System und die vollständige Barzahlungs-Suche abseits des Startguthabens sind spätere Schritte. Der Slice fokussiert auf den kompletten Run-Loop und das Game Feel.
