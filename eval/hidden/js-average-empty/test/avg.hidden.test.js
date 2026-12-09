import test from "node:test";
import assert from "node:assert/strict";
import { average } from "../src/math.js";
test("avg", () => { assert.equal(average([]), 0); assert.equal(average([2, 4]), 3); });
