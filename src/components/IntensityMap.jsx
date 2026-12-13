import React, { useEffect, useState } from "react";

// Piecewise-linear sRGB ramps for display only. Never write to the source.
const stops = {
  Magma: ["000004", "51127C", "B73779", "FC8961", "FCFDBF"],
  Viridis: ["440154", "3B528B", "21918C", "5EC962", "FDE725"],
  Cividis: ["00224E", "434E6C", "7D7C78", "BCAE6C", "FEE838"],
  Grayscale: ["000000", "FFFFFF"],
};

function ramp(name) {
  const colors = stops[name].map((hex) =>
    hex.match(/../g).map((value) => parseInt(value, 16)),
  );
  return Array.from({ length: 256 }, (_, index) => {
    const x = (index * (colors.length - 1)) / 255;
    const i = Math.min(Math.floor(x), colors.length - 2);
    return colors[i].map((v, c) =>
      Math.round(v + (colors[i + 1][c] - v) * (x - i)),
    );
  });
}

export default function IntensityMap({ bitmap, onPreview }) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    onPreview(null);
    if (!name || !bitmap) {
      setStatus("");
      return;
    }
    const colors = ramp(name);
    const canvas = document.createElement("canvas");
    const width = (canvas.width = bitmap.naturalWidth);
    const height = (canvas.height = bitmap.naturalHeight);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let y = 0,
      frame;
    function paint() {
      try {
        const rows = Math.min(
          height - y,
          Math.max(1, Math.floor(250000 / width)),
        );
        ctx.drawImage(bitmap, 0, y, width, rows, 0, y, width, rows);
        const strip = ctx.getImageData(0, y, width, rows);
        const d = strip.data;
        for (let i = 0; i < d.length; i += 4) {
          const value = Math.round(
            0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2],
          );
          d.set(colors[value], i);
        }
        ctx.putImageData(strip, 0, y);
        y += rows;
        if (y < height) frame = requestAnimationFrame(paint);
        else {
          onPreview({ bitmap, canvas, name });
          setStatus("");
        }
      } catch {
        setStatus(
          "Preview unavailable. Return to the standard view or try a smaller copy.",
        );
      }
    }
    setStatus("Mapping original intensity…");
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [bitmap, name, onPreview]);
  return (
    <div className="map-controls">
      <label>
        Intensity display{" "}
        <select value={name} onChange={(e) => setName(e.target.value)}>
          <option value="">Standard view</option>
          {Object.keys(stops).map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
      </label>
      {name && (
        <span>
          Original RGB luma · 0{" "}
          <svg aria-hidden="true" viewBox="0 0 256 14">
            {ramp(name).map((rgb, i) => (
              <rect
                key={i}
                x={i}
                width="1"
                height="14"
                fill={"rgb(" + rgb.join(",") + ")"}
              />
            ))}
          </svg>{" "}
          255 DN · Display only. Overrides adjustments and split view. Excluded
          from exports.
        </span>
      )}
      <span role="status">{status}</span>
    </div>
  );
}
