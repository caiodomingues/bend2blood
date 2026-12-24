# A process gets no open file of the program that starts it.
import Base

def shown(r: Result<&1, &1, U32 & String, U32 & (String & String)>) -> String:
  match r:
    case Done{(code, (out, err))}:
      "found: " ++ out
    case Fail{(code, message)}:
      message

def main() -> IO(Unit):
  do IO<Unit>:
    f : File <- IO.try(File, File.open("open.txt", "w"))
    r : Result<&1, &1, U32 & String, U32 & (String & String)> <-
      Process.run("/bin/sh", ["-c", "for n in 3 4 5 6 7 8 9; do (echo $n >&$n) 2>/dev/null; done; cat open.txt"],
        "", 128, 1000)
    x : Unit <- IO.print(shown(r))
    File.close(f)

#|found:
