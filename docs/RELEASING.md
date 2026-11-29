# v0.2.0 release procedure

This procedure applies to release preparation and publication. Each release requires the owner’s explicit approval of its concrete changes and publication scope. Keep approval, exact commit, hosted CI, deployment and release records together; local review reports stay outside public build inputs.

## Local candidate and public boundaries

`release-policy.json` lists exact source paths for Git and exact static paths for Peer Web. Existing credited published research examples remain approved; independently collected/private research data, camera media, sessions, credentials, weights, reports and temporary files do not. There are no globs or recursive research-directory publication. The local Python source and Windows launcher are in the repository allowlist, not the static website.

The build removes old output, audits source, stages approved files, disables automatic `public/` and `.env` inclusion, builds relative Vite assets with a manifest, copies approved static files, checks a complete inventory and source/output receipt, then promotes the artifact. Failure leaves no deployable `dist/`. `npm run verify:source` and `verify:artifact` write ignored `.release-audit/` inventories; they never stage or commit. Review raw SHA-256 and Git-filtered blob identities when Windows line endings differ.

Review the complete since-Phase1D diff and the entire prospective Git tree, including untracked additions and the two retired legacy source files. Check README/screenshots/metadata contents, not only extensions. Compare private asset hashes against source/artifact bytes and ensure the Git index/HEAD have not changed during preparation.

## Proposed commit and tag

Suggested commit title: `Prepare v0.2.0 experimental research preview`.

Its description should identify Peer Web/Local modes, retained measurement/session behavior, browser acquisition, experimental tracking, local watershed, Windows startup, source/artifact safeguards, scientific limits and the actual validation performed. Include the explicit list of approved source changes rather than staging the whole working directory. After authorized staging, recheck staged bytes and rebuild receipts if any input changes. The proposed tag is `v0.2.0`; create it only after explicit approval and verification of its exact target.

## Approval and hosted CI sequence

1. Present local snapshot, source ZIP, complete artifact/proposed-Git inventories, since-Phase1D changes, license review, tests, screenshots, release notes and remaining limitations. Wait for approval.
2. After explicit approval to commit/push, stage only approved paths, verify the actual staged diff, create the approved commit and push the intended ref. Record the full resulting commit SHA. A commit SHA does not exist for this uncommitted candidate and must not be invented.
3. Inspect **hosted** `checks.yml` for that exact SHA: run conclusion, individual jobs/steps, source/artifact verification and retained artifacts. A local actionlint or Windows run does not prove GitHub Ubuntu CI passed. Resolve any failure before considering publication; record new SHAs if corrections are required.
4. Present that hosted-CI evidence before website publication. Obtain explicit publication/tag/release approval as appropriate; approval to push is not approval to deploy.
5. For an approved website publication, manually dispatch Pages on the approved ref with `publish=true` and `approved_sha=<full approved SHA>`. Its prepare job fails unless the supplied SHA equals the run's SHA. It re-runs verification, then downloads and re-verifies the same run's website/audit artifacts before upload. Branch changes cannot silently substitute another approved SHA.
6. Confirm the Pages job/URL and smoke-test manual measurements, camera permission/error states, tracking, exports, themes and project-subdirectory assets. Confirm Python controls show local-install guidance and make no localhost probes from the public origin. Never enable public-origin access on the local API.
7. Only with explicit approval, create the tag/GitHub release using [release notes](RELEASE_NOTES_v0.2.0.md) and the exact verified commit. Mark the GitHub release as a pre-release/experimental preview. Capture hosted run/deployment/tag URLs in the release record.

## Workflow review

`checks.yml` uses read-only repository permissions and `npm ci`; pinned Python3.12 requirements; scientific, media, tracking, mode, policy, Python and launcher tests; production build; existing browser suites; real microscopy/API acceptance; hosted-origin emulation; and final artifact verification. Artifacts upload only after preceding checks succeed. Browser outputs default to temporary paths, not public build inputs.

`pages.yml` remains manual-only with `publish=false` by default. Verification has read-only contents permission. Pages preparation/deployment permissions are scoped to their jobs. The deployment job depends on successful preparation and uses the `github-pages` environment. Repository Pages source/environment protection settings must be checked before publication; no setting is changed by this local preparation. Configure required reviewers if desired during the separately approved publication process.

Official workflow reference: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages . Existing actions remain pinned to their reviewed commit SHAs; no dependency update is implied by this preparation.

## Rollback and scientific limits

Retain the recoverable pre-release snapshot and previous published SHA. A rollback is a separately approved manual deployment of a verified prior tree, not a reason to skip policy checks. Preserve private user exports independently.

Neither mode claims biologically validated segmentation/tracking. Sparse references, visual overlays and synthetic tests establish limited implementation evidence, not universal accuracy, biological identity, clinical suitability or uncertainty estimates. [Windows setup](WINDOWS.md), [methods](SEGMENTATION.md), [tracking](TRACKING.md) and [educational guide](EDUCATION.md) explain scope and limits.

## Action runtime maintenance

The v0.2.0 verification run reported that pinned GitHub actions targeting deprecated Node 20 were forced to run under Node 24. They completed successfully. This is separate from the application’s configured Node 22.18 environment. Review upstream action changes and pin any future upgrades deliberately; do not silently change workflow revisions during publication.
