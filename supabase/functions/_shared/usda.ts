// USDA FoodData Central lists energy in both kcal and kJ, in no fixed order.
// Always read the kcal entry (fall back to converting kJ) so calories aren't 4x too high.
export function usdaKcal(nutrients: { nutrientName?: string; unitName?: string; value?: number }[] | undefined): number {
  const energy = (nutrients ?? []).filter(n => /energy/i.test(n.nutrientName ?? '') && n.value != null)
  const kcal = energy.find(n => (n.unitName ?? '').toUpperCase() === 'KCAL')
  if (kcal) return Math.round(kcal.value as number)
  const kj = energy.find(n => (n.unitName ?? '').toUpperCase() === 'KJ')
  return kj ? Math.round((kj.value as number) / 4.184) : 0
}
