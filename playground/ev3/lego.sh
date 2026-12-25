#!/bin/sh
# Builds lego.c. $1: a copy of https://github.com/mindboards/ev3sources, $2: the program to write. Needs gcc with 32-bit libraries.
set -e
here=$(cd "$(dirname "$0")" && pwd)
vm="$1/lms2012"
gcc -m32 -g -O1 -w -std=gnu99 -fcommon $(find "$vm" -type d -name source | sed 's/^/-I/') -I"$vm/lms2012" "$here/lego.c" \
  $(for f in c_math c_move c_branch c_compare c_timer validate; do echo "$vm/lms2012/source/$f.c"; done) -o "$2" -no-pie -Wl,--unresolved-symbols=ignore-all -lm
