# Coppa Selva di Fasano – pista per Assetto Corsa

Cronoscalata Fasano → Selva di Fasano lungo la **SS172 dei Trulli** (Puglia), percorso A→B.

| | |
|---|---|
| Lunghezza | 5,31 km |
| Partenza | 40.8301, 17.3503 – ~138 m s.l.m. |
| Arrivo | 40.7890, 17.3445 – ~358 m s.l.m. |
| Dislivello | ~220 m |
| Larghezza | 7 m + banchine, guardrail su entrambi i lati |
| Box / griglia | 10 |

## Installazione (Content Manager)
1. Scarica `coppa_selva_fasano.zip`.
2. Trascinalo nella finestra di Content Manager (oppure estrai la cartella
   `coppa_selva_fasano` in `assettocorsa/content/tracks/`).
3. Scegli la pista "Coppa Selva di Fasano" in modalità **Practice** o **Hotlap**.

Il cronometro A→B usa i marker `AC_AB_START_*` / `AC_AB_FINISH_*`.

## Cosa contiene
- Strada con asfalto, linee di bordo e mezzeria tratteggiata, banchine
- Terreno reale (modello altimetrico) in un corridoio di ~320 m, terreno lontano e mare
- Guardrail (collisione), alberi, linee di partenza e arrivo
- Mappa, anteprima, `surfaces.ini`

Non c'è una linea AI (`ai/fast_lane.ai`): si può registrare in AC con l'app
AI line di Custom Shaders Patch se servono avversari AI.

## Rigenerare / spostare partenza e arrivo
```
cd data
python ../tools/fetch_dem.py          # altimetria (AWS Terrain Tiles)
python ../tools/fetch_roads.py        # strade (Overture Maps), opzionale: ss172.json è già incluso
python ../tools/extract_route.py      # opzionale
cd ../tools
python build_track.py --start 40.8301,17.3503 --finish 40.7890,17.3445
```
Dipendenze: `numpy scipy pillow pyarrow shapely networkx`.

Dati: © OpenStreetMap contributors / Overture Maps Foundation (ODbL); quote: AWS Terrain Tiles (Mapzen).
