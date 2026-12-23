import Base

# One side of a parallel let ignores a number read from a pair.
def second(x: U32, y: U32) -> U32:
  U32.mul(y, 3)

def both(n: Nat, r: U32 & U32) -> U32:
  match n r:
    case 0n Tuple{x, y}:
      U32.add(x, y)
    case 1n+p Tuple{+x, +y}:
      a b = second(x, y) second(x, U32.inc(y))
      both(p, (U32.add(U32.xor(a, b), x), y))

def main() -> IO(Unit):
  IO.print(U32.show(both(3n, (10, 7))))

#|56
