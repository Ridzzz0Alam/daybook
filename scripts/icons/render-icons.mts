// Makes the PNG icons in `public/icons/` from the SVG files here. Run it by hand after a change: `node scripts/icons/render-icons.mts`.
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const BACKGROUND = "#18181b";
/** `space`: how much is left free on each side. Round icons cut off up to a tenth, and the sheet has space of its own. `radius`: iOS and round icons get square corners, because the system cuts them. */
const ICONS = [
  { file: "icon-192.png", size: 192, svg: "icon.svg", space: 0, radius: 0.2 },
  { file: "icon-512.png", size: 512, svg: "icon.svg", space: 0, radius: 0.2 },
  { file: "icon-maskable-512.png", size: 512, svg: "icon.svg", space: 0.08, radius: 0 },
  { file: "apple-touch-icon.png", size: 180, svg: "icon.svg", space: 0, radius: 0 },
  { file: "icon-32.png", size: 32, svg: "icon-small.svg", space: 0, radius: 0.2 },
];

const browser = await chromium.launch();
for (const { file, size, svg, space, radius } of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const image = readFileSync(new URL(svg, import.meta.url), "utf8");
  await page.setContent(
    `<style>body{margin:0}div{box-sizing:border-box;width:${size}px;height:${size}px;padding:${size * space}px;background:${BACKGROUND};border-radius:${size * radius}px}svg{display:block}</style><div>${image}</div>`,
  );
  await page.screenshot({ path: `public/icons/${file}`, omitBackground: true });
  await page.close();
}
await browser.close();
