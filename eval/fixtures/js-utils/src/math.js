export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function average(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}
