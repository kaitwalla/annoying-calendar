export function popoverPosition({ trayBounds, workArea, width, margin = 6 }) {
  const left = Math.ceil(workArea.x + margin);
  const right = Math.floor(workArea.x + workArea.width - margin - width);
  const center = trayBounds.x + (trayBounds.width - width) / 2;
  return {
    x: Math.max(left, Math.min(right, Math.round(center))),
    y: Math.max(Math.ceil(workArea.y), Math.round(trayBounds.y + trayBounds.height + 4)),
  };
}
