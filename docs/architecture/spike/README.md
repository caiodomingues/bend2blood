# Spike de viabilidade (descartável)

Nunca libera memória e não deve virar a base do compilador. Existe para reproduzir os números de `../rationale.md`.

Requer `bun`, `blood` 0.0.19 no `PATH` e o Bend no commit `6dda209` em `vendor/bend2`, na raiz do repositório.

```sh
bun docs/architecture/spike/b2b.ts programa.bend saida/ && cd saida && blood build -o ./out && ./out
```

Um teste da suíte:

```sh
B=docs/architecture/spike T=$(mktemp -d) docs/architecture/spike/suite.sh vendor/bend2/tests/run/bst_insert.bend
```
