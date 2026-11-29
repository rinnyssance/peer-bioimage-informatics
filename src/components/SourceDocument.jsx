import React, { useEffect, useState } from "react";
import { assetPath } from "../browser-io.js";
import { markdown } from "../markdown.js";

export function SourceDocument({ id, className, path }) {
  const [document, setDocument] = useState({ html: "", error: false });
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(assetPath(path), {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Document unavailable.");
        const text = await response.text();
        if (!controller.signal.aborted)
          setDocument({
            html: markdown(
              text,
              assetPath(path.slice(0, path.lastIndexOf("/") + 1)),
              { prefix: id, headingOffset: 1 },
            ),
            error: false,
          });
      } catch {
        if (!controller.signal.aborted) setDocument({ html: "", error: true });
      }
    })();
    return () => controller.abort();
  }, [path, id]);
  // Only the retained HTML-escaping Markdown renderer supplies this HTML.
  if (document.html)
    return (
      <article
        id={id}
        className={className}
        onClick={(event) => {
          const anchor = event.target.closest("a[data-doc-anchor]");
          if (!anchor) return;
          event.preventDefault();
          const target = globalThis.document.getElementById(
            anchor.dataset.docAnchor,
          );
          target?.scrollIntoView({ block: "start" });
          target?.focus({ preventScroll: true });
        }}
        dangerouslySetInnerHTML={{ __html: document.html }}
      />
    );
  return (
    <article id={id} className={className}>
      <p>
        {document.error ? (
          <>
            Unable to load this document.{" "}
            <a href={assetPath(path)}>Open the source file</a>.
          </>
        ) : (
          "Loading source document…"
        )}
      </p>
    </article>
  );
}
