export const RELEASE_VERSION = "0.2.0";
export const RELEASE_LABEL = "Experimental Research Preview";
// Match the existing Python API allowlist. Public origins never probe localhost.
export function supportsLocalEngine(location) {
  return (
    location.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(location.hostname) &&
    ["4173", "4183"].includes(String(location.port))
  );
}
