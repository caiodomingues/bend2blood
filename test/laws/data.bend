import Base

# Laws over lists and data types, tested on values made from their types.

type Tree is Data:
  Leaf{}
  Node{left: Tree, key: U32, right: Tree}

type Shape is Data:
  Dot{}
  Line{size: Nat}
  Box{wide: Nat, high: Nat}
  Named{name: String, solid: Bool, of: Maybe<&2, Shape>}

def length(xs: List<&2, Nat>) -> Nat:
  match xs:
    case []:
      0n
    case x <> t:
      1n+length(t)

def place(before: Bool, x: Nat, y: Nat, xs: List<&2, Nat>, more: List<&2, Nat>) -> List<&2, Nat>:
  match before:
    case True{}:
      x <> y <> xs
    case False{}:
      y <> more

def insert(+x: Nat, xs: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case []:
      [x]
    case Con{+y, +t}:
      place(Nat.is_le(x, y), x, y, t, insert(x, t))

def sort(xs: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case []:
      []
    case x <> t:
      insert(x, sort(t))

law place_length:
  for before: Bool
  for x: Nat
  for y: Nat
  for +xs: List<&2, Nat>
  for +more: List<&2, Nat>
  for e: {length(more) == 1n+length(xs) : Nat}
  {length(place(before, x, y, xs, more)) == 1n+(1n+length(xs)) : Nat}

def place_length(before, x, y, xs, more, e):
  match before:
    case True{}:
      {==}
    case False{}:
      %e : {1n+length(more) == 1n+_ : Nat}
      {==}

law insert_length:
  for +x: Nat
  for xs: List<&2, Nat>
  {length(insert(x, xs)) == 1n+length(xs) : Nat}

def insert_length(x, xs):
  match xs:
    case []:
      {==}
    case Con{+y, +t}:
      place_length(Nat.is_le(x, y), x, y, t, insert(x, t), insert_length(x, t))

law sort_length:
  for xs: List<&2, Nat>
  {length(sort(xs)) == length(xs) : Nat}

def sort_length(xs):
  match xs:
    case []:
      {==}
    case Con{+x, +t}:
      %sort_length(t) : {length(insert(x, sort(t))) == 1n+_ : Nat}
      insert_length(x, sort(t))

def mirror(t: Tree) -> Tree:
  match t:
    case Leaf{}:
      Leaf{}
    case Node{l, k, r}:
      Node{mirror(r), k, mirror(l)}

law mirror_twice:
  for t: Tree
  {t == mirror(mirror(t)) : Tree}

def mirror_twice(t):
  match t:
    case Leaf{}:
      {==}
    case Node{+l, +k, +r}:
      %mirror_twice(l) : {Node{l, k, r} == Node{_, k, mirror(mirror(r))} : Tree}
      %mirror_twice(r) : {Node{l, k, r} == Node{l, k, _} : Tree}
      {==}

law same_shape:
  for s: Shape
  for t: Tree
  {(s, t) == (s, t) : Shape & Tree}

def same_shape(s, t):
  {==}

#|skipped place_length: e is a condition
