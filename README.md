# bend2blood

A compiler from [Bend 2](https://github.com/bendlang/bend) to [Blood](https://github.com/anomalyco/blood) source code.

> **Early work in progress.** Both languages are young and change without notice. This is an independent project, not affiliated with either one.

## Status

Of 737 programs in Bend's own test suites, 540 compile and print the expected output with no leaked memory. 143 do not work yet, and 54 only test Bend's checker.

Works: the whole pure language (data types, closures, polymorphism, dependent types, `U32`, `F32`, `Nat`, strings, arrays, deep recursion), printing the value of a pure `main`, and these effects: console output, arguments, environment, clock, random numbers, `IO.sleep`, `IO.spawn`, `IO.fork`, channels, files, TCP, UDP and `Process.run`.

Parallel lets (`a b = f(x) g(y)`) run on several threads.

Not yet: windows and audio. Programs that define their own effects in C or JavaScript cannot work. [`test/known.tsv`](test/known.tsv) has the full list.

Not planned: GPU execution. A Bend `!` call runs on the CPU.

## Use

Needs [Bun](https://bun.sh) and Blood 0.0.19.

```sh
git clone --recurse-submodules https://github.com/caiodomingues/bend2blood
cd bend2blood && bun install
bun src/cli.ts program.bend -o out
cd out && blood build -o program && ./program
```

A program uses all cores by default. `./program +RTS --threads 4` sets the number of threads.

`--debug` adds checks for memory errors and leaks. It is slower and never reuses memory.

## Speed

Slower than the C that Bend itself produces, which can also use the GPU. All 17 of Bend's runtime benchmarks give the right answer. Seconds with 8 threads on an 8-core Mac, CPU only, one run each:

| Benchmark | bend2blood | Bend's C |
|---|---|---|
| gameoflife | 2.6 | 2.3 |
| mandelbrot | 1.6 | 1.1 |
| merkle | 2.0 | 1.2 |
| queens | 2.8 | 1.5 |
| hashmap | 1.3 | 0.7 |
| raytrace | 3.4 | 1.5 |
| nbody | 3.0 | 1.2 |
| tree-radix | 2.9 | 1.0 |
| tree-bitonic | 13.1 | 2.2 |
| lexer | 4.3 | 0.7 |
| symreg | 6.5 | 1.0 |
| tree-matmul | 7.5 | 1.1 |
| kmeans | 6.4 | 0.8 |
| bfs | 7.6 | 0.8 |
| editdist | 11.0 | 1.0 |
| terrain | 8.6 | 0.6 |
| histogram | 10.0 | 0.6 |

Programs that work mostly on arrays are the furthest behind.

## Develop

```sh
bun run typecheck && bun run lint
bun run rt        # tests of the Blood runtime
bun run conform   # Bend's test programs, about four minutes on 8 cores; also try --release
```

[docs/architecture](docs/architecture/README.md) explains how it works.

## License

MIT. `vendor/bend2` is a submodule of Bend, under Apache-2.0.
