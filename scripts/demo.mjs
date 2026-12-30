import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const OUT = "/workspace/quack/citybrief/out";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 860 },
  recordVideo: { dir: OUT, size: { width: 1280, height: 860 } },
});
const page = await context.newPage();
const video = page.video();
const pause = (ms) => page.waitForTimeout(ms);

await page.goto("http://127.0.0.1:8787/", { waitUntil: "networkidle" });

await page.addStyleTag({
  content: `
    #cap { position: fixed; left: 0; right: 0; bottom: 0; z-index: 9999;
      background: rgba(8,12,16,0.94); color: #fff; font: 500 19px/1.45 "Inter", system-ui, sans-serif;
      padding: 16px 26px; border-top: 1px solid #24313d; }
    #cap b { color: #ffd166; font-weight: 650; }
    #card { position: fixed; inset: 0; z-index: 10000; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 14px; text-align: center;
      background: #0b1116; color: #fff; font-family: "Inter", system-ui, sans-serif; }
    #card h1 { font-size: 62px; margin: 0; letter-spacing: -0.03em; }
    #card p { margin: 0; font-size: 21px; color: #8fa1b3; }
    #card .accent { color: #ffd166; }
    .hl { outline: 2px solid #ffd166 !important; outline-offset: 4px; border-radius: 14px; }
  `,
});

async function caption(html) {
  await page.evaluate((text) => {
    let bar = document.getElementById("cap");
    if (!bar) { bar = document.createElement("div"); bar.id = "cap"; document.body.append(bar); }
    bar.innerHTML = text;
  }, html);
}
async function card(title, sub, ms = 3200) {
  await page.evaluate(({ title, sub }) => {
    let el = document.getElementById("card");
    if (!el) { el = document.createElement("div"); el.id = "card"; document.body.append(el); }
    el.innerHTML = `<h1>${title}</h1><p>${sub}</p>`;
    el.style.display = "flex";
  }, { title, sub });
  await pause(ms);
  await page.evaluate(() => document.getElementById("card")?.remove());
}
async function highlight(selector, ms = 1800) {
  await page.evaluate((sel) => {
    document.querySelectorAll(".hl").forEach((n) => n.classList.remove("hl"));
    document.querySelector(sel)?.classList.add("hl");
  }, selector);
  await pause(ms);
  await page.evaluate(() => document.querySelectorAll(".hl").forEach((n) => n.classList.remove("hl")));
}

await card("City Brief", "One city. <span class='accent'>Five live APIs</span>, chained at runtime.", 3400);

await caption("<b>Ask for a city.</b> Nothing is hardcoded: the app asks Produck for a route, then calls it.");
await pause(1400);
await page.fill("#city", "Hyderabad");
await pause(800);
await page.click("#go");
await page.waitForSelector("#result:not([hidden])", { timeout: 40000 });
await pause(900);
await caption("Weather, today's range, the wettest hour still ahead, the rate, and what the place is.");
await highlight(".grid", 2600);

await caption("<b>The route it took.</b> Every step: the route id, the provider, the status, the latency.");
await page.evaluate(() => document.querySelector(".trace-card").scrollIntoView({ block: "center" }));
await pause(1200);
await highlight(".trace-card", 3200);

await caption("Skips are shown, not hidden: the public alert feed is US only, so India says so.");
await pause(2600);

await page.evaluate(() => window.scrollTo(0, 0));
await caption("<b>Now a city the alert feed covers.</b>");
await pause(1000);
await page.click('button[data-city="New York"]');
await page.waitForSelector("#result:not([hidden])", { timeout: 40000 });
await pause(1500);
await highlight(".grid", 3000);
await caption("A real Flood Warning, from the National Weather Service, in the same run.");
await pause(2800);

await page.evaluate(() => document.querySelector(".trace-card").scrollIntoView({ block: "center" }));
await caption("Ten steps, five providers, one sandboxed Produck run.");
await pause(2600);

await card("City Brief", "github.com/Misterram143s/city-brief &nbsp;·&nbsp; Produck MCP, five providers", 3600);

await context.close();
await browser.close();
console.log("VIDEO:", await video.path());
