# Lliuraments CLI

Minimal Node.js command-line app for the Lliuraments data. Requires Node.js 20 or higher, uses ES modules and has no dependencies.

## How to run

```sh
cd cli
npm start
```

## Ask a question

Pass your question as an argument:

```sh
npm start -- "Quantes pràctiques té pendents Maria?"
```

The CLI sends the question to the model, executes any function calls it requests against `data/lliuraments.json`, and prints the final answer.

## Configuration

Settings live in `cli/settings.env` (ignored by git). Copy `cli/settings.env.example` to `cli/settings.env` and fill in `OPENAI_API_KEY`.
