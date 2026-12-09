import test from "node:test";
import assert from "node:assert/strict";
import { clamp, average } from "../src/index.js";
import { clamp as c2 } from "../src/number.js";
test("clamp", () => { assert.equal(clamp(5,0,3), 3); assert.equal(c2(-1,0,3), 0); assert.equal(average([1,3]), 2); });
