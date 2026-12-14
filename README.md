# Lliuraments

Eina web per a **un sol usuari** — un professor que fa el seguiment de les pràctiques que
lliuren els alumnes d'un grup.

Una sola pàgina amb una taula: **una fila per alumne i una columna per pràctica**. Cada cel·la
mostra l'estat de l'entrega d'aquell alumne en aquella pràctica —`Lliurat`, `Tard` o
`Pendent`— i es calcula sempre a partir de les dades, mai no s'emmagatzema.

## Què hi pots fer

- **Veure el seguiment sencer d'un grup** en una sola graella, amb el percentatge de lliuraments
  i els dies que queden per a la data límit a la capçalera de cada pràctica (`Queden 9 dies`,
  `Venç avui`, `Fora de termini`…), i un resum per alumne a la darrera columna
  (`Lliurats: 2 · Tardans: 1 · Pendents: 3`).
- **Gestionar els alumnes**: afegir-ne (nom + grup), reanomenar-los, canviar-los el grup i
  eliminar-los. L'edició i l'esborrat es fan a la mateixa fila, sense sortir de la taula.
- **Gestionar les pràctiques**: afegir-ne (títol + data de lliurament), editar-les i
  eliminar-les.
- **Marcar un lliurament**: es fa clic sobre una cel·la `Pendent`, s'obre un selector de data
  dins la cel·la i es tria el dia del lliurament. La cel·la queda bloquejada: un cop marcat,
  el lliurament no s'edita, només es pot desfer.
- **Desfer un lliurament**: una cel·la ja marcada ofereix el botó `Desfés`, que primer demana
  confirmació; si es confirma, la cel·la torna a `Pendent`.
- **Marcar i desfer sense recàrregues**: cada acció torna la llista completa de dades i la
  taula es redibuixa a partir de la resposta del servidor.

No hi ha login: l'aplicació no demana cap usuari ni cap contrasenya (vegeu l'avís del final).

## Requisits

- **Node.js 20 o superior** (el runner integrat `node --test` cal que hi sigui; s'ha provat
  amb Node 26).
- **Cap dependència**: el projecte no fa servir cap paquet de tercers i no té pas de
  muntatge. No cal `npm install`; només cal Node.

## Com arrencar l'aplicació

```bash
npm start          # arrenca el servidor i obre l'aplicació a http://localhost:3000
```

`npm start` executa `node server.js`. El servidor escolta al port **3000**, o al que indiqui la
variable d'entorn `PORT`. Un cop arrencat, obre <http://localhost:3000> al navegador.

**Compte**: executa `npm start` a l'arrel del repositori, no dins de `cli/`. La carpeta `cli/`
conté un programa de línia d'ordres **separat** de l'aplicació web; si hi arrenques `npm start`,
obtindràs l'ajut del CLI en lloc del servidor. El CLI s'executa amb una pregunta, per exemple:

```bash
cd cli && npm start -- "Quins lliuraments pendents té en Maria?"
```

## Com executar les proves

```bash
npm test           # executa `node --test`, que descobreix tests/*.test.mjs
```

Són **67 proves**: 38 de lògica de domini (`tests/lliuraments.test.mjs`) i 29 d'API
(`tests/api.test.mjs`). Les proves d'API arrenquen un servidor real al port 0 amb una **còpia
temporal** del fitxer de dades, així que cap prova no modifica mai `data/lliuraments.json`.

## Estructura de carpetes

```
lliuraments/
├── server.js                 # servidor HTTP: fitxers estàtics de webs/ + API JSON sota /api
├── package.json              # "type": "module"; scripts: start i test; sense dependències
├── opencode.json             # configuració d'OpenCode (agent per defecte i permisos)
├── AGENTS.md                 # regles de l'arnès d'agents: flux de tasques, agents i skills
├── PLAN.md                   # planificació: objectiu, model de dades, API, estratègia de proves i tasques
├── .agents/                  # definicions dels agents, les ordres i les skills
│   ├── agents/               # orchestrator, programmer, reviewer
│   ├── commands/             # next-task.md i run-tasks.md
│   └── skills/               # project-design i code-review
├── cli/                      # programa separat de línia d'ordres; no té res a veure amb el servidor web
├── data/
│   └── lliuraments.json      # les dades; només s'hi llegeix i s'hi escriu a través de l'API
├── tasks/                    # un fitxer per tasca (T01–T06), amb els criteris d'acceptació
├── tests/
│   ├── lliuraments.test.mjs  # proves unitàries de la lògica de domini
│   └── api.test.mjs          # proves d'HTTP contra un servidor a port 0
└── webs/                     # tot el que carrega el navegador; no hi ha fitxers web a l'arrel
    ├── index.html            # la pàgina única
    ├── styles.css            # tot l'estil (mobile-first; sota 700px la taula es fa targetes)
    ├── main.js               # codi de DOM: pinta la taula i fa les crides a l'API
    └── lliuraments.js        # lògica de domini pura, compartida per la pàgina, el servidor i les proves
```

La clau de l'estructura és `webs/lliuraments.js`: és un mòdul ES **sense DOM i sense xarxa**
que l'importen el navegador (a través de `main.js`), `server.js` i les proves. Així les regles
de negoci —derivar l'estat d'una cel·la, comptar-ne els estats, validar un cos de petició—
viuen en un sol lloc i es poden provar sense instal·lar res, mentre `server.js` i `main.js`
es mantenen caps primes al voltant.

## On es desen les dades

A `data/lliuraments.json`: un sol objecte amb tres llistes. Els ids són enters que van creixent
per llista i les dates són text `YYYY-MM-DD`.

```json
{
  "practices": [{ "id": 1, "title": "UDA1 - Markdown", "dueDate": "2026-10-15" }],
  "students":  [{ "id": 1, "name": "Maria Puig", "group": "2DAM" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-10-12" }]
}
```

- Un lliurament s'identifica de manera única per la parella `(studentId, practiceId)`: no hi
  ha un id de lliurament separat.
- L'estat de la cel·la **es deriva**: sense lliurament → `Pendent`; `date ≤ dueDate` → `Lliurat`;
  `date > dueDate` → `Tard`.
- Si s'elimina un alumne o una pràctica, se n'eliminen també els lliuraments (esborrat en
  cascada), perquè la taula no mostri mai files ni columnes fantasma.
- El fitxer **es llegeix a cada petició** i **es reescriu de manera atòmica** (s'escriu un
  fitxer temporal i es fa *rename* sobre l'original), de manera que mai no es pot veure a
  mig escriure. S'edita només a través de l'API; si el vols buidar o canviar a mà, atura
  primer el servidor.

## Rutes de l'API

Tot és JSON sota `/api`. Les respostes d'escriptura (200) tornen **la llista completa de
dades**, no només l'element tocat; la pàgina redibuixa la taula amb aquesta resposta.

| Mètode i ruta | Cos | Què fa |
|---|---|---|
| `GET /api/data` | – | llista completa `{practices, students, deliveries}` |
| `POST /api/students` | `{name, group}` | crea un alumne amb l'enter `id` següent |
| `PUT /api/students/:id` | `{name, group}` | reanomena l'alumne o li canvia el grup |
| `DELETE /api/students/:id` | – | elimina l'alumne i, en cascada, els seus lliuraments |
| `POST /api/practices` | `{title, dueDate}` | crea una pràctica |
| `PUT /api/practices/:id` | `{title, dueDate}` | en canvia el títol o la data límit |
| `DELETE /api/practices/:id` | – | elimina la pràctica i, en cascada, els seus lliuraments |
| `POST /api/deliveries` | `{studentId, practiceId, date}` | marca un lliurament |
| `DELETE /api/deliveries/:studentId/:practiceId` | – | desfa un lliurament |

Codis de resposta: **200** quan l'operació va bé, **400** si el cos o la data no són vàlids,
**404** si l'id no existeix o la ruta no és cap de les de la taula, i **409** si intentes
marcar un lliurament que ja existeix per a aquella parella (la regla de la cel·la bloquejada
s'aplica també al servidor, no només a la interfície).

El servei de fitxers estàtics està **acotat a `webs/`**: qualsevol ruta que resoldria
fora d'aquesta carpeta respon `404` en JSON, així que `data/lliuraments.json` no es pot
descarregar per HTTP.

## Avís: és una eina d'ordinador local, no un servei publicat

L'aplicació està pensada per **executar-se a l'ordinador del docent**, per a una sola persona
i sense autenticació: no hi ha login, ni rols, ni cap mecanisme que impedeixi que **qualsevol
que arribi al servidor llegeixi i modifiqui totes les dades** i, si el servidor és a la xarxa,
que les esborri. Per això:

- **No la publiquis a internet** amb dades reals d'alumnes. Oberta a la xarxa local, tampoc:
  qualsevol dispositiu que pugui obrir `http://<el-teva-IP>:3000` pot reescriure el fitxer.
- Si algun dia la vols publicar, primer cal afegir-hi autenticació i autorització, i revisar
  que `data/lliuraments.json` no quedi accessible per cap ruta.
- Mentre la facis servir en local, recorda que `data/lliuraments.json` conté noms i grups
  d'alumnes: tracta'l com a dades personals (còpia de seguretat privada, no el compartis).

## Desenvolupat amb agents

Aquest repositori es desenvolupa amb **agents**: un orquestrador rep una tasca, la delega a un
agent *programmer* que l'implementa i a un agent *reviewer* que la valida, i només tanca la
tasca quan tots els criteris d'acceptació passen i `npm test` és verd. Les definicions són a
`.agents/` (agents, ordres `/next-task` i `/run-tasks`, i les skills `project-design` i
`code-review`); `.opencode/` n'és una unió que apunta al mateix lloc.

**Les regles de tot aquest flux són a [`AGENTS.md`](AGENTS.md)**, que explica com es fan les
tasques, què pot fer cada agent i com es valida cada canvi. La llista de tasques i el seu
estat són a [`PLAN.md`](PLAN.md), i el contingut de cada tasca, a `tasks/`.
