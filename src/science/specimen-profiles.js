import { preparedSpecimen } from "../prepared-specimens.js";
import { checkSettings, WORKFLOWS } from "./workflows.js";

export const PROFILE_VERSION = 1;

const profiles = {
  "prepared-onion-epidermis": [
    "Plant tissue · elongated cells", "Compare the elongated, enclosed epidermal interiors between darker rectangular walls.",
    "Nuclear spots and wall gaps can create additional components. Review cropped ends and adjoining interiors.",
    { polarity: "bright", threshold: "adaptive", morphology: "close", fill: true, excludeEdge: true },
  ],
  "prepared-cheek-epithelium": [
    "Animal tissue · nucleus-region candidates", "Start with dark regions within the flattened buccal cell profiles.",
    "The circular field edge, dark pointer and overlapping cell outlines can dominate segmentation. Review nucleus-region candidates separately from whole-cell outlines.",
    { polarity: "dark", threshold: "adaptive", channel: "red", excludeEdge: true },
  ],
  "prepared-peripheral-blood": [
    "Animal tissue · individual profiles", "Inspect isolated round disc profiles and their central pallor separately from darker stained structures.",
    "Touching cells can merge, pale centers can form holes, and debris can resemble small cells. These masks supply no blood differential.",
    { polarity: "dark", threshold: "adaptive", fill: true, separation: "watershed", excludeEdge: true },
  ],
  "prepared-leaf-stomata": [
    "Plant tissue · pore candidates", "Review the darker pore within each paired guard-cell complex in this unstained brightfield field.",
    "Faint epidermal ridges and illumination gradients can resemble pores. A pore mask and a guard-cell pair describe different structures.",
    { polarity: "dark", threshold: "adaptive", background: "divide", excludeEdge: true },
  ],
  "prepared-onion-root-tip": [
    "Organized plant tissue · nuclear regions", "Compare darker rounded nuclear or chromosome regions in rows of meristematic cells.",
    "Walls, crowded nuclei and chromosome fragments can create similar responses. Check image evidence before scoring mitosis.",
    { polarity: "dark", threshold: "adaptive", separation: "watershed", excludeEdge: true },
  ],
  "prepared-bacterial-morphology": [
    "Individual microorganism · elongated profiles", "Compare separated stained rods with adjoining chains in the credited static field.",
    "Chains, clustered rods and the printed scale annotation can be detected together. Review boundaries and exclude the annotation during object review.",
    { channel: "red", polarity: "dark", threshold: "otsu", sigma: 0.5, excludeEdge: true },
  ],
  "prepared-paramecium": [
    "Individual microorganism · body outline", "Compare the elongated outline of each clearly resolved ciliate with the surrounding field.",
    "Internal detail, clipped organisms and low-contrast outlines can fragment a mask. Use Live Lab trajectory analysis for motion recorded over time.",
    { channel: "blue", polarity: "dark", threshold: "adaptive", morphology: "close", fill: true, excludeEdge: true },
  ],
  "prepared-skeletal-muscle": [
    "Animal tissue · elongated fibers", "Inspect orientation along the parallel fiber profiles in this teased preparation.",
    "Possible striations and darker internal details can split a fiber, and many profiles meet the frame. Keep edge-contact flags visible when reviewing alignments.",
    { channel: "green", polarity: "dark", threshold: "adaptive", morphology: "close", fill: true },
  ],
  "prepared-pollen": [
    "Plant material · irregular profiles", "Compare whole bright grain profiles against the darkfield background.",
    "Bright rims and darker centers can fragment one grain; touching grains can share a mask. Inspect watershed markers for over-splitting.",
    { polarity: "bright", threshold: "otsu", fill: true, separation: "watershed", excludeEdge: true },
  ],
  "prepared-plant-stem": [
    "Organized plant tissue · bundle candidates", "Review darker vascular bundle profiles within the transverse maize section.",
    "Ground tissue, the stem outline and the illustrated scale bar may produce candidates. Exclude the bar explicitly before bundle statistics.",
    { channel: "red", polarity: "dark", threshold: "adaptive", morphology: "close", excludeEdge: true },
  ],
};

export function specimenProfile(image) {
  const specimen = preparedSpecimen(image?.id);
  if (!specimen || image.encoded_sha256 !== specimen.sha256 || !Object.hasOwn(profiles, specimen.id)) return null;
  const [category, target, review, settings] = profiles[specimen.id];
  return {
    id: specimen.id, version: PROFILE_VERSION, specimen, category, target, review,
    settings: checkSettings({ ...WORKFLOWS.objects, ...settings }),
  };
}
