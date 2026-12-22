import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright-core";
import { demoServer } from "../examples/pointer-intent/serve.mjs";

let server, browser, url;
const executablePath = process.env.CHROME_PATH || ["google-chrome", "chromium", "chromium-browser"]
  .map(name => spawnSync("which", [name], { encoding:"utf8" }).stdout?.trim())
  .find(Boolean);

before(async () => {
  server = demoServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ executablePath, headless:true, chromiumSandbox:true });
});
after(async () => { await browser?.close(); await new Promise(resolve => server ? server.close(resolve) : resolve()); });

async function desktop(t, side="right") {
  const context=await browser.newContext({viewport:{width:1440,height:850}});
  t.after(()=>context.close());
  const page=await context.newPage();
  const errors=[]; page.on("pageerror",e=>errors.push(e.message)); t.after(()=>assert.deepEqual(errors,[]));
  await page.clock.install();
  await page.goto(url);
  if (side==="left") await page.getByLabel("Flyout direction").selectOption("left");
  return page;
}
async function open(page,mode) {
  const card=page.locator(`[data-mode="${mode}"]`);
  await card.getByRole("button",{name:"Commands"}).click();
  const design=card.getByRole("menuitem",{name:"Design",exact:true});
  const build=card.getByRole("menuitem",{name:"Build",exact:true});
  return {card, design, build};
}
async function path(page, mode, side="right", pause=false) {
  const {card,design,build}=await open(page, mode);
  const d=await design.boundingBox(), b=await build.boundingBox();
  const startX=side==="right" ? d.x+12 : d.x+d.width-12;
  const direction=side==="right" ? 1:-1;
  await page.mouse.move(startX,d.y+12);
  await design.hover({position:{x:startX-d.x,y:12}});
  await page.waitForFunction(el=>el.getAttribute("aria-expanded")==="true",await design.elementHandle());
  const panel=await card.getByRole("menu",{name:"Design",exact:true}).boundingBox();
  // Freeze the browser clock across CDP round trips. Real pointer hit-testing
  // still happens; advance the virtual clock to model a continuous trajectory
  // rather than accidentally injecting a 50 ms pause on an oversubscribed runner.
  // Give the pause command ample future margin under CI contention. Playwright
  // advances virtual time; this does not introduce a real 30-second wait.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 30_000));
  await page.mouse.move(startX+direction*3,d.y+14);
  await page.clock.runFor(10);
  // Move to sibling while aimed at the open flyout's third command.
  const x=startX+direction*d.width*.43, y=b.y+7;
  await page.mouse.move(startX+direction*d.width*.17,d.y+30);
  await page.clock.runFor(10);
  await page.mouse.move(x,y);
  if (pause) { await page.clock.resume(); return {card,design,build}; }
  await page.clock.runFor(10);
  await page.mouse.move(startX+direction*d.width*.72,b.y+24);
  await page.clock.runFor(10);
  const endX=side==="right" ? panel.x+12 : panel.x+panel.width-12;
  await page.mouse.move(endX,panel.y+103);
  await page.clock.resume();
  return {card,design,build};
}

for (const side of ["right","left"]) test(`diagonal crosses sibling to ${side}-opening flyout`,async t=>{
  const page=await desktop(t,side);
  const {card,design}=await path(page,"intent",side);
  await page.waitForTimeout(300);
  assert.equal(await design.getAttribute("aria-expanded"),"true");
  await card.getByRole("menuitem",{name:"Spacing"}).click();
  assert.equal(await card.locator(".result").textContent(),"Spacing");
});

test("pause in sibling switches; escape cancels; unmount clears timers",async t=>{
  const page=await desktop(t);
  const {card,build}=await path(page,"intent","right",true);
  await page.waitForFunction(el=>el.getAttribute("aria-expanded")==="true",await build.elementHandle());
  await page.keyboard.press("Escape");
  assert.equal(await card.getByRole("button",{name:"Commands"}).getAttribute("aria-expanded"),"false");
  await path(page,"intent","right",true);
  await page.getByRole("button",{name:"Unmount demos"}).click();
  await page.waitForTimeout(300);
  await page.getByRole("button",{name:"Mount demos"}).click();
  assert.equal(await page.locator('[data-mode="intent"]').getByRole("button",{name:"Commands"}).getAttribute("aria-expanded"),"false");
});

test("keyboard: open, arrows, Escape focus return and command activation",async t=>{
  const page=await desktop(t);
  const card=page.locator('[data-mode="intent"]');
  const trigger=card.getByRole("button",{name:"Commands"});
  await trigger.focus(); await page.keyboard.press("ArrowDown");
  const design=card.getByRole("menuitem",{name:"Design",exact:true});
  await page.waitForFunction(el=>document.activeElement===el,await design.elementHandle());
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),"Typography");
  await page.keyboard.press("End");
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),"Spacing");
  await page.keyboard.press("Escape");
  assert.equal(await design.getAttribute("aria-expanded"),"false");
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),"Design›");
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),"Components");
  await page.keyboard.press("Enter");
  assert.equal(await card.locator(".result").textContent(),"Components");
  assert.equal(await trigger.getAttribute("aria-expanded"),"false");
  assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
});

test("touch opens and selects without prior hover",async t=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  t.after(()=>context.close()); const page=await context.newPage(); await page.goto(url);
  const card=page.locator('[data-mode="intent"]');
  await card.getByRole("button",{name:"Commands"}).tap();
  await card.getByRole("menuitem",{name:"Build",exact:true}).tap();
  await card.getByRole("menuitem",{name:"Tokens",exact:true}).tap();
  assert.equal(await card.locator(".result").textContent(),"Tokens");
  assert.equal(await card.getByRole("button",{name:"Commands"}).getAttribute("aria-expanded"),"false");
});

test("comparison cards mount separately and immediate switches on entry",async t=>{
  const page=await desktop(t);
  const {card,build}=await path(page,"immediate","right",true);
  assert.equal(await build.getAttribute("aria-expanded"),"true");
  assert.equal(await card.getByRole("menu",{name:"Design",exact:true}).count(),0);
  await page.locator('[data-mode="fixed"]').getByRole("button",{name:"Commands"}).click();
  assert.equal(await card.getByRole("button",{name:"Commands"}).getAttribute("aria-expanded"),"false");
});
