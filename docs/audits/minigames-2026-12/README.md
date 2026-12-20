# Mini-game review

The review covers all 130 entries in the staging registry at `ced56e5f`. Six GPT-6.3 Astra reviewers used high reasoning effort. The coordinator checked coverage, evidence references and key reproductions. Two entries are retained for older matches and one uses Super Chaos.

Open [the staging review](https://staging.tictacchaos.com/minigame-audit.html) to search the findings and copy decisions back into chat. The page saves decisions under its own browser storage key. Release checklist checkmarks use their existing separate key.

The group files contain one assessment per game. Every finding records its condition, evidence, confidence, recommendation and verification steps. Source release defaults do not establish production availability. Production Admin overrides and real-player usage were outside this review. No game logic or release switch was changed.

`inventory.json` fixes the scope and source commit. `verification.json` records coordinator checks and limitations. `assemble.cjs` validates group coverage and creates `docs/minigame-audit.json`.

Rebuild the report from the repository root with `node docs/audits/minigames-2026-12/assemble.cjs`.

The `repros` directory contains bounded coordinator reproductions for Roads, Hot Potato, Fruit Merge, draw replays and Word Tiles. Run each with Node from the repository root after installing the normal project dependencies. For example, `node docs/audits/minigames-2026-12/repros/roads-consecutive-turn.cjs`.

These probes use local fixtures and do not connect to production. They demonstrate the current behavior so a later change can add permanent regressions. Device temperature, iOS audio recovery and real cellular timing still require an iPhone session.
