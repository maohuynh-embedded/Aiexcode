---
name: lang-go
description: Go coding, debugging and testing: errors, goroutines, channels, race detector, delve, go test table tests; lập trình Go, debug Go
languages: [go]
globs: ["**/*.go", "**/go.mod"]
---
**Write**: return `error` last and check it right away (`if err != nil { return fmt.Errorf("read config: %w", err) }`); small interfaces defined where they are used; `context.Context` first parameter for I/O; no global state; `gofmt`/`goimports`.
**Commands**: `go build ./...`, `go vet ./...`, `staticcheck ./...`, `go test ./...`.

**Debug**: `dlv debug ./cmd/app` (`b main.go:42`, `c`, `n`, `p x`, `goroutines`, `bt`); `go test -race ./...` for data races; panics print the goroutine stack — read the first frame in your package. Common: nil map write, loop variable captured by goroutine (Go < 1.22), unbuffered channel deadlock ("all goroutines are asleep"), forgotten `defer resp.Body.Close()`, shadowed `err` with `:=`.

**Tests**: `*_test.go` in the same package; table-driven tests with `t.Run(tc.name, ...)`; `t.Helper()`, `t.TempDir()`; fakes via interfaces; `httptest.NewServer` for HTTP; coverage `go test -cover -coverprofile=c.out && go tool cover -func=c.out`.
