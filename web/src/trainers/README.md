# Trainers

Every `*.ts` file here (default export `TrainerMeta`) becomes a card on `/trainer/`.
Nothing else needs registering: pages in `src/pages/trainer/` are precached for offline
use, and progress under `gl:v1:trainer:<slug>:*` is part of the backup.

A step trainer `<slug>` consists of

| File | What |
|---|---|
| `TRAINER/<slug>/` (repo root) | content + README with the format |
| `src/core/engine/trainers/<slug>.ts` | parser/types, `buildCard`, modes' filters |
| `src/core/__tests__/trainer-<slug>.test.ts` | runs `cardProblems` on every card, plus its own rules |
| `src/components/trainer/<slug>/` | wrapper around `TrainerShell` (see `PraepositionenTrainer.svelte`), Spickzettel |
| `src/pages/trainer/<slug>.astro` | reads the content with `readTrainerFile`, renders the wrapper with `client:load` |
| `src/trainers/<slug>.ts` | card on the overview |

Shared contract: `src/core/engine/trainer.ts`.
