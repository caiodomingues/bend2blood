import Base

# Names that also mean something in the generated code or in Blood.
def join(m: Nat, l: Nat, r: Nat, code: Nat, o0_: Nat, fn: Nat) -> Nat:
  Nat.add(m, Nat.add(l, Nat.add(r, Nat.add(code, Nat.add(o0_, fn)))))
def apply(rt: Bool) -> Bool:
  rt
def f0(x: U32) -> U32:
  x
def go(n: Nat, k: Nat) -> Nat -> Nat:
  y => Nat.sub(Nat.add(n, y), k)

#export join apply f0 go join
#|21
#|true 4294967295 12
