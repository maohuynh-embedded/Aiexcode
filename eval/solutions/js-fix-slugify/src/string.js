export function slugify(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/[\s-]+/g, "-").replace(/^-+|-+$/g, "");
}

export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
