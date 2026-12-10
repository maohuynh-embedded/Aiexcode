---
name: dotnet-xunit-nunit
description: C#/.NET unit tests with xUnit, NUnit or MSTest plus Moq/NSubstitute and FluentAssertions: [Fact]/[Theory]/[InlineData], [Test]/[TestCase], fixtures, async tests, dotnet test filters, coverlet coverage, TRX/JUnit reports; viết unit test C#
languages: [csharp]
globs: ["**/*Tests.cs", "**/*.Tests.csproj", "**/*Test.cs"]
---
1. **Project**: separate `<Project>.Tests` csproj referencing the project; keep the framework already used. Run `dotnet test`, filter `dotnet test --filter "FullyQualifiedName~Parser"` or `Category=Fast`.
2. **xUnit**: `[Fact]` single case, `[Theory]` + `[InlineData(0, -40)]` / `[MemberData]` tables; constructor = setup, `IDisposable.Dispose` = teardown; shared expensive setup via `IClassFixture<T>`. Assert: `Assert.Equal(expected, actual)`, `Assert.Throws<ArgumentException>(() => ...)`, `await Assert.ThrowsAsync<...>`.
3. **NUnit**: `[TestFixture]`, `[SetUp]`, `[Test]`, `[TestCase(0, -40)]`; `Assert.That(actual, Is.EqualTo(expected))`. **MSTest**: `[TestClass]`, `[TestMethod]`, `[DataRow]`.
4. **Async**: test methods return `async Task`, never `async void`; no `.Result`/`.Wait()`.
5. **Mocks**: Moq `var repo = new Mock<IRepo>(); repo.Setup(r => r.Find(1)).Returns(u); ... repo.Verify(r => r.Save(It.Is<User>(x => x.Active)), Times.Once);` or NSubstitute `Substitute.For<IRepo>()`. Mock interfaces, not concrete classes; inject through constructors.
6. **Time/IO**: inject `TimeProvider` (.NET 8) / `IFileSystem` instead of calling `DateTime.Now` or `File` directly.
7. **Coverage/CI**: `dotnet test --collect:"XPlat Code Coverage"` (coverlet, Cobertura XML) and `--logger trx` (or a JUnit logger) for reports.

Design the cases first (positive, negative, boundary; equivalence classes, decision tables, state transitions; MC/DC when required): see test-case-design.
