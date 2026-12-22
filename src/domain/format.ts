const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const formatNumber = (value: number): string => number.format(value)
export const formatPercent = (value: number): string => `${percent.format(value)}%`
