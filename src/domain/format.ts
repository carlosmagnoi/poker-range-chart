const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const formatNumber = (value: number): string => number.format(value)
export const formatPercent = (value: number): string => `${percent.format(value)}%`

const frequency = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const ev = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3, signDisplay: 'exceptZero' })

/** Frequência de uma mão: até duas casas, para não esconder o valor da fonte. */
export const formatFrequency = (value: number): string => `${frequency.format(value)}%`
export const formatEv = (value: number): string => ev.format(value)
