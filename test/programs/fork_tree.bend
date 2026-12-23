# Many small forks, over and over: jobs are offered, stolen and taken back.
import Base

type Tree is Data:
  Leaf{v: U32}
  Node{l: Tree, r: Tree}

def make(+d: Nat, +x: U32) -> Tree:
  match d:
    case 0n:
      Leaf{x}
    case 1n+p:
      l r = make(p, (x * 2 : U32)) make(p, (x * 2 + 1 : U32))
      Node{l, r}

def total(t: Tree) -> U32:
  match t:
    case Leaf{v}:
      v
    case Node{l, r}:
      a b = total(l) total(r)
      (a + b : U32)

def loop(n: Nat, acc: U32) -> U32:
  match n:
    case 0n:
      acc
    case 1n+p:
      loop(p, (acc + total(make(12n, 1)) : U32))

def main() -> IO(Unit):
  IO.print(U32.show(loop(50n, 0)))

#|1258188800
