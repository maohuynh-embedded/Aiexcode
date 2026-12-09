import test from "node:test";
import assert from "node:assert/strict";
import { average } from "../src/math.js";
test("empty", () => assert.equal(average([]), 0));
