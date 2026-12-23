import Base

# Functions that bank.blood calls.

def transfer(+amount: Nat, payer: Nat, payee: Nat) -> Nat & Nat:
  (Nat.sub(payer, amount), Nat.add(payee, amount))

# The sum of the numbers below n, from a list, which takes memory and deep recursion.
def numbers(n: Nat) -> List<&2, Nat>:
  match n:
    case 0n:
      []
    case 1n+(+p):
      p <> numbers(p)

def total(xs: List<&2, Nat>) -> Nat:
  match xs:
    case []:
      0n
    case x <> t:
      Nat.add(x, total(t))

def sum_to(n: Nat) -> Nat:
  total(numbers(n))

def leaves(depth: Nat) -> U32:
  match depth:
    case 0n:
      1
    case 1n+(+p):
      a b = leaves(p) leaves(p)
      U32.add(a, b)

def swap(a: U32 & Bool, loop: Nat & (U32 & Bool)) -> (Bool & U32) & (Nat & Bool):
  match a loop:
    case Tuple{x, b} Tuple{n, Tuple{y, c}}:
      ((c, U32.add(x, y)), (n, b))

def Bank.fee(x: U32) -> U32:
  U32.div(x, 100)

#export transfer sum_to leaves swap Bank.fee
#|4 8
#|stopped: a Nat past the largest immediate 2^48-1
#|stopped: a Nat past the largest immediate 2^48-1
#|19999900000
#|1024
#|false 2 9 true
#|42
#|1000 calls, 250 stopped
