import test from "node:test";
import assert from "node:assert/strict";
import { formatBytes } from "../src/format.js";
test("bytes", () => { assert.equal(formatBytes(1023), "1023 B"); assert.equal(formatBytes(1024), "1.0 KB"); assert.equal(formatBytes(1048576), "1.0 MB"); });
