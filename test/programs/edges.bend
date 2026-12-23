import Base

# A value that nothing reads is not computed, a remainder by a constant that is
# not a number or of one, and the widest words.

def big(+n: Nat) -> Nat:
  Nat.mul(Nat.mul(n, 65536n), Nat.mul(65536n, 65536n))

def alone(n: Nat) -> U32:
  x = big(n)
  y = x
  1

def pair(+n: Nat) -> U32:
  x y = big(n) alone(n)
  (y + 1 : U32)

def count(n: Nat, +x: U32) -> U32:
  match n:
    case 0n:
      x
    case 1n+p:
      (x * count(p, (x + 1 : U32)) : U32)

def rem(+u: F32) -> F32:
  F32.mod(u, F32.div(0.0, 0.0))

def is_num(+x: F32) -> Bool:
  F32.is_eq(x, x)

# 0 divided by 0, known only when the program runs.
def rems(+u: F32) -> Bool:
  +x = F32.div(u, u)
  Bool.or(is_num(F32.mod(x, 3.0)), Bool.or(is_num(F32.mod(u, x)), is_num(F32.mod(F32.div(0.0, 0.0), x))))

def bits(n: Nat, w: Word(n)) -> String:
  match n:
    case 0n:
      ""
    case 1n+p:
      match w:
        case WCon{b, t}:
          match b:
            case True{}:
              "1" ++ bits(p, t)
            case False{}:
              "0" ++ bits(p, t)

def most(+n: Nat) -> String:
  bits(n, Word.not(n, Word.inc(n, Word.zero(n))))

def main() -> IO(Unit):
  do IO<Unit>:
    args : List<String> <- IO.args()
    +n : Nat = 1n+List.length(&1, String, args)
    IO.print(U32.show(alone(n)))
    IO.print(U32.show(pair(n)))
    IO.print(F32.show(rem(U32.to_f32(count(3n, 5)))))
    IO.print(Bool.show(rems(U32.to_f32(U32.from_nat(Nat.sub(n, n))))))
    IO.print(F32.show(F32.mod(F32.neg(U32.to_f32(count(3n, 5))), 0.75)))
    IO.print(most(33n))
    IO.print(most(62n))

#|1
#|2
#|nan
#|False
#|-0
#|011111111111111111111111111111111
#|01111111111111111111111111111111111111111111111111111111111111
