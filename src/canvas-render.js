// Presentation only: every line uses the retained original-image coordinates.
export function drawSpecimen(
  ctx,
  {
    bitmap,
    display = bitmap,
    rows = [],
    points = [],
    zoom = 1,
    overlays = true,
    labels = true,
    selection = true,
    selectedId = null,
    filter = "none",
    split = false,
  },
) {
  ctx.clearRect(0, 0, bitmap.naturalWidth, bitmap.naturalHeight);
  ctx.save();
  ctx.filter = filter;
  ctx.drawImage(display, 0, 0);
  ctx.restore();
  if (split) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, bitmap.naturalWidth / 2, bitmap.naturalHeight);
    ctx.clip();
    ctx.clearRect(0, 0, bitmap.naturalWidth, bitmap.naturalHeight);
    ctx.drawImage(bitmap, 0, 0);
    ctx.restore();
  }
  if (!overlays) return;
  function line(a, b, color, dashed = false, selected = false) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, (selected ? 3 : 1.6) / zoom);
    ctx.setLineDash(dashed ? [5 / zoom, 3 / zoom] : []);
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const point of [a, b]) {
      ctx.fillStyle = color;
      ctx.fillRect(
        point[0] - 2 / zoom,
        point[1] - 2 / zoom,
        4 / zoom,
        4 / zoom,
      );
    }
  }
  for (const row of rows) {
    const selected = row.measurement_id === selectedId;
    line(
      [row.x1_px, row.y1_px],
      [row.x2_px, row.y2_px],
      selected
        ? "#fff8ed"
        : row.measurement_type === "WIDTH"
          ? "#87d3d3"
          : "#efbf87",
      row.measurement_type === "WIDTH",
      selected,
    );
    if (labels && row.measurement_type === "LENGTH") {
      ctx.font = `${12 / zoom}px sans-serif`;
      ctx.fillStyle = "#fff";
      ctx.fillText(row.cell_id, row.x2_px + 5 / zoom, row.y2_px - 5 / zoom);
    }
  }
  if (selection && points.length === 1) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(
      points[0][0] - 3 / zoom,
      points[0][1] - 3 / zoom,
      6 / zoom,
      6 / zoom,
    );
  }
  if (selection && points.length === 2) line(points[0], points[1], "#fff");
}
