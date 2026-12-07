# Backend

Zaledje igre Meridiani v Node.js in TypeScriptu. Podatki so v bazi PostgreSQL 17 z razširitvijo PostGIS (slika `postgis/postgis:17-3.5`), do katere dostopamo z [Drizzle ORM](https://orm.drizzle.team). Vsebuje bazo s tabelama uporabnikov in vprašanj ter API na vratih 8080.

## Zagon baze

Potrebuješ Docker Desktop in Node.js 20.9 ali novejši.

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
| `POST /api/auth/register` | Ustvari račun in vrne žeton ter uporabnika |
| `POST /api/auth/login` | Preveri e-pošto in geslo ter vrne žeton in uporabnika |
| `GET /api/auth/me` | Vrne prijavljenega uporabnika, potreben je žeton |
| `GET /api/questions?type=capitals\|countries\|landforms\|seas\|lakes\|rivers&region=europe` | Vrne 10 naključnih vprašanj izbrane kategorije in celine brez pravilnega odgovora. `type` je ime kategorije. `region` je neobvezen, privzeto `europe`, dovoljene vrednosti so v enumu `question_region` |
| `POST /api/questions/check` | Preveri odgovor ter vrne pravilni odgovor in točke |
| `GET /api/leaderboard?gameModeId=1` | Za zdaj vrne prazen seznam, ker rezultatov še ne shranjujemo |
| `POST /api/country-guess/games` | Ustvari igro Ugotovi državo z 10 naključnimi državami |
| `POST /api/country-guess/games/:id/guess` | Preveri odgovor za trenutno državo, ime razkrije šele pri pravilnem odgovoru |
| `POST /api/country-guess/games/:id/skip` | Preskoči trenutno državo in razkrije njeno ime |
| `POST /api/country-guess/games/:id/pause`, `/resume` | Ustavi in nadaljuje merjenje časa |
| `POST /api/country-guess/games/:id/finish` | Konča igro, tudi predčasno, in vrne zadetke, čas in odigrane države |
| `GET /api/geojson` | Vrne poenostavljene obrise vseh držav za prikaz na zemljevidu (GeoJSON, stisnjen z gzip, v predpomnilniku brskalnika en dan) |

Primeri zahtev so v `frontend/ui/api-examples.http`. Frontend lahko API kliče z naslova v `CORS_ORIGIN`, privzeto `http://localhost:3000`.

## Obrisi držav

Obrise vseh držav sveta pripravi skript `scripts/build-geo.mjs` iz [datasets/geo-countries](https://github.com/datasets/geo-countries) (Natural Earth, 10m Admin-0 Countries):

```bash
npm run geo:build
```

Skript prenese vir v `.geo-cache/` (ni v repozitoriju), preveri, da je to pričakovana datoteka, in ustvari:

| Datoteka | Namen |
|---|---|
| `src/data/world.geo.json` | Vse točke vira, za točkovanje v `src/countryShapes.ts` |
| `src/data/world.display.geo.json` | Poenostavljeni obrisi za prikaz, vrne jih `GET /api/geojson` |

Ustvarjenih datotek ne urejaj ročno, ob naslednjem zagonu skripta se prepišejo. Vsaka država ima lastnosti `country` (angleško ime, s katerim se nanjo sklicujejo vprašanja), ISO kodi (`-99`, kjer je ni, npr. Kosovo) in `regions`.

- **Regije** so v `scripts/regions.json`, imena so enaka kot v enumu `question_region`. Država je lahko v več regijah (npr. Rusija v `europe` in `asia`); država brez regije (npr. Antarktika) se na zemljevidu nikoli ne obarva. Frontend obarva samo države izbrane regije. Po spremembi poženi `npm run geo:build`.
- **Države iz več obrisov**: Ciper je en odgovor, v podatkih pa je razdeljen na več delov. Seznam delov je v `src/data/countryParts.json`.
- **Preverjanje imen**: `npm run db:seed` se ustavi, če ime v `country` ali `mapCountries` nima obrisa v `world.geo.json`.

## Geometrije v PostGIS

`npm run geo:build` pripravi tudi štiri datoteke v `src/data/features/`: meje držav iz `geo-countries` ter glavna mesta, imenovane reke in jezera iz [Natural Earth 1:10m](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson). Za glavna mesta izbere zapise z `ADM0CAP = 1` in `FEATURECLA = 'Admin-0 capital'`. Različice virov in njihove kontrolne vsote SHA-256 so v `scripts/build-geo.mjs`. Datoteke GeoJSON so del repozitorija, zato `db:seed` ne potrebuje dostopa do spleta.

`db:seed` najprej uvozi te sloje v tabelo `features` (definicija: `src/db/schema.ts`). Vsaka vrstica ima enoličen `natural_key`, npr. `country:Cyprus` ali `river:Danube`. Deli z istim ključem se združijo, istoimenske reke ali jezera pa imajo po potrebi v ključu še identifikator vira. Ponoven uvoz ohrani ID obstoječega ključa.

Stolpec `geom` hrani celotno geometrijo v EPSG:4326, `geom_display` pa geometrijo za prikaz, poenostavljeno s toleranco 0,02°. Pri točkah sta enaki. Poleg njiju so v vrstici še vrsta (`kind`), ime, vir in lastnosti, npr. ISO kodi in regije države. Geometrije lahko pregledaš v Drizzle Studiu ali v SQL:

```sql
SELECT natural_key, ST_GeometryType(geom), ST_NPoints(geom), ST_NPoints(geom_display)
FROM features WHERE natural_key IN ('country:Cyprus', 'river:Danube', 'capital:Ljubljana');
```

## Prijava in registracija

Registracija sprejme e-pošto, uporabniško ime in geslo:

```http
POST /api/auth/register
Content-Type: application/json

{ "email": "ucenec@primer.si", "username": "ucenec", "password": "dolgogeslo" }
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
| `npm run db:seed` | V bazo vnese vprašanja in obstoječa posodobi, zato ga lahko poženeš večkrat |
| `npm run db:push` | Omogoči PostGIS in uskladi bazo s shemo iz `src/db/schema.ts` |
| `npm run db:studio` | Odpre Drizzle Studio, pregledovalnik baze v brskalniku |
| `npm run db:check` | Preveri povezavo z bazo, različico PostGIS in tabelo `users` |
| `npm run typecheck` | Preveri tipe v TypeScriptu |

## Sprememba sheme

1. Uredi `src/db/schema.ts`.
2. Zaženi `npm run db:push`. Shema se uskladi neposredno, brez migracijskih datotek.
3. Če si spremenil tudi začetne podatke, zaženi `npm run db:seed`.

Če obstoječa baza še vsebuje ukinjene kategorije, pred prvim `db:push` oziroma `docker compose up --build` enkrat odstrani njihova vprašanja in stari stolpec `answer`. V bazi, ki že teče v Dockerju s privzetimi nastavitvami, iz korena repozitorija zaženi:

```bash
docker compose exec db psql -U meridiani -d meridiani -c "DELETE FROM questions WHERE category::text IN ('cities', 'islands', 'basins', 'guess_country'); ALTER TABLE questions DROP COLUMN IF EXISTS answer;"
```

Tako lahko `db:push` zoži enum, ne da bi ponastavil bazo z uporabniki, igrami in rezultati. Za novo bazo ta korak ni potreben.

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
| `hint` | text | Namig, lahko je prazen |
| `fact` | text | Zanimivost, prikazana po odgovoru |
| `lng`, `lat` | double precision | Pravilni odgovor, API ga razkrije šele po oddaji |
| `country` | text | Ime (`properties.country`) v `src/data/world.geo.json`, ko je odgovor država |

Igrane kategorije so `capitals`, `countries`, `landforms`, `seas`, `lakes` in `rivers`. Seznam je v enumu `question_category` v `src/db/schema.ts`. Pri reliefu, morjih in rekah so koordinate le približna točka, zato bodo te kategorije za točkovanje potrebovale prave oblike.

Pri mestih je odgovor pravilen do 30 km od mesta in delno pravilen do 150 km. Pri državah je pravilen klik znotraj meja ali do 30 km od točke, delno pravilen pa do 50 km od meje.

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

Novo vprašanje dodaš v datoteko svoje celine in kategorije, nato poženeš `npm run db:seed`.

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

## Igra Ugotovi državo

Strežnik vodi celotno igro: izbere države, preverja odgovore, šteje zadetke in meri čas brez pavz. Štoparica na frontendu je samo prikaz, končni čas pride iz `finish`.

| Tabela | Kaj hrani |
| --- | --- |
| `guess_countries` | Države za ugibanje: `name`, sprejeta druga imena `aliases` in imena v zemljevidu `map_countries`. Seznam je v `src/db/seedGuessCountries.ts` |
| `country_guess_games` | Ena igra: začetek, konec in čas pavz |
| `country_guess_rounds` | Države posamezne igre po vrsti, njihov status (`pending`, `correct`, `skipped`) in zadnji odgovor |

Pri preverjanju se ne upoštevajo velike črke, strešice in odvečni presledki. Igralec lahko odgovarja samo na trenutno državo, drugače API vrne 409.

## Ponastavitev baze

Ta ukaz v korenu repozitorija ustavi bazo in **izbriše vse podatke**:

```bash
docker compose down -v
```

Po tem bazo znova zaženeš ter izvedeš `db:push` in `db:seed`, kot je opisano zgoraj.
