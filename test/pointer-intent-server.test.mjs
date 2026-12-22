import assert from "node:assert/strict";
import { test } from "node:test";
import { get } from "node:http";
import { demoServer } from "../examples/pointer-intent/serve.mjs";

test("demo server rejects malformed request targets and remains available", async t => {
  const server = demoServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const port = server.address().port;
  function status(path) {
    return new Promise((resolve, reject) => get({ host: "127.0.0.1", port, path }, response => {
      response.resume();
      response.on("end", () => resolve(response.statusCode));
    }).on("error", reject));
  }
  assert.equal(await status("//[::1"), 400);
  assert.equal(await status("/"), 302);
  assert.equal(await status("/not-on-allowlist"), 404);
});
