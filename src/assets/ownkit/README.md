# FactorySim's own machine models

Original geometry, generated from code by `scripts/ownkit/build.mjs`. No outside assets.

| File | Library model | Moving parts |
|---|---|---|
| `laser-cutter.glb` | `laser-cutter` | gantry, cutting head |
| `injection-molder.glb` | `injection-molder` | platen, ejector, injection unit, picker robot |
| `die-casting-machine.glb` | `die-casting-machine` | platen, shot plunger, ladle, die spray |
| `paint-booth.glb` | `paint-booth` | hanger, painted part, spray guns |
| `assembly-bench.glb` | `workbench` | screwdriver, balancer, fixture |
| `printer-3d.glb` | `printer-3d` | recoater, laser spot |

Format: metres, +Y up, +Z operator side, centred on the floor. Four materials (`paint`, `metal`,
`glass`, `glow`) with colour per vertex, moving parts as named nodes, one 6 s looping clip `run`.
Proportions are typical for each machine type, not taken from one maker's drawing.
