export const EVIDENCE_SCHEMA = "peer-feature-evidence";
export const EVIDENCE_LIMIT = 10000;
export const EVIDENCE_BYTE_LIMIT = 24 * 1024 * 1024;
export const LABEL_TASKS = Object.freeze({
  morphology: { name: "Morphological grouping", scope: "object" },
  structure: { name: "Cellular structure annotation", scope: "object" },
  specimen: { name: "Specimen identification annotation", scope: "image" },
  tissue: { name: "Tissue annotation", scope: "image" },
  motion: { name: "Motion annotation", scope: "trajectory" },
});

function shortText(value, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new Error("Complete the required evidence fields within their length limits.");
  return value.trim();
}

function featuresFrom(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("Missing measured features.");
  const entries = Object.entries(values);
  if (!entries.length || entries.length > 80 ||
      entries.some(([key, value]) => !/^[a-z][a-z0-9_]{0,79}$/.test(key) || !Number.isFinite(value)))
    throw new Error("Evidence contains unsupported feature names or values.");
  return Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
}

export function validateEvidence(record) {
  if (!record || !Object.hasOwn(LABEL_TASKS, record.task) ||
      LABEL_TASKS[record.task].scope !== record.scope)
    throw new Error("The annotation task does not match the feature scope.");
  if (!["recorded", "unknown"].includes(record.status))
    throw new Error("Select a documented label or unknown.");
  const source = record.source;
  if (!source || !["still", "tracking", "simulation"].includes(source.kind) ||
      (record.scope === "trajectory") !== (source.kind !== "still") ||
      (source.kind === "still" && !/^[0-9a-f]{64}$/.test(source.raster_sha256 ?? "")))
    throw new Error("The evidence lacks a compatible source identifier.");
  const created = new Date(record.created_at);
  if (typeof record.created_at !== "string" || !Number.isFinite(created.valueOf()))
    throw new Error("The evidence lacks a valid entry date.");
  return {
    id: shortText(record.id, 100), task: record.task, scope: record.scope, status: record.status,
    label: record.status === "unknown" ? null : shortText(record.label, 160),
    reviewer: shortText(record.reviewer, 160), evidence: shortText(record.evidence, 2000),
    specimen_group: shortText(record.specimen_group, 160), created_at: created.toISOString(),
    source: {
      kind: source.kind, acquisition_id: shortText(source.acquisition_id, 250),
      ...(source.kind === "still" ? { raster_sha256: source.raster_sha256 } : {}),
      ...(source.condition ? { condition: shortText(source.condition, 200) } : {}),
    },
    run_id: shortText(record.run_id, 250), target_id: shortText(record.target_id, 100),
    feature_method: shortText(record.feature_method, 100), features: featuresFrom(record.features),
  };
}

export function evidencePackage(records) {
  return { schema: EVIDENCE_SCHEMA, version: 1, records };
}

export function mergeEvidence(existing, input) {
  if (input?.schema !== EVIDENCE_SCHEMA || input.version !== 1 ||
      !Array.isArray(input.records) || input.records.length > EVIDENCE_LIMIT)
    throw new Error("Choose a version 1 Peer feature-evidence JSON file.");
  const byId = new Map(existing.map((record) => [record.id, record]));
  for (const entry of input.records) {
    const record = validateEvidence(entry);
    if (byId.has(record.id) && JSON.stringify(byId.get(record.id)) !== JSON.stringify(record))
      throw new Error("A record ID has conflicting content. No records were imported.");
    byId.set(record.id, record);
  }
  if (byId.size > EVIDENCE_LIMIT) throw new Error("The evidence set is limited to 10,000 records.");
  const records = [...byId.values()];
  if (new Blob([JSON.stringify(evidencePackage(records))]).size > EVIDENCE_BYTE_LIMIT)
    throw new Error("The combined evidence JSON would exceed 24 MiB.");
  return records;
}
