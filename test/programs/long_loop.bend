import Base

# Loops with too many cases for one function, which must not take stack.

type Op is Data:
  O0{}
  O1{}
  O2{}
  O3{}
  O4{}
  O5{}
  O6{}
  O7{}
  O8{}
  O9{}
  O10{}
  O11{}
  O12{}
  O13{}
  O14{}
  O15{}
  O16{}
  O17{}
  O18{}
  O19{}
  O20{}
  O21{}
  O22{}
  O23{}
  O24{}
  O25{}
  O26{}
  O27{}
  O28{}
  O29{}
  O30{}
  O31{}
  O32{}
  O33{}
  O34{}
  O35{}
  O36{}
  O37{}
  O38{}
  O39{}
  O40{}
  O41{}
  O42{}
  O43{}
  O44{}
  O45{}
  O46{}
  O47{}
  O48{}
  O49{}
  O50{}
  O51{}
  O52{}
  O53{}
  O54{}
  O55{}
  O56{}
  O57{}
  O58{}
  O59{}
  O60{}
  O61{}
  O62{}
  O63{}
  O64{}
  O65{}
  O66{}
  O67{}
  O68{}
  O69{}
  O70{}
  O71{}
  O72{}
  O73{}
  O74{}
  O75{}
  O76{}
  O77{}
  O78{}
  O79{}
  O80{}
  O81{}
  O82{}
  O83{}
  O84{}
  O85{}
  O86{}
  O87{}
  O88{}
  O89{}

def words(n: Nat, op: Op, +r0: U32, +r1: U32, +r2: U32, +r3: U32, +r4: U32, +r5: U32, +r6: U32, +r7: U32, +r8: U32, +r9: U32, +r10: U32, +r11: U32, +r12: U32, +r13: U32) -> U32:
  match n op:
    case 0n _:
      (r0 + r1 : U32)
    case 1n+p O0{}:
      words(p, O1{}, (r0 * 3 + r1 : U32), r0, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13)
    case 1n+p O1{}:
      words(p, O2{}, (r0 * 5 + r1 : U32), r0, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12, r13)
    case 1n+p O2{}:
      words(p, O3{}, (r0 * 7 + r1 : U32), r0, (r0 * 4 : U32), (r1 * 5 : U32), (r0 * 6 : U32), (r1 * 7 : U32), (r0 * 8 : U32), (r1 * 9 : U32), (r0 * 10 : U32), (r1 * 11 : U32), (r0 * 12 : U32), (r1 * 13 : U32), (r0 * 14 : U32), (r1 * 15 : U32))
    case 1n+p O3{}:
      words(p, O4{}, (r0 * 9 + r1 : U32), r0, (r0 * 5 : U32), (r1 * 6 : U32), (r0 * 7 : U32), (r1 * 8 : U32), (r0 * 9 : U32), (r1 * 10 : U32), (r0 * 11 : U32), (r1 * 12 : U32), (r0 * 13 : U32), (r1 * 14 : U32), (r0 * 15 : U32), (r1 * 16 : U32))
    case 1n+p O4{}:
      words(p, O5{}, (r0 * 11 + r1 : U32), r0, (r0 * 6 : U32), (r1 * 7 : U32), (r0 * 8 : U32), (r1 * 9 : U32), (r0 * 10 : U32), (r1 * 11 : U32), (r0 * 12 : U32), (r1 * 13 : U32), (r0 * 14 : U32), (r1 * 15 : U32), (r0 * 16 : U32), (r1 * 17 : U32))
    case 1n+p O5{}:
      words(p, O6{}, (r0 * 13 + r1 : U32), r0, (r0 * 7 : U32), (r1 * 8 : U32), (r0 * 9 : U32), (r1 * 10 : U32), (r0 * 11 : U32), (r1 * 12 : U32), (r0 * 13 : U32), (r1 * 14 : U32), (r0 * 15 : U32), (r1 * 16 : U32), (r0 * 17 : U32), (r1 * 18 : U32))
    case 1n+p O6{}:
      words(p, O7{}, (r0 * 15 + r1 : U32), r0, (r0 * 8 : U32), (r1 * 9 : U32), (r0 * 10 : U32), (r1 * 11 : U32), (r0 * 12 : U32), (r1 * 13 : U32), (r0 * 14 : U32), (r1 * 15 : U32), (r0 * 16 : U32), (r1 * 17 : U32), (r0 * 18 : U32), (r1 * 19 : U32))
    case 1n+p O7{}:
      words(p, O8{}, (r0 * 17 + r1 : U32), r0, (r0 * 9 : U32), (r1 * 10 : U32), (r0 * 11 : U32), (r1 * 12 : U32), (r0 * 13 : U32), (r1 * 14 : U32), (r0 * 15 : U32), (r1 * 16 : U32), (r0 * 17 : U32), (r1 * 18 : U32), (r0 * 19 : U32), (r1 * 20 : U32))
    case 1n+p O8{}:
      words(p, O9{}, (r0 * 19 + r1 : U32), r0, (r0 * 10 : U32), (r1 * 11 : U32), (r0 * 12 : U32), (r1 * 13 : U32), (r0 * 14 : U32), (r1 * 15 : U32), (r0 * 16 : U32), (r1 * 17 : U32), (r0 * 18 : U32), (r1 * 19 : U32), (r0 * 20 : U32), (r1 * 21 : U32))
    case 1n+p O9{}:
      words(p, O10{}, (r0 * 21 + r1 : U32), r0, (r0 * 11 : U32), (r1 * 12 : U32), (r0 * 13 : U32), (r1 * 14 : U32), (r0 * 15 : U32), (r1 * 16 : U32), (r0 * 17 : U32), (r1 * 18 : U32), (r0 * 19 : U32), (r1 * 20 : U32), (r0 * 21 : U32), (r1 * 22 : U32))
    case 1n+p O10{}:
      words(p, O11{}, (r0 * 23 + r1 : U32), r0, (r0 * 12 : U32), (r1 * 13 : U32), (r0 * 14 : U32), (r1 * 15 : U32), (r0 * 16 : U32), (r1 * 17 : U32), (r0 * 18 : U32), (r1 * 19 : U32), (r0 * 20 : U32), (r1 * 21 : U32), (r0 * 22 : U32), (r1 * 23 : U32))
    case 1n+p O11{}:
      words(p, O12{}, (r0 * 25 + r1 : U32), r0, (r0 * 13 : U32), (r1 * 14 : U32), (r0 * 15 : U32), (r1 * 16 : U32), (r0 * 17 : U32), (r1 * 18 : U32), (r0 * 19 : U32), (r1 * 20 : U32), (r0 * 21 : U32), (r1 * 22 : U32), (r0 * 23 : U32), (r1 * 24 : U32))
    case 1n+p O12{}:
      words(p, O13{}, (r0 * 27 + r1 : U32), r0, (r0 * 14 : U32), (r1 * 15 : U32), (r0 * 16 : U32), (r1 * 17 : U32), (r0 * 18 : U32), (r1 * 19 : U32), (r0 * 20 : U32), (r1 * 21 : U32), (r0 * 22 : U32), (r1 * 23 : U32), (r0 * 24 : U32), (r1 * 25 : U32))
    case 1n+p O13{}:
      words(p, O14{}, (r0 * 29 + r1 : U32), r0, (r0 * 15 : U32), (r1 * 16 : U32), (r0 * 17 : U32), (r1 * 18 : U32), (r0 * 19 : U32), (r1 * 20 : U32), (r0 * 21 : U32), (r1 * 22 : U32), (r0 * 23 : U32), (r1 * 24 : U32), (r0 * 25 : U32), (r1 * 26 : U32))
    case 1n+p O14{}:
      words(p, O15{}, (r0 * 31 + r1 : U32), r0, (r0 * 16 : U32), (r1 * 17 : U32), (r0 * 18 : U32), (r1 * 19 : U32), (r0 * 20 : U32), (r1 * 21 : U32), (r0 * 22 : U32), (r1 * 23 : U32), (r0 * 24 : U32), (r1 * 25 : U32), (r0 * 26 : U32), (r1 * 27 : U32))
    case 1n+p O15{}:
      words(p, O16{}, (r0 * 33 + r1 : U32), r0, (r0 * 17 : U32), (r1 * 18 : U32), (r0 * 19 : U32), (r1 * 20 : U32), (r0 * 21 : U32), (r1 * 22 : U32), (r0 * 23 : U32), (r1 * 24 : U32), (r0 * 25 : U32), (r1 * 26 : U32), (r0 * 27 : U32), (r1 * 28 : U32))
    case 1n+p O16{}:
      words(p, O17{}, (r0 * 35 + r1 : U32), r0, (r0 * 18 : U32), (r1 * 19 : U32), (r0 * 20 : U32), (r1 * 21 : U32), (r0 * 22 : U32), (r1 * 23 : U32), (r0 * 24 : U32), (r1 * 25 : U32), (r0 * 26 : U32), (r1 * 27 : U32), (r0 * 28 : U32), (r1 * 29 : U32))
    case 1n+p O17{}:
      words(p, O18{}, (r0 * 37 + r1 : U32), r0, (r0 * 19 : U32), (r1 * 20 : U32), (r0 * 21 : U32), (r1 * 22 : U32), (r0 * 23 : U32), (r1 * 24 : U32), (r0 * 25 : U32), (r1 * 26 : U32), (r0 * 27 : U32), (r1 * 28 : U32), (r0 * 29 : U32), (r1 * 30 : U32))
    case 1n+p O18{}:
      words(p, O19{}, (r0 * 39 + r1 : U32), r0, (r0 * 20 : U32), (r1 * 21 : U32), (r0 * 22 : U32), (r1 * 23 : U32), (r0 * 24 : U32), (r1 * 25 : U32), (r0 * 26 : U32), (r1 * 27 : U32), (r0 * 28 : U32), (r1 * 29 : U32), (r0 * 30 : U32), (r1 * 31 : U32))
    case 1n+p O19{}:
      words(p, O20{}, (r0 * 41 + r1 : U32), r0, (r0 * 21 : U32), (r1 * 22 : U32), (r0 * 23 : U32), (r1 * 24 : U32), (r0 * 25 : U32), (r1 * 26 : U32), (r0 * 27 : U32), (r1 * 28 : U32), (r0 * 29 : U32), (r1 * 30 : U32), (r0 * 31 : U32), (r1 * 32 : U32))
    case 1n+p O20{}:
      words(p, O21{}, (r0 * 43 + r1 : U32), r0, (r0 * 22 : U32), (r1 * 23 : U32), (r0 * 24 : U32), (r1 * 25 : U32), (r0 * 26 : U32), (r1 * 27 : U32), (r0 * 28 : U32), (r1 * 29 : U32), (r0 * 30 : U32), (r1 * 31 : U32), (r0 * 32 : U32), (r1 * 33 : U32))
    case 1n+p O21{}:
      words(p, O22{}, (r0 * 45 + r1 : U32), r0, (r0 * 23 : U32), (r1 * 24 : U32), (r0 * 25 : U32), (r1 * 26 : U32), (r0 * 27 : U32), (r1 * 28 : U32), (r0 * 29 : U32), (r1 * 30 : U32), (r0 * 31 : U32), (r1 * 32 : U32), (r0 * 33 : U32), (r1 * 34 : U32))
    case 1n+p O22{}:
      words(p, O23{}, (r0 * 47 + r1 : U32), r0, (r0 * 24 : U32), (r1 * 25 : U32), (r0 * 26 : U32), (r1 * 27 : U32), (r0 * 28 : U32), (r1 * 29 : U32), (r0 * 30 : U32), (r1 * 31 : U32), (r0 * 32 : U32), (r1 * 33 : U32), (r0 * 34 : U32), (r1 * 35 : U32))
    case 1n+p O23{}:
      words(p, O24{}, (r0 * 49 + r1 : U32), r0, (r0 * 25 : U32), (r1 * 26 : U32), (r0 * 27 : U32), (r1 * 28 : U32), (r0 * 29 : U32), (r1 * 30 : U32), (r0 * 31 : U32), (r1 * 32 : U32), (r0 * 33 : U32), (r1 * 34 : U32), (r0 * 35 : U32), (r1 * 36 : U32))
    case 1n+p O24{}:
      words(p, O25{}, (r0 * 51 + r1 : U32), r0, (r0 * 26 : U32), (r1 * 27 : U32), (r0 * 28 : U32), (r1 * 29 : U32), (r0 * 30 : U32), (r1 * 31 : U32), (r0 * 32 : U32), (r1 * 33 : U32), (r0 * 34 : U32), (r1 * 35 : U32), (r0 * 36 : U32), (r1 * 37 : U32))
    case 1n+p O25{}:
      words(p, O26{}, (r0 * 53 + r1 : U32), r0, (r0 * 27 : U32), (r1 * 28 : U32), (r0 * 29 : U32), (r1 * 30 : U32), (r0 * 31 : U32), (r1 * 32 : U32), (r0 * 33 : U32), (r1 * 34 : U32), (r0 * 35 : U32), (r1 * 36 : U32), (r0 * 37 : U32), (r1 * 38 : U32))
    case 1n+p O26{}:
      words(p, O27{}, (r0 * 55 + r1 : U32), r0, (r0 * 28 : U32), (r1 * 29 : U32), (r0 * 30 : U32), (r1 * 31 : U32), (r0 * 32 : U32), (r1 * 33 : U32), (r0 * 34 : U32), (r1 * 35 : U32), (r0 * 36 : U32), (r1 * 37 : U32), (r0 * 38 : U32), (r1 * 39 : U32))
    case 1n+p O27{}:
      words(p, O28{}, (r0 * 57 + r1 : U32), r0, (r0 * 29 : U32), (r1 * 30 : U32), (r0 * 31 : U32), (r1 * 32 : U32), (r0 * 33 : U32), (r1 * 34 : U32), (r0 * 35 : U32), (r1 * 36 : U32), (r0 * 37 : U32), (r1 * 38 : U32), (r0 * 39 : U32), (r1 * 40 : U32))
    case 1n+p O28{}:
      words(p, O29{}, (r0 * 59 + r1 : U32), r0, (r0 * 30 : U32), (r1 * 31 : U32), (r0 * 32 : U32), (r1 * 33 : U32), (r0 * 34 : U32), (r1 * 35 : U32), (r0 * 36 : U32), (r1 * 37 : U32), (r0 * 38 : U32), (r1 * 39 : U32), (r0 * 40 : U32), (r1 * 41 : U32))
    case 1n+p O29{}:
      words(p, O30{}, (r0 * 61 + r1 : U32), r0, (r0 * 31 : U32), (r1 * 32 : U32), (r0 * 33 : U32), (r1 * 34 : U32), (r0 * 35 : U32), (r1 * 36 : U32), (r0 * 37 : U32), (r1 * 38 : U32), (r0 * 39 : U32), (r1 * 40 : U32), (r0 * 41 : U32), (r1 * 42 : U32))
    case 1n+p O30{}:
      words(p, O31{}, (r0 * 63 + r1 : U32), r0, (r0 * 32 : U32), (r1 * 33 : U32), (r0 * 34 : U32), (r1 * 35 : U32), (r0 * 36 : U32), (r1 * 37 : U32), (r0 * 38 : U32), (r1 * 39 : U32), (r0 * 40 : U32), (r1 * 41 : U32), (r0 * 42 : U32), (r1 * 43 : U32))
    case 1n+p O31{}:
      words(p, O32{}, (r0 * 65 + r1 : U32), r0, (r0 * 33 : U32), (r1 * 34 : U32), (r0 * 35 : U32), (r1 * 36 : U32), (r0 * 37 : U32), (r1 * 38 : U32), (r0 * 39 : U32), (r1 * 40 : U32), (r0 * 41 : U32), (r1 * 42 : U32), (r0 * 43 : U32), (r1 * 44 : U32))
    case 1n+p O32{}:
      words(p, O33{}, (r0 * 67 + r1 : U32), r0, (r0 * 34 : U32), (r1 * 35 : U32), (r0 * 36 : U32), (r1 * 37 : U32), (r0 * 38 : U32), (r1 * 39 : U32), (r0 * 40 : U32), (r1 * 41 : U32), (r0 * 42 : U32), (r1 * 43 : U32), (r0 * 44 : U32), (r1 * 45 : U32))
    case 1n+p O33{}:
      words(p, O34{}, (r0 * 69 + r1 : U32), r0, (r0 * 35 : U32), (r1 * 36 : U32), (r0 * 37 : U32), (r1 * 38 : U32), (r0 * 39 : U32), (r1 * 40 : U32), (r0 * 41 : U32), (r1 * 42 : U32), (r0 * 43 : U32), (r1 * 44 : U32), (r0 * 45 : U32), (r1 * 46 : U32))
    case 1n+p O34{}:
      words(p, O35{}, (r0 * 71 + r1 : U32), r0, (r0 * 36 : U32), (r1 * 37 : U32), (r0 * 38 : U32), (r1 * 39 : U32), (r0 * 40 : U32), (r1 * 41 : U32), (r0 * 42 : U32), (r1 * 43 : U32), (r0 * 44 : U32), (r1 * 45 : U32), (r0 * 46 : U32), (r1 * 47 : U32))
    case 1n+p O35{}:
      words(p, O36{}, (r0 * 73 + r1 : U32), r0, (r0 * 37 : U32), (r1 * 38 : U32), (r0 * 39 : U32), (r1 * 40 : U32), (r0 * 41 : U32), (r1 * 42 : U32), (r0 * 43 : U32), (r1 * 44 : U32), (r0 * 45 : U32), (r1 * 46 : U32), (r0 * 47 : U32), (r1 * 48 : U32))
    case 1n+p O36{}:
      words(p, O37{}, (r0 * 75 + r1 : U32), r0, (r0 * 38 : U32), (r1 * 39 : U32), (r0 * 40 : U32), (r1 * 41 : U32), (r0 * 42 : U32), (r1 * 43 : U32), (r0 * 44 : U32), (r1 * 45 : U32), (r0 * 46 : U32), (r1 * 47 : U32), (r0 * 48 : U32), (r1 * 49 : U32))
    case 1n+p O37{}:
      words(p, O38{}, (r0 * 77 + r1 : U32), r0, (r0 * 39 : U32), (r1 * 40 : U32), (r0 * 41 : U32), (r1 * 42 : U32), (r0 * 43 : U32), (r1 * 44 : U32), (r0 * 45 : U32), (r1 * 46 : U32), (r0 * 47 : U32), (r1 * 48 : U32), (r0 * 49 : U32), (r1 * 50 : U32))
    case 1n+p O38{}:
      words(p, O39{}, (r0 * 79 + r1 : U32), r0, (r0 * 40 : U32), (r1 * 41 : U32), (r0 * 42 : U32), (r1 * 43 : U32), (r0 * 44 : U32), (r1 * 45 : U32), (r0 * 46 : U32), (r1 * 47 : U32), (r0 * 48 : U32), (r1 * 49 : U32), (r0 * 50 : U32), (r1 * 51 : U32))
    case 1n+p O39{}:
      words(p, O40{}, (r0 * 81 + r1 : U32), r0, (r0 * 41 : U32), (r1 * 42 : U32), (r0 * 43 : U32), (r1 * 44 : U32), (r0 * 45 : U32), (r1 * 46 : U32), (r0 * 47 : U32), (r1 * 48 : U32), (r0 * 49 : U32), (r1 * 50 : U32), (r0 * 51 : U32), (r1 * 52 : U32))
    case 1n+p O40{}:
      words(p, O41{}, (r0 * 83 + r1 : U32), r0, (r0 * 42 : U32), (r1 * 43 : U32), (r0 * 44 : U32), (r1 * 45 : U32), (r0 * 46 : U32), (r1 * 47 : U32), (r0 * 48 : U32), (r1 * 49 : U32), (r0 * 50 : U32), (r1 * 51 : U32), (r0 * 52 : U32), (r1 * 53 : U32))
    case 1n+p O41{}:
      words(p, O42{}, (r0 * 85 + r1 : U32), r0, (r0 * 43 : U32), (r1 * 44 : U32), (r0 * 45 : U32), (r1 * 46 : U32), (r0 * 47 : U32), (r1 * 48 : U32), (r0 * 49 : U32), (r1 * 50 : U32), (r0 * 51 : U32), (r1 * 52 : U32), (r0 * 53 : U32), (r1 * 54 : U32))
    case 1n+p O42{}:
      words(p, O43{}, (r0 * 87 + r1 : U32), r0, (r0 * 44 : U32), (r1 * 45 : U32), (r0 * 46 : U32), (r1 * 47 : U32), (r0 * 48 : U32), (r1 * 49 : U32), (r0 * 50 : U32), (r1 * 51 : U32), (r0 * 52 : U32), (r1 * 53 : U32), (r0 * 54 : U32), (r1 * 55 : U32))
    case 1n+p O43{}:
      words(p, O44{}, (r0 * 89 + r1 : U32), r0, (r0 * 45 : U32), (r1 * 46 : U32), (r0 * 47 : U32), (r1 * 48 : U32), (r0 * 49 : U32), (r1 * 50 : U32), (r0 * 51 : U32), (r1 * 52 : U32), (r0 * 53 : U32), (r1 * 54 : U32), (r0 * 55 : U32), (r1 * 56 : U32))
    case 1n+p O44{}:
      words(p, O45{}, (r0 * 91 + r1 : U32), r0, (r0 * 46 : U32), (r1 * 47 : U32), (r0 * 48 : U32), (r1 * 49 : U32), (r0 * 50 : U32), (r1 * 51 : U32), (r0 * 52 : U32), (r1 * 53 : U32), (r0 * 54 : U32), (r1 * 55 : U32), (r0 * 56 : U32), (r1 * 57 : U32))
    case 1n+p O45{}:
      words(p, O46{}, (r0 * 93 + r1 : U32), r0, (r0 * 47 : U32), (r1 * 48 : U32), (r0 * 49 : U32), (r1 * 50 : U32), (r0 * 51 : U32), (r1 * 52 : U32), (r0 * 53 : U32), (r1 * 54 : U32), (r0 * 55 : U32), (r1 * 56 : U32), (r0 * 57 : U32), (r1 * 58 : U32))
    case 1n+p O46{}:
      words(p, O47{}, (r0 * 95 + r1 : U32), r0, (r0 * 48 : U32), (r1 * 49 : U32), (r0 * 50 : U32), (r1 * 51 : U32), (r0 * 52 : U32), (r1 * 53 : U32), (r0 * 54 : U32), (r1 * 55 : U32), (r0 * 56 : U32), (r1 * 57 : U32), (r0 * 58 : U32), (r1 * 59 : U32))
    case 1n+p O47{}:
      words(p, O48{}, (r0 * 97 + r1 : U32), r0, (r0 * 49 : U32), (r1 * 50 : U32), (r0 * 51 : U32), (r1 * 52 : U32), (r0 * 53 : U32), (r1 * 54 : U32), (r0 * 55 : U32), (r1 * 56 : U32), (r0 * 57 : U32), (r1 * 58 : U32), (r0 * 59 : U32), (r1 * 60 : U32))
    case 1n+p O48{}:
      words(p, O49{}, (r0 * 99 + r1 : U32), r0, (r0 * 50 : U32), (r1 * 51 : U32), (r0 * 52 : U32), (r1 * 53 : U32), (r0 * 54 : U32), (r1 * 55 : U32), (r0 * 56 : U32), (r1 * 57 : U32), (r0 * 58 : U32), (r1 * 59 : U32), (r0 * 60 : U32), (r1 * 61 : U32))
    case 1n+p O49{}:
      words(p, O50{}, (r0 * 101 + r1 : U32), r0, (r0 * 51 : U32), (r1 * 52 : U32), (r0 * 53 : U32), (r1 * 54 : U32), (r0 * 55 : U32), (r1 * 56 : U32), (r0 * 57 : U32), (r1 * 58 : U32), (r0 * 59 : U32), (r1 * 60 : U32), (r0 * 61 : U32), (r1 * 62 : U32))
    case 1n+p O50{}:
      words(p, O51{}, (r0 * 103 + r1 : U32), r0, (r0 * 52 : U32), (r1 * 53 : U32), (r0 * 54 : U32), (r1 * 55 : U32), (r0 * 56 : U32), (r1 * 57 : U32), (r0 * 58 : U32), (r1 * 59 : U32), (r0 * 60 : U32), (r1 * 61 : U32), (r0 * 62 : U32), (r1 * 63 : U32))
    case 1n+p O51{}:
      words(p, O52{}, (r0 * 105 + r1 : U32), r0, (r0 * 53 : U32), (r1 * 54 : U32), (r0 * 55 : U32), (r1 * 56 : U32), (r0 * 57 : U32), (r1 * 58 : U32), (r0 * 59 : U32), (r1 * 60 : U32), (r0 * 61 : U32), (r1 * 62 : U32), (r0 * 63 : U32), (r1 * 64 : U32))
    case 1n+p O52{}:
      words(p, O53{}, (r0 * 107 + r1 : U32), r0, (r0 * 54 : U32), (r1 * 55 : U32), (r0 * 56 : U32), (r1 * 57 : U32), (r0 * 58 : U32), (r1 * 59 : U32), (r0 * 60 : U32), (r1 * 61 : U32), (r0 * 62 : U32), (r1 * 63 : U32), (r0 * 64 : U32), (r1 * 65 : U32))
    case 1n+p O53{}:
      words(p, O54{}, (r0 * 109 + r1 : U32), r0, (r0 * 55 : U32), (r1 * 56 : U32), (r0 * 57 : U32), (r1 * 58 : U32), (r0 * 59 : U32), (r1 * 60 : U32), (r0 * 61 : U32), (r1 * 62 : U32), (r0 * 63 : U32), (r1 * 64 : U32), (r0 * 65 : U32), (r1 * 66 : U32))
    case 1n+p O54{}:
      words(p, O55{}, (r0 * 111 + r1 : U32), r0, (r0 * 56 : U32), (r1 * 57 : U32), (r0 * 58 : U32), (r1 * 59 : U32), (r0 * 60 : U32), (r1 * 61 : U32), (r0 * 62 : U32), (r1 * 63 : U32), (r0 * 64 : U32), (r1 * 65 : U32), (r0 * 66 : U32), (r1 * 67 : U32))
    case 1n+p O55{}:
      words(p, O56{}, (r0 * 113 + r1 : U32), r0, (r0 * 57 : U32), (r1 * 58 : U32), (r0 * 59 : U32), (r1 * 60 : U32), (r0 * 61 : U32), (r1 * 62 : U32), (r0 * 63 : U32), (r1 * 64 : U32), (r0 * 65 : U32), (r1 * 66 : U32), (r0 * 67 : U32), (r1 * 68 : U32))
    case 1n+p O56{}:
      words(p, O57{}, (r0 * 115 + r1 : U32), r0, (r0 * 58 : U32), (r1 * 59 : U32), (r0 * 60 : U32), (r1 * 61 : U32), (r0 * 62 : U32), (r1 * 63 : U32), (r0 * 64 : U32), (r1 * 65 : U32), (r0 * 66 : U32), (r1 * 67 : U32), (r0 * 68 : U32), (r1 * 69 : U32))
    case 1n+p O57{}:
      words(p, O58{}, (r0 * 117 + r1 : U32), r0, (r0 * 59 : U32), (r1 * 60 : U32), (r0 * 61 : U32), (r1 * 62 : U32), (r0 * 63 : U32), (r1 * 64 : U32), (r0 * 65 : U32), (r1 * 66 : U32), (r0 * 67 : U32), (r1 * 68 : U32), (r0 * 69 : U32), (r1 * 70 : U32))
    case 1n+p O58{}:
      words(p, O59{}, (r0 * 119 + r1 : U32), r0, (r0 * 60 : U32), (r1 * 61 : U32), (r0 * 62 : U32), (r1 * 63 : U32), (r0 * 64 : U32), (r1 * 65 : U32), (r0 * 66 : U32), (r1 * 67 : U32), (r0 * 68 : U32), (r1 * 69 : U32), (r0 * 70 : U32), (r1 * 71 : U32))
    case 1n+p O59{}:
      words(p, O60{}, (r0 * 121 + r1 : U32), r0, (r0 * 61 : U32), (r1 * 62 : U32), (r0 * 63 : U32), (r1 * 64 : U32), (r0 * 65 : U32), (r1 * 66 : U32), (r0 * 67 : U32), (r1 * 68 : U32), (r0 * 69 : U32), (r1 * 70 : U32), (r0 * 71 : U32), (r1 * 72 : U32))
    case 1n+p O60{}:
      words(p, O61{}, (r0 * 123 + r1 : U32), r0, (r0 * 62 : U32), (r1 * 63 : U32), (r0 * 64 : U32), (r1 * 65 : U32), (r0 * 66 : U32), (r1 * 67 : U32), (r0 * 68 : U32), (r1 * 69 : U32), (r0 * 70 : U32), (r1 * 71 : U32), (r0 * 72 : U32), (r1 * 73 : U32))
    case 1n+p O61{}:
      words(p, O62{}, (r0 * 125 + r1 : U32), r0, (r0 * 63 : U32), (r1 * 64 : U32), (r0 * 65 : U32), (r1 * 66 : U32), (r0 * 67 : U32), (r1 * 68 : U32), (r0 * 69 : U32), (r1 * 70 : U32), (r0 * 71 : U32), (r1 * 72 : U32), (r0 * 73 : U32), (r1 * 74 : U32))
    case 1n+p O62{}:
      words(p, O63{}, (r0 * 127 + r1 : U32), r0, (r0 * 64 : U32), (r1 * 65 : U32), (r0 * 66 : U32), (r1 * 67 : U32), (r0 * 68 : U32), (r1 * 69 : U32), (r0 * 70 : U32), (r1 * 71 : U32), (r0 * 72 : U32), (r1 * 73 : U32), (r0 * 74 : U32), (r1 * 75 : U32))
    case 1n+p O63{}:
      words(p, O64{}, (r0 * 129 + r1 : U32), r0, (r0 * 65 : U32), (r1 * 66 : U32), (r0 * 67 : U32), (r1 * 68 : U32), (r0 * 69 : U32), (r1 * 70 : U32), (r0 * 71 : U32), (r1 * 72 : U32), (r0 * 73 : U32), (r1 * 74 : U32), (r0 * 75 : U32), (r1 * 76 : U32))
    case 1n+p O64{}:
      words(p, O65{}, (r0 * 131 + r1 : U32), r0, (r0 * 66 : U32), (r1 * 67 : U32), (r0 * 68 : U32), (r1 * 69 : U32), (r0 * 70 : U32), (r1 * 71 : U32), (r0 * 72 : U32), (r1 * 73 : U32), (r0 * 74 : U32), (r1 * 75 : U32), (r0 * 76 : U32), (r1 * 77 : U32))
    case 1n+p O65{}:
      words(p, O66{}, (r0 * 133 + r1 : U32), r0, (r0 * 67 : U32), (r1 * 68 : U32), (r0 * 69 : U32), (r1 * 70 : U32), (r0 * 71 : U32), (r1 * 72 : U32), (r0 * 73 : U32), (r1 * 74 : U32), (r0 * 75 : U32), (r1 * 76 : U32), (r0 * 77 : U32), (r1 * 78 : U32))
    case 1n+p O66{}:
      words(p, O67{}, (r0 * 135 + r1 : U32), r0, (r0 * 68 : U32), (r1 * 69 : U32), (r0 * 70 : U32), (r1 * 71 : U32), (r0 * 72 : U32), (r1 * 73 : U32), (r0 * 74 : U32), (r1 * 75 : U32), (r0 * 76 : U32), (r1 * 77 : U32), (r0 * 78 : U32), (r1 * 79 : U32))
    case 1n+p O67{}:
      words(p, O68{}, (r0 * 137 + r1 : U32), r0, (r0 * 69 : U32), (r1 * 70 : U32), (r0 * 71 : U32), (r1 * 72 : U32), (r0 * 73 : U32), (r1 * 74 : U32), (r0 * 75 : U32), (r1 * 76 : U32), (r0 * 77 : U32), (r1 * 78 : U32), (r0 * 79 : U32), (r1 * 80 : U32))
    case 1n+p O68{}:
      words(p, O69{}, (r0 * 139 + r1 : U32), r0, (r0 * 70 : U32), (r1 * 71 : U32), (r0 * 72 : U32), (r1 * 73 : U32), (r0 * 74 : U32), (r1 * 75 : U32), (r0 * 76 : U32), (r1 * 77 : U32), (r0 * 78 : U32), (r1 * 79 : U32), (r0 * 80 : U32), (r1 * 81 : U32))
    case 1n+p O69{}:
      words(p, O70{}, (r0 * 141 + r1 : U32), r0, (r0 * 71 : U32), (r1 * 72 : U32), (r0 * 73 : U32), (r1 * 74 : U32), (r0 * 75 : U32), (r1 * 76 : U32), (r0 * 77 : U32), (r1 * 78 : U32), (r0 * 79 : U32), (r1 * 80 : U32), (r0 * 81 : U32), (r1 * 82 : U32))
    case 1n+p O70{}:
      words(p, O71{}, (r0 * 143 + r1 : U32), r0, (r0 * 72 : U32), (r1 * 73 : U32), (r0 * 74 : U32), (r1 * 75 : U32), (r0 * 76 : U32), (r1 * 77 : U32), (r0 * 78 : U32), (r1 * 79 : U32), (r0 * 80 : U32), (r1 * 81 : U32), (r0 * 82 : U32), (r1 * 83 : U32))
    case 1n+p O71{}:
      words(p, O72{}, (r0 * 145 + r1 : U32), r0, (r0 * 73 : U32), (r1 * 74 : U32), (r0 * 75 : U32), (r1 * 76 : U32), (r0 * 77 : U32), (r1 * 78 : U32), (r0 * 79 : U32), (r1 * 80 : U32), (r0 * 81 : U32), (r1 * 82 : U32), (r0 * 83 : U32), (r1 * 84 : U32))
    case 1n+p O72{}:
      words(p, O73{}, (r0 * 147 + r1 : U32), r0, (r0 * 74 : U32), (r1 * 75 : U32), (r0 * 76 : U32), (r1 * 77 : U32), (r0 * 78 : U32), (r1 * 79 : U32), (r0 * 80 : U32), (r1 * 81 : U32), (r0 * 82 : U32), (r1 * 83 : U32), (r0 * 84 : U32), (r1 * 85 : U32))
    case 1n+p O73{}:
      words(p, O74{}, (r0 * 149 + r1 : U32), r0, (r0 * 75 : U32), (r1 * 76 : U32), (r0 * 77 : U32), (r1 * 78 : U32), (r0 * 79 : U32), (r1 * 80 : U32), (r0 * 81 : U32), (r1 * 82 : U32), (r0 * 83 : U32), (r1 * 84 : U32), (r0 * 85 : U32), (r1 * 86 : U32))
    case 1n+p O74{}:
      words(p, O75{}, (r0 * 151 + r1 : U32), r0, (r0 * 76 : U32), (r1 * 77 : U32), (r0 * 78 : U32), (r1 * 79 : U32), (r0 * 80 : U32), (r1 * 81 : U32), (r0 * 82 : U32), (r1 * 83 : U32), (r0 * 84 : U32), (r1 * 85 : U32), (r0 * 86 : U32), (r1 * 87 : U32))
    case 1n+p O75{}:
      words(p, O76{}, (r0 * 153 + r1 : U32), r0, (r0 * 77 : U32), (r1 * 78 : U32), (r0 * 79 : U32), (r1 * 80 : U32), (r0 * 81 : U32), (r1 * 82 : U32), (r0 * 83 : U32), (r1 * 84 : U32), (r0 * 85 : U32), (r1 * 86 : U32), (r0 * 87 : U32), (r1 * 88 : U32))
    case 1n+p O76{}:
      words(p, O77{}, (r0 * 155 + r1 : U32), r0, (r0 * 78 : U32), (r1 * 79 : U32), (r0 * 80 : U32), (r1 * 81 : U32), (r0 * 82 : U32), (r1 * 83 : U32), (r0 * 84 : U32), (r1 * 85 : U32), (r0 * 86 : U32), (r1 * 87 : U32), (r0 * 88 : U32), (r1 * 89 : U32))
    case 1n+p O77{}:
      words(p, O78{}, (r0 * 157 + r1 : U32), r0, (r0 * 79 : U32), (r1 * 80 : U32), (r0 * 81 : U32), (r1 * 82 : U32), (r0 * 83 : U32), (r1 * 84 : U32), (r0 * 85 : U32), (r1 * 86 : U32), (r0 * 87 : U32), (r1 * 88 : U32), (r0 * 89 : U32), (r1 * 90 : U32))
    case 1n+p O78{}:
      words(p, O79{}, (r0 * 159 + r1 : U32), r0, (r0 * 80 : U32), (r1 * 81 : U32), (r0 * 82 : U32), (r1 * 83 : U32), (r0 * 84 : U32), (r1 * 85 : U32), (r0 * 86 : U32), (r1 * 87 : U32), (r0 * 88 : U32), (r1 * 89 : U32), (r0 * 90 : U32), (r1 * 91 : U32))
    case 1n+p O79{}:
      words(p, O80{}, (r0 * 161 + r1 : U32), r0, (r0 * 81 : U32), (r1 * 82 : U32), (r0 * 83 : U32), (r1 * 84 : U32), (r0 * 85 : U32), (r1 * 86 : U32), (r0 * 87 : U32), (r1 * 88 : U32), (r0 * 89 : U32), (r1 * 90 : U32), (r0 * 91 : U32), (r1 * 92 : U32))
    case 1n+p O80{}:
      words(p, O81{}, (r0 * 163 + r1 : U32), r0, (r0 * 82 : U32), (r1 * 83 : U32), (r0 * 84 : U32), (r1 * 85 : U32), (r0 * 86 : U32), (r1 * 87 : U32), (r0 * 88 : U32), (r1 * 89 : U32), (r0 * 90 : U32), (r1 * 91 : U32), (r0 * 92 : U32), (r1 * 93 : U32))
    case 1n+p O81{}:
      words(p, O82{}, (r0 * 165 + r1 : U32), r0, (r0 * 83 : U32), (r1 * 84 : U32), (r0 * 85 : U32), (r1 * 86 : U32), (r0 * 87 : U32), (r1 * 88 : U32), (r0 * 89 : U32), (r1 * 90 : U32), (r0 * 91 : U32), (r1 * 92 : U32), (r0 * 93 : U32), (r1 * 94 : U32))
    case 1n+p O82{}:
      words(p, O83{}, (r0 * 167 + r1 : U32), r0, (r0 * 84 : U32), (r1 * 85 : U32), (r0 * 86 : U32), (r1 * 87 : U32), (r0 * 88 : U32), (r1 * 89 : U32), (r0 * 90 : U32), (r1 * 91 : U32), (r0 * 92 : U32), (r1 * 93 : U32), (r0 * 94 : U32), (r1 * 95 : U32))
    case 1n+p O83{}:
      words(p, O84{}, (r0 * 169 + r1 : U32), r0, (r0 * 85 : U32), (r1 * 86 : U32), (r0 * 87 : U32), (r1 * 88 : U32), (r0 * 89 : U32), (r1 * 90 : U32), (r0 * 91 : U32), (r1 * 92 : U32), (r0 * 93 : U32), (r1 * 94 : U32), (r0 * 95 : U32), (r1 * 96 : U32))
    case 1n+p O84{}:
      words(p, O85{}, (r0 * 171 + r1 : U32), r0, (r0 * 86 : U32), (r1 * 87 : U32), (r0 * 88 : U32), (r1 * 89 : U32), (r0 * 90 : U32), (r1 * 91 : U32), (r0 * 92 : U32), (r1 * 93 : U32), (r0 * 94 : U32), (r1 * 95 : U32), (r0 * 96 : U32), (r1 * 97 : U32))
    case 1n+p O85{}:
      words(p, O86{}, (r0 * 173 + r1 : U32), r0, (r0 * 87 : U32), (r1 * 88 : U32), (r0 * 89 : U32), (r1 * 90 : U32), (r0 * 91 : U32), (r1 * 92 : U32), (r0 * 93 : U32), (r1 * 94 : U32), (r0 * 95 : U32), (r1 * 96 : U32), (r0 * 97 : U32), (r1 * 98 : U32))
    case 1n+p O86{}:
      words(p, O87{}, (r0 * 175 + r1 : U32), r0, (r0 * 88 : U32), (r1 * 89 : U32), (r0 * 90 : U32), (r1 * 91 : U32), (r0 * 92 : U32), (r1 * 93 : U32), (r0 * 94 : U32), (r1 * 95 : U32), (r0 * 96 : U32), (r1 * 97 : U32), (r0 * 98 : U32), (r1 * 99 : U32))
    case 1n+p O87{}:
      words(p, O88{}, (r0 * 177 + r1 : U32), r0, (r0 * 89 : U32), (r1 * 90 : U32), (r0 * 91 : U32), (r1 * 92 : U32), (r0 * 93 : U32), (r1 * 94 : U32), (r0 * 95 : U32), (r1 * 96 : U32), (r0 * 97 : U32), (r1 * 98 : U32), (r0 * 99 : U32), (r1 * 100 : U32))
    case 1n+p O88{}:
      words(p, O89{}, (r0 * 179 + r1 : U32), r0, (r0 * 90 : U32), (r1 * 91 : U32), (r0 * 92 : U32), (r1 * 93 : U32), (r0 * 94 : U32), (r1 * 95 : U32), (r0 * 96 : U32), (r1 * 97 : U32), (r0 * 98 : U32), (r1 * 99 : U32), (r0 * 100 : U32), (r1 * 101 : U32))
    case 1n+p O89{}:
      words(p, O50{}, (r0 * 181 + r1 : U32), r0, (r0 * 91 : U32), (r1 * 92 : U32), (r0 * 93 : U32), (r1 * 94 : U32), (r0 * 95 : U32), (r1 * 96 : U32), (r0 * 97 : U32), (r1 * 98 : U32), (r0 * 99 : U32), (r1 * 100 : U32), (r0 * 101 : U32), (r1 * 102 : U32))

def pairs(n: Nat, op: Op, +a: U32, +b: U32) -> U32 & U32:
  match n op:
    case 0n _:
      (a, b)
    case 1n+p O0{}:
      pairs(p, O3{}, U32.xor(b, (a * 3 : U32)), (a + 0 : U32))
    case 1n+p O1{}:
      pairs(p, O10{}, U32.xor(b, (a * 5 : U32)), a)
    case 1n+p O2{}:
      pairs(p, O17{}, U32.xor(b, (a * 7 : U32)), (a + 2 : U32))
    case 1n+p O3{}:
      pairs(p, O24{}, U32.xor(b, (a * 9 : U32)), a)
    case 1n+p O4{}:
      pairs(p, O31{}, U32.xor(b, (a * 11 : U32)), (a + 4 : U32))
    case 1n+p O5{}:
      pairs(p, O38{}, U32.xor(b, (a * 13 : U32)), a)
    case 1n+p O6{}:
      pairs(p, O45{}, U32.xor(b, (a * 15 : U32)), (a + 6 : U32))
    case 1n+p O7{}:
      pairs(p, O52{}, U32.xor(b, (a * 17 : U32)), a)
    case 1n+p O8{}:
      pairs(p, O59{}, U32.xor(b, (a * 19 : U32)), (a + 8 : U32))
    case 1n+p O9{}:
      pairs(p, O66{}, U32.xor(b, (a * 21 : U32)), a)
    case 1n+p O10{}:
      pairs(p, O73{}, U32.xor(b, (a * 23 : U32)), (a + 10 : U32))
    case 1n+p O11{}:
      pairs(p, O80{}, U32.xor(b, (a * 25 : U32)), a)
    case 1n+p O12{}:
      pairs(p, O87{}, U32.xor(b, (a * 27 : U32)), (a + 12 : U32))
    case 1n+p O13{}:
      pairs(p, O4{}, U32.xor(b, (a * 29 : U32)), a)
    case 1n+p O14{}:
      pairs(p, O11{}, U32.xor(b, (a * 31 : U32)), (a + 14 : U32))
    case 1n+p O15{}:
      pairs(p, O18{}, U32.xor(b, (a * 33 : U32)), a)
    case 1n+p O16{}:
      pairs(p, O25{}, U32.xor(b, (a * 35 : U32)), (a + 16 : U32))
    case 1n+p O17{}:
      pairs(p, O32{}, U32.xor(b, (a * 37 : U32)), a)
    case 1n+p O18{}:
      pairs(p, O39{}, U32.xor(b, (a * 39 : U32)), (a + 18 : U32))
    case 1n+p O19{}:
      pairs(p, O46{}, U32.xor(b, (a * 41 : U32)), a)
    case 1n+p O20{}:
      pairs(p, O53{}, U32.xor(b, (a * 43 : U32)), (a + 20 : U32))
    case 1n+p O21{}:
      pairs(p, O60{}, U32.xor(b, (a * 45 : U32)), a)
    case 1n+p O22{}:
      pairs(p, O67{}, U32.xor(b, (a * 47 : U32)), (a + 22 : U32))
    case 1n+p O23{}:
      pairs(p, O74{}, U32.xor(b, (a * 49 : U32)), a)
    case 1n+p O24{}:
      pairs(p, O81{}, U32.xor(b, (a * 51 : U32)), (a + 24 : U32))
    case 1n+p O25{}:
      pairs(p, O88{}, U32.xor(b, (a * 53 : U32)), a)
    case 1n+p O26{}:
      pairs(p, O5{}, U32.xor(b, (a * 55 : U32)), (a + 26 : U32))
    case 1n+p O27{}:
      pairs(p, O12{}, U32.xor(b, (a * 57 : U32)), a)
    case 1n+p O28{}:
      pairs(p, O19{}, U32.xor(b, (a * 59 : U32)), (a + 28 : U32))
    case 1n+p O29{}:
      pairs(p, O26{}, U32.xor(b, (a * 61 : U32)), a)
    case 1n+p O30{}:
      pairs(p, O33{}, U32.xor(b, (a * 63 : U32)), (a + 30 : U32))
    case 1n+p O31{}:
      pairs(p, O40{}, U32.xor(b, (a * 65 : U32)), a)
    case 1n+p O32{}:
      pairs(p, O47{}, U32.xor(b, (a * 67 : U32)), (a + 32 : U32))
    case 1n+p O33{}:
      pairs(p, O54{}, U32.xor(b, (a * 69 : U32)), a)
    case 1n+p O34{}:
      pairs(p, O61{}, U32.xor(b, (a * 71 : U32)), (a + 34 : U32))
    case 1n+p O35{}:
      pairs(p, O68{}, U32.xor(b, (a * 73 : U32)), a)
    case 1n+p O36{}:
      pairs(p, O75{}, U32.xor(b, (a * 75 : U32)), (a + 36 : U32))
    case 1n+p O37{}:
      pairs(p, O82{}, U32.xor(b, (a * 77 : U32)), a)
    case 1n+p O38{}:
      pairs(p, O89{}, U32.xor(b, (a * 79 : U32)), (a + 38 : U32))
    case 1n+p O39{}:
      pairs(p, O6{}, U32.xor(b, (a * 81 : U32)), a)
    case 1n+p O40{}:
      pairs(p, O13{}, U32.xor(b, (a * 83 : U32)), (a + 40 : U32))
    case 1n+p O41{}:
      pairs(p, O20{}, U32.xor(b, (a * 85 : U32)), a)
    case 1n+p O42{}:
      pairs(p, O27{}, U32.xor(b, (a * 87 : U32)), (a + 42 : U32))
    case 1n+p O43{}:
      pairs(p, O34{}, U32.xor(b, (a * 89 : U32)), a)
    case 1n+p O44{}:
      pairs(p, O41{}, U32.xor(b, (a * 91 : U32)), (a + 44 : U32))
    case 1n+p O45{}:
      pairs(p, O48{}, U32.xor(b, (a * 93 : U32)), a)
    case 1n+p O46{}:
      pairs(p, O55{}, U32.xor(b, (a * 95 : U32)), (a + 46 : U32))
    case 1n+p O47{}:
      pairs(p, O62{}, U32.xor(b, (a * 97 : U32)), a)
    case 1n+p O48{}:
      pairs(p, O69{}, U32.xor(b, (a * 99 : U32)), (a + 48 : U32))
    case 1n+p O49{}:
      pairs(p, O76{}, U32.xor(b, (a * 101 : U32)), a)
    case 1n+p O50{}:
      pairs(p, O83{}, U32.xor(b, (a * 103 : U32)), (a + 50 : U32))
    case 1n+p O51{}:
      pairs(p, O0{}, U32.xor(b, (a * 105 : U32)), a)
    case 1n+p O52{}:
      pairs(p, O7{}, U32.xor(b, (a * 107 : U32)), (a + 52 : U32))
    case 1n+p O53{}:
      pairs(p, O14{}, U32.xor(b, (a * 109 : U32)), a)
    case 1n+p O54{}:
      pairs(p, O21{}, U32.xor(b, (a * 111 : U32)), (a + 54 : U32))
    case 1n+p O55{}:
      pairs(p, O28{}, U32.xor(b, (a * 113 : U32)), a)
    case 1n+p O56{}:
      pairs(p, O35{}, U32.xor(b, (a * 115 : U32)), (a + 56 : U32))
    case 1n+p O57{}:
      pairs(p, O42{}, U32.xor(b, (a * 117 : U32)), a)
    case 1n+p O58{}:
      pairs(p, O49{}, U32.xor(b, (a * 119 : U32)), (a + 58 : U32))
    case 1n+p O59{}:
      pairs(p, O56{}, U32.xor(b, (a * 121 : U32)), a)
    case 1n+p O60{}:
      pairs(p, O63{}, U32.xor(b, (a * 123 : U32)), (a + 60 : U32))
    case 1n+p O61{}:
      pairs(p, O70{}, U32.xor(b, (a * 125 : U32)), a)
    case 1n+p O62{}:
      pairs(p, O77{}, U32.xor(b, (a * 127 : U32)), (a + 62 : U32))
    case 1n+p O63{}:
      pairs(p, O84{}, U32.xor(b, (a * 129 : U32)), a)
    case 1n+p O64{}:
      pairs(p, O1{}, U32.xor(b, (a * 131 : U32)), (a + 64 : U32))
    case 1n+p O65{}:
      pairs(p, O8{}, U32.xor(b, (a * 133 : U32)), a)
    case 1n+p O66{}:
      pairs(p, O15{}, U32.xor(b, (a * 135 : U32)), (a + 66 : U32))
    case 1n+p O67{}:
      pairs(p, O22{}, U32.xor(b, (a * 137 : U32)), a)
    case 1n+p O68{}:
      pairs(p, O29{}, U32.xor(b, (a * 139 : U32)), (a + 68 : U32))
    case 1n+p O69{}:
      pairs(p, O36{}, U32.xor(b, (a * 141 : U32)), a)
    case 1n+p O70{}:
      pairs(p, O43{}, U32.xor(b, (a * 143 : U32)), (a + 70 : U32))
    case 1n+p O71{}:
      pairs(p, O50{}, U32.xor(b, (a * 145 : U32)), a)
    case 1n+p O72{}:
      pairs(p, O57{}, U32.xor(b, (a * 147 : U32)), (a + 72 : U32))
    case 1n+p O73{}:
      pairs(p, O64{}, U32.xor(b, (a * 149 : U32)), a)
    case 1n+p O74{}:
      pairs(p, O71{}, U32.xor(b, (a * 151 : U32)), (a + 74 : U32))
    case 1n+p O75{}:
      pairs(p, O78{}, U32.xor(b, (a * 153 : U32)), a)
    case 1n+p O76{}:
      pairs(p, O85{}, U32.xor(b, (a * 155 : U32)), (a + 76 : U32))
    case 1n+p O77{}:
      pairs(p, O2{}, U32.xor(b, (a * 157 : U32)), a)
    case 1n+p O78{}:
      pairs(p, O9{}, U32.xor(b, (a * 159 : U32)), (a + 78 : U32))
    case 1n+p O79{}:
      pairs(p, O16{}, U32.xor(b, (a * 161 : U32)), a)
    case 1n+p O80{}:
      pairs(p, O23{}, U32.xor(b, (a * 163 : U32)), (a + 80 : U32))
    case 1n+p O81{}:
      pairs(p, O30{}, U32.xor(b, (a * 165 : U32)), a)
    case 1n+p O82{}:
      pairs(p, O37{}, U32.xor(b, (a * 167 : U32)), (a + 82 : U32))
    case 1n+p O83{}:
      pairs(p, O44{}, U32.xor(b, (a * 169 : U32)), a)
    case 1n+p O84{}:
      pairs(p, O51{}, U32.xor(b, (a * 171 : U32)), (a + 84 : U32))
    case 1n+p O85{}:
      pairs(p, O58{}, U32.xor(b, (a * 173 : U32)), a)
    case 1n+p O86{}:
      pairs(p, O65{}, U32.xor(b, (a * 175 : U32)), (a + 86 : U32))
    case 1n+p O87{}:
      pairs(p, O72{}, U32.xor(b, (a * 177 : U32)), a)
    case 1n+p O88{}:
      pairs(p, O79{}, U32.xor(b, (a * 179 : U32)), (a + 88 : U32))
    case 1n+p O89{}:
      pairs(p, O86{}, U32.xor(b, (a * 181 : U32)), a)

def lists(n: Nat, op: Op, +k: U32, xs: List<&2, U32>, ys: List<&2, U32>) -> List<&2, U32>:
  match n op:
    case 0n _:
      xs
    case 1n+p O0{}:
      lists(p, O3{}, U32.inc(k), ys, Con{(k * 0 : U32), xs})
    case 1n+p O1{}:
      lists(p, O10{}, U32.inc(k), ys, xs)
    case 1n+p O2{}:
      lists(p, O17{}, U32.inc(k), [k, 2], xs)
    case 1n+p O3{}:
      lists(p, O24{}, U32.inc(k), ys, Con{(k * 3 : U32), xs})
    case 1n+p O4{}:
      lists(p, O31{}, U32.inc(k), ys, xs)
    case 1n+p O5{}:
      lists(p, O38{}, U32.inc(k), [k, 5], xs)
    case 1n+p O6{}:
      lists(p, O45{}, U32.inc(k), ys, Con{(k * 6 : U32), xs})
    case 1n+p O7{}:
      lists(p, O52{}, U32.inc(k), ys, xs)
    case 1n+p O8{}:
      lists(p, O59{}, U32.inc(k), [k, 8], xs)
    case 1n+p O9{}:
      lists(p, O66{}, U32.inc(k), ys, Con{(k * 9 : U32), xs})
    case 1n+p O10{}:
      lists(p, O73{}, U32.inc(k), ys, xs)
    case 1n+p O11{}:
      lists(p, O80{}, U32.inc(k), [k, 11], xs)
    case 1n+p O12{}:
      lists(p, O87{}, U32.inc(k), ys, Con{(k * 12 : U32), xs})
    case 1n+p O13{}:
      lists(p, O4{}, U32.inc(k), ys, xs)
    case 1n+p O14{}:
      lists(p, O11{}, U32.inc(k), [k, 14], xs)
    case 1n+p O15{}:
      lists(p, O18{}, U32.inc(k), ys, Con{(k * 15 : U32), xs})
    case 1n+p O16{}:
      lists(p, O25{}, U32.inc(k), ys, xs)
    case 1n+p O17{}:
      lists(p, O32{}, U32.inc(k), [k, 17], xs)
    case 1n+p O18{}:
      lists(p, O39{}, U32.inc(k), ys, Con{(k * 18 : U32), xs})
    case 1n+p O19{}:
      lists(p, O46{}, U32.inc(k), ys, xs)
    case 1n+p O20{}:
      lists(p, O53{}, U32.inc(k), [k, 20], xs)
    case 1n+p O21{}:
      lists(p, O60{}, U32.inc(k), ys, Con{(k * 21 : U32), xs})
    case 1n+p O22{}:
      lists(p, O67{}, U32.inc(k), ys, xs)
    case 1n+p O23{}:
      lists(p, O74{}, U32.inc(k), [k, 23], xs)
    case 1n+p O24{}:
      lists(p, O81{}, U32.inc(k), ys, Con{(k * 24 : U32), xs})
    case 1n+p O25{}:
      lists(p, O88{}, U32.inc(k), ys, xs)
    case 1n+p O26{}:
      lists(p, O5{}, U32.inc(k), [k, 26], xs)
    case 1n+p O27{}:
      lists(p, O12{}, U32.inc(k), ys, Con{(k * 27 : U32), xs})
    case 1n+p O28{}:
      lists(p, O19{}, U32.inc(k), ys, xs)
    case 1n+p O29{}:
      lists(p, O26{}, U32.inc(k), [k, 29], xs)
    case 1n+p O30{}:
      lists(p, O33{}, U32.inc(k), ys, Con{(k * 30 : U32), xs})
    case 1n+p O31{}:
      lists(p, O40{}, U32.inc(k), ys, xs)
    case 1n+p O32{}:
      lists(p, O47{}, U32.inc(k), [k, 32], xs)
    case 1n+p O33{}:
      lists(p, O54{}, U32.inc(k), ys, Con{(k * 33 : U32), xs})
    case 1n+p O34{}:
      lists(p, O61{}, U32.inc(k), ys, xs)
    case 1n+p O35{}:
      lists(p, O68{}, U32.inc(k), [k, 35], xs)
    case 1n+p O36{}:
      lists(p, O75{}, U32.inc(k), ys, Con{(k * 36 : U32), xs})
    case 1n+p O37{}:
      lists(p, O82{}, U32.inc(k), ys, xs)
    case 1n+p O38{}:
      lists(p, O89{}, U32.inc(k), [k, 38], xs)
    case 1n+p O39{}:
      lists(p, O6{}, U32.inc(k), ys, Con{(k * 39 : U32), xs})
    case 1n+p O40{}:
      lists(p, O13{}, U32.inc(k), ys, xs)
    case 1n+p O41{}:
      lists(p, O20{}, U32.inc(k), [k, 41], xs)
    case 1n+p O42{}:
      lists(p, O27{}, U32.inc(k), ys, Con{(k * 42 : U32), xs})
    case 1n+p O43{}:
      lists(p, O34{}, U32.inc(k), ys, xs)
    case 1n+p O44{}:
      lists(p, O41{}, U32.inc(k), [k, 44], xs)
    case 1n+p O45{}:
      lists(p, O48{}, U32.inc(k), ys, Con{(k * 45 : U32), xs})
    case 1n+p O46{}:
      lists(p, O55{}, U32.inc(k), ys, xs)
    case 1n+p O47{}:
      lists(p, O62{}, U32.inc(k), [k, 47], xs)
    case 1n+p O48{}:
      lists(p, O69{}, U32.inc(k), ys, Con{(k * 48 : U32), xs})
    case 1n+p O49{}:
      lists(p, O76{}, U32.inc(k), ys, xs)
    case 1n+p O50{}:
      lists(p, O83{}, U32.inc(k), [k, 50], xs)
    case 1n+p O51{}:
      lists(p, O0{}, U32.inc(k), ys, Con{(k * 51 : U32), xs})
    case 1n+p O52{}:
      lists(p, O7{}, U32.inc(k), ys, xs)
    case 1n+p O53{}:
      lists(p, O14{}, U32.inc(k), [k, 53], xs)
    case 1n+p O54{}:
      lists(p, O21{}, U32.inc(k), ys, Con{(k * 54 : U32), xs})
    case 1n+p O55{}:
      lists(p, O28{}, U32.inc(k), ys, xs)
    case 1n+p O56{}:
      lists(p, O35{}, U32.inc(k), [k, 56], xs)
    case 1n+p O57{}:
      lists(p, O42{}, U32.inc(k), ys, Con{(k * 57 : U32), xs})
    case 1n+p O58{}:
      lists(p, O49{}, U32.inc(k), ys, xs)
    case 1n+p O59{}:
      lists(p, O56{}, U32.inc(k), [k, 59], xs)
    case 1n+p O60{}:
      lists(p, O63{}, U32.inc(k), ys, Con{(k * 60 : U32), xs})
    case 1n+p O61{}:
      lists(p, O70{}, U32.inc(k), ys, xs)
    case 1n+p O62{}:
      lists(p, O77{}, U32.inc(k), [k, 62], xs)
    case 1n+p O63{}:
      lists(p, O84{}, U32.inc(k), ys, Con{(k * 63 : U32), xs})
    case 1n+p O64{}:
      lists(p, O1{}, U32.inc(k), ys, xs)
    case 1n+p O65{}:
      lists(p, O8{}, U32.inc(k), [k, 65], xs)
    case 1n+p O66{}:
      lists(p, O15{}, U32.inc(k), ys, Con{(k * 66 : U32), xs})
    case 1n+p O67{}:
      lists(p, O22{}, U32.inc(k), ys, xs)
    case 1n+p O68{}:
      lists(p, O29{}, U32.inc(k), [k, 68], xs)
    case 1n+p O69{}:
      lists(p, O36{}, U32.inc(k), ys, Con{(k * 69 : U32), xs})
    case 1n+p O70{}:
      lists(p, O43{}, U32.inc(k), ys, xs)
    case 1n+p O71{}:
      lists(p, O50{}, U32.inc(k), [k, 71], xs)
    case 1n+p O72{}:
      lists(p, O57{}, U32.inc(k), ys, Con{(k * 72 : U32), xs})
    case 1n+p O73{}:
      lists(p, O64{}, U32.inc(k), ys, xs)
    case 1n+p O74{}:
      lists(p, O71{}, U32.inc(k), [k, 74], xs)
    case 1n+p O75{}:
      lists(p, O78{}, U32.inc(k), ys, Con{(k * 75 : U32), xs})
    case 1n+p O76{}:
      lists(p, O85{}, U32.inc(k), ys, xs)
    case 1n+p O77{}:
      lists(p, O2{}, U32.inc(k), [k, 77], xs)
    case 1n+p O78{}:
      lists(p, O9{}, U32.inc(k), ys, Con{(k * 78 : U32), xs})
    case 1n+p O79{}:
      lists(p, O16{}, U32.inc(k), ys, xs)
    case 1n+p O80{}:
      lists(p, O23{}, U32.inc(k), [k, 80], xs)
    case 1n+p O81{}:
      lists(p, O30{}, U32.inc(k), ys, Con{(k * 81 : U32), xs})
    case 1n+p O82{}:
      lists(p, O37{}, U32.inc(k), ys, xs)
    case 1n+p O83{}:
      lists(p, O44{}, U32.inc(k), [k, 83], xs)
    case 1n+p O84{}:
      lists(p, O51{}, U32.inc(k), ys, Con{(k * 84 : U32), xs})
    case 1n+p O85{}:
      ys
    case 1n+p O86{}:
      lists(p, O65{}, U32.inc(k), [k, 86], xs)
    case 1n+p O87{}:
      lists(p, O72{}, U32.inc(k), ys, Con{(k * 87 : U32), xs})
    case 1n+p O88{}:
      lists(p, O79{}, U32.inc(k), ys, xs)
    case 1n+p O89{}:
      lists(p, O86{}, U32.inc(k), [k, 89], xs)

def total(xs: List<&2, U32>, s: U32) -> U32:
  match xs:
    case Nil{}:
      s
    case Con{x, t}:
      total(t, U32.xor((s * 31 : U32), x))

def mix(r: U32 & U32) -> U32:
  (a, b) = r
  U32.xor(a, (b * 3 : U32))

def main() -> IO(Unit):
  do IO<Unit>:
    IO.print(U32.show(words(100000000n, O60{}, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14)))
    IO.print(U32.show(mix(pairs(100000000n, O70{}, 1, 2))))
    IO.print(U32.show(total(lists(5n, O70{}, 1, [1, 2], [3]), 7)))
    IO.print(U32.show(total(lists(1000n, O2{}, 1, [1, 2], [3]), 7)))
    IO.print(U32.show(total(lists(9n, O85{}, 1, [1, 2], [3, 4]), 7)))

#|2600557520
#|3925340582
#|218
#|25280
#|6754
