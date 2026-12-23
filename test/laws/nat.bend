import Base

# Laws over Nat, tested on small numbers, and laws that no test covers yet.

def add(a: Nat, b: Nat) -> Nat:
  match a:
    case 0n:
      b
    case 1n+p:
      1n+add(p, b)

law add_zero:
  for n: Nat
  {add(n, 0n) == n : Nat}

def add_zero(n):
  match n:
    case 0n:
      {==}
    case 1n+p:
      %add_zero(p) : {1n+add(p, 0n) == 1n+_ : Nat}
      {==}

law add_succ:
  for a: Nat
  for b: Nat
  {1n+add(a, b) == add(a, 1n+b) : Nat}

def add_succ(a, b):
  match a:
    case 0n:
      {==}
    case 1n+p:
      %add_succ(p, b) : {1n+(1n+add(p, b)) == 1n+_ : Nat}
      {==}

law add_comm:
  for a: Nat
  for +b: Nat
  {add(a, b) == add(b, a) : Nat}

def add_comm(a, b):
  match a:
    case 0n:
      %add_zero(b) : {_ == add(b, 0n) : Nat}
      {==}
    case 1n+(+p):
      %add_succ(b, p) : {1n+add(p, b) == _ : Nat}
      %add_comm(p, b) : {1n+add(p, b) == 1n+_ : Nat}
      {==}

def Big(n: Nat, m: Nat) -> Type:
  {add(n, m) == add(m, n) : Nat}

law through_type:
  for +n: Nat
  for +m: Nat
  Big(n, m)

def through_type(n, m):
  add_comm(n, m)

law on_list:
  for xs: List<&2, U32>
  {xs == xs : List<&2, U32>}

def on_list(xs):
  {==}

law given:
  for a: Nat
  for b: Nat
  for e: {a == b : Nat}
  {a == b : Nat}

def given(a, b, e):
  e

law any_type:
  for A: Type
  for x: A
  {x == x : A}

def any_type(A, x):
  {==}

#|skipped on_list: xs is not a Nat
#|skipped given: e is a condition
#|skipped any_type: A is not a Nat
