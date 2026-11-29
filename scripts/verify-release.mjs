import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import {
  auditSource,
  loadPolicy,
  verifyArtifact,
  writeAudit,
  verifyReceipt,
} from "./release-policy.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];
if (!["source", "artifact"].includes(mode))
  throw new Error("Use source or artifact.");
const policy = await loadPolicy(root);
const result =
  mode === "source"
    ? await auditSource(root, policy)
    : await verifyArtifact(root, path.join(root, "dist"), policy);
if (mode === "artifact")
  verifyReceipt(
    JSON.parse(
      await readFile(
        path.join(root, ".release-audit/build-receipt.json"),
        "utf8",
      ),
    ),
    await auditSource(root, policy),
    result,
  );
await writeAudit(
  root,
  mode === "source"
    ? "proposed-git-inventory.json"
    : "public-artifact-inventory.json",
  result,
);
console.log(
  `Verified ${result.files.length} ${mode} files. Inventory: .release-audit/`,
);
