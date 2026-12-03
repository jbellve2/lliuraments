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
(`python3 -m http.server 8000` o `npx serve`).

## Estructura de carpetes

```
lliuraments/
├── PLAN.md                  ← aquest pla
├── opencode.json            (existent)
├── .gitignore               (existent)
├── index.html               ← pàgina única (tauler de lliuraments)
├── css/
│   └── styles.css           ← estils, responsive mobile-first
├── js/
│   ├── data.js              ← càrrega + validació del JSON
│   ├── views.js             ← renderitzat de taules, targetes i llegendes
│   └── app.js               ← arrencada: connecta dades, filtres i esdeveniments
└── data/
    └── lliuraments.json     ← fitxer de dades
```

## Model de dades (`data/lliuraments.json`)

Jerarquia del mòdul: **RA > pràctica**. Cada RA agrupa diverses pràctiques
(codis lliurables) i totes hereten la data límit de la seva RA.

```jsonc
{
  "grup": "DAM1",
  "modul": {
    "codi": "M03",
    "nom": "Programació",
    "cicle": "DAM",
    "hores": 200
  },
  "practiques": [
    {
      "id": "ra1-p1",
      "raId": "ra1",
      "nom": "Calculadora de nòmina (Java)",
      "dataLimit": "2026-10-15",
      "llenguatge": "Java",
      "pes": 10                              // % sobre la nota final (opcional)
    },
    {
      "id": "ra1-p2",
      "raId": "ra1",
      "nom": "Gestor d'alumnes amb fitxers",
      "dataLimit": "2026-11-05",
      "llenguatge": "Java",
      "pes": 15
    }
  ],
  "ales": [
    {
      "id": "ra1",
      "codi": "RA1",
      "nom": "Analitza i dissenya aplicacions orientades a objectes",
      "pes": 40,
      "practiques": ["ra1-p1", "ra1-p2"]     // ordre de presentació
    }
  ],
  "alumnes": [
    {
      "nom": "Ana García",
      "dni": "12345678A",
      "lliuraments": [
        {
          "practicaId": "ra1-p1",
          "dataLliurament": "2026-10-17"      // data real; absent = no lliurada
        }
      ]
    }
  ]
}
```

Claus de l'estructura de dades:

- `raId` de cada pràctica ↔ `ales[].id` (els RA es declaren amb `codi` "RA1",
  "RA2", ... i `id` intern `ra1`, `ra2`, per fer els *joins*).
- `practicaId` de cada lliurament ↔ `practiques[].id`.
- Un alumne sense entrada per a una pràctica ⇒ pràctica **pendent**.
- L'estat es deriva, no es duplica: `dataLliurament` absent ⇒ `pendent`;
  `dataLliurament <= dataLimit` ⇒ `fet`; posterior ⇒ `tard`.
- Estats derivats per cel·la: `fet` · `tard` · `pendent`.
- Les RA no tenen estat propi: el seu percentatge es calcula a partir de les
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
2. **F2 — Esquelet HTML**: `index.html` amb `<header>` (cicle, grup i mòdul),
   `<main>` amb contenidors buits amb `id` per omplir via JS, i enllaços a
   `css/styles.css` i `js/*.js` (`type="module"`).
3. **F3 — Càrrega de dades**: `js/data.js` fa `fetch('data/lliuraments.json')`,
   valida l'estructura mínima i, si falta o està malformat, mostra un avís
   visible a la pàgina en lloc de quedar-se en blanc.
4. **F4 — Matriu d'entregues**: taula alumnes (files) × pràctiques (columnes),
   amb les columnes agrupades per RA (`<thead>` de dues files: RA i pràctica)
   i cel·les acolorides: verd = a temps, taronja = fora de termini,
   vermell = pendent.
5. **F5 — Llegenda i tooltips**: llegenda de colors sobre la taula i `title` a
   cada cel·la amb la data exacta d'entrega o "no lliurat".
6. **F6 — Targetes de resum**: total de pràctiques, % d'entregues a temps,
   nombre d'entregues tardes i pendents totals del grup.
7. **F7 — Resum per RA**: una targeta o fila per RA amb el nombre de
   pràctiques, les lliurades i el % d'avenç de l'RA.
8. **F8 — Rànquing per alumne**: columna final amb "X/Y lliurades" i retards,
   amb ordenació per percentatge d'entrega.
9. **F9 — Filtre per RA**: `<select>` per veure només les columnes d'una RA
   (o totes).
10. **F10 — Filtre per alumne**: `<select>` per veure la fitxa d'un sol alumne
    (lliurades / tardanes / pendents), amb el desglossat per RA.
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
- **Un únic JSON** amb RA, pràctiques i alumnes: un sol `fetch` i model fàcil
  de partir en dos fitxers si més endavant cal.
- **Codi modular** (`data.js` / `views.js` / `app.js`) des del principi, per
  no acabar amb un `script.js` monolític quan creixin els filtres.
- **Zero dependències i cap build**: sense framework, sense `node_modules`.
- **Estat derivat al client**: el JSON només guarda dades; els colors i
  comptadors es calculen, així no hi ha valors incoherents per editar a mà.

## Riscos i limitacions

- Amb doble clic sobre `index.html` (`file://`) el `fetch` del JSON fallarà:
  cal documentar l'arrencada amb servidor local al README o amb un avís a la
  pàgina.
- Noms d'alumnes i DNI reals en un repositori públic = problema de
  protecció de dades. Cal confirmar si el lliurament és privat o si cal
  anonomitzar els noms.
- Si el JSON creix molt (tot el centre), la taula sencera pot anar lenta:
  llavors convindria paginar o filtrar per defecte.
