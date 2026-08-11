# Edata Taken

Een lokaal Jira-takenbord met Nuxt 4, Tailwind CSS 4 en SQLite. Taken worden standaard in **Todo** aangemaakt en zijn met slepen of de statusknoppen te verplaatsen naar **Bezig**, **On hold** en **Klaar**.

## Lokaal starten

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. De database wordt automatisch aangemaakt in `data/taken.db`.

## Deployen zonder Docker

Maak lokaal een productiebuild:

```bash
npm run build
```

Plaats vervolgens de map `.output` op je server en start hem vanuit de projectmap:

```bash
DATABASE_PATH=/pad/naar/veilige-data/taken.db npm run start
```

De server draait standaard op poort 3000. Zet eventueel `PORT=8080` erbij voor een andere poort. De SQLite-database blijft bewaard op de opgegeven locatie; kies dus een map die schrijfrechten heeft en niet wordt overschreven bij een volgende deploy. Zie `.env.example`.
