import test from "node:test";
import assert from "node:assert/strict";
import { isLeapYear, dayName0, monthName119 } from "../src/dates.js";
test("leap", () => { assert.equal(isLeapYear(1900), false); assert.equal(isLeapYear(2000), true); assert.equal(isLeapYear(2024), true); assert.equal(isLeapYear(2023), false); assert.equal(dayName0(0), "Sun"); assert.ok(monthName119(0)); });
