---
name: junit-mockito
description: Java/Kotlin unit tests with JUnit 5 (Jupiter), Mockito/MockK and AssertJ: @Test, @BeforeEach, @ParameterizedTest, assertThrows, @Mock/@InjectMocks, verify, Gradle/Maven Surefire, JaCoCo coverage; viết unit test java, kotlin, junit
languages: [java, kotlin]
globs: ["**/src/test/**/*.java", "**/src/test/**/*.kt", "**/build.gradle*", "**/pom.xml"]
---
1. **Layout**: `src/test/java/<same package>/<Class>Test.java`; JUnit 5 (`org.junit.jupiter.api.*`); Gradle `useJUnitPlatform()`; Maven Surefire 3.x. Run `./gradlew test --tests "*ParserTest"` or `mvn -Dtest=ParserTest test`.
2. **Tests**: `@Test void rejectsShortFrame()`; `@DisplayName` for readable names; setup in `@BeforeEach`; `@Nested` classes to group cases.
3. **Asserts**: JUnit `assertEquals(expected, actual)` (expected first), `assertThrows(IllegalArgumentException.class, () -> parse(b))`, `assertAll(...)`; or AssertJ `assertThat(list).hasSize(3).contains(x)` if the project uses it.
4. **Parameterized**: `@ParameterizedTest @CsvSource({"0,-40", "2048,25"}) void converts(int raw, int c)`; `@ValueSource`, `@MethodSource` for objects.
5. **Mockito**: `@ExtendWith(MockitoExtension.class)`, `@Mock Repo repo; @InjectMocks Service svc;` stub `when(repo.find(1)).thenReturn(Optional.of(u));` verify `verify(repo).save(argThat(u -> u.active()))`; `ArgumentCaptor` to inspect arguments. Strict stubs fail on unused stubbing: remove it instead of switching to lenient.
6. **Kotlin**: MockK (`every { repo.find(1) } returns u`, `verify { ... }`), `coEvery` for suspend functions, `runTest` for coroutines.
7. **Coverage**: JaCoCo (`./gradlew test jacocoTestReport`); reports in `build/reports/`. Test XML in `build/test-results/test/` for CI.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
