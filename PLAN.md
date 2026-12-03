# PLAN.md — Lliuraments (DAM1 · M03 Programació)

## Objectiu

Aplicació **web estàtica** (HTML + CSS + JavaScript, sense backend ni login) que
mostra les pràctiques del **mòdul M03 - Programació** del grup **DAM1** i quins
alumnes les han lliurat:

- Qui ha lliurat cada RA i qui no.
- Si el lliurament s'ha fet **fora de termini**.
- Quines pràctiques falten per lliurar, tant pel conjunt del grup com per alumne.

Les dades viuen en un únic fitxer, `data/lliuraments.json`, que es carrega amb
`fetch`. No hi ha servidor, base de dades ni autenticació. Com que `fetch` no
funciona amb `file://`, cal obrir-ho amb un servidor local qualsevol
(`python3 -m http.server 8000` o `npx serve`) **des de l'arrel del repositori**,
perquè `index.html` és a `webs/` i el JSON és a `data/`.

## Estructura de carpetes

```
lliuraments/
├── PLAN.md                  ← aquest pla
├── opencode.json            (existent)
├── .gitignore               (existent)
├── package.json             ← només l'entrada del runner de tests
├── AGENTS.md                ← rol dels agents i el cicle de tasques
├── docs/
│   └── tasks.json           ← tauler de tasques (el que mana, què és fet)
├── webs/
│   ├── index.html           ← pàgina única (tauler de lliuraments)
│   └── lliuraments.js       ← lògica pura: càrrega, derivació d'estats, render
├── tests/
│   └── lliuraments.test.mjs ← proves de `webs/lliuraments.js` amb node:test
└── data/
    └── lliuraments.json     ← fitxer de dades
```

`webs/lliuraments.js` és un únic mòdul ES. La lògica d'aplicació hi viu com a
**funcions pures** — reben les dades com a paràmetre i no toquen `document`,
`window`, `localStorage` ni `fetch` —, de manera que `tests/lliuraments.test.mjs`
hi pot passar dades de prova al lloc del JSON real. El codi que toca el DOM
(lligar-se a la pàgina, pintar taules i targetes) s'hi afegeix al costat, separat
d'aquestes funcions, i s'exercita des de `webs/index.html`.

## Model de dades (`data/lliuraments.json`)

Jerarquia del mòdul: **RA > pràctica**. Cada RA agrupa diverses pràctiques
(codis lliurables) i totes hereten la data límit de la seva RA.

Les claus del JSON són **en anglès**, les mateixes que fan servir el codi i els
tests; els noms propis (`name`, `title`) sí que van en català.

```jsonc
{
  "group": "DAM1",
  "module": {
    "code": "M03",
    "name": "Programació",
    "course": "DAM",
    "hours": 200
  },
  "practices": [
    {
      "id": "ra1-p1",
      "raId": "ra1",
      "name": "Calculadora de nòmina (Java)",
      "dueDate": "2026-10-15",
      "language": "Java",
      "weight": 10                              // % sobre la nota final (opcional)
    },
    {
      "id": "ra1-p2",
      "raId": "ra1",
      "name": "Gestor d'alumnes amb fitxers",
      "dueDate": "2026-11-05",
      "language": "Java",
      "weight": 15
    }
  ],
  "ras": [
    {
      "id": "ra1",
      "code": "RA1",
      "title": "Analitza i dissenya aplicacions orientades a objectes",
      "weight": 40,
      "practices": ["ra1-p1", "ra1-p2"]         // ordre de presentació
    }
  ],
  "students": [
    {
      "id": "alu-01",
      "name": "Ana García",
      "dni": "12345678A"
    }
  ],
  "deliveries": [
    {
      "studentId": "alu-01",
      "practiceId": "ra1-p1",
      "date": "2026-10-17"                      // absent = no lliurada
    }
  ]
}
```

Claus de l'estructura de dades:

- `raId` de cada pràctica ↔ `ras[].id` (els RA es declaren amb `code` "RA1",
  "RA2", ... i `id` intern `ra1`, `ra2`, per fer els *joins*).
- `practiceId` de cada lliurament ↔ `practices[].id`; `studentId` ↔
  `students[].id`.
- Un alumne sense cap lliurament per a una pràctica ⇒ pràctica **pendent**.
- L'estat es deriva, no es duplica: `date` absent ⇒ `pending`;
  `date <= dueDate` ⇒ `delivered`; posterior ⇒ `late`.
- Estats derivats per cel·la: `delivered` · `late` · `pending`.
- Els RA no tenen estat propi: el seu percentatge es calcula a partir de les
  pràctiques que les componen.
- Els DNI de l'exemple són falsos; en un lliurament real caldria decidir si
  es publiquen dades personals d'alumnes (vegeu Riscos).

RA del mòdul (dades de partida per omplir el JSON):

| Codi | Títol de la RA                                             | Pràctiques previstes          |
|------|------------------------------------------------------------|-----------------------------|
| RA1  | Estructures de dades i col·leccions                         | `ra1-p1`, `ra1-p2`        |
| RA2  | Programació orientada a objectes                            | `ra2-p1`, `ra2-p2`        |
| RA3  | Persistència de dades (fitxers i base de dades)            | `ra3-p1`                  |
| RA4  | Desenvolupament d'aplicacions amb interfície gràfica       | `ra4-p1`, `ra4-p2`        |

## Funcionalitats (ordenades, cada una petita i verificable)

1. **F1 — Fitxer de dades**: `data/lliuraments.json` amb les 4 RA del M03 i
   les seves pràctiques (mínim 7 pràctiques i 5 alumnes, amb entregues a
   temps, tard i pendents).
2. **F2 — Esquelet HTML**: `webs/index.html` amb `<header>` (cicle, grup i
   mòdul), `<main>` amb contenidors buits amb `id` per omplir via JS, i
   enllaços a `css/styles.css` i `webs/lliuraments.js` (`type="module"`).
3. **F3 — Càrrega de dades**: `webs/lliuraments.js` fa
   `fetch('../data/lliuraments.json')`, valida l'estructura mínima i, si falta
   o està malformat, mostra un avís visible a la pàgina en lloc de quedar-se
   en blanc.
4. **F4 — Matriu d'entregues**: taula alumnes (files) × pràctiques (columnes),
   amb les columnes agrupades per RA (`<thead>` de dues files: RA i pràctica)
   i cel·les acolorides: verd = `delivered`, taronja = `late`,
   vermell = `pending`.
5. **F5 — Llegenda i tooltips**: llegenda de colors sobre la taula i `title` a
   cada cel·la amb la data exacta d'entrega o "not delivered".
6. **F6 — Targetes de resum**: total de pràctiques, % d'entregues a temps,
   nombre d'entregues tardes i pendents totals del grup.
7. **F7 — Resum per RA**: una targeta o fila per RA amb el nombre de
   pràctiques, les lliurades i el % d'avenç de l'RA.
8. **F8 — Rànquing per alumne**: columna final amb "X/Y delivered" i retards,
   amb ordenació per percentatge d'entrega.
9. **F9 — Filtre per RA**: `<select>` per veure només les columnes d'una RA
   (o totes).
10. **F10 — Filtre per alumne**: `<select>` per veure la fitxa d'un sol alumne
    (delivered / late / pending), amb el desglossat per RA.
11. **F11 — Cerca per nom**: camp de text que filtra files per nom, sense
    accents i insensible a majúscules.
12. **F12 — Exportar CSV**: botó que genera un CSV de la taula filtrada amb
    `Blob` + `URL.createObjectURL` i n'activa la descàrrega.
13. **F13 — Responsive**: taula amb scroll horitzontal en mòbil, columnes
    d'estat amb ample fix i capçalera de taula fixa.
14. **F14 — Accessibilitat i neteja**: `<caption>` i `scope` a la taula,
    `:focus-visible`, contrast correcte i revisió final del codi repetit.

## Decisions preses (obertes a canvi)

- **Organitzat per RA i no per UF**: el M03 de DAM1 es qualifica per RA, així
  que l'agrupament de primer nivell de la vista és la RA.
- **Un únic JSON** amb RA, pràctiques, alumnes i lliuraments: un sol `fetch` i
  model fàcil de partir en dos fitxers si més endavant cal.
- **Claus en anglès** a tot arreu (`practices`, `students`, `deliveries`,
  `dueDate`, `date`, `delivered`/`late`/`pending`): el JSON, `webs/lliuraments.js`
  i `tests/lliuraments.test.mjs` fan servir exactament els mateixos noms, així
  un test no pot provar una forma de dades que la pàgina no rep mai.
- **Lliuraments plans** (`deliveries[]` amb `studentId` + `practiceId` + `date`)
  en lloc d'encastar-los dins de cada alumne: la matriu alumnes × pràctiques es
  fa buscant per aquests dos claus i no cal recórrer l'arbre.
- **Un sol mòdul de lògica** (`webs/lliuraments.js`) en lloc de
  `data.js`/`views.js`/`app.js`: les funcions pures i el codi DOM viuen al
  mateix fitxer, separats per seccions, perquè `npm test` (node --test) el
  pugui importar directament.
- **Zero dependències i cap build**: sense framework, sense `node_modules`.
  `package.json` només serveix per córrer els tests.
- **Estat derivat al client**: el JSON només guarda dades; els colors i els
  comptadors es calculen, així no hi ha valors incoherents per editar a mà.

## Riscos i limitacions

- Amb doble clic sobre `webs/index.html` (`file://`) el `fetch` del JSON
  fallarà: cal obrir-ho amb un servidor local des de l'arrel del repositori.
- Noms d'alumnes i DNI reals en un repositori públic = problema de protecció
  de dades. Cal confirmar si el lliurament és privat o si cal anonomitzar els
  noms.
- Si el JSON creix molt (tot el centre), la taula sencera pot anar lenta:
  llavors convindria paginar o filtrar per defecte.
