import Base

# Branches that do the same work on other words, numbers that change type, and
# constructors small enough to sit beside their tag.

type Mode is Data:
  Gap{}
  Word{h: U32}
  Num{v: F32}

def b2u(b: Bool) -> U32:
  match b:
    case False{}:
      0
    case True{}:
      1

# The same ops in both branches, on different words.
def step(b: Bool, +x: U32, +y: U32) -> U32:
  match b:
    case False{}:
      +s = (x + 3 : U32)
      +t = U32.xor(s, U32.shln(s, 5n))
      ((t * y : U32) + t : U32)
    case True{}:
      +s = (x + 5 : U32)
      +t = U32.xor(s, U32.shln(s, 5n))
      ((t * y : U32) + t : U32)

# One op is shared, the rest is not; the words trade places in one branch.
def mixed(b: Bool, +x: U32, +y: U32) -> U32:
  match b:
    case False{}:
      +s = U32.xor(x, y)
      U32.xor(U32.shln(s, 3n), x)
    case True{}:
      +t = (y - x : U32)
      +s = U32.xor(x, y)
      (t + (s * t : U32) : U32)

def order(b: Bool, x: U32, y: U32) -> U32:
  match b:
    case False{}:
      +s = (x - y : U32)
      (U32.xor(s, U32.shrn(s, 7n)) + s : U32)
    case True{}:
      +s = (y - x : U32)
      (U32.xor(s, U32.shrn(s, 7n)) + s : U32)

# The same shape with a node in each branch.
def cons(b: Bool, x: U32, y: U32, xs: List<&2, U32>) -> List<&2, U32>:
  match b:
    case False{}:
      Con{x, xs}
    case True{}:
      Con{y, xs}

def half(b: Bool, +x: F32, +y: F32) -> F32:
  match b:
    case False{}:
      F32.mul(x, F32.add(y, 0.5))
    case True{}:
      F32.mul(y, F32.add(x, 0.25))

def next.num(b: Bool, i: U32, v: U32) -> Mode:
  match b:
    case False{}:
      Gap{}
    case True{}:
      Word{U32.xor(v, i)}

def next(b: Bool, +i: U32, m: Mode) -> Mode:
  match m:
    case Gap{}:
      Word{i}
    case Word{h}:
      Num{U32.to_f32(U32.and(step(b, h, i), 16777215))}
    case Num{v}:
      next.num(b, i, F32.to_u32(v))

def seen(m: Mode) -> U32:
  match m:
    case Gap{}:
      1
    case Word{h}:
      h
    case Num{v}:
      F32.to_u32(v)

def walk(n: Nat, +i: U32, +m: Mode, s: U32) -> U32:
  match n:
    case 0n:
      s
    case 1n+p:
      +b = U32.is_zero(U32.and(i, 1))
      walk(p, (i + 1 : U32), next(b, i, m), step(b, (s + seen(m) : U32), mixed(b, i, 77)))

def list(n: Nat, +i: U32, xs: List<&2, U32>) -> List<&2, U32>:
  match n:
    case 0n:
      xs
    case 1n+p:
      list(p, (i + 1 : U32), cons(U32.is_zero(U32.and(i, 2)), i, order(U32.is_zero(U32.and(i, 4)), i, 9), xs))

def total(xs: List<&2, U32>, s: U32) -> U32:
  match xs:
    case Nil{}:
      s
    case Con{x, t}:
      total(t, U32.xor((s * 31 : U32), x))

def floats(n: Nat, +i: U32, +x: F32) -> F32:
  match n:
    case 0n:
      x
    case 1n+p:
      floats(p, (i + 1 : U32), half(U32.is_zero(U32.and(i, 1)), x, 0.75))

def main() -> IO(Unit):
  do IO<Unit>:
    IO.print(U32.show(walk(1000n, 0, Gap{}, 0)))
    IO.print(U32.show(total(list(1000n, 0, []), 7)))
    IO.print(U32.show(F32.to_u32(F32.mul(floats(9n, 0, 1000.0), 1000.0))))
    IO.print(U32.show(b2u(U32.is_zero(order(True{}, 4, 4)))))

#|1873283728
#|1455692083
#|580184
#|1
