# Backend

API na vratih 8080 uporablja Node.js, TypeScript in [Drizzle ORM](https://orm.drizzle.team). PostgreSQL 17 z razširitvijo PostGIS (slika `postgis/postgis:17-3.5`) hrani geografske objekte, vprašanja, uporabnike in rezultate iger.

## Zagon baze

Za [zagon celotne igre z Dockerjem](../README.md#zagon-z-dockerjem) lokalni Node.js ni potreben. Vsebnik backenda pred zagonom API-ja izvede `npm run db:push` in `npm run db:seed`. Prvi ukaz omogoči PostGIS in z `drizzle-kit push` uskladi bazo s shemo iz `src/db/schema.ts`, brez generiranih migracij.

Za lokalni razvoj API-ja potrebuješ Docker in Node.js 20.9 ali novejši.

V korenu repozitorija zaženi bazo:

```bash
docker compose up -d db
```

Baza teče na vratih **5434**, ker so privzeta vrata 5432 pogosto zasedena z lokalno namestitvijo PostgreSQL. Če želiš druga vrata, jih nastavi z `DB_PORT` (npr. `DB_PORT=5440 docker compose up -d db`) in popravi `DATABASE_URL` v `.env`.

Nato v mapi `backend`:

```bash
npm install
cp .env.example .env
npm run db:push
npm run db:seed
npm run db:check
```

V ukazni vrstici Windows (cmd) namesto `cp` uporabi `copy .env.example .env`.

Če je vse v redu, `db:check` izpiše različici PostgreSQL in PostGIS ter število uporabnikov v tabeli `users`.

## Zagon API-ja

Ko baza teče in sta `db:push` ter `db:seed` končana, v mapi `backend` zaženi:

```bash
npm run dev
```

API je na voljo na `http://localhost:8080/api`.

| Endpoint | Kaj naredi |
| --- | --- |
| `POST /api/auth/register` | Ustvari račun in vrne žeton ter uporabnika. Ime in priimek sta obvezna, šola, letnik (1–4) in oddelek (A–H) neobvezni, a vpisani vsi trije ali noben |
| `POST /api/auth/login` | Preveri e-pošto in geslo ter vrne žeton in uporabnika |
| `GET /api/auth/me` | Vrne prijavljenega uporabnika, potreben je žeton |
| `PATCH /api/auth/me` | Spremeni ime, priimek, šolo, letnik in oddelek prijavljenega uporabnika z enakimi pravili kot pri registraciji. Brez šole se izbrišeta tudi letnik in oddelek |
| `PUT /api/auth/me/password` | Spremeni geslo, potrebna sta žeton in trenutno geslo (`currentPassword`, `newPassword`) |
| `DELETE /api/auth/me` | Izbriše račun z vsemi rezultati in igrami, potrebna sta žeton in geslo (`password`) |
| `GET /api/questions?type=capitals\|countries\|landforms\|seas\|lakes\|rivers&region=europe` | Vrne 10 naključnih vprašanj izbrane kategorije in celine brez pravilnega odgovora. `type` je ime kategorije. `region` je neobvezen, privzeto `europe`, dovoljene vrednosti so v enumu `question_region` |
| `POST /api/questions/check` | Preveri odgovor ter vrne pravilni odgovor in točke |
| `POST /api/questions/skip` | Za `questionId` vrne ime in geometrijo rešitve brez točkovanja |
| `GET /api/leaderboard?gameModeId=1&scope=all\|class` | Vrne do 10 igralcev po njihovem najboljšem rezultatu v izbranem načinu v zadnjih 7 dneh. `scope=class` vrne samo igralce iz razreda prijavljenega uporabnika in potrebuje žeton |
| `GET /api/results/me` | Vrne najboljši rezultat in število iger prijavljenega uporabnika po načinih igre in celinah, potreben je žeton |
| `GET /api/results/me/latest` | Vrne zadnjih 10 iger prijavljenega uporabnika v vseh načinih, potreben je žeton |
| `GET /api/results/me/:gameModeId` | Vrne do 10 najboljših iger prijavljenega uporabnika v izbranem načinu na vseh celinah, potreben je žeton |
| `POST /api/country-guess/games` | Ustvari igro Prepoznaj državo z 10 različnimi državami iz izbrane celine (`region` v telesu, privzeto `europe`) |
| `POST /api/country-guess/games/:id/guess` | Preveri odgovor za trenutno državo, ime razkrije šele pri pravilnem odgovoru |
| `POST /api/country-guess/games/:id/skip` | Preskoči trenutno državo in razkrije njeno ime |
| `POST /api/country-guess/games/:id/pause`, `/resume` | Ustavi in nadaljuje merjenje časa |
| `POST /api/country-guess/games/:id/finish` | Konča igro, tudi predčasno, in vrne zadetke, čas in odigrane države |
| `GET /api/geojson` | Vrne poenostavljene obrise vseh držav za prikaz na zemljevidu (GeoJSON, stisnjen z gzip, v predpomnilniku brskalnika en dan) |

V tekmovalni igri lahko pri `/guess` ali `/skip` pošlješ `pauseForReview: true`. Če po pravilnem odgovoru ali preskoku ostanejo vprašanja, se čas ustavi. Pred naslednjim vprašanjem pokliči `/resume`. Napačen odgovor časa ne ustavi.

Primeri zahtev so v `frontend/ui/api-examples.http`. Frontend lahko API kliče z naslova v `CORS_ORIGIN`, privzeto `http://localhost:3000`.

## Geografski podatki

1. **Priprava virov (`npm run geo:build`).** Skript `scripts/build-geo.mjs` prenese določene različice virov v `.geo-cache/`, preveri SHA-256 in zapiše štiri sloje v `src/data/features/`. Meje držav izvirajo iz [datasets/geo-countries](https://github.com/datasets/geo-countries); reke, jezera in glavna mesta iz [Natural Earth 1:10m](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson). Pripravljeni GeoJSON je del repozitorija, zato ta korak ob običajnem zagonu ni potreben.
2. **Uvoz v bazo (`npm run db:seed`).** `src/db/importFeatures.ts` združi dele osnovnih slojev z istim ključem v en objekt (`ST_Union`) ter pripravi prikazno geometrijo. Tako so vsi odseki Donave ena reka, deli Cipra iz `src/data/countryParts.json` pa ena država. Seed nato poveže vprašanja in države za ugibanje z objekti. Vse izvede v eni transakciji: neznan ključ izpiše skupaj z ID-jem vnosa in razveljavi uvoz. Ponoven uvoz ohrani ID-je objektov z istim ključem.
3. **Prikaz zemljevida (`GET /api/geojson`).** API ob zagonu prebere prikazne obrise držav iz baze. Vrne jih kot GeoJSON `FeatureCollection` z lastnostmi `country`, kodama ISO in seznamom `regions`. Regije določa `scripts/regions.json`; država je lahko v več regijah. Po spremembi virov ali regij poženi `geo:build`, nato `db:seed` in ponovno zaženi API. Brskalnik lahko obrise hrani en dan; API podpira gzip in ETag.

### Tabela `features`

Morja in relief imata vsak svoj pripravljeni sloj. Pri rekah in jezerih pripravljene geometrije dopolnjujejo osnovna sloja Natural Earth in imajo prednost pri istem ključu. [Viri geometrij](src/data/SOURCES.md) navajajo licence, izbor območij ter postopek za obnovo.

| Stolpec | Tip | Namen |
| --- | --- | --- |
| `id` | serial, primarni ključ | Nanj kažeta obvezna tuja ključa `questions.feature_id` in `guess_countries.feature_id` |
| `kind` | enum | `country`, `capital`, `landform`, `sea`, `lake` ali `river` |
| `natural_key` | text, unikaten | Stalni ključ za uvoz, npr. `river:Danube` |
| `name` | text | Ime objekta, npr. `Danube` |
| `geom` | geometry(Geometry, 4326) | Celotna geometrija za točkovanje na strežniku; prostorski indeks GiST |
| `geom_display` | geometry(Geometry, 4326) | Edina geometrija objekta, ki jo API pošlje brskalniku. Toleranca poenostavitve je največ 0,02°, pri ozkih prelivih manjša; pri točkah je geometrija enaka `geom` |
| `properties` | jsonb | Lastnosti iz vira, npr. kodi ISO in regije države |
| `source` | text | Vir objekta, npr. `gmba` za gorstva ali `gurs_rpe` za Slovensko Istro; podrobnosti so v `properties` in seznamu virov |

Geometriji lahko primerjaš v SQL:

```sql
SELECT natural_key, ST_GeometryType(geom), ST_NPoints(geom), ST_NPoints(geom_display)
FROM features WHERE natural_key IN ('country:Cyprus', 'river:Danube', 'capital:Ljubljana');
```

## Prijava in registracija

Registracija zahteva e-pošto, uporabniško ime, geslo, ime in priimek (do 100 znakov). Podatki za razredno lestvico (`school`, `grade`, `classLetter`) so neobvezni, a jih moraš poslati skupaj.

```http
POST /api/auth/register
Content-Type: application/json

{ "email": "ucenec@primer.si", "username": "ucenec", "password": "dolgogeslo", "firstName": "Ana", "lastName": "Novak" }
```

Prijava sprejme samo `email` in `password`. Oba endpointa vrneta enak odgovor:

```json
{
  "token": "eyJhbGciOi...",
  "user": {
    "id": "6f1c1f0e-...",
    "email": "ucenec@primer.si",
    "username": "ucenec",
    "createdAt": "2026-11-05T10:00:00.000Z"
  }
}
```

Žeton velja 7 dni. Pri zaščitenih endpointih ga pošlješ v glavi, na frontendu za to skrbi `addAuthorization`:

```http
Authorization: Bearer eyJhbGciOi...
```

Zahteve za vnos:

- e-pošta mora biti veljavna, shrani se z malimi črkami,
- uporabniško ime ima od 3 do 50 znakov: črke, številke, pike, vezaji in podčrtaji,
- geslo ima od 8 do 128 znakov, v bazi je shranjen samo njegov hash (argon2).

| Status | Kdaj |
| --- | --- |
| `400` | Neveljaven vnos, opis je v polju `error` |
| `401` | Napačna e-pošta ali geslo, manjkajoč ali neveljaven žeton |
| `409` | E-pošta ali uporabniško ime že obstaja |

Nov endpoint zaščitiš z middlewarom `requireAuth` iz `src/auth.ts`, id uporabnika je nato v `res.locals.userId`.

Za podpisovanje žetonov je potrebna nastavitev `JWT_SECRET` z vsaj 32 znaki, brez nje se strežnik ne zažene. Vrednost za razvoj je v `.env.example`.

## Ukazi

| Ukaz | Kaj naredi |
| --- | --- |
| `npm run dev` | Zažene API in ga ob spremembi kode znova naloži |
| `npm start` | Zažene API brez samodejnega nalaganja |
| `npm run geo:build` | Iz virov pripravi štiri datoteke GeoJSON za uvoz |
| `npm run geo:build:seas` | Iz podatkov IHO in Natural Earth pripravi evropske geometrije za kategorijo `seas` |
| `npm run geo:build:world-seas` | Iz podatkov Natural Earth pripravi geometrije kategorije `seas` za druge celine |
| `npm run geo:build:relief` | Pripravi izbrana območja za kategorijo `landforms` |
| `npm run geo:build:water` | Pripravi dopolnilna sloja rek in jezer iz podatkov DRSV, RiverATLAS in Natural Earth |
| `npm run db:seed` | Uvozi objekte, vprašanja in države za ugibanje ter jih poveže po ključih |
| `npm run db:push` | Omogoči PostGIS in uskladi bazo s shemo iz `src/db/schema.ts` |
| `npm run db:studio` | Odpre Drizzle Studio, pregledovalnik baze v brskalniku |
| `npm run db:check` | Preveri povezavo z bazo, različico PostGIS in tabelo `users` |
| `npm run typecheck` | Preveri tipe v TypeScriptu |

## Tabela `users`

| Stolpec | Tip | Opomba |
| --- | --- | --- |
| `id` | uuid | Ustvari ga baza |
| `email` | varchar(255) | Unikaten, ne glede na velike in male črke |
| `username` | varchar(50) | Unikaten, ne glede na velike in male črke |
| `password_hash` | text | Samo hash gesla, ki ga naredi API, nikoli geslo |
| `created_at` | timestamptz | Čas registracije |
| `updated_at` | timestamptz | Čas zadnje spremembe |

## Tabela `questions`

| Stolpec | Tip | Opomba |
| --- | --- | --- |
| `id` | integer | Stalna številka, ki jo določi seed |
| `category` | enum | Razdelek iz dokumenta z vprašanji, glej spodaj |
| `region` | enum | Celina (`question_region`), nastavi jo `index.ts` mape celine z `withRegion` |
| `prompt` | text | Besedilo vprašanja |
| `fact` | text | Zanimivost, prikazana po odgovoru |
| `feature_id` | integer | Obvezna povezava na `features.id`; geometrijo API razkrije šele po oddaji ali preskoku |

Vprašanja o državah in glavnih mestih so na voljo za vseh šest naseljenih celin. Nabor zajema članice OZN, Palestino, Vatikan, Kosovo in Tajvan. Severna Amerika vključuje Srednjo Ameriko in Karibe, Oceanija pa tudi Avstralijo. **Prepoznaj državo** je ločen način igre; pri vadbi in tekmovanju strežnik izbira po celinah obrisa (`features.properties.regions`), zato je lahko ista država na voljo na več celinah.

Države, morja, relief in jezera imajo poligone, reke črte, glavna mesta in vulkanski vrhovi pa točke. Vodovje obsega 91 rek in 66 vprašanj o jezerih.

PostGIS izračuna razdaljo do celotnega objekta. Pri državah `selectedCountry` določa, kateri obris je igralec izbral; ujemanje z imenom iskane države prinese eno točko. Pri zahtevah brez tega polja velja klik v notranjost ali na mejo (pri Vatikanu tudi do 1 km od meje). Pri morskem ali reliefnem območju klik vanj ali na mejo prinese 1000 točk; zunaj njega točke z razdaljo takoj padajo in odgovor je do 250 km delno pravilen. Pri črtah, točkah in jezerih igralec do 25 km prejme vseh 1000 točk; do 50 km je odgovor pravilen, do 250 km delno pravilen. `POST /api/questions/check` vrne prikazno geometrijo (`correctAnswer`), ime, točko za oznako na zemljevidu (`labelPoint`), oceno, točke in razdaljo v kilometrih.

### Datoteke z vprašanji

Vprašanja so razdeljena po celinah (mapa) in kategorijah (datoteka):

```
src/db/seedQuestions/
  index.ts          združi vse celine v seznam seedQuestions
  europe/
    index.ts        združi vse kategorije Evrope
    capitals.ts
    countries.ts
    ...
```

Za novo vprašanje v bazi poišči `natural_key` objekta. Pri istoimenskih rekah ali jezerih lahko ključ vsebuje tudi identifikator iz vira. V polje `naturalKey` prepiši **celoten ključ**, vključno s predpono in velikimi črkami:

```sql
SELECT natural_key FROM features WHERE kind = 'river' AND name = 'Danube';
-- river:Danube
```

V datoteko celine in kategorije vnesi prosti ID, kategorijo, slovensko vprašanje in zanimivost ter ključ. Obstoječa Donava v `europe/rivers.ts` ima tako `id: 6001`, `prompt: "Poišči Donavo"` in `naturalKey: "river:Danube"`. Nato poženi `npm run db:seed`. Koordinate in številčni `feature_id` ne sodijo v datoteko vprašanj.

Vprašanja v kategorijskih datotekah imajo tip `SeedQuestion` in nimajo polja `region`. Celino vsem vprašanjem v mapi doda `withRegion` iz `src/db/seedQuestions/types.ts`, zato je zapisana samo na enem mestu.

Nova celina:

1. Ustvari mapo, npr. `src/db/seedQuestions/asia/`, in v njej po eno datoteko na kategorijo po vzoru `europe/`.
2. V mapi dodaj `index.ts`, ki kategorije združi: `export const asia = withRegion("asia", [...capitals, ...countries])`.
3. Seznam dodaj v `src/db/seedQuestions/index.ts`: `[...europe, ...asia]`.

Celine `europe`, `asia`, `africa`, `north_america`, `south_america` in `oceania` že obstajajo v enumu `question_region`. Novo vrednost (npr. `antarctica`) dodaj v `src/db/schema.ts` in zaženi `npm run db:push`.

### ID-ji vprašanj

ID določi avtor vprašanja po pravilu:

```
id = celina × 100000 + kategorija × 1000 + zaporedna številka (1–999)
```

Celine so vrednosti enuma `question_region`. Nova vrednost dobi naslednjo prosto številko.

| Celina | Številka |
| --- | --- |
| `europe` | 0 |
| `asia` | 1 |
| `africa` | 2 |
| `north_america` | 3 |
| `south_america` | 4 |
| `oceania` | 5 |

| Kategorija | Številka |
| --- | --- |
| `capitals` | 1 |
| `countries` | 2 |
| `landforms` | 3 |
| `seas` | 4 |
| `lakes` | 5 |
| `rivers` | 6 |

Primeri: Alpe (Evropa, relief) imajo ID `3001`, Himalaja (Azija, relief) bi imela `103001`, Nil (Afrika, reke) pa `206001`.

- Vsaka kombinacija celine in kategorije ima svoj razpon, zato dva avtorja ne moreta izbrati istega ID-ja.
- ID celino samo nakazuje. Koda naj jo bere iz stolpca `region`, ne iz ID-ja.
- Obstoječih ID-jev ne spreminjaj. Seed izbriše vprašanja, katerih ID-ja ni več v seznamu, in jih vstavi kot nova.

## Igra Prepoznaj državo

Strežnik vodi celotno igro: izbere države, preverja odgovore, šteje zadetke in meri čas brez pavz. Štoparica na frontendu je samo prikaz, končni čas pride iz `finish`.

| Tabela | Kaj hrani |
| --- | --- |
| `guess_countries` | Države za ugibanje: `name`, sprejeta druga imena `aliases` in povezava `feature_id` na državo v `features`. Seznam je v `src/db/seedGuessCountries.ts` |
| `country_guess_games` | Ena igra: celina, vrsta igre (vadba ali tekmovanje), začetek, konec in čas pavz. Rezultat končanega tekmovanja prijavljenega igralca se shrani s celino igre. |
| `country_guess_rounds` | Države posamezne igre po vrsti, njihov status (`pending`, `correct`, `skipped`) in zadnji odgovor |

Pri preverjanju se ne upoštevajo velike črke, strešice in odvečni presledki. Igralec lahko odgovarja samo na trenutno državo, drugače API vrne 409.

## Ponastavitev baze

Ta ukaz v korenu repozitorija ustavi bazo in **izbriše vse podatke**:

```bash
docker compose down -v
```

Po tem bazo znova zaženeš ter izvedeš `db:push` in `db:seed`, kot je opisano zgoraj.
