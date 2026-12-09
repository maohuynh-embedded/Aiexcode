import test from "node:test";
import assert from "node:assert/strict";
import { parseQuery } from "../src/index.js";
test("q", () => { assert.deepEqual(parseQuery("a=1&b=x%20y&flag"), { a: "1", b: "x y", flag: "" }); assert.deepEqual(parseQuery("?z=2"), { z: "2" }); assert.deepEqual(parseQuery(""), {}); });
