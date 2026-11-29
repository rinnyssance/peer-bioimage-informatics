import {
  copyFile,
  mkdir,
  mkdtemp,
  rm,
  lstat,
  realpath,
} from "node:fs/promises";
import { build } from "vite";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  auditSource,
  loadPolicy,
  verifyArtifact,
  writeAudit,
  assertModuleInput,
} from "./release-policy.mjs";
const root = await realpath(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
);
const output = path.join(root, "dist");
async function removeOwned(directory) {
  const relative = path.relative(root, directory);
  if (relative !== "dist" && !/^\.release-stage-[\w-]+$/.test(relative))
    throw new Error("Refusing removal outside owned build paths.");
  try {
    if ((await lstat(directory)).isSymbolicLink())
      throw new Error("Build path must not be a link.");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await rm(directory, { recursive: true, force: true });
}
// A failed build must not leave an older deployable artifact behind.
await removeOwned(output);
const policy = await loadPolicy(root);
const source = await auditSource(root, policy);
const stage = await mkdtemp(path.join(root, ".release-stage-"));
try {
  for (const name of policy.sourceFiles) {
    await mkdir(path.dirname(path.join(stage, name)), { recursive: true });
    await copyFile(path.join(root, name), path.join(stage, name));
  }
  await build({
    root: stage,
    configFile: path.join(stage, "vite.config.js"),
    envDir: false,
    publicDir: false,
    plugins: [
      {
        name: "peer-approved-inputs",
        enforce: "pre",
        load(id) {
          assertModuleInput(
            id,
            stage,
            path.join(root, "node_modules"),
            policy.sourceFiles,
          );
        },
      },
    ],
    build: {
      outDir: path.join(stage, "dist"),
      emptyOutDir: true,
      manifest: "build-manifest.json",
      sourcemap: false,
    },
  });
  for (const name of policy.publicFiles) {
    await mkdir(path.dirname(path.join(stage, "dist", name)), {
      recursive: true,
    });
    await copyFile(path.join(stage, name), path.join(stage, "dist", name));
  }
  const inventory = await verifyArtifact(
    stage,
    path.join(stage, "dist"),
    policy,
  );
  const after = await auditSource(root, policy);
  if (JSON.stringify(after) !== JSON.stringify(source))
    throw new Error("Source changed during build; rebuild after edits finish.");
  // Explicit per-file promotion also works on Windows filesystems that deny
  // directory rename while a local preview or scanner has directory handles.
  await mkdir(output);
  for (const file of inventory.files) {
    await mkdir(path.dirname(path.join(output, file.path)), {
      recursive: true,
    });
    await copyFile(
      path.join(stage, "dist", file.path),
      path.join(output, file.path),
    );
  }
  const promoted = await verifyArtifact(root, output, policy);
  if (JSON.stringify(promoted) !== JSON.stringify(inventory))
    throw new Error("Promoted artifact differs from verified staging output.");
  await writeAudit(root, "public-artifact-inventory.json", inventory);
  await writeAudit(root, "proposed-git-inventory.json", source);
  await writeAudit(root, "build-receipt.json", { source, artifact: inventory });
  console.log(
    `Verified ${inventory.files.length} public artifact files from an isolated, explicit source allowlist.`,
  );
} catch (error) {
  await removeOwned(output);
  throw error;
} finally {
  await removeOwned(stage);
}
