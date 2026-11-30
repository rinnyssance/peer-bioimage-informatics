export const LIBRARY_LIMIT = 128 * 1024 * 1024;
const STORE = "specimens";

function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("peer-specimen-library", 1);
    request.onupgradeneeded = () => {
      const specimens = request.result.createObjectStore(STORE, {
        keyPath: "id",
      });
      specimens.createIndex("summary", "updatedAt");
      request.result.createObjectStore("sessions");
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Close other Peer tabs and retry."));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

async function transaction(mode, operation) {
  const db = await connect();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE, "sessions"], mode);
      let value, failure;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () =>
        reject(failure || tx.error || new Error("Library storage failed."));
      const fail = (error) => {
        failure = error;
        tx.abort();
      };
      try {
        operation(
          tx,
          (result) => {
            value = result;
          },
          fail,
        );
      } catch (error) {
        fail(error);
      }
    });
  } finally {
    db.close();
  }
}

export function listSpecimens() {
  return transaction("readonly", (tx, done) => {
    const request = tx.objectStore(STORE).index("summary").getAll();
    request.onsuccess = () => done(request.result.reverse());
  });
}

export function getSpecimen(id) {
  return transaction("readonly", (tx, done) => {
    const request = tx.objectStore("sessions").get(id);
    request.onsuccess = () => done(request.result);
  });
}

export function saveSpecimen(summary, session) {
  const bytes =
    session.size + new TextEncoder().encode(JSON.stringify(summary)).byteLength;
  return transaction("readwrite", (tx, done, fail) => {
    const catalog = tx.objectStore(STORE);
    const request = catalog.getAll();
    request.onsuccess = () => {
      const items = request.result.filter((item) => item.id !== summary.id);
      if (
        items.length >= 200 ||
        items.reduce((sum, item) => sum + item.bytes, bytes) > LIBRARY_LIMIT
      ) {
        fail(
          new Error(
            "Library limit reached (200 specimens or 128 MiB). Export and remove an entry before saving.",
          ),
        );
        return;
      }
      catalog.put({ ...summary, bytes });
      tx.objectStore("sessions").put(session, summary.id);
      done(summary.id);
    };
  });
}

export function saveLibraryAsset({ id, kind, name, blob, metadata }) {
  return saveSpecimen(
    {
      id,
      kind,
      name,
      metadata,
      collection: "Live Lab & analysis",
      tags: [kind],
      notes: "",
      updatedAt: new Date().toISOString(),
    },
    blob,
  );
}

export function removeSpecimen(id) {
  return transaction("readwrite", (tx) => {
    tx.objectStore(STORE).delete(id);
    tx.objectStore("sessions").delete(id);
  });
}

export function renameSpecimen(id, title) {
  const name = title.trim();
  if (!name || name.length > 120)
    throw new Error("Enter a name from 1 to 120 characters.");
  return transaction("readwrite", (tx, done, fail) => {
    const catalog = tx.objectStore(STORE);
    const request = catalog.getAll();
    request.onsuccess = () => {
      const item = request.result.find((entry) => entry.id === id);
      if (!item) {
        fail(new Error("This Library entry is no longer available."));
        return;
      }
      const { bytes, ...summary } = item;
      const renamed = {
        ...summary,
        ...(item.kind === "capture" || item.kind === "recording"
          ? { filename: item.filename || item.name }
          : {}),
        name,
        updatedAt: new Date().toISOString(),
      };
      const encoder = new TextEncoder();
      const delta =
        encoder.encode(JSON.stringify(renamed)).length -
        encoder.encode(JSON.stringify(summary)).length;
      if (
        request.result.reduce((sum, entry) => sum + entry.bytes, delta) >
        LIBRARY_LIMIT
      ) {
        fail(
          new Error(
            "The Library is full. Free space before renaming this entry.",
          ),
        );
        return;
      }
      const updated = { ...renamed, bytes: bytes + delta };
      catalog.put(updated);
      done(updated);
    };
  });
}
