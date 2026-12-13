# Peer Sunday pilot

The Creative Lab, Sketchbook, and Export Studio sit alongside Peer's microscopy workspaces. Creative Display edits stay separate from measurements, calibration, session history and segmentation inputs. Use the original image and session for scientific review. Creative PNG exports may downsample the display derivative to a maximum edge of 2400 pixels.

## Pilot walkthrough

1. Open an existing specimen or the credited ExampleHuman worked example from Library.
2. In Creative Lab, choose a preset or change brightness, contrast, saturation or hue. Compare Original and Edited. The intensity histogram describes the original source.
3. Open Sketchbook Studio to draw alongside the current specimen. The Workspace and Live Lab also have a Sketchbook dock. Sketch edits carry across views for the current browser tab. Choose **Save Sketch** to keep an editable local copy in Library. Library can reopen or download the versioned sketch JSON. A saved sketch can include a reference to the source but does not contain its original media bytes.
4. Use Export Studio to download an original image, measurements CSV, session JSON, creative share card, standalone drawing or still specimen-and-sketch composition. Exports label creative and observational content. Camera recordings remain in Live Lab and Library.
5. The optional feedback form prepares a local JSON download for voluntary sharing.

## Stitch review

The two Diatom-Inspired Design System v2.0.0 files are identical. The original pilot used these palettes. The current Precision Laboratory themes keep local fonts, compact controls, image-led workspaces and Creative Display labeling. See [UI guidelines](UI_UX_GUIDELINES.md).

| Approved screen family | Implemented behavior |
| --- | --- |
| Creative Lab Ivory and Darkroom | One themed set of preset, original/edited and adjustment controls |
| Live Microscopy and Live Lab docked Sketchbook | The existing camera, recording and analysis controls and a drawing dock on the same page |
| Scientific Analysis and Analyze floating Sketchbook | Existing datasets and scientific workflows, with the drawing panel available in Analysis and Research Workspace |
| Sketchbook Studio | Pointer drawing, five instruments, color, opacity, width, paper, undo and redo, Library save, PNG export |
| Specimen Library | Existing specimen and media flows plus editable sketch entries |
| Scientific and creative export and creative share card | Original science files and clearly labeled creative still exports |
| Pilot feedback | Optional questions and a local download |

The six older research, records, guidance and fluorescence mockups were used as workflow references. HTML, screenshots, a standalone fluorescence illustration of unverified provenance and remote images in the ZIP are excluded. The screenshots reference Tailwind CDN, Google Fonts remote CSS and Google-hosted images, including placeholder content and static camera, scale, region and feedback states. Peer continues to use its existing documented microscopy examples, real camera state and calculated candidate data. Material Symbols and JetBrains Mono referenced by some HTML files were omitted. The design system names Inter, Newsreader and Spline Sans Mono.

## Font sources and licensing

The original font files were sourced from Google Fonts tree `4662aa00aa3cbe69de11428b65ead922c2ab9683`. Each is included under the SIL Open Font License 1.1 with its upstream notice.

- [Inter source](https://github.com/google/fonts/tree/4662aa00aa3cbe69de11428b65ead922c2ab9683/ofl/inter)
- [Newsreader source](https://github.com/google/fonts/tree/4662aa00aa3cbe69de11428b65ead922c2ab9683/ofl/newsreader)
- [Spline Sans Mono source](https://github.com/google/fonts/tree/4662aa00aa3cbe69de11428b65ead922c2ab9683/ofl/splinesansmono)

The production build stages only reviewed paths. It includes the font notices and Vite's three reviewed, content-hashed font assets. Sketches, downloaded feedback and specimen media collected by the user stay outside the release inputs.

## Follow-up work

Narration, advanced drawing tools, trace layers, composited recording, a movable floating window, annotated scientific publication layouts and centralized feedback collection remain future work. Current segmentation and tracking remain experimental. Drawings and Creative Display exports are for visual exploration.
