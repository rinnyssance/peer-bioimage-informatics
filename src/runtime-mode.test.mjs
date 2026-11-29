import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { supportsLocalEngine, RELEASE_VERSION } from "./runtime-mode.js";
test("only approved local origins enable Python controls", () => {
  for (const host of ["localhost", "127.0.0.1"])
    for (const port of ["4173", "4183"])
      assert.equal(
        supportsLocalEngine(new URL(`http://${host}:${port}/#/live`)),
        true,
      );
  for (const url of [
    "https://rinnyssance.github.io/peer-bioimage-informatics/",
    "https://localhost:4173",
    "http://localhost:9000",
    "http://127.0.0.1.evil.example:4173",
    "file:///index.html",
    "http://[::1]:4173",
  ])
    assert.equal(supportsLocalEngine(new URL(url)), false);
});
test("visible version matches package and lockfile", async () => {
  const pkg = JSON.parse(
      await readFile(new URL("../package.json", import.meta.url)),
    ),
    lock = JSON.parse(
      await readFile(new URL("../package-lock.json", import.meta.url)),
    );
  assert.equal(RELEASE_VERSION, pkg.version);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[""].version, pkg.version);
});
