let soloAiCount = 2;

export function setSoloAiCount(count) {
  const numericCount = Number(count);
  if (!Number.isFinite(numericCount)) return;
  soloAiCount = Math.max(1, Math.min(3, Math.trunc(numericCount)));
}

export function getSoloAiCount() {
  return soloAiCount;
}
