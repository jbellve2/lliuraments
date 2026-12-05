# Lliuraments

Eina web per a un sol usuari, pensada perquè un professor segueixi les entregues
(*pràctiques*) d'un grup classe. Mostra una única taula — una fila per alumne, una
columna per pràctica — on cada cel·la indica si l'entrega s'ha lliurat **a temps**,
s'ha lliurat **tard** o **pendent**. El professor pot donar d'alta, reanomenar i
eliminar alumnes i pràctiques, i l'estat de cada cel·la es deriva sempre de les
dades, mai s'emmagatzema.

Sense login, funciona en local a l'ordinador del professor, **zero dependències** i
**sense pas de muntatge**: només cal Node.js (mòduls integrats).

## Com començar

```bash
npm start          # arrenca el servidor a http://localhost:3000
npm test           # executa els tests automatitzats (node --test)
```

El servidor escolta al port 3000 (o al que indiqui la variable d'entorn `PORT`) i
obre l'aplicació a <http://localhost:3000>.

## Estructura del projecte

```
lliuraments3/
├── server.js                # servidor HTTP amb mòduls integrats de Node; serveix webs/ i l'API /api
├── package.json             # "type": "module"; scripts: start i test
├── PLAN.md                  # planificació: objectiu, model de dades, API i tasques
├── tasks/                   # un fitxer per tasca, amb criteris d'acceptació i secció "Do not"
├── tests/
│   ├── lliuraments.test.mjs # tests unitaris de la lògica de domini (node:test + node:assert)
│   └── api.test.mjs         # tests d'API: servidor a port 0 amb una còpia temporal de les dades
├── data/
│   └── lliuraments.json     # fitxer de dades; es llegeix a cada petició i es reescriu a cada canvi
└── webs/                    # tot el que carrega el navegador; cap fitxer web a l'arrel
    ├── index.html           # la pàgina única
    ├── styles.css           # estil net, *mobile-first* i accessible
    ├── lliuraments.js       # lògica de domini pura (sense DOM ni xarxa), en format ESM
    └── main.js              # enganxament de la pàgina: renderitzat del DOM + crides fetch
```

La separació clau és `webs/lliuraments.js`: un mòdul ES **sense DOM i sense crides
de xarxa** que l'importen tant el navegador (a través de `main.js`) com `server.js`
i els tests de Node. Així les regles de negoci viuen en un sol lloc i són
testeables sense instal·lar res, mentre `server.js` (rutes, E/S, validació) i
`main.js` (renderitzat i esdeveniments) capes prims al voltant.

## Model de dades

`data/lliuraments.json` conté un objecte amb tres llistes; els ids són enters
autoincrementals per llista i les dates en format `YYYY-MM-DD`:

```json
{
  "practices": [{ "id": 1, "title": "UDA1 - Markdown", "dueDate": "2026-03-15" }],
  "students":  [{ "id": 1, "name": "Maria Puig", "group": "2DAM" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-03-10" }]
}
```

- Una entrega s'identifica de manera única per la parell `(studentId, practiceId)`;
  no hi ha un id d'entrega separat.
- L'estat de la cel·la **es deriva**, mai s'emmagatzema: sense entrega → *pendent*;
  `date ≤ dueDate` → *lliurat a temps*; `date > dueDate` → *tard*.
- En eliminar un alumne o una pràctica s'eliminen també les seves entregues
  (esborrat en cascada), perquè la taula no mostri mai files o columnes fantasma.

## API (JSON sota `/api`)

| Mètode i ruta | Cos | Efecte |
|---|---|---|
| `GET /api/data` | – | instantània completa `{practices, students, deliveries}` |
| `POST /api/students` | `{name, group}` | crea un alumne amb l'enter `id` següent |
| `PUT /api/students/:id` | `{name, group}` | reanomena / canvia el grup |
| `DELETE /api/students/:id` | – | elimina l'alumne i les seves entregues |
| `POST /api/practices` | `{title, dueDate}` | crea una pràctica |
| `PUT /api/practices/:id` | `{title, dueDate}` | edita el títol o la data límit |
| `DELETE /api/practices/:id` | – | elimina la pràctica i les seves entregues |
| `POST /api/deliveries` | `{studentId, practiceId, date}` | marca una entrega; **409** si ja n'existia una (regla de cel·la bloquejada, també al servidor) |
| `DELETE /api/deliveries/:studentId/:practiceId` | – | desfà una entrega (la pàgina només l'ofereix darrere un diàleg de confirmació) |

Un id desconegut respon `404`; un cos o una data mal formats responen `400`. Totes
les escriptures són atòmiques a `data/lliuraments.json`: s'escriu un fitxer
temporal i es fa *rename* sobre l'original, de manera que mai s'observa un fitxer
de dades a mig escriure. El servidor només serveix fitxers estàtics dins de
`webs/`; qualsevol ruta que resoldria fora de `webs/` respon `404` en JSON, així
el fitxer de dades no es pot filtrar per la via estàtica.

## Estat del projecte

Les tasques es gestionen des del tauler de `PLAN.md` (secció «## Tasks»). Fins ara:

1. **T01 · Taula de solament lectura** — el servidor arrenca amb `npm start` i la
   pàgina mostra la taula real de seguiment (alumnes per files, pràctiques per
   columnes, cada cel·la amb el seu estat) a partir de `data/lliuraments.json`,
   encara sense cap manera d'editar res.
2. **T02 · Gestió d'alumnes** — es poden afegir (nom + grup), reanomenar i
   eliminar alumnes; la taula es redibuixa de seguida i les entregues de
   l'alumne eliminat desapareixen amb ell.
3. **T03 · Gestió de pràctiques** — es poden afegir (títol + data límit), editar
   i eliminar pràctiques; en eliminar-ne una, les seves entregues desapareixen de
   totes les files a la vegada, i editar una data límit pot fer canviar
   l'estat de les cel·les d'aquella columna.

Pendent per a les properes tasques: marcar entregues (T04), desfer-les amb
confirmació (T05) i les dades de resum per alumne i per pràctica amb el poliment
final (T06).

## Proves

`npm test` executa `node --test`, que descobreix `tests/*.test.mjs` amb el runner
integrat de Node (`node:test` + `node:assert`, sense res instal·lat). Cobereixen:

- **Lògica de domini** (`tests/lliuraments.test.mjs`): derivació de l'estat de la
  cel·la (a temps/tard/pendent, inclòs el cas límit `date === dueDate`), recomptes
  per alumne, percentatge d'entregues per pràctica, validació de cossos i de
  dates, i l'autoincrement d'ids.
- **API** (`tests/api.test.mjs`): cada test arrenca `createServer` al port 0 amb
  una còpia temporal de les dades, hi arriba amb `fetch` i tanca el servidor al
  final; cobereix el camí feliç de cada endpoint i els errors (`409`, `404`,
  `400`), l'esborrat en cascada i la persistència (les dades sobreviuen a un
  reinici perquè el fitxer es torna a llegir). Cap test no modifica mai
  `data/lliuraments.json`.
