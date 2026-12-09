export function unique(items) {
  return [...new Set(items)];
}

export function last(items) {
  return items[items.length - 1];
}

export function chunk(items, size) {
  if (size < 1) throw new RangeError("size");
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
