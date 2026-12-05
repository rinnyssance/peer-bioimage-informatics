import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  symlink,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  validatePolicy,
  checkCandidates,
  checkedFile,
  generatedFiles,
  verifyArtifact,
  verifyReceipt,
  assertModuleInput,
  scanText,
} from "../scripts/release-policy.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "peer-policy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const policy = {
    version: 1,
    sourceFiles: [
      "README.md",
      "LICENSE",
      "THIRD_PARTY_NOTICES.txt",
      "index.html",
      "src/main.js",
      "release-policy.json",
    ],
    publicFiles: ["README.md", "LICENSE", "THIRD_PARTY_NOTICES.txt"],
    retiredSourceFiles: [],
  };
  for (const name of policy.sourceFiles) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(
      path.join(root, name),
      name === "release-policy.json"
        ? JSON.stringify(policy)
        : "Public fixture " + name,
    );
  }
  const output = path.join(root, "dist");
  await mkdir(path.join(output, "assets"), { recursive: true });
  for (const name of policy.publicFiles)
    await writeFile(
      path.join(output, name),
      await readFile(path.join(root, name)),
    );
  const manifest = {
    "index.html": {
      file: "assets/app-abcdef01.js",
      src: "index.html",
      isEntry: true,
      css: ["assets/app-abcdef01.css"],
    },
  };
  await writeFile(
    path.join(output, "build-manifest.json"),
    JSON.stringify(manifest),
  );
  await writeFile(
    path.join(output, "index.html"),
    '<script src="./assets/app-abcdef01.js"></script>',
  );
  await writeFile(
    path.join(output, "assets/app-abcdef01.js"),
    'console.log("fixture")',
  );
  await writeFile(
    path.join(output, "assets/app-abcdef01.css"),
    "body{color:black}",
  );
  return { root, output, policy, manifest };
}

test("policy rejects wildcards, traversal, restricted paths, duplicate entries and missing notices", () => {
  const base = {
    version: 1,
    sourceFiles: ["README.md", "LICENSE", "THIRD_PARTY_NOTICES.txt"],
    publicFiles: ["README.md", "LICENSE", "THIRD_PARTY_NOTICES.txt"],
    retiredSourceFiles: [],
  };
  assert.equal(validatePolicy(base), base);
  for (const name of [
    "research/*",
    "../private.csv",
    "/tmp/file",
    "private/data.csv",
    ".env",
    "weights/a.pt",
    "saved-session.json",
    "reports/a.html",
  ])
    assert.throws(() =>
      validatePolicy({ ...base, sourceFiles: [...base.sourceFiles, name] }),
    );
  assert.throws(() =>
    validatePolicy({ ...base, publicFiles: ["README.md", "README.md"] }),
  );
  assert.throws(() => validatePolicy({ ...base, sourceFiles: ["README.md"] }));
});
test("source candidates fail closed for extra files even beside approved files", () => {
  const policy = {
    sourceFiles: ["src/main.js"],
    retiredSourceFiles: ["src/old.js"],
  };
  checkCandidates(policy, ["src/main.js", "src/old.js"]);
  assert.throws(
    () => checkCandidates(policy, ["src/main.js", "research/new-dataset.csv"]),
    /Unapproved/,
  );
});
test("manifest accepts only the three reviewed families as generated fonts", () => {
  const manifest = (asset) => ({
    "index.html": {
      isEntry: true,
      file: "assets/app-abcdef01.js",
      assets: [asset],
    },
  });
  for (const name of ["inter", "newsreader", "spline-sans-mono"]) {
    const font = `assets/${name}-abcdef01.ttf`;
    assert.ok(generatedFiles(manifest(font)).has(font));
  }
  assert.throws(
    () => generatedFiles(manifest("assets/unreviewed-abcdef01.ttf")),
    /Unapproved/,
  );
});
test("bundler input boundary rejects unlisted and external project imports", () => {
  const stage = path.resolve("stage"),
    deps = path.resolve("node_modules");
  assertModuleInput(path.join(stage, "src/main.js"), stage, deps, [
    "src/main.js",
  ]);
  assertModuleInput(path.join(deps, "react/index.js"), stage, deps, []);
  assert.throws(
    () => assertModuleInput(path.join(stage, "private.csv"), stage, deps, []),
    /Unapproved/,
  );
  assert.throws(
    () =>
      assertModuleInput(path.resolve("outside/private.csv"), stage, deps, []),
    /Unapproved/,
  );
});
test("manifest permits referenced hashed assets but rejects maps, traversal and dangling dependencies", () => {
  assert.deepEqual(
    [
      ...generatedFiles({
        "index.html": { isEntry: true, file: "assets/app-abcdef01.js" },
      }),
    ].sort(),
    ["assets/app-abcdef01.js", "build-manifest.json", "index.html"],
  );
  assert.throws(() => generatedFiles({}), /Missing/);
  assert.throws(() =>
    generatedFiles({ "index.html": { isEntry: true, file: "../private.js" } }),
  );
  assert.throws(() =>
    generatedFiles({
      "index.html": { isEntry: true, file: "assets/app-abcdef01.map" },
    }),
  );
  assert.throws(() =>
    generatedFiles({
      "index.html": {
        isEntry: true,
        file: "assets/app-abcdef01.js",
        imports: ["absent"],
      },
    }),
  );
});
test("complete inventory includes every approved source and generated asset with byte hashes", async (t) => {
  const f = await fixture(t),
    inventory = await verifyArtifact(f.root, f.output, f.policy);
  assert.equal(inventory.files.length, 7);
  assert.ok(
    inventory.files.every(
      (file) => file.bytes > 0 && /^[a-f0-9]{64}$/.test(file.sha256),
    ),
  );
});
test("extra datasets, uploads, sessions, credentials and unknown generated files are rejected", async (t) => {
  const f = await fixture(t);
  for (const name of [
    "research/new.csv",
    "uploads/image.png",
    "sessions/session.json",
    ".env",
    "assets/extra-abcdef01.js",
  ]) {
    const target = path.join(f.output, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, "DO NOT RELEASE");
    await assert.rejects(
      verifyArtifact(f.root, f.output, f.policy),
      /Unapproved production file/,
    );
    await rm(target);
  }
});
test("missing or changed public notices fail verification", async (t) => {
  const f = await fixture(t);
  await writeFile(path.join(f.output, "LICENSE"), "modified");
  await assert.rejects(verifyArtifact(f.root, f.output, f.policy), /differs/);
  await rm(path.join(f.output, "LICENSE"));
  await assert.rejects(
    verifyArtifact(f.root, f.output, f.policy),
    /Missing production/,
  );
});
test("receipt detects a modified generated bundle or changed source after build", async (t) => {
  const f = await fixture(t),
    source = { files: [{ path: "src/main.js", sha256: "original" }] },
    artifact = await verifyArtifact(f.root, f.output, f.policy);
  const receipt = { source, artifact };
  verifyReceipt(receipt, source, artifact);
  await writeFile(path.join(f.output, "assets/app-abcdef01.js"), "tampered");
  const changedArtifact = await verifyArtifact(f.root, f.output, f.policy);
  assert.throws(
    () => verifyReceipt(receipt, source, changedArtifact),
    /mismatch/,
  );
  assert.throws(
    () => verifyReceipt(receipt, { files: [] }, artifact),
    /mismatch/,
  );
  assert.throws(
    () =>
      verifyReceipt(receipt, source, {
        ...artifact,
        files: [{ sha256: "different" }],
      }),
    /mismatch/,
  );
});
test("credential scanner reports only the path, without returning the credential", () => {
  const token = "ghp_" + "a".repeat(36);
  assert.throws(
    () => scanText("README.md", Buffer.from(token)),
    (error) =>
      error.message.includes("README.md") && !error.message.includes(token),
  );
  scanText("README.md", Buffer.from("Ordinary public documentation"));
});
test("symlinked files, ancestors and artifact root are not followed", async (t) => {
  const f = await fixture(t);
  try {
    await symlink(
      path.join(f.root, "src"),
      path.join(f.root, "alias"),
      "junction",
    );
  } catch (error) {
    if (["EPERM", "EACCES"].includes(error.code)) {
      t.skip("Host does not allow test symlinks");
      return;
    }
    throw error;
  }
  await assert.rejects(checkedFile(f.root, "alias/main.js"), /Links/);
  await symlink(f.output, path.join(f.root, "linked-dist"), "junction");
  await assert.rejects(
    verifyArtifact(f.root, path.join(f.root, "linked-dist"), f.policy),
    /link/,
  );
});
