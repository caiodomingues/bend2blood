# Bend 2 → Blood: viabilidade e arquitetura

Medido em 22/12/2026 com Bend 2.0.41 (commit `6dda209`) e Blood 0.0.19, em macOS arm64.

## Problema

Compilar programas Bend 2 já checados para fonte Blood. Os valores do Bend são afins ou contados por referência, suas closures são de primeira classe, seus tipos podem depender de valores e sua recursão não tem limite de pilha. O Blood não armazena closures, não garante tail call, não tem contagem de referências implícita e está em pre-alpha.

**Veredito: é viável.** Um spike de cerca de 240 linhas (`spike/`) já compila programas reais.

| Suíte do Bend (`run`, `compile`, `reg`, `base`, `eval`) | Testes |
|---|---|
| Saída idêntica à esperada | 288 |
| Saída diferente | 5 |
| Blood recusou o código gerado | 7 |
| Recurso que o spike não implementa | 149 |
| Só testa o checker do Bend, não se aplica | 32 |
| **Total** | **481** |

- **Diferenças:** 2 estouros de pilha, 2 impressões de função como valor, 1 texto de erro.
- **Recusas:** 4 por aninhamento profundo demais e 3 por divisão por zero literal.
- **Não implementado:** principalmente F32, construtores de `Array`, efeitos além de `print`/`write` e impressão de `main` sem IO.

## Uso

```sh
bend2blood tree.bend -o tree/ && cd tree && blood build -o tree && ./tree
```

```ts
const r = await compile("tree.bend");
if (r.ok) await r.package.write("tree/");
else console.error(r.error.message);
```

## Forma

Os tipos e assinaturas estão em [`sketch.ts`](sketch.ts).

- **Entrada:** `core.ts` é o único arquivo que importa o `bend.ts` do upstream, preso a um commit. Parser e checker são reaproveitados. Nada depende de `comp.ts`.
- **Valores:** cada valor é um `u64` autodescritivo em um heap escrito em Blood. Tipos dependentes e polimorfismo deixam de ser problema, porque já foram apagados.
- **Memória:** o `match` libera o nó exclusivo. Valores `+` usam contagem de referências. A fase `"owned"` da IR impede imprimir código que não passou pela análise de posse.
- **Closures:** viram um nó com id de código e capturas, aplicado por tabela de ponteiros de função.
- **Recursão:** pilha explícita para o que não é tail call.
- **Paralelismo:** completo. Todas as tarefas usam um único heap de atômicos `Relaxed`, sem `unsafe`, e trocam árvores sem copiar. Cada tarefa tem seu alocador (`Lane`) e devolve a memória livre a um depósito compartilhado sem lock.
- **Testes:** as linhas `#|` do upstream são o oráculo, somadas a testes diferenciais contra o C do Bend.

## Decisão de síntese

Base: candidato A (runtime de palavras). O juiz independente recomendou o mesmo.

- **Trazido do B (tipado):** hash do corpo Bend por trás de cada operação nativa e teste diferencial contra o Bend oficial.
- **Trocado no A:** um heap por tarefa virou um heap compartilhado, porque o paralelismo precisa valer também para árvores e arrays. A cópia entre heaps saiu do design.
- **Rejeitado do B:** enums tipados como representação geral. Compartilhar um nó consigo mesmo 23 vezes usou 850 MB, contra 1,9 MB no Bend.
- **Adiado:** wrappers tipados para chamar Bend a partir de Blood. O objetivo é rodar programas Bend, não gerar bibliotecas.

## Tradeoffs aceitos

- Código Blood ilegível em troca de cobrir a linguagem inteira com uma só representação.
- Cerca de 1,45x o tempo da recursão nativa, no probe de árvore, em troca de não estourar a pilha.
- O heap tem tamanho fixo, reservado e zerado na partida, em troca de não precisar crescer com tarefas rodando.
- Uma função por nível de fork, porque o Blood recusa função recursiva que faz fork.
- As provas valem para o programa Bend. O compilador e o runtime novos não são verificados, então a garantia não se estende ao binário.
- Ficam de fora: GPU (`!` roda na CPU), janelas, áudio, Windows e efeitos do usuário em C ou JS.

## Alternativas consideradas

- **Blood tipado e idiomático:** gera uma API agradável, mas recusa programas válidos e perde o custo de compartilhamento do Bend. É a melhor base se o objetivo for só gerar bibliotecas.
- **Embrulhar o C que o Bend já emite via FFI:** deve ser o caminho mais curto para interoperar, e não foi testado. O Blood trata o C como código nativo confiável e o resultado não é Bend compilado para Blood.
- **Um único `match` gigante, como o C do Bend:** o compilador Blood aceitou 500 estados e falhou com 700.

## Riscos e perguntas em aberto

- **Maior risco técnico:** `own.ts`, que decide onde inserir `keep` e `sink`. O heap já detecta uso após liberação e vazamento, mas ainda não rodou código gerado a partir de Bend.
- **Tamanho do heap:** qual o padrão, e como o usuário muda? O Bend usa opções `+RTS`.
- **Churn:** o Blood teve sua primeira release pública em 22/12/2026 e não promete compatibilidade antes da 1.0. O `bend.ts` não é uma API estável. Os dois precisam de versão fixa.

## Estado

`rt/heap.blood` está pronto para nós e closures: contagem de referências, liberação iterativa, quarentena e alocação paralela. Medição em uma máquina de 8 núcleos, 10 rodadas de construir e somar 2^20 folhas: cerca de 90 ms em sequência e 27 ms com 4 tarefas trocando árvores.

## Próximo passo

Escrever `core.ts` e `own.ts` e rodar os 288 testes que o spike já passa sobre este heap, com zero nós vivos ao final. Depois: pilha explícita, arrays, F32 e efeitos.
