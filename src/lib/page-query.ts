/**
 * The request header in which `proxy.ts` gives a page the query of its address. The address itself reaches the page without
 * it. Next.js remembers which query a page was rendered with, and we change the query in the browser only, so what it
 * remembers would be wrong. It then keeps showing the old address, or loads the whole page again.
 */
export const PAGE_QUERY_HEADER = "x-page-query";
