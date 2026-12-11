# Meridiani

Učna igra iz geografije in zgodovine za 7., 8. in 9. razred osnovne šole. Učenec dobi nalogo, na primer »Poišči Madrid«, in izbere točko na zemljevidu. Rešitev, oddaljenost, točke in zanimivost vidi po oddaji odgovora.

## Zagon

Za [zagon celotne igre z Dockerjem](../README.md#zagon-z-dockerjem) zaženi `docker compose up --build -d` v korenu repozitorija in odpri [localhost:3000](http://localhost:3000).

Za lokalni razvoj uporabi [Node.js](https://nodejs.org) 22.12 ali novejši in najprej zaženi [backend z napolnjeno bazo PostGIS](../backend/README.md).

V `frontend/ui/.env.local` nastavi naslov API-ja:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8080/api
```

```bash
cd frontend
npm install
npm run build --workspace @meridiani/components
npm run ui
```

Nato odpri [http://localhost:3000](http://localhost:3000).

## Kako zemljevid dobi podatke

- **Pred igro:** `GET /api/geojson` vrne poenostavljene obrise držav iz `features.geom_display`. MapLibre uporabi `properties.regions` za obarvanje izbrane regije. Obrisi niso del paketa aplikacije.
- **Vprašanja na zemljevidu:** `GET /api/questions?type=rivers` na primer vrne vprašanja o rekah (`id`, `prompt`, `fact`). Ko igralec odda odgovor, `Game.tsx` pošlje `questionId` in `answer: { lng, lat }` na `POST /api/questions/check`. Pri državah pošlje tudi `selectedCountry`, ime označene države, ki določa zadetek. V drugih kategorijah razdaljo in točke določa geometrija na strežniku. Ob preskoku `POST /api/questions/skip` sprejme `questionId` in vrne ime ter geometrijo rešitve brez točk ali razdalje.
- **Prikaz odgovora:** `WorldMap` iz `correctAnswer` nariše točko, črto ali poligon in prilagodi pogled. Pri gorstvu ali morju vidiš obris območja, pri vulkanu vrh, pri reki pa njen tok. [Viri geometrij](../backend/src/data/SOURCES.md) so navedeni pri podatkih. Ob `labelPoint` se prikažeta razdalja in zanimivost. Vatikan je na osnovnem zemljevidu zaradi vidnosti povečan; to ne spremeni geometrije za točkovanje.
- **Prepoznaj državo:** `POST /api/country-guess/games` prejme `region` in `isPractice`. Za vsako od desetih držav izbrane celine vrne `mapName`. Zemljevid označi državo z enakim `properties.country` in približa njen obris. Slovensko ime, ki ga vpiše igralec, in sprejete različice preveri strežnik.

Primeri zahtev in odgovorov so v [`ui/api-examples.http`](ui/api-examples.http).
