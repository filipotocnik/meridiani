# Viri geometrij

| Vir | Uporaba v igri | Različica in pogoji |
| --- | --- | --- |
| [Natural Earth](https://www.naturalearthdata.com/) | Obrisi držav (prek [geo-countries](https://github.com/datasets/geo-countries/tree/72f7d8069cbeef76757b3a49a1c38f8a7b5b5fd0)); glavna mesta, reke, jezera in maska oceana v merilu 1 : 10 milijonov | [Vektorski sloji v5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/f1890d9f152c896d250a77557a5751a93d494776/geojson), [javna domena](https://www.naturalearthdata.com/about/terms-of-use/). Različice in SHA-256 preverjata gradilna skripta. |
| [Flanders Marine Institute (2018). IHO Sea Areas, version 3](https://doi.org/10.14284/323) | Meje 13 morskih območij. Podatki Marine Regions so združeni in obrezani, kot je opisano spodaj. | Sloj WFS `MarineRegions:iho`, izbor 7. 12. 2026; [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Identifikatorji izvornih območij so shranjeni v `features.properties.mrgids`. |

Barvni indeks države določa `MAPCOLOR7` iz [sloja Natural Earth Admin 0](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/f1890d9f152c896d250a77557a5751a93d494776/geojson/ne_10m_admin_0_countries.geojson), kjer se `ADMIN` ujema s kanoničnim imenom države.

## Morja

Sloj IHO razdeli večja morja na manjša območja. Za Sredozemsko morje združimo zahodno in vzhodno kotanjo **ter** sestavna morja (tudi Jadransko in Egejsko); za Baltsko vključimo še Botniški, Finski in Riški zaliv. Izbor vseh zapisov MRGID je v `scripts/build-seas.py`.

`src/data/features/seas.geojson.gz` je stisnjen GeoJSON v EPSG:4326. Vsebuje samo izbrane odgovore in njihove vire. Za zagon API-ja, Dockerja ali `db:seed` niso potrebni Python, WFS ali prenos geometrij. Za **obnovo datoteke** iz mape `backend`, v okolju Python 3 z nameščenim `shapely==2.1.2`, poženi `npm run geo:build:seas`. Skript preveri kontrolni vsoti v `.geo-cache/`; pri WFS preverja zapise brez časovnega žiga odgovora. `npm run geo:build` še vedno samostojno pripravi preostale štiri sloje.

## Relief

`src/data/features/landforms.geojson.gz` vsebuje 45 območij in tri vulkanske vrhove. Vsak objekt ima vir in, kjer obstaja, identifikator izvornega zapisa. Za obnovo iz mape `backend` poženi `npm run geo:build:relief` (Python 3, `shapely==2.1.2`, ukaza GDAL `ogr2ogr` in `gdal_contour`). Skript preveri SHA-256 prenesenih vhodov in uporabi tudi pripravljeni `countries.geojson`. Koordinate WGS84 zaokroži na šest decimalnih mest. Običajni seed prebere samo pripravljeno datoteko.

| Vir | Uporabljeni podatki in pogoji |
| --- | --- |
| Snethlage idr. (2022), [GMBA Mountain Inventory v2](https://doi.org/10.48601/earthenv-t9k2-1407), GMBA–EarthEnv; [*A hierarchical inventory of the world's mountains for global comparative mountain science*](https://doi.org/10.1038/s41597-022-01256-y), Scientific Data 9, 149 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Izbor `GMBA_V2_ID` iz sloja Standard, pri šestih sredogorjih iz sloja Broad (spodaj). |
| NOAA National Centers for Environmental Information (2022), [ETOPO 2022, v1](https://doi.org/10.25921/fd45-gt74) | Javni višinski podatki, model površja 60″. V osrednji Evropi in Veliki Britaniji uporabimo vsak drugi vzorec in izohipso 250 m. |
| US Geological Survey, World Petroleum Assessment, [Europe – Geologic Province](https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Europe_Geology/FeatureServer/1), [Former Soviet Union – Geologic Province](https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/FSU_Geology/FeatureServer/1) | Javni podatki USGS; izbor 7. 12. 2026 po polju `CODE`. Sedimentne kotline, Renski tektonski jarek in pokriti del vzhodnoevropske platforme. |
| [Geodetska uprava Republike Slovenije, Register prostorskih enot](https://podatki.gov.si/dataset/register-prostorskih-enot) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Zgodovinski sloj `SI.GURS.RPE:OBCINE_H`, stanje 1. 1. 2025: združene občine Ankaran, Izola, Koper in Piran. To je približek regionalni opredelitvi iz [*Geografija slovenske Istre*](https://www.hippocampus.si/ISBN/978-961-293-176-6.pdf); morje in hrvaški del Istre nista vključena. |
| Peter Bird (2003), [*An updated digital model of plate boundaries*](https://doi.org/10.1029/2001GC000252); Hugo Ahlenius, Nordpil, [pretvorba PB2002 v GIS](https://github.com/fraxen/tectonicplates/tree/339b0c56563c118307b1f4542703047f5f698fae) | [ODC Attribution 1.0](https://opendatacommons.org/licenses/by/1-0/). Za šolsko Afriško ploščo združimo nubijski (`AF`) in somalski (`SO`) del; za Evrazijsko vzamemo `EU`. Območji vključujeta tudi oceansko skorjo. |
| Natural Earth v5.1.2 (povezava in licenca zgoraj) | `ne_10m_land` za obalo, `ne_10m_geography_regions_polys` za Srednjesibirsko višavje in Ural, `ne_10m_geography_regions_elevation_points` za Etno in Vezuv. Pri Uralu združimo območje GMBA s poligonom Natural Earth, da vključimo tudi nižje dele Srednjega Urala. Identifikator je `neId`. |
| Global Volcanism Program, [Stromboli (211040)](https://volcano.si.edu/volcano.cfm?vn=211040), [*Volcanoes of the World* v5.4.1](https://doi.org/10.5479/si.GVP.VOTW5-2026.5.4), ur. E. Venzke, Smithsonian Institution; [Bulletin 48:2 (2023)](https://doi.org/10.5479/si.GVP.BGVN202302-211040) | Uporabljena je lega vulkana (38,789° N, 15,213° E), preverjena 7. 12. 2026; [pogoji uporabe GVP](https://volcano.si.edu/gvp_termsofuse.cfm), razdelek o podatkovni zbirki. |

## Vodovje

V igri je 37 rek in 14 jezerskih vprašanj. Osnovna sloja Natural Earth dopolnjujeta `curriculum-rivers.geojson.gz` in `curriculum-lakes.geojson.gz`. Pri istem ključu seed uporabi pripravljeni odgovor, tako da se dve različici reke ali jezera ne rišeta druga čez drugo.

| Vir | Izbor in obdelava |
| --- | --- |
| [Direkcija Republike Slovenije za vode (DRSV), Hidrografija](https://podatki.gov.si/dataset/hidrografija1), [Vodna telesa površinskih voda](https://podatki.gov.si/dataset/vodna-telesa-povrsinskih-voda); [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), izbor 7. 12. 2026 | Slovenske reke: odseki iz sloja `Hidrografija/4202`, izbrani po `IME_ID` (npr. dolenjska Krka, Reka pri Škocjanskih jamah). Pri Savi vključimo tudi Savo Dolinko in Savo Bohinjko. Slovenska jezera: vodne površine iz sloja `4205`; identifikatorji `HOBMPV_ID` ostanejo pri odgovoru. Za presihajoče Cerkniško jezero vzamemo obris vodnega telesa `SI141VT2` iz `Vodna_telesa/5506`; gladina se med letom spreminja. |
| Linke idr. (2019), [*Global hydro-environmental sub-basin and river reach characteristics at high spatial resolution*](https://doi.org/10.1038/s41597-019-0300-6), [RiverATLAS v1.0](https://www.hydrosheds.org/hydroatlas); [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | V evropski rečni mreži sledimo povezavam `NEXT_DOWN` med izbranima odsekoma `HYRIV_ID`. S tem dobimo glavni tok Vardarja, Tise in srbske Velike Morave ter odseke Save, Drave, Mure, Soče, Kolpe in Vipave zunaj Slovenije. Na stiku z DRSV črto odrežemo pri meji pokritja. Odseki so kartografski približek struge, zlasti ob izlivih. |
| Natural Earth v5.1.2, javna domena (povezava zgoraj) | Za Comsko jezero uporabimo evropski sloj `ne_10m_lakes_europe`, `ne_id=1159109333`. Enako poimenovani zapis v svetovnem sloju leži na jezeru Maggiore. Jenisej sestavimo iz spodnjega in zgornjega toka (`rivernum` 113 in 145), od sotočja pri Kizilu proti Karskemu morju. Pri drugih večjih vodah uporabimo osnovna sloja `ne_10m_rivers_lake_centerlines` in `ne_10m_lakes`. |

Za obnovo iz mape `backend` poženi `npm run geo:build:water` (Python 3.11+, `shapely==2.1.2`, `pyshp==2.3.1`). Skript preveri SHA-256 vhodov v `.geo-cache/`, iz arhiva RiverATLAS (2,4 GB) začasno razširi le evropsko tabelo in geometrijo ter zapiše izbrane oblike v EPSG:4326. Običajni zagon in seed potrebujeta le datoteke iz repozitorija.
