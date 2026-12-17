# Graph Report - AquaSun  (2026-12-16)

## Corpus Check
- Corpus is ~572 words - fits in a single context window. You may not need a graph.

## Summary
- 10 nodes · 15 edges · 2 communities
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Main Loop & Servo Control
- LDR Sensing & Setup

## God Nodes (most connected - your core abstractions)
1. `bacaLDR()` - 5 edges
2. `loop()` - 4 edges
3. `bacaRataRata()` - 2 edges
4. `keTerang()` - 2 edges
5. `updateServo()` - 2 edges
6. `cetakDebug()` - 2 edges
7. `setup()` - 2 edges

## Surprising Connections (you probably didn't know these)
- `loop()` --calls--> `bacaLDR()`  [EXTRACTED]
  src/main.cpp → src/main.cpp  _Bridges community 1 → community 0_

## Import Cycles
- None detected.

## Communities (2 total, 0 thin omitted)

### Community 0 - "Main Loop & Servo Control"
Cohesion: 0.47
Nodes (3): cetakDebug(), loop(), updateServo()

### Community 1 - "LDR Sensing & Setup"
Cohesion: 0.50
Nodes (4): bacaLDR(), bacaRataRata(), keTerang(), setup()

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `bacaLDR()` connect `LDR Sensing & Setup` to `Main Loop & Servo Control`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Why does `loop()` connect `Main Loop & Servo Control` to `LDR Sensing & Setup`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._