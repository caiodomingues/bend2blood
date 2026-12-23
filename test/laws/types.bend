import Base

# Types that refer to each other, and types without values to test.

type Even is Data:
  Stop{}
  More{of: Odd}

type Odd is Data:
  One{key: Nat, of: Even}

type Never is Data:
  Again{of: Never}

type Real is Data:
  At{x: F32}

type Rose is Data:
  Rose{key: U32, kids: List<&2, Rose>}

law mutual:
  for e: Even
  {e == e : Even}

def mutual(e):
  {==}

law endless:
  for e: Never
  {e == e : Never}

def endless(e):
  {==}

law real:
  for e: Real
  {e == e : Real}

def real(e):
  {==}

law function:
  for f: Nat -> Nat
  {f(1n) == f(1n) : Nat}

def function(f):
  {==}

law rose:
  for r: Rose
  for p: Nat & Bool
  for c: Char
  {(r, (p, c)) == (r, (p, c)) : Rose & ((Nat & Bool) & Char)}

def rose(r, p, c):
  {==}

law nothing:
  {1n == 1n : Nat}

def nothing():
  {==}

#|skipped endless: e has no values
#|skipped real: e is of a type with an F32 inside
#|skipped function: f is a function
