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
  nodeWeights: { round: 0.42, event: 0.28, miniboss: 0.15, rest: 0.08, treasure: 0.07 },

  // shop
  shopRelicCount: 3,
  relicPrice: { common: 12, rare: 20 } as Record<string, number>,
  smallPackPrice: 6,   // 3 cards, choose 1
  bigPackPrice: 11,    // 5 cards, choose 2
  smallPackSize: 3,
  bigPackSize: 5,
  smallPackPicks: 1,
  bigPackPicks: 2,
  packJokerChance: 0.15,
  packMegaChance: 0.05,
  removeBasePrice: 6,
  removePriceStep: 2,
  rerollBasePrice: 3,
  rerollPriceStep: 1,
  upgradePrice: 8,
  copyPrice: 8,
  alterPrice: 5,
  consumablePrices: { reverse: 4, 'free-draw': 5, 'joker-infusion': 14, step: 6, leap: 5, refill: 6 } as Record<string, number>,
  consumableSlots: 2,
  taxManMult: 1.25,
  clearanceDiscount: 0.5,

  // events
  shrineLifePrice: 100,
  cardSharpBet: 10,
  cardSharpMinHalf: 2,
  wishingWellPrice: 5,
  purgePrice: 10,
  purgeMaxCards: 3,
  secretRoomMoney: 30,

  // consumables/practice
  practiceScoreDivisor: 40,

  // round rules
  shortFuseMaxCombo: 5,
  mistVisibleDepth: 4,
  fogVisibleDepth: 1,
  timeBanditMaxCombo: 3,
  highStakesMinCombo: 3,
  countdownStockCap: 15,
  shortStackStockDelta: -5,
  pocketWatchStockDelta: 3,
  pitBossEveryNCards: 5,
  croupierEveryNDraws: 3,
  dealerPhaseStockFractions: [2 / 3, 1 / 3],
  dealerTargetMult: 1.2,
  houseEdgeTargetMult: 0.85,
  midasPerStockCard: 3,
  bottomlessRefill: 3,
  infiniteLoopMax: 1,
  sweeperPerColumn: 1,
  spareChangeMinCombo: 4,
  piggyBankPer: 10,
  piggyBankMax: 5,
  gamblersCoinChance: 0.25,
  steelBonusPerCardAfter: 5,
  royalFlushRun: 3,
  royalFlushMult: 5,
  straightRun: 5,
  goldCardMoney: 3,
  leakyPocketsLoss: 2,
  heavyDeckHiddenPerColumn: 2,
  shackledCardsCount: 5,
  fogPatchColumns: 2,
  faceValuePoints: 15,
  lowRollerMaxRank: 5,
  evenOddBonus: 3,
  suitRelicBonus: 5,
  megaMult: 4,
  mult2Mult: 2,
  points10Points: 10,
} as const;
