---
name: lang-java-kotlin
description: Java and Kotlin coding, debugging and testing: Maven/Gradle, exceptions, null safety, JUnit 5, Mockito/MockK; lập trình Java Kotlin, debug Java
languages: [java, kotlin]
globs: ["**/*.java", "**/*.kt", "**/pom.xml", "**/build.gradle*"]
---
**Write**: immutable value classes (`record` in Java, `data class` in Kotlin); constructor injection; `Optional`/nullable types instead of returning null silently; checked exceptions only at boundaries; `try-with-resources` / `use {}` for streams.
**Build**: `./mvnw -q verify` or `./gradlew build`; one module at a time: `./gradlew :core:test`.

**Debug**: read the stack trace from the TOP for the exception and the first `at your.package` line; "Caused by:" at the bottom is the root cause. IDE/VS Code Java debugger with breakpoints; remote: `-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=5005`. Common: NPE (Kotlin `!!`), `ConcurrentModificationException` (modify while iterating), `equals`/`hashCode` mismatch in maps, wrong classpath/dependency version (`./gradlew dependencies`).

**Tests**: JUnit 5 (`@Test`, `@ParameterizedTest`, `assertThrows`), Mockito (`when(...).thenReturn(...)`, `verify`) or MockK for Kotlin; AssertJ for readable asserts; coverage JaCoCo (`./gradlew jacocoTestReport`).
