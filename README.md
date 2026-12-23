# bend2blood

A compiler from [Bend 2](https://github.com/bendlang/bend) to [Blood](https://github.com/anomalyco/blood) source code.

> **Early work in progress.** Both languages are young and change without notice. This is an independent project, not affiliated with either one.

## Status

- `rt/`: the runtime heap, written in Blood. Reference counting, iterative drop and parallel allocation work and are tested.
- `docs/architecture/`: the design, and the throwaway spike that showed the idea is feasible (288 of 481 upstream tests printed the expected output).
- The compiler itself is being written.

Not planned: GPU execution. A Bend `!` call will run on the CPU.

## Develop

Needs [Bun](https://bun.sh) and Blood 0.0.19.

```sh
git clone --recurse-submodules https://github.com/caiodomingues/bend2blood
cd bend2blood/rt && blood test --all-reaching --engine native
```

## License

MIT. `vendor/bend2` is a submodule of Bend, under Apache-2.0.
