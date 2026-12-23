import Base

# Trees that are read while shared, rebuilt while shared and while not, and
# records and arrays of nodes that loops carry.

type Tree is Data:
  Leaf{v: U32}
  Node{l: Tree, r: Tree}

type Acc is Data:
  Acc{sum: U32, last: Tree}

def make(+d: Nat, +x: U32) -> Tree:
  match d:
    case 0n:
      Leaf{x}
    case 1n+p:
      l r = make(p, (x * 2 : U32)) make(p, (x * 2 + 1 : U32))
      Node{l, r}

def sum(t: Tree) -> U32:
  match t:
    case Leaf{v}:
      v
    case Node{l, r}:
      (sum(l) + sum(r) : U32)

def flip(t: Tree) -> Tree:
  match t:
    case Leaf{v}:
      Leaf{(v + 1 : U32)}
    case Node{l, r}:
      Node{flip(r), flip(l)}

def left(t: Tree) -> U32:
  match t:
    case Leaf{v}:
      v
    case Node{l, r}:
      left(l)

def loop(n: Nat, +t: Tree, a: Acc) -> Acc:
  match n:
    case 0n:
      a
    case 1n+p:
      Acc{s, +last} = a
      loop(p, t, Acc{(s + sum(t) + left(last) : U32), flip(last)})

def total(a: Acc) -> U32:
  match a:
    case Acc{s, last}:
      (s + sum(last) : U32)

def cells(n: Nat, +i: U32, r: Array<Tree> & Tree) -> Array<Tree> & Tree:
  match n:
    case 0n:
      r
    case 1n+p:
      (a, +t) = r
      cells(p, (i + 1 : U32), Array.swap(Tree, a, i, flip(t)))

def drop(r: Array<Tree> & Tree) -> U32:
  (a, t) = r
  sum(t)

def main() -> IO(Unit):
  +t = make(6n, 1)
  x y = total(loop(9n, t, Acc{0, t})) total(loop(4n, flip(t), Acc{1, make(3n, 5)}))
  do IO<Unit>:
    IO.print(U32.show(x))
    IO.print(U32.show(y))
    IO.print(U32.show(left(t)))
    IO.print(U32.show(drop(cells(20n, 0, (Array.new(Tree, 3n, t), t)))))

#|62560
#|25265
#|64
#|6240
