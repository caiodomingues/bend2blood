# Every side of the forks recurses far deeper than a worker's stack allows.
import Base

def deep(n: Nat) -> U32:
  match n:
    case 0n:
      0
    case 1n+p:
      (deep(p) + 1 : U32)

def spread(+d: Nat, +n: Nat) -> U32:
  match d:
    case 0n:
      deep(n)
    case 1n+p:
      a b = spread(p, n) spread(p, n)
      (a + b : U32)

def main() -> IO(Unit):
  IO.print(U32.show(spread(4n, 200000n)))

#|3200000
