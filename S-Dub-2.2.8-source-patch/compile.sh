#!/bin/bash
set -eu
cd "$(dirname "$0")"
DEPS=${DEPS:-../deps}
BT=${BT:-$DEPS/android-15}
mkdir -p out
java -cp "$DEPS/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -language-version 2.0 -api-version 2.0 -jvm-target 17 -no-stdlib -no-reflect -classpath "$DEPS/android.jar:$DEPS/kotlin-stdlib.jar" src/*.kt -d out/modules.jar
"$BT/d8" --lib "$DEPS/android.jar" --classpath "$DEPS/kotlin-stdlib.jar" --min-api 32 --output out out/modules.jar
