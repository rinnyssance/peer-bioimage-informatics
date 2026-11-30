import React, { useMemo } from "react";

export default function IntensityHistogram({ bitmap }) {
  const histogram = useMemo(() => {
    const factor = Math.min(
      1,
      256 / Math.max(bitmap.naturalWidth, bitmap.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.naturalWidth * factor));
    canvas.height = Math.max(1, Math.round(bitmap.naturalHeight * factor));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const bins = Array(32).fill(0);
    let count = 0;
    for (let offset = 0; offset < data.length; offset += 4) {
      if (data[offset + 3] === 0) continue;
      const intensity =
        0.2126 * data[offset] +
        0.7152 * data[offset + 1] +
        0.0722 * data[offset + 2];
      bins[Math.min(31, Math.floor(intensity / 8))]++;
      count++;
    }
    return { bins, count, sampled: factor < 1, peak: Math.max(1, ...bins) };
  }, [bitmap]);

  return (
    <section
      className="panel workspace-intensity"
      aria-label="Original image analytics"
    >
      <h2>Image intensity</h2>
      <svg
        role="img"
        aria-label="Histogram of original decoded RGB luma, intensity 0 through 255"
        viewBox="0 0 256 70"
      >
        {histogram.bins.map((count, index) => (
          <rect
            key={index}
            x={index * 8}
            width="7"
            y={58 - (count / histogram.peak) * 56}
            height={(count / histogram.peak) * 56}
            fill="var(--slate-blue)"
          >
            <title>
              {index * 8}–{index * 8 + 7}: {count} pixels
            </title>
          </rect>
        ))}
        <text x="0" y="69" fontSize="10" fill="currentColor">
          0
        </text>
        <text x="236" y="69" fontSize="10" fill="currentColor">
          255
        </text>
      </svg>
      <p className="fine">
        {histogram.count.toLocaleString()}{" "}
        {histogram.sampled ? "sampled" : "decoded"} original pixels
      </p>
    </section>
  );
}
