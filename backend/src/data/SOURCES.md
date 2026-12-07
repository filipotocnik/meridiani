# Viri geometrij

| Vir | Uporaba v igri | Različica in pogoji |
| --- | --- | --- |
| [Natural Earth](https://www.naturalearthdata.com/) | Obrisi držav (prek [geo-countries](https://github.com/datasets/geo-countries/tree/72f7d8069cbeef76757b3a49a1c38f8a7b5b5fd0)); glavna mesta, reke, jezera in maska oceana v merilu 1 : 10 milijonov | [Vektorski sloji v5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/f1890d9f152c896d250a77557a5751a93d494776/geojson), [javna domena](https://www.naturalearthdata.com/about/terms-of-use/). Različice in SHA-256 preverjata gradilna skripta. |
| [Flanders Marine Institute (2018). IHO Sea Areas, version 3](https://doi.org/10.14284/323) | Meje 13 morskih območij. Podatki Marine Regions so združeni in obrezani, kot je opisano spodaj. | Sloj WFS `MarineRegions:iho`, izbor 7. 12. 2026; [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Identifikatorji izvornih območij so shranjeni v `features.properties.mrgids`. |
| [NASA/Goddard Space Flight Center: North Atlantic currents](https://commons.wikimedia.org/wiki/File:North_Atlantic_currents.gif) | Orientacija šolske črte Severnoatlantskega toka od območja vzhodno od Nove Fundlandije proti Evropi | Shema NASA (javna domena). Koordinate so približen avtorski prikaz glavne smeri, ne meritev, meja ali prikaz vseh vej toka. |

## Morja

Sloj IHO razdeli večja morja na manjša območja. Za Sredozemsko morje združimo zahodno in vzhodno kotanjo **ter** sestavna morja (tudi Jadransko in Egejsko); za Baltsko vključimo še Botniški, Finski in Riški zaliv. Izbor vseh zapisov MRGID je v `scripts/build-seas.py`.

`src/data/features/seas.geojson.gz` je stisnjen GeoJSON v EPSG:4326. Vsebuje samo izbrane odgovore in njihove vire. Za zagon API-ja, Dockerja ali `db:seed` niso potrebni Python, WFS ali prenos geometrij. Za **obnovo datoteke** iz mape `backend`, v okolju Python 3 z nameščenim `shapely==2.1.2`, poženi `npm run geo:build:seas`. Skript preveri kontrolni vsoti v `.geo-cache/`; pri WFS preverja zapise brez časovnega žiga odgovora. `npm run geo:build` še vedno samostojno pripravi preostale štiri sloje.
