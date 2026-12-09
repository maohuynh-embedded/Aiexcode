---
name: lang-csharp
description: C# and .NET coding, debugging and testing: dotnet CLI, async/await, nullable reference types, LINQ, xUnit/NUnit, Moq; lập trình C#, debug .NET
languages: [csharp]
globs: ["**/*.cs", "**/*.csproj"]
---
**Write**: nullable reference types on (`<Nullable>enable</Nullable>`); `async Task` all the way (no `.Result`/`.Wait()` → deadlocks); `using`/`await using` for disposables; records for data; dependency injection via constructor; LINQ for queries, plain loops for hot paths.
**Commands**: `dotnet build`, `dotnet test`, `dotnet format`, `dotnet run --project src/App`.

**Debug**: VS Code C# Dev Kit or `dotnet-dump`/`dotnet-trace`; exception stack: first frame in your namespace; `InnerException` holds the real cause. Common: `NullReferenceException` (enable nullable warnings and fix them), async void handlers swallowing exceptions, multiple enumeration of `IEnumerable`, `DateTime` vs `DateTimeOffset`, culture-specific parsing (`CultureInfo.InvariantCulture`).

**Tests**: xUnit (`[Fact]`, `[Theory][InlineData]`) or NUnit; Moq/NSubstitute for interfaces; FluentAssertions; coverage `dotnet test --collect:"XPlat Code Coverage"` + ReportGenerator.
