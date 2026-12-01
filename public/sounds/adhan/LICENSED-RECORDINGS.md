# Licensed adhan recordings

The 12 original `adhan_*.ogg` files and `takbeerat_eid.ogg` predate this file and
have no recorded source or licence. The recordings below were added later, each
with a per-item licence read on its own page. Their credits also appear in the
app (Settings > Adhan sounds > اعتمادات التسجيلات المرخّصة), generated from the
catalog in `src/sounds/adhan-catalog.ts`.

All conversions: `ffmpeg -i <source> [-vn] [-t 8 -af afade=t=out:st=6.2:d=1.8 for the takbeerat] -ac 1 -c:a libvorbis -q:a 2`.

| File | Source item | Author | Licence | Change made |
| --- | --- | --- | --- | --- |
| adhan_nabawi.ogg | https://commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg | ejaz215 (recorded at Al-Masjid an-Nabawi, Madinah) | CC BY 3.0 | transcoded to mono Ogg |
| adhan_fajr_malmo.ogg | https://commons.wikimedia.org/wiki/File:Eid_al-Fitr_Fajr_azan_at_Malm%C3%B6_Mosque_-_19_August_2012.webm | Islamic Center Malmö, muezzin Besim Azemi | CC BY 3.0 | audio extracted from video, transcoded to mono Ogg |
| takbeerat_malmo.ogg | same Malmö recording | Islamic Center Malmö, muezzin Besim Azemi | CC BY 3.0 | first 8 seconds cut with a short fade-out, transcoded to mono Ogg |
| adhan_istanbul.ogg | https://commons.wikimedia.org/wiki/File:Adhan_in_Istanbul.webm | Viceskeeni2 | CC0 1.0 | audio extracted from video, transcoded to mono Ogg |
| adhan_shalqar.ogg | https://commons.wikimedia.org/wiki/File:Adhan_in_Shalqar_mosque.webm | Esetok | CC BY-SA 4.0 | audio extracted from video, transcoded to mono Ogg |
| adhan_classic.ogg | https://commons.wikimedia.org/wiki/File:Azan.ogg | Andrewler | CC BY-SA 4.0 | transcoded to mono Ogg |
| adhan_ghana.ogg | https://commons.wikimedia.org/wiki/File:Athan_during_Ramadan_2.wav | daSupremo | CC BY-SA 4.0 | transcoded to mono Ogg |
| adhan_casablanca.ogg | https://commons.wikimedia.org/wiki/File:Llamada_a_oraci%C3%B3n_Mezquita_Hassan_II.wav | Fraguando | CC BY-SA 4.0 | transcoded to mono Ogg |

The altered CC BY-SA files above are themselves available under CC BY-SA 4.0;
the full licence text is in `LICENSE-CC-BY-SA-4.0.txt` in this directory.
`LICENSE-CC-BY-3.0.txt` carries the CC BY 3.0 text for the Malmö-derived files.
