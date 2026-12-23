import Base

# Arrays whose cells are numbers, nodes, or of a type that only the caller
# knows, some of them held by two threads at once.

def put(~T: Data, n: Nat, +i: U32, +v: T, a: Array<T>) -> Array<T>:
  match n:
    case 0n:
      a
    case 1n+p:
      put(~T, p, (i + 1 : U32), v, Array.set(T, a, i, v))

def swaps(~T: Data, n: Nat, +i: U32, r: Array<T> & T) -> Array<T> & T:
  match n:
    case 0n:
      r
    case 1n+p:
      (a, v) = r
      swaps(~T, p, (i + 1 : U32), Array.swap(T, a, i, v))

def add(+x: U32, r: Array<U32> & U32) -> Array<U32> & U32:
  (a, y) = r
  (a, (x + y : U32))

def sum(n: Nat, +i: U32, r: Array<U32> & U32) -> U32:
  match n:
    case 0n:
      (a, s) = r
      s
    case 1n+p:
      (a, +s) = r
      sum(p, (i + 1 : U32), add(s, Array.get(U32, a, i)))

def fill(n: Nat, +i: U32, a: Array<U32>) -> Array<U32>:
  match n:
    case 0n:
      a
    case 1n+p:
      fill(p, (i + 1 : U32), Array.set(U32, a, i, (i * i : U32)))

def halves(+d: Nat, +at: U32, +n: Nat, r: Array<U32> & Array<U32>) -> Array<U32>:
  match d:
    case 0n:
      (a, b) = r
      Array.join(U32, fill(n, at, a), b)
    case 1n+p:
      (a, b) = r
      x y = halves(p, at, n, Array.fork(U32, a))
        halves(p, (at + U32.shln(U32.from_nat(n), p) : U32), n, Array.fork(U32, b))
      Array.join(U32, x, y)

# Two arrays that trade places an odd number of times.
def trade(n: Nat, +i: U32, r: Array<U32> & Array<U32>) -> Array<U32> & Array<U32>:
  match n:
    case 0n:
      r
    case 1n+p:
      (a, b) = r
      trade(p, (i + 1 : U32), (Array.set(U32, b, i, i), a))

def first(r: Array<U32> & Array<U32>) -> U32:
  (a, b) = r
  sum(8n, 0, (a, 0))

def length(r: Array<String> & String) -> Nat:
  (a, s) = r
  String.length(s)

def value(r: Array<U32> & U32) -> U32:
  (a, x) = r
  x

def head(r: Array<List<&2, U32>> & List<&2, U32>) -> U32:
  (a, xs) = r
  match xs:
    case Nil{}:
      0
    case Con{x, t}:
      x

def main() -> IO(Unit):
  do IO<Unit>:
    IO.print(U32.show(sum(1024n, 0, (halves(3n, 0, 128n, Array.fork(U32, Array.new(U32, 10n, 0))), 0))))
    IO.print(U32.show(first(trade(7n, 0, (Array.new(U32, 3n, 1), Array.new(U32, 3n, 100))))))
    IO.print(U32.show(value(swaps(~U32, 21n, 0, (put(~U32, 5n, 6, 9, Array.new(U32, 3n, 4)), 3)))))
    IO.print(Nat.show(length(swaps(~String, 21n, 0, (put(~String, 5n, 6, "four", Array.new(String, 3n, "ab")), "c")))))
    IO.print(U32.show(head(swaps(~List<&2, U32>, 3n, 0, (put(~List<&2, U32>, 2n, 1, [7, 8], Array.new(List<&2, U32>, 2n, [])), [5])))))

#|357389824
#|412
#|9
#|4
#|7
