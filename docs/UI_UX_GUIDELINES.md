# Precision Laboratory

## Audit before implementation

Reviewed 3519342 by reading routes, controls, error handling and browser scenarios and inspecting Chromium captures of the onion field. This is a heuristic review. No participants were recruited.

| Surface | First-session obstacle | Existing safeguard or next improvement |
|---|---|---|
| Navigation and Help | Camera, upload and prepared images are separated. The sample makes it easy to skip choosing a source. | Keep routes and offer a restartable introduction. Explain Darkroom. |
| Research Workspace | Warm serif headings, botanical ornament, tinted tables and bright selected blocks compete with the specimen. Canvas says original pixels even with adjustments. | Keep panels and original view. Label alternate displays. |
| Calibration and ruler | Pixel size requires prior knowledge. Keyboard endpoints and notes sit below the fold. | Explain scale provenance and direct users to the endpoint form. Keep Undo point. |
| Library and prepared slides | Useful activities and credits are buried in Specimen notes. Canvas incorrectly calls prepared slides local uploads. | Surface catalog guidance and retain licenses. Distinguish saving media from saving a session. |
| Records and spreadsheet | Empty plots give little direction. Filtered rows may be mistaken for lost records. | Keep filter reset and show how to populate results. Distinguish row counts from organisms. |
| Segment active image | Engine requirements and sensitivity to debris are difficult to anticipate. | Explain starting checks and local recovery near controls. |
| Scientific workflow | Analysis updates automatically. Threshold direction, preprocessing and effects of changing settings on edits need explanation. | Keep advanced disclosure, profile presets and worker. Explain candidates and reset. |
| Object review, evidence and grouping | Counts and clusters can suggest confirmed identities. | Explain selection, shape descriptors, exploratory similarity and manual review. Keep edit history. |
| Validation | A novice may compare against their own automatic mask. | Explain independent references and agreement. |
| Live Lab, capture and recording | Device permission precedes useful device names. Storage can fail independently of capture. | Keep explicit start, capture status and download fallback. Explain focusing and saving. |
| Tracking, live segmentation and trajectory analysis | A path can bridge ambiguous candidates. MSD assumes meaningful time and distance scales. | Explain identity uncertainty and review before saving. |
| Creative Lab, Export Studio | Display recipes and exported rendered copies can be confused with raw pixels or restorable data. | Label display changes and explain session versus CSV. |
| Sketchbook and docked sketch | Drawing marks resemble reference annotations. | Explain independent sketches and preserve drawing colors. |
| Sources, protocol and feedback | Guidance is separated from controls. Feedback may contain sensitive details. | Keep detailed references, give local hints and remind users to omit identifiers. |
| Recovery and imports | Format and size messages give limits without a recovery path. | Keep draft recovery and replacement prompts. Explain safe conversion and export retries. |

## Design decisions

Keep the route list, tool rail, central image, inspector and measurement drawer. Inter and Spline Sans Mono ship with Peer and work offline. Use the former for instructions and the latter with tabular digits for values. New controls should reuse the existing outline icons and have visible text or an accessible name. Aim for 36 px controls and 40 px touch targets. Maintain a visible keyboard focus ring, an explicit current state and reduced-motion support.

Use `src/precision.css` for theme tokens and common component states. Existing `--paper`, `--white`, `--ink` and `--copper` references mean application, panel, foreground and accent. Darkroom uses a matte charcoal surround. Ivory uses cool neutral surfaces and darker accent text. Use saturated orange sparingly for an action, a current step or an underline. Preserve specimen and drawing colors. Darkroom has no optical effect.

### Contrast checks

Computed using sRGB relative luminance. Target 4.5 to 1 for normal text and 3 to 1 for essential control edges. The lightest orange is a fill with dark text. Orange text on white would be hard to read.

| Pair | Ivory | Darkroom |
|---|---:|---:|
| Text on panel | 15.77 | 14.52 |
| Secondary text on workspace (Ivory) or raised control (Darkroom) | 5.79 | 6.03 |
| Accent text on selected surface | 5.82 | 5.32 |
| Primary label on orange | 7.16 | 7.16 |
| Input edge against workspace (Ivory) or raised control (Darkroom) | 3.07 | 3.40 |

### Interaction and interpretation

- Offer **Quick start** without opening a dialog automatically. Use the normal replacement confirmation for the guided slide. End guide dismisses prompts. To repeat, save work and restart from Quick start. The guide opens a fresh onion field.
- Keep manual measurements in acquisition coordinates. Use a verified reference from the same image and imaging configuration. An uncalibrated length is in pixels. A calibrated length uses µm. Earlier rows retain their original scale.
- **Intensity display** applies an optional sequential ramp to the original decoded RGB luma. The index is the nearest integer to 0.2126 R + 0.7152 G + 0.0722 B. DN means digital number in the decoded 0–255 range. These values do not establish absolute light intensity or concentration. Color is never evidence of specimen identity.
- Magma is the first optional map. Magma, Viridis and Cividis are five-stop sRGB approximations, with the same 256 entries in the legend and preview. For exact values use the original data. Rendering works in cancellable strips. Choose Standard view to cancel and return to display settings. The original view clears the map. Maps bypass display adjustments and split comparison. Only the viewer receives the alternate canvas. Analysis, calibration, session files and downloads keep their existing inputs.
- **Scientific workflow** recomputes proposals automatically. Start with a matching prepared profile when available. Advanced controls explain thresholding, object separation and filtering. Reset analysis parameters restores General candidates and leaves calibration alone. Corrections lock parameter changes. Export the scientific session before closing. Compare experimental masks against independent reference annotations. Neither review nor a high overlap score validates a biological interpretation.
- Use **Live Lab** to authorize a camera, focus and capture. Verify the Library save. Export a copy if storage is unavailable. With live segmentation, pause to inspect sampled frames and save a run. Gaps, crossings and abrupt movement can break identity. Recording and a sampled analysis are separate records.
- Use CSV for tabular exchange and the corresponding session download for reopening. Browser download creation cannot confirm that a file was ultimately saved. Check the downloaded file before leaving.

## Before and after

Chromium at 1440 × 960. [Onion epidermis high power.jpg](https://commons.wikimedia.org/wiki/File:Onion_epidermis_high_power.jpg) by Mccloughlin, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original slide is scaled for viewing.

| Theme | Before | After |
|---|---|---|
| Ivory | [Original Workspace](ui/before-ivory.png) | [Refined Workspace](ui/after-ivory.png) |
| Darkroom | [Original Workspace](ui/before-darkroom.png) | [Refined Workspace](ui/after-darkroom.png) |

## Verification record

Automated checks run during this sprint in Chromium on Linux. The React theme assertion now checks the new Darkroom RGB values. The tests exercise functionality and scientific data handling. They cannot establish scientific accuracy.

| Automated check | Coverage and result |
|---|---|
| Production build and release policy | Passed isolated build and artifact allowlist checks. |
| Node and Python | 16 Node test files and 12 Python tests passed, including session integrity, tracking and segmentation logic. |
| Phase 1A, Phase 1C and React browser suites | Passed upload, invalid-file recovery, large image round trip, calibration, keyboard endpoints, notes, records, historical scales, CSV scopes, storage failure, session reopening and responsive layouts. |
| Hosted Web and scientific browser suites | Passed prepared fields and profiles for all ten slides, browser segmentation, review, edit and undo, independent-reference workflow, session replay, grouping, Creative Lab, Sketchbook and Library reopening. |
| Live Lab and tracking browser suites | Passed simulated camera selection, preview, permission errors, disconnect, capture, recording, measurement transfer, tracking, loss reporting and exports. |
| Local boundary suite | Passed on the licensed CTC image using the Python engine, including six views, mask selection, opacity and responsive checks. Used system FFmpeg for Playwright recording. |
| Precision browser test | Passed reopening the guide, keyboard dismissal, mapped preview changes, restoration of the original canvas, a 50 px readout before and during Magma, note and export actions, and no document overflow at 390 and 810 px. |
| Accessibility | axe-core 4.14.1 reported no violations for the WCAG 2 A, AA and 2.1 AA rule tags in the tested resting states of Workspace, Live Lab, Library, Analysis, Records, Creative Lab, Sketchbook, Help, Sources, Export Studio and Feedback in both themes. This covers selected states and rules only. |

Run `npm ci`, `npm run build`, then the browser scripts in package.json. Run `node tests/precision.mjs` for the guide and display checks. Set `AXE_PATH` to a local axe.min.js to include accessibility checks. Set `PEER_CHROME_PATH` for system Chromium. Pass the argument `after` to refresh the two after screenshots. Baselines are from commit 3519342.

**Manual review.** Inspected route and component code, compared rendered Workspace screenshots and checked contrast calculations. No live participants, physical camera, screen reader or clinical samples were used for manual validation.

**Outstanding checks.** The dedicated live-segmentation browser suite requires a real recording via `PEER_MICROSCOPY_VIDEO`. No such recording was available. Run this separately with a consented recording. Test camera permissions and reconnect on actual hardware, tablet touch and keyboard-only use, magnification, screen-reader announcements and low-memory behavior on large fields. Some scientific graphics and freehand drawing still require direct spatial interaction.

**Independent usability study.** Ask a novice, educator and experienced microscopist to open a slide, explain the current units, measure and annotate a complete span, recover from a misplaced endpoint, compare automatic outlines with a reference, and reopen their saved work. Record unprompted completion, requests for help, navigation errors and confusion between display and data. Repeat with camera capture and tracking on supported equipment. No participant outcomes have been collected.
