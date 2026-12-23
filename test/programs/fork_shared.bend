# All jobs read one tree at the same time, so its counts are shared.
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

def readers(+d: Nat, +t: Tree) -> U32:
  match d:
    case 0n:
      total(t)
    case 1n+p:
      a b = readers(p, t) readers(p, t)
      (a + b : U32)

def main() -> IO(Unit):
  IO.print(U32.show(readers(7n, make(9n, 1))))

#|50298880
