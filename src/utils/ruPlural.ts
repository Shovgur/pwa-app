/** Русское склонение: 1 место, 2 места, 5 мест. */
export function ruPlural(count: number, one: string, few: string, many: string) {
  const n = Math.abs(count) % 100
  const n1 = n % 10
  if (n > 10 && n < 20) return many
  if (n1 === 1) return one
  if (n1 >= 2 && n1 <= 4) return few
  return many
}

export function placesLabel(count: number) {
  return `${count} ${ruPlural(count, 'место', 'места', 'мест')}`
}
