/** Changes one value in the address, or takes it away. The page itself does not load again. */
export function changeAddress(name: string, value: string | null, how: "pushState" | "replaceState") {
  const query = new URLSearchParams(window.location.search);
  if (value) query.set(name, value);
  else query.delete(name);
  window.history[how](null, "", query.size > 0 ? `?${query}` : window.location.pathname);
}
