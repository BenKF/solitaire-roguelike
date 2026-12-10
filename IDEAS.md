# Ideas tracker

Status: **Approved** (planned) · **Done** · **Dropped**. IDs are stable; don't reuse them.

## Feedback / QoL
| ID | Item | Status |
|----|------|--------|
| Q1 | Relic tips toggle off on second tap (mobile); tap outside closes | Done |
| Q2 | Map nodes: tappable info popups (boss/mini-boss twists, node type) instead of HTML titles | Done |
| Q3 | Lantern becomes a built-in feature (valid cards always highlighted); relic removed; no outline-offset | Done |
| Q4 | Fog boss shows only the top card of every column | Done |
| Q5 | Continue Run button shows run summary (money, lives, act/floor, relics, deck size, saved time) | Done |
| Q6 | Joker cards: remove corner stars, keep the centre star | Done |
| Q7 | Used-up relics greyed out; progress relics show a counter | Done |
| Q8 | This tracker | Done |
| Q9 | Noto emoji SVG icons everywhere via unplugin-icons (build-time, offline); CSS wiggle/bounce/shake/counter-pulse motion; Credits modal + THIRD_PARTY_NOTICES | Done |
| Q10 | Map popovers: no target score; distinct title/body per node type | Done |
| Q11 | Custom SVG favicon + apple-touch-icon + theme-color | Done |
| Q12 | Relic names centre-aligned in shop/reward cards | Done |
| Q13 | Card info popup (points + modifier description) before picking everywhere; Select/Deselect staging for multi-pick | Done |
| Q14 | Unique consumable icons (part of Q9 assignments) | Done |
| Q15 | Screenshot script updated for popup flows + new shots | Done |
| Q16 | Relic/map/card tips invisible (clipped by overflow) — portal-based Tip with fixed positioning, viewport clamp + flip | Done |
| Q17 | Transient flashes become fading toasts (~2.5s, keyed on actionSeq); Dealer phase shown persistently | Done |
| Q18 | Hover lift/brightness + :active press on all interactive elements (hover-capable only) | Done |
| Q19 | Consumable tray buttons restyled dark + gold border for icon legibility | Done |
| Q20 | Duplicate relic icon on retrigger — sibling numeric key collision; string-prefixed keys + audit | Done |
| Q21 | Relic counter badge clipped by relic-bar overflow — compensated padding | Done |
| Q22 | Relics trigger left-to-right in run.relics order (combo, column-emptied, end-of-round effect lists in RoundRules) | Done |
| Q23 | Numeric Reach matching (1 + Double Agent + Bridge + Leap×2) replaces boolean ±2 | Done |
| Q24 | Pack pick-limit: Select disabled on unselected cards once limit reached | Done |
| Q25 | Card info popup: oblong card via width+height vars, min-width keeps footer one row | Done |
| Q26 | Picker/deck card outlines darker; selected = green border + check badge; scroll padding fixes clipping | Done |
| Q27 | HUD deck button uses mini striped card-back instead of emoji | Done |
| Q28 | Screenshot coverage for all of the above | Done |
| Q29 | "Stock" → "draw pile" in all player-facing strings; new How to play list | Done |
| Q30 | Shuffle consumable → Reverse (bottom card becomes top); save migration; up-down-arrow icon | Done |
| Q31 | No icon wiggle on sold/disabled/unaffordable shop items (CSS + pointerdown guard) | Done |
| Q32 | Shop item buttons bottom-aligned, equal heights per row | Done |
| Q33 | Global user-select none + contextmenu suppression (prod only) + no icon dragging | Done |
| Q34 | Shop layout: Packs + Consumable groups side-by-side with own headings, wrap on narrow | Done |

## Relics (R)
| ID | Name | Effect | Rarity | Status |
|----|------|--------|--------|--------|
| R1 | Chip Stack | +1 Mult on every combo | Common | Done |
| R2 | Loaded Dice | First scoring combo each round ×2 Mult | Common | Done |
| R3 | Piggy Bank | End of round: +£1 per £10 held (max £5) | Common | Done |
| R4 | Spare Change | +£1 per combo of 4+ cards | Common | Done |
| R5 | Face Value | J/Q/K worth 15 Points | Common | Done |
| R6 | Low Roller | A–5 worth double Points | Common | Done |
| R7 | Even Steven / Odd Todd | Even (or odd) cards +3 Points (two relics) | Common | Done |
| R8 | Peek | Next draw-pile card is always visible | Common | Done |
| R9 | Second Wind | First draw each round doesn't end your combo | Common | Done |
| R10 | Pocket Watch | +3 cards in the draw pile each round | Common | Done |
| R11 | Golden Ticket | Clear every column → round score ×1.5 | Rare | Done |
| R12 | Double Agent | Cards also match ±2 | Rare | Done |
| R13 | Undo Token | — | — | Dropped |
| R14 | Hold Slot | — | — | Dropped |
| R15 | Royal Flush | Every 3 same-suit cards in a row in a combo: +5 Mult (counter) | Rare | Done |
| R16 | Straight Shooter | 5-card straight run in one combo doubles that combo (counter) | Rare | Done |
| R17 | Snowball | Combo Mult +½ previous combo's length | Rare | Done |
| R18 | Phoenix | Once per run, a failed round costs no life (greys out) | Rare | Done |
| R19 | Bottomless Deck | When the draw pile empties, add 3 random cards, once per round | Rare | Done |
| R20 | Gambler's Coin | Each draw: 25% chance your combo continues | Rare | Done |
| R21 | Echo | Best combo of the round scores again at round end | Rare | Done |
| R22 | Midas Touch | £3 per remaining draw-pile card instead of £2 | Legendary | Done |
| R23 | Infinite Loop | An emptied column refills with 1 draw-pile card (once per column per round) | Legendary | Done |
| R24 | House Edge | All targets −15% | Legendary | Done |
| R25 | Leaky Pockets | −£2 per round | Bad | Done |
| R26 | Heavy Deck | 2 random cards per column are face-down | Bad | Done |
| R27 | Bad Luck (draw from bottom) | No gameplay effect | — | Dropped |
| R28 | Sticky Fingers | First play each round must be the leftmost playable column | Bad | Done |
| R29 | Tax Man | Shop prices +25% | Bad | Done |
| R30 | Cracked Mirror | Best combo of the round scores half | Bad | Done |
| R31 | Clearance (was S6) | One random shop item 50% off each shop | Common | Done |
| R32 | Sweeper | +£1 the first time each column is cleared each round | Common | Done |
| R33 | Joker's Wild | First time each column is cleared each round, a Joker appears in it | Rare | Done |

## Bosses (B)
| ID | Name | Twist | Status |
|----|------|-------|--------|
| B1 | The Pit Boss | Every 5 cards played, the top draw-pile card goes onto a random column | Done |
| B2 | Countdown | Draw pile capped at 15 cards | Done |
| B3 | Mirror Image | No gameplay effect | Dropped |
| B4 | Suit Lock | One random suit is disabled | Done |
| B5 | The Croupier | Every 3 draws, the top draw-pile card goes onto a random column | Done |
| B6 | High Stakes | Combos under 3 cards score 0 | Done |
| B7 | Royal Court | J/Q/K disabled | Done |
| B8 | The Thief | — (Lantern + "Draw!" already show moves) | Dropped |
| B9 | No Wrap | K↔A don't connect | Done |
| B10 | Time Bandit | Combos max 3 cards | Done |
| B11 | The Dealer | Final boss: 3 phases, each with a different twist | Done |

## Mini-bosses (M)
| ID | Name | Twist | Status |
|----|------|-------|--------|
| M1 | Short Stack | Draw pile −5 cards | Done |
| M2 | Fog Patch | 2 random columns show only their top card | Done |
| M3 | Tax Collector | — (can't play around it) | Dropped |
| M4 | Shackled Cards | 5 random cards disabled | Done |
| M5 | Cold Deck | No gameplay effect | Dropped |

## Cards (C)
| ID | Name | Effect | Status |
|----|------|--------|--------|
| C1 | Glass | — | Dropped |
| C2 | Gold | +£3 when played | Done |
| C3 | Steel | +5 Points per card added after it in the combo | Done |
| C4 | Lucky | — | Dropped |
| C5 | Wild Suit | Counts as every suit | Done |
| C6 | Bridge | Matches ±1 and ±2 | Done |
| C7 | Bomb | — | Dropped |
| C8 | Echo | — | Dropped |
| C9 | Clock | When played, a spent card returns to the top of the draw pile | Done |
| C10 | Mega Joker | Wild, +4 Mult | Done |
| C11 | Booster packs | Replace single cards: Small pack (3, choose 1), Big pack (5, choose 2) | Done |

## Shop (S)
| ID | Item | Status |
|----|------|--------|
| S1 | Upgrade a card (add a modifier) | Done |
| S2 | Copy a card | Done |
| S3 | Change a card's suit or rank ±1 | Done |
| S4 | Vouchers | Dropped |
| S5 | Consumables (2 slots, one random consumable per shop) | Done |
| S5a | Reverse: reverse the order of one column | Done |
| S5b | Free Draw: draw without ending your combo | Done |
| S5c | Joker Infusion: add a Joker to the current combo (expensive) | Done |
| S5d | Step: add a spawned next/previous-rank card to the combo | Done |
| S5e | Leap: next card in this combo may be ±2 (one-off) | Done |
| S5f | Refill: fill empty columns (up to 6 columns) with 1 draw-pile card each | Done |
| S5x | Peek / Swap consumables | Dropped |
| S6 | Sale → became relic R31 | Moved |
| S7 | Relic sell-back | Dropped |

## Events (E)
| ID | Name | Status |
|----|------|--------|
| E1 | The Card Sharp (coin-flip bet) | Done |
| E2 | Wishing Well (£5, 50% common relic) | Done |
| E3 | Library (pick 1 of 5 cards free) | Done |
| E4 | Purge (remove up to 3 cards, −£10) | Done |
| E5 | Cursed Chest (legendary + 2 bad relics) | Done |
| E6 | Duplicator (copy a card) | Done |
| E7 | Tarot Reader | On hold: the act's boss is already shown on the map |
| E8 | Upgrade Altar (+2 Mult to every unmodified card of one rank) | Done |
| E9 | Bandit Ambush | Dropped |
| E10 | Practice Table (no-stakes round, £ by score) | Done |
| E11 | Secret Room (mystery reward) | Done |

## Map (P)
| ID | Item | Status |
|----|------|--------|
| P1 | Rest stop node (+1 life or upgrade a card) | Done |
| P2 | Treasure node (free relic) | Done |
| P3 | Shop node | Dropped |
| P4 | Unknown node | Dropped |
| P5 | Mini-boss twists visible on the map (via Q2 popups) | Done |
| P6 | Ascension levels | Dropped |

## Features (F)
F1–F14: all Dropped for now.
