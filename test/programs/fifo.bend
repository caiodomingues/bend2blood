# Opening and reading a FIFO wait for the other end, while timers and other
# computations go on. The data is larger than what a pipe holds.
import Base

def ignore(r: Result<&1, &1, U32 & String, U32 & (String & String)>) -> IO(Unit):
  match r:
    case Done{x}:
      IO.pure(Unit, Unit{})
    case Fail{(code, message)}:
      IO.die(Unit, code, message)

def double(n: Nat, +s: String) -> String:
  match n:
    case 0n:
      s
    case 1n+p:
      double(p, s ++ s)

def show(pair: File & Result<&1, &1, U32 & String, String>, name: String) -> IO(File):
  (file, result) = pair
  do IO<File>:
    text : String <- IO.pass(String, result)
    IO.print(name ++ Nat.show(String.length(text)))
    return file

def written(pair: File & Result<&1, &1, U32 & String, Unit>) -> IO(File):
  (file, result) = pair
  do IO<File>:
    done : Unit <- IO.pass(Unit, result)
    return file

def read(path: String) -> IO(Unit):
  do IO<Unit>:
    f : File <- IO.try(File, File.open(path, "r"))
    IO.print("reader opened")
    p : File & Result<&1, &1, U32 & String, String> <- File.read_line(f, 100)
    f : File <- show(p, "line ")
    p : File & Result<&1, &1, U32 & String, String> <- File.read(f, 1000000)
    f : File <- show(p, "rest ")
    File.close(f)

def main() -> IO(Unit):
  do IO<Unit>:
    +salt : U32 <- IO.try(U32, IO.random_u32())
    +path : String = "/tmp/bend2blood_fifo_" ++ U32.show(salt)
    made : Result<&1, &1, U32 & String, U32 & (String & String)> <- Process.run("mkfifo", [path], "", 100, 5000)
    ignore(made)
    c : Chan(Unit) <- IO.fork(Unit, read(path))
    IO.sleep(50)
    IO.print("no writer yet")
    f : File <- IO.try(File, File.open(path, "w"))
    p : File & Result<&1, &1, U32 & String, Unit> <- File.write(f, "hello\n")
    f : File <- written(p)
    IO.sleep(50)
    IO.print("still open")
    p : File & Result<&1, &1, U32 & String, Unit> <- File.write(f, double(18n, "x"))
    f : File <- written(p)
    File.close(f)
    done : Unit <- IO.join(Unit, c)
    gone : Result<&1, &1, U32 & String, U32 & (String & String)> <- Process.run("rm", [path], "", 100, 5000)
    ignore(gone)

#|no writer yet
#|reader opened
#|line 6
#|still open
#|rest 262144
