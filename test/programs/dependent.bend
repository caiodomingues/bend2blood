import Base

# Branches that make the same calls at different types: numbers of two widths,
# constructors with one tag in two types, and arrays of numbers and of texts.

type P is Data:
  P0{}
  P1{v: U32}

type Q is Data:
  Q0{}
  Q1{n: Nat}

def T(b: Bool) -> Data:
  match b:
    case False{}:
      Q
    case True{}:
      P

def keep(-A: Data, n: Nat, x: A) -> A:
  match n:
    case 0n:
      x
    case 1n+p:
      keep(A, p, x)

def make(b: Bool, k: Nat, x: U32, n: Nat) -> T(b):
  match b:
    case False{}:
      r = {Q1{n} : Q}
      keep(Q, k, r)
    case True{}:
      r = {P1{x} : P}
      keep(P, k, r)

def q(v: Q) -> Nat:
  match v:
    case Q0{}:
      0n
    case Q1{n}:
      n

def p(v: P) -> U32:
  match v:
    case P0{}:
      0
    case P1{x}:
      x

def loop(n: Nat, k: Nat, +x: U32, s: Nat) -> Nat:
  match n:
    case 0n:
      s
    case 1n+m:
      loop(m, k, U32.inc(x), Nat.add(q(make(False{}, 2n, x, U32.to_nat(x))), U32.to_nat(p(make(True{}, 2n, x, s)))))

def Num(b: Bool) -> Data:
  match b:
    case False{}:
      Nat
    case True{}:
      U32

def conv(n: Nat, b: Bool, x: Num(b)) -> Nat:
  match n b:
    case 0n False{}:
      x
    case 0n True{}:
      U32.to_nat(x)
    case 1n+p _:
      conv(p, b, x)

def convs(b: Bool, +k: Nat, x: U32, n: Nat) -> Nat:
  match b:
    case True{}:
      conv(k, True{}, keep(U32, k, keep(U32, k, x)))
    case False{}:
      conv(k, False{}, keep(Nat, k, keep(Nat, k, n)))

def Cells(b: Bool) -> Type:
  match b:
    case True{}:
      Array<U32>
    case False{}:
      Array<String>

def cells(n: Nat, b: Bool) -> Cells(b):
  match n:
    case 0n:
      match b:
        case True{}:
          Array.new(U32, 2n, 7)
        case False{}:
          Array.new(String, 2n, "abc")
    case 1n+p:
      cells(p, b)

def drops(b: Bool, x: U32) -> U32:
  match b:
    case True{}:
      v = cells(2n, True{})
      x
    case False{}:
      v = cells(2n, False{})
      x

def main() -> IO(Unit):
  do IO<Unit>:
    IO.print(Nat.show(loop(3n, 1n, 5, 0n)))
    IO.print(Nat.show(convs(True{}, 2n, 7, 1n)))
    IO.print(Nat.show(convs(False{}, 2n, 7, Nat.add(4294967295n, 4n))))
    IO.print(U32.show(drops(True{}, 5)))
    IO.print(U32.show(drops(False{}, 6)))

#|14
#|7
#|4294967299
#|5
#|6
