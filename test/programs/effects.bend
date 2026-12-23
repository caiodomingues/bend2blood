import Base

# Effects written in C, see effects.c: what they get, what they make, and how
# they wait while other computations go on.

type Shape is Data:
  Dot{}
  Circle{radius: F32}
  Rect{width: F32, height: F32}

def upper(a: String, b: String) -> IO(String & String):
  import "./effects.c"

def bad_utf8() -> IO(String):
  import "./effects.c"

def nap(ms: U32, label: String) -> IO(Result<&1, &1, U32 & String, String>):
  import "./effects.c"

def add(bytes: String) -> IO(Result<&1, &1, U32 & String, U32>):
  import "./effects.c"

def shape(n: U32) -> IO(Shape):
  import "./effects.c"

def minus(n: U32) -> IO(U32 & U32):
  import "./effects.c"

def none() -> IO(File):
  import "./effects.c"

def Shape.show(s: Shape) -> String:
  match s:
    case Dot{}:
      "dot"
    case Circle{r}:
      "circle " ++ F32.show(r)
    case Rect{w, h}:
      "rect " ++ F32.show(w) ++ " " ++ F32.show(h)

def both(p: String & String) -> String:
  (a, b) = p
  a ++ " " ++ b

def numbers(p: U32 & U32) -> String:
  (a, b) = p
  U32.show(a) ++ " " ++ U32.show(b)

def label(r: Result<&1, &1, U32 & String, String>) -> String:
  match r:
    case Fail{error}:
      (code, message) = error
      message
    case Done{value}:
      value

def sum(r: Result<&1, &1, U32 & String, U32>) -> String:
  match r:
    case Fail{error}:
      (code, message) = error
      U32.show(code) ++ " " ++ message
    case Done{value}:
      U32.show(value)

def rest(r: File & Result<&1, &1, U32 & String, String>) -> IO(String):
  (file, got) = r
  do IO<String>:
    u : Unit <- File.close(file)
    IO.pure(String, label(got))

def napper(ms: U32, name: String) -> IO(Unit):
  do IO<Unit>:
    r : Result<&1, &1, U32 & String, String> <- nap(ms, name)
    IO.print(label(r))

def main() -> IO(Unit):
  do IO<Unit>:
    u : Unit <- IO.spawn(Unit, napper(120, "last"))
    u : Unit <- IO.spawn(Unit, napper(60, "second"))
    p : String & String <- upper("héllo", "wörld 😀")
    u : Unit <- IO.print(both(p))
    s : String <- bad_utf8()
    u : Unit <- IO.print(s)
    r : Result<&1, &1, U32 & String, U32> <- add("abc")
    u : Unit <- IO.print(sum(r))
    r : Result<&1, &1, U32 & String, U32> <- add("abcdefghijkl")
    u : Unit <- IO.print(sum(r))
    s : Shape <- shape(0)
    u : Unit <- IO.print(Shape.show(s))
    s : Shape <- shape(1)
    u : Unit <- IO.print(Shape.show(s))
    s : Shape <- shape(2)
    u : Unit <- IO.print(Shape.show(s))
    n : U32 & U32 <- minus(3)
    u : Unit <- IO.print(numbers(n))
    f : File <- none()
    g : File & Result<&1, &1, U32 & String, String> <- File.read(f, 8)
    t : String <- rest(g)
    u : Unit <- IO.print(t)
    napper(0, "first")

#|HéLLO wörld 😀
#|a��z😀
#|294
#|22 Invalid argument
#|dot
#|circle 1.5
#|rect 2 -4
#|4294967293 4294967293
#|Bad file descriptor
#|first
#|second
#|last
