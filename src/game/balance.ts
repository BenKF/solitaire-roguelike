// ALL tunable numbers live here.
export const BALANCE = {
  columns: 5,
  startingLives: 3,
  startingMoney: 5,
  jokersInStartingDeck: 0,

  // rewards
  rewardPerStockCard: 2,
  roundWinBonus: 10,
  minibossWinBonus: 25,
  bossWinBonus: 50,

  // targets: target = round(base * growth^globalFloorIndex)
  targetBase: 750,      // see src/game/sim.test.ts for measured bot percentiles
  targetGrowth: 1.04,    // see src/game/sim.test.ts for measured bot percentiles
  minibossTargetMult: 1.2,
  bossTargetMult: 1.4,
  whaleTargetMult: 2.2,

  // map
  acts: 3,
  floorsPerAct: 5,
  minNodesPerFloor: 2,
  maxNodesPerFloor: 4,
  maxEdgesPerNode: 2,
  nodeWeights: { round: 0.5, event: 0.3, miniboss: 0.2 },

  // shop
  shopRelicCount: 3,
  shopCardCount: 3,
  relicPrice: { common: 12, rare: 20 } as Record<string, number>,
  cardModifierPrice: 7,
  jokerPrice: 9,
  jokerSlotChance: 0.2,
  removeBasePrice: 6,
  removePriceStep: 2,
  rerollBasePrice: 3,
  rerollPriceStep: 1,

  // events
  shrineLifePrice: 100,

  // round rules
  shortFuseMaxCombo: 5,
  mistVisibleDepth: 4,
  fogVisibleDepth: 2,
} as const;
