#!/bin/bash
# $1 = test file; prints STATUS<TAB>file<TAB>detail
f=$1; n=$(echo $f | sed 's|.*/tests/||; s|/|_|g; s|\.bend$||'); o=$T/$n
want=$(grep '^#|' $f | sed 's/^#|//'); 
if echo "$want" | grep -qE "SOME PROOFS|ALL PROOFS|^Error"; then echo -e "SKIP\t$n\tchecker-only"; exit; fi
rm -rf $o; e=$(timeout 60 bun $B/b2b.ts $f $o 2>&1); r=$?
if [ $r = 3 ]; then echo -e "UNSUP\t$n\t$(echo "$e" | grep UNSUPPORTED | head -1)"; exit; fi
if [ $r != 0 ]; then echo -e "EMITFAIL\t$n\t$(echo "$e" | grep -iE "error|exp" | head -1 | cut -c1-120)"; exit; fi
e=$(cd $o && timeout 120 blood build -o ./out 2>&1) || { echo -e "BUILDFAIL\t$n\t$(echo "$e" | head -1 | cut -c1-200)"; exit; }
got=$(cd $o && timeout 20 ./out 2>$o/err); r=$?
[ $r != 0 ] && got="$got"$'\n'"exit $r"; got=$(echo "$got" | sed '/./,$!d')
if [ "$got" = "$want" ]; then echo -e "PASS\t$n"; else echo -e "DIFF\t$n\trc=$r got=$(echo "$got" | head -2 | tr '\n' '~' | cut -c1-80) want=$(echo "$want" | head -2 | tr '\n' '~' | cut -c1-80) $(head -1 $o/err | cut -c1-90)"; fi
