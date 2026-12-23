# Feasibility spike

Throwaway code that tested the idea before the real compiler existed. It never frees memory. `results.tsv` holds its result for each of Bend's test programs: 288 passed.

```sh
bun docs/architecture/spike/b2b.ts program.bend out/ && cd out && blood build -o program && ./program
```
