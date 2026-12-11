# <img src="frontend/ui/app/icon.svg" width="36" height="36" alt=""> Meridiani

Meridiani je spletna igra za srednješolce, ki želijo utrditi znanje geografije. Na zemljevidu lahko na primer poiščeš Dravo in si ogledaš njen tok ali pa po obrisu prepoznaš državo.

## Kaj lahko počneš v igri?

- **Raziskuj šest celin.** Izberi celino in na zemljevidu poišči države, glavna mesta, reke, jezera, morja ali relief.
- **Prepoznaj državo.** Vpiši ime označene države. Pri vadbi čas ni pomemben, pri tekmovanju pa hitrejši pravilni odgovori prinesejo več točk.
- **Preveri svoj odgovor.** Pri nalogah na zemljevidu se po odgovoru ali preskoku prikažeta rešitev in zanimivo dejstvo. Na koncu igre lahko pregledaš svoje odgovore.
- **Primerjaj rezultate.** Igraš lahko brez računa. S prijavo lahko spremljaš svoje rezultate na tedenski lestvici, z vpisom šole, letnika in oddelka pa se pomeriš tudi s sošolci.

## Izgled

[<img src="docs/screenshots/desktop.webp" width="640" alt="Pravilen odgovor pri iskanju Grčije na zemljevidu Evrope.">](docs/screenshots/desktop.webp) [<img src="docs/screenshots/mobile.webp" width="180" alt="Izbrana Venezuela na zemljevidu Južne Amerike pred oddajo odgovora.">](docs/screenshots/mobile.webp)

Zemljevid: [OpenFreeMap](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/), [© OpenStreetMap](https://www.openstreetmap.org/copyright) · [Viri geografskih podatkov igre](backend/src/data/SOURCES.md)

## Zagon z Dockerjem

V korenu repozitorija zaženi:

```bash
docker compose up --build -d
```

Ko so storitve pripravljene, odpri [localhost:3000](http://localhost:3000). Za lokalni zagon datoteka `.env` ni potrebna; API pred zagonom pripravi bazo in uvozi podatke. Storitve ustaviš z `docker compose down`, podatki pa ostanejo shranjeni.

Za lokalni razvoj: [uporabniški vmesnik (Next.js)](frontend/README.md#zagon) · [API in baza (PostgreSQL/PostGIS)](backend/README.md).
