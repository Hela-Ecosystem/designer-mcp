import assert from "node:assert/strict";
import { test } from "node:test";
import { addSample, headingToSubmenu, createHoverController } from "../examples/pointer-intent/intent.ts";

const parent = { left: 0, right: 100, top: 0, bottom: 135 };
const right = { left: 100, right: 220, top: 0, bottom: 135 };
const left = { left: -120, right: 0, top: 0, bottom: 135 };
const sample = (x, y, time) => ({ x, y, time });

test("diagonal toward actual right and left edge, not stale or vertical", () => {
  assert.equal(headingToSubmenu([sample(10, 20, 0), sample(55, 55, 30)], right, parent, 35), true);
  assert.equal(headingToSubmenu([sample(90, 20, 0), sample(45, 55, 30)], left, parent, 35), true);
  assert.equal(headingToSubmenu([sample(10, 20, 0), sample(55, 55, 30)], right, parent, 80), false);
  assert.equal(headingToSubmenu([sample(50, 20, 0), sample(50, 55, 30)], right, parent, 35), false);
  assert.equal(headingToSubmenu([sample(55, 20, 0), sample(10, 55, 30)], right, parent, 35), false);
  assert.equal(headingToSubmenu([sample(10, 20, 0), sample(55, 130, 30)], right, parent, 35), false);
  assert.equal(headingToSubmenu([sample(10, 20, 0), sample(55, 55, 30)], { ...right, left: 10 }, parent, 35), false);
});

test("sample window is bounded and stationary events do not refresh it", () => {
  let h = [];
  for (let i=0;i<10;i++) h = addSample(h, sample(i, i, i*10));
  assert.equal(h.length, 5);
  assert.equal(addSample(h, sample(9,9,100)), h);
  assert.deepEqual(addSample(h, sample(11,11,300)), [sample(11,11,300)]);
});

function fixture(mode = "intent") {
  let time = 0, id = 0;
  const timers = new Map(), actions = [];
  const c = createHoverController({
    mode, geometry: () => ({ panel:right, parent }),
    activate: i => actions.push(i), now: () => time,
    schedule: (fn, ms) => { timers.set(++id,{fn, at:time+ms}); return id; },
    unschedule: key => timers.delete(key),
  });
  function tick(ms) {
    const end = time+ms;
    while (true) {
      const next = [...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
      if (!next || next[1].at > end) break;
      time = next[1].at; timers.delete(next[0]); next[1].fn();
    }
    time = end;
  }
  function diagonal() { c.point(10,20); tick(10); c.point(45,55); c.enter(1,0); }
  return { c, tick, timers, actions, diagonal };
}

test("pause in old safe region activates sibling on first recheck", () => {
  const f=fixture(); f.diagonal(); assert.deepEqual(f.actions, []);
  f.tick(49); assert.deepEqual(f.actions, []);
  f.tick(1); assert.deepEqual(f.actions, [1]);
});

test("continued trajectory survives until panel entry cancels pending activation", () => {
  const f=fixture(); f.diagonal(); f.tick(20); f.c.point(65,70); f.tick(20); f.c.point(80,85);
  f.tick(10); assert.deepEqual(f.actions, []);
  f.c.reset(); f.tick(500); assert.deepEqual(f.actions, []); assert.equal(f.timers.size,0);
});

test("direction reversal commits sibling; cancel or reset cannot fire later", () => {
  const f=fixture(); f.diagonal(); f.tick(25); f.c.point(20,60); f.tick(25);
  assert.deepEqual(f.actions,[1]);
  f.c.reset(); f.diagonal(); f.c.cancel(); f.tick(500); assert.deepEqual(f.actions,[1]);
});

test("distinct immediate, fixed and intent behavior; first entry always immediate", () => {
  const immediate = fixture("immediate"); immediate.diagonal(); assert.deepEqual(immediate.actions,[1]);
  const fixed = fixture("fixed"); fixed.diagonal(); fixed.tick(249); assert.deepEqual(fixed.actions,[]);
  fixed.tick(1); assert.deepEqual(fixed.actions,[1]);
  const first=fixture(); first.c.enter(0,null); assert.deepEqual(first.actions,[0]);
});

test("first open row discards the approach trajectory from the trigger", () => {
  const f=fixture();
  f.c.point(95,-60); f.tick(10); f.c.point(10,20);
  f.c.enter(0,null);
  f.tick(10); f.c.point(45,55); f.c.enter(1,0);
  assert.deepEqual(f.actions,[0]);
  f.tick(50); assert.deepEqual(f.actions,[0,1]);
});
