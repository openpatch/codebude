#!/bin/bash
cd "$(dirname "$0")" && LC_ALL=C javac -J-Duser.language=en $(cat compiler/flags) -nowarn -d out/compiler compiler/ToJs.java 2>&1 | grep -v "^warning\|^Note" | head -${1:-40}
