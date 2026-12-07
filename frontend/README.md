# Meridiani

Učna igra iz geografije in zgodovine za 7., 8. in 9. razred osnovne šole. Učenec dobi nalogo, na primer »Glavno mesto Španije«, klikne na zemljevid Evrope in takoj vidi pravilni odgovor, oddaljenost od njega, točke in zanimivost iz učne snovi.

## Zagon po kloniranju

Potrebuješ [Node.js](https://nodejs.org) 20.9 ali novejši.

Vprašanja in obrisi držav (`/geojson`) se naložijo iz API-ja. Najprej zaženi [backend](../backend/README.md).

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
