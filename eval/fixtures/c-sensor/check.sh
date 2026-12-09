#!/bin/sh
# Builds and runs every tests/test_*.c against src/*.c
set -e
mkdir -p build
for t in tests/test_*.c; do
  n=$(basename "$t" .c)
  cc -std=c99 -Wall -Wextra -Werror -Isrc src/*.c "$t" -o "build/$n"
  "./build/$n"
done
echo "all tests passed"
