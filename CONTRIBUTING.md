# Contributing to Peer

Peer welcomes careful, reproducible improvements to scientific education and manual bioimage measurement. The application uses React/Vite and a small independent scientific core. Keep contributions narrow and explain their scientific purpose.

## Start locally

Use the Node version documented in the README, run `npm ci`, and then `npm run dev`. For research checks, create a Python 3.12 virtual environment and install `research/requirements-ci.txt`. Keep environments, personal images, sessions and private experiments outside the repository.

Before proposing a change, run:

```sh
npm run verify:source
npm test
npm run test:release
npm run test:live
python -m unittest discover -s research -v
npm run build
npm run test:browser
npm run test:react-browser
npm run test:phase1c-browser
npm run test:live-browser
npm run verify:artifact
```

Browser tests require `npx playwright install chromium` (and supported Linux system dependencies, available through `--with-deps`). They use synthetic fixtures and the credited example, not private research images. Do not weaken scientific or release-policy assertions to make a change pass.

## Scientific and educational expectations

- Preserve original image coordinates, saved calibration, session compatibility and source provenance.
- Explain units and row meaning. A manual line, a segmented object and a well average are different records.
- Use missing values honestly; do not replace unknown physical calibration with zero or infer it from magnification.
- Keep example/AI-prepared data separate from independently collected observations. Never fabricate results or validation.
- Preserve upstream copyright notices, data rights and citations. Identify original Peer changes separately from upstream work. Restricted assets remain separately installed and are never relicensed under MIT.
- Add tests for meaningful errors or scientific invariants, and document a small exercise that helps a learner understand the change.
- Check keyboard use, labels, error states, narrow screens and both themes. No new framework or dependency should be introduced without a clear purpose.

## Public-file boundaries

`release-policy.json` is an explicit review contract. `sourceFiles` enumerates the proposed public source tree; `publicFiles` selects exact files copied into the website. New files are not approved by matching a directory name. Review content and rights before adding an exact path. The build stages only approved files, refuses unapproved bundled project inputs and verifies every emitted file against the Vite manifest or static allowlist.

`.gitignore` is convenience, not a disclosure guarantee: it does not remove already tracked files or detect secrets in an approved file. Source verification reviews candidate paths, checks ordinary files and scans selected credential patterns. Inspect the complete proposed Git inventory and diff before staging. Do not use blanket staging as a substitute for review. The checks do not prove that all sensitive information has been detected.

Changes to approved file contents require review even if their paths were previously allowed. Generated `.release-audit/` receipts and inventories, local reports, model caches and temporary files do not belong in a public commit. See [release preparation](docs/RELEASING.md) and [future direction](docs/ROADMAP.md).
