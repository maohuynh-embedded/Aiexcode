export function slugify(text) {
  return text.toLowerCase().trim().replace(/ /g, "-").replace(/[^a-z0-9-]/g, "");
}

export function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
