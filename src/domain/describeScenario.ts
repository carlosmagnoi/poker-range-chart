import type { Scenario } from '../types/strategy'

export const describeSpot = ({ position, versus }: Scenario): string =>
  versus ? `${position} vs ${versus}` : position

/** Exemplo: "BB vs BTN, 50 BB". */
export const describeScenario = (scenario: Scenario): string => `${describeSpot(scenario)}, ${scenario.stack} BB`
