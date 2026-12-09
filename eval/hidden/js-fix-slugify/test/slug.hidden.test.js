import test from "node:test";
import assert from "node:assert/strict";
import { slugify } from "../src/string.js";
test("slug", () => { assert.equal(slugify("Hello   World!"), "hello-world"); assert.equal(slugify("  -a  b- "), "a-b"); assert.equal(slugify("x"), "x"); });
