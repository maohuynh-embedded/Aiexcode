import test from "node:test";
import assert from "node:assert/strict";
import { getDefaults } from "../src/client.js";
test("t", () => { assert.equal(getDefaults().timeoutMs, 5000); assert.equal(getDefaults().retries, 2); });
