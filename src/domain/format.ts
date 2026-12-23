const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const frequency = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export const formatNumber = (value: number): string => number.format(value)
export const formatPercent = (value: number): string => `${percent.format(value)}%`
/** Frequência de uma mão: até duas casas, para não esconder o valor da fonte. */
export const formatFrequency = (value: number): string => `${frequency.format(value)}%`
/** Versão curta para a célula, sem confundir quase nunca com nunca. */
export function formatShortFrequency(value: number): string {
  if (value > 0 && value < 1) return '<1%'
  if (value > 99 && value < 100) return '>99%'
  return `${Math.round(value)}%`
}

/** Tamanho em big blinds, como veio da fonte. */
export const formatSize = (value: number): string => value.toLocaleString('pt-BR')
