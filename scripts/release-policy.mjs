import {
  readFile,
  lstat,
  readdir,
  realpath,
  mkdir,
  writeFile,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";

export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
const reviewedFonts = ["inter", "newsreader", "spline-sans-mono"];
const fontFamily = (name) =>
  reviewedFonts.find((font) =>
    new RegExp(`^assets/${font}-[\\w-]{6,}\\.ttf$`).test(name),
  );
export function safePath(name) {
  if (
    typeof name !== "string" ||
    !/^[\w.-]+(?:\/[\w.-]+)*$/.test(name) ||
    name.split("/").some((part) => part === "." || part === "..")
  )
    throw new Error(`Invalid policy path: ${name}`);
  return name;
}
export function assertPublicName(name) {
  safePath(name);
  if (
    /(?:^|\/)(?:private|uploads?|sessions?|models?|weights?|credentials|work|tmp|reports|node_modules|\.git)(?:\/|$)|(?:^|\/)\.env(?:\.|$)|\.(?:safetensors|pth|pt|ckpt|pem|key|p12|pfx|log|map|tmp|bak)$/i.test(
      name,
    ) ||
    /(?:^|\/)[^/]*session[^/]*\.json$/i.test(name)
  )
    throw new Error(`Forbidden public path: ${name}`);
}
export async function checkedFile(root, name) {
  safePath(name);
  const absoluteRoot = await realpath(root);
  let current = absoluteRoot;
  for (const component of name.split("/")) {
    current = path.join(current, component);
    if ((await lstat(current)).isSymbolicLink())
      throw new Error(`Links are not approved: ${name}`);
  }
  const info = await lstat(current);
  if (!info.isFile() || info.nlink !== 1)
    throw new Error(`Expected an ordinary, unlinked file: ${name}`);
  if (!(await realpath(current)).startsWith(absoluteRoot + path.sep))
    throw new Error(`Outside approved root: ${name}`);
  return {
    path: name,
    bytes: info.size,
    sha256: sha256(await readFile(current)),
  };
}
export async function listFiles(root, prefix = "") {
  const files = [];
  for (const entry of await readdir(path.join(root, prefix), {
    withFileTypes: true,
  })) {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink())
      throw new Error(`Links are not approved: ${name}`);
    if (entry.isDirectory()) files.push(...(await listFiles(root, name)));
    else {
      await checkedFile(root, name);
      files.push(name);
    }
  }
  return files.sort();
}
export function validatePolicy(policy) {
  if (policy.version !== 1)
    throw new Error("Unsupported release policy version.");
  for (const field of ["sourceFiles", "publicFiles", "retiredSourceFiles"]) {
    if (
      !Array.isArray(policy[field]) ||
      new Set(policy[field]).size !== policy[field].length
    )
      throw new Error(`Expected unique explicit ${field}`);
    for (const name of policy[field]) assertPublicName(name);
  }
  const sources = new Set(policy.sourceFiles);
  for (const name of policy.publicFiles)
    if (!sources.has(name))
      throw new Error(`Public file is not approved source: ${name}`);
  for (const name of ["README.md", "LICENSE", "THIRD_PARTY_NOTICES.txt"])
    if (!sources.has(name) || !policy.publicFiles.includes(name))
      throw new Error(`Missing required notice: ${name}`);
  return policy;
}
export async function loadPolicy(root) {
  await checkedFile(root, "release-policy.json");
  return validatePolicy(
    JSON.parse(await readFile(path.join(root, "release-policy.json"), "utf8")),
  );
}
export function checkCandidates(policy, candidates) {
  const approved = new Set(policy.sourceFiles),
    retired = new Set(policy.retiredSourceFiles);
  for (const name of candidates)
    if (!approved.has(name) && !retired.has(name))
      throw new Error(`Unapproved proposed Git path: ${name}`);
}
export function scanText(name, bytes) {
  if (bytes.includes(0)) return;
  if (
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bghp_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{50,}\b|\bAKIA[A-Z0-9]{16}\b/.test(
      bytes.toString("utf8"),
    )
  )
    throw new Error(
      `Potential credential in ${name}; review content before release.`,
    );
}
export async function auditSource(root, policy) {
  policy ??= await loadPolicy(root);
  const git = (args) =>
    execFileSync("git", args, { cwd: root, maxBuffer: 20 * 1024 * 1024 });
  const candidates = git([
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "-z",
  ])
    .toString()
    .split("\0")
    .filter(Boolean);
  checkCandidates(policy, candidates);
  const head = new Map(
    git(["ls-tree", "-rz", "HEAD"])
      .toString()
      .split("\0")
      .filter(Boolean)
      .map((line) => {
        const [meta, name] = line.split("\t");
        return [name, meta.split(" ")[2]];
      }),
  );
  const staged = git(["diff", "--cached", "--name-only", "-z"])
    .toString()
    .split("\0")
    .filter(Boolean);
  const files = [];
  for (const name of policy.sourceFiles) {
    const record = await checkedFile(root, name),
      bytes = await readFile(path.join(root, name));
    scanText(name, bytes);
    // Read-only: apply Git's path-specific clean/EOL filters without -w.
    // Raw working SHA-256 remains separately recorded for build integrity.
    const blob = execFileSync(
      "git",
      ["hash-object", `--path=${name}`, "--stdin"],
      {
        cwd: root,
        input: bytes,
        stdio: ["pipe", "pipe", "ignore"],
      },
    )
      .toString()
      .trim();
    files.push({
      ...record,
      git_blob_sha1: blob,
      change: !head.has(name)
        ? "add"
        : head.get(name) === blob
          ? "unchanged"
          : "modify",
      staged: staged.includes(name),
    });
  }
  const deletions = [];
  for (const name of head.keys())
    if (!policy.sourceFiles.includes(name)) {
      if (!policy.retiredSourceFiles.includes(name))
        throw new Error(
          `Unreviewed deletion or excluded tracked file: ${name}`,
        );
      try {
        await lstat(path.join(root, name));
        throw new Error(`Retired source still exists: ${name}`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      deletions.push(name);
    }
  for (const name of staged) {
    if (deletions.includes(name)) continue;
    if (!policy.sourceFiles.includes(name))
      throw new Error(`Unapproved staged path: ${name}`);
    const bytes = git(["show", `:${name}`]);
    scanText(name, bytes);
    const stagedBlob = createHash("sha1")
      .update(`blob ${bytes.length}\0`)
      .update(bytes)
      .digest("hex");
    if (stagedBlob !== files.find((file) => file.path === name).git_blob_sha1)
      throw new Error(
        `Staged content differs from reviewed working file: ${name}`,
      );
  }
  return {
    kind: "proposed commit tree, not a staged commit",
    head: git(["rev-parse", "HEAD"]).toString().trim(),
    policy_sha256: sha256(
      await readFile(path.join(root, "release-policy.json")),
    ),
    files: files.sort((a, b) => a.path.localeCompare(b.path)),
    deletions: deletions.sort(),
    stagedChanges: staged,
  };
}
export function generatedFiles(manifest) {
  if (
    !manifest ||
    typeof manifest !== "object" ||
    Array.isArray(manifest) ||
    !manifest["index.html"]?.isEntry
  )
    throw new Error("Missing Vite entry manifest.");
  const files = new Set(["index.html", "build-manifest.json"]);
  for (const [key, entry] of Object.entries(manifest)) {
    if (!entry || typeof entry.file !== "string")
      throw new Error("Invalid Vite manifest entry.");
    for (const name of [
      entry.file,
      ...(entry.css || []),
      ...(entry.assets || []),
    ]) {
      assertPublicName(name);
      if (
        !fontFamily(name) &&
        !/^assets\/[\w.-]+-[\w-]{6,}\.(?:js|css|svg|png)$/.test(name)
      )
        throw new Error(`Unapproved generated filename: ${name}`);
      files.add(name);
    }
    for (const dependency of [
      ...(entry.imports || []),
      ...(entry.dynamicImports || []),
    ])
      if (!Object.hasOwn(manifest, dependency))
        throw new Error(`Unknown manifest dependency: ${key}`);
  }
  return files;
}
export function assertModuleInput(id, stage, dependencyRoot, sourceFiles) {
  const file = id.split("?")[0];
  if (file.startsWith("\0") || !path.isAbsolute(file)) return;
  const relative = path.relative(stage, file).split(path.sep).join("/");
  if (sourceFiles.includes(relative)) return;
  const dependency = path.relative(dependencyRoot, file);
  if (
    dependency &&
    !dependency.startsWith("..") &&
    !path.isAbsolute(dependency)
  )
    return;
  throw new Error(`Unapproved bundled input: ${relative}`);
}
export async function verifyArtifact(root, output, policy) {
  policy ??= await loadPolicy(root);
  if ((await lstat(output)).isSymbolicLink())
    throw new Error("Artifact root must not be a link.");
  const manifest = JSON.parse(
    await readFile(path.join(output, "build-manifest.json"), "utf8"),
  );
  const expected = new Set([
    ...generatedFiles(manifest),
    ...policy.publicFiles,
  ]);
  const actual = await listFiles(output);
  for (const name of actual)
    if (!expected.has(name))
      throw new Error(`Unapproved production file: ${name}`);
  for (const name of expected)
    if (!actual.includes(name))
      throw new Error(`Missing production file: ${name}`);
  const files = [];
  for (const name of actual) {
    assertPublicName(name);
    const record = await checkedFile(output, name);
    scanText(name, await readFile(path.join(output, name)));
    const family = fontFamily(name);
    if (family) {
      const source = `assets/fonts/${family}.ttf`;
      if (
        !policy.sourceFiles.includes(source) ||
        manifest[source]?.file !== name ||
        record.sha256 !== (await checkedFile(root, source)).sha256
      ) {
        throw new Error(`Generated font differs from approved source: ${name}`);
      }
    }
    if (
      policy.publicFiles.includes(name) &&
      record.sha256 !== (await checkedFile(root, name)).sha256
    )
      throw new Error(`Public copy differs from approved source: ${name}`);
    files.push({
      ...record,
      origin: policy.publicFiles.includes(name)
        ? "explicit public source"
        : "Vite manifest",
    });
  }
  return {
    kind: "complete production artifact inventory",
    policy_sha256: sha256(
      await readFile(path.join(root, "release-policy.json")),
    ),
    files,
  };
}
export async function writeAudit(root, name, value) {
  const directory = path.join(root, ".release-audit");
  await mkdir(directory, { recursive: true });
  if ((await lstat(directory)).isSymbolicLink())
    throw new Error("Audit directory must not be a link.");
  await writeFile(
    path.join(directory, name),
    JSON.stringify(value, null, 2) + "\n",
  );
}
export function verifyReceipt(receipt, source, artifact) {
  if (
    JSON.stringify(receipt.source) !== JSON.stringify(source) ||
    JSON.stringify(receipt.artifact) !== JSON.stringify(artifact)
  )
    throw new Error(
      "Build receipt mismatch: inputs or output changed; run the approved build again.",
    );
}
