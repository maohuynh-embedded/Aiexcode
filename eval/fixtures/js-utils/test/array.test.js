import test from "node:test";
import assert from "node:assert/strict";
import { unique, last } from "../src/array.js";

test("unique keeps first occurrence order", () => {
  assert.deepEqual(unique([3, 1, 3, 2, 1]), [3, 1, 2]);
});

test("last", () => {
  assert.equal(last([1, 2, 3]), 3);
});
