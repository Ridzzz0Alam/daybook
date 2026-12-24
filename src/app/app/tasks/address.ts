/** Changes values in the address, or takes those away that are `null`. The page itself does not load again. */
export function changeAddress(values: Record<string, string | null>, how: "pushState" | "replaceState") {
  const query = new URLSearchParams(window.location.search);
  for (const [name, value] of Object.entries(values)) {
    if (value) query.set(name, value);
    else query.delete(name);
  }
  window.history[how](null, "", query.size > 0 ? `?${query}` : window.location.pathname);
}
