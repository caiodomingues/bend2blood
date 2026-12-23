import Base

# Effects in C that come due together resume in the order of their times, also
# among sleeps. What they print comes before what Bend prints later, and the
# program can end while some still wait.

def nap(ms: U32) -> IO(Unit):
  import "./effects_order.c"

def block(ms: U32) -> IO(Unit):
  import "./effects_order.c"

def twice(s: String) -> IO(String):
  import "./effects_order.c"

def keep(s: String) -> IO(String):
  import "./effects_order.c"

def say() -> IO(Unit):
  import "./effects_order.c"

def after(name: String, wait: IO(Unit)) -> IO(Unit):
  do IO<Unit>:
    u : Unit <- wait
    IO.print(name)

def kept(s: String) -> IO(Unit):
  do IO<Unit>:
    t : String <- keep(s)
    IO.print(t)

def main() -> IO(Unit):
  do IO<Unit>:
    u : Unit <- IO.spawn(Unit, after("nap 80", nap(80)))
    u : Unit <- IO.spawn(Unit, after("nap 20", nap(20)))
    u : Unit <- IO.spawn(Unit, after("sleep 60", IO.sleep(60)))
    u : Unit <- IO.spawn(Unit, after("nap 40", nap(40)))
    u : Unit <- IO.sleep(1)
    u : Unit <- block(150)
    u : Unit <- IO.sleep(1)
    s : String <- twice("tail")
    u : Unit <- IO.print(s)
    u : Unit <- IO.spawn(Unit, kept("never printed"))
    u : Unit <- IO.spawn(Unit, say())
    u : Unit <- IO.sleep(300)
    u : Unit <- IO.print("bye")
    IO.exit(3)

#|nap 20
#|nap 40
#|sleep 60
#|nap 80
#|xtailmade
#|from a helper
#|bye
#|exit 3
