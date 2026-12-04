// Classifies two-terminal polarity from the voltage levels present on each side.
// Levels are 0..1 (0 V..5 V); unknown means one side is not connected to a driven net.
export function polarityStatus(posLevels, negLevels) {
  const pos = posLevels.filter((v) => Number.isFinite(v));
  const neg = negLevels.filter((v) => Number.isFinite(v));
  if (!pos.length || !neg.length) return 'unknown';
  const high = Math.max(...pos);
  const low = Math.max(...neg);
  if (low > high + 1e-6) return 'reverse';
  if (high > low + 1e-6) return 'ok';
  return 'unpowered';
}

export function polarityTooltip() {
  return 'Reverse polarity - swap the + and - connections.';
}