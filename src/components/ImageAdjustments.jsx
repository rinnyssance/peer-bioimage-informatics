import React, { useState } from "react";
import { DEFAULT_RECIPE } from "../display-recipe.js";

const PRESETS = {
  original: DEFAULT_RECIPE,
  grayscale: { ...DEFAULT_RECIPE, grayscale: true },
  contrast: { ...DEFAULT_RECIPE, contrast: 1.35 },
  inverted: { ...DEFAULT_RECIPE, invert: true },
};

export default function ImageAdjustments({
  recipe,
  onChange,
  compare,
  onCompare,
  onExport,
  live,
}) {
  const [undo, setUndo] = useState([]);
  const [redo, setRedo] = useState([]);
  function apply(next) {
    setUndo([...undo.slice(-29), recipe]);
    setRedo([]);
    onChange(next);
  }
  return (
    <details className="image-adjustments panel">
      <summary>Image adjustments</summary>
      <p className="fine">
        Display preview. Measurements and segmentation use the original pixels.
      </p>
      <label>
        Preset
        <select
          value=""
          onChange={(event) => apply(PRESETS[event.target.value])}
        >
          <option value="" disabled>
            Choose a starting preset
          </option>
          <option value="original">Original</option>
          <option value="grayscale">Grayscale</option>
          <option value="contrast">High contrast</option>
          <option value="inverted">Inverted</option>
        </select>
      </label>
      {["brightness", "contrast", "saturation"].map((key) => (
        <label key={key}>
          <span>
            {key[0].toUpperCase() + key.slice(1)}{" "}
            <output>{recipe[key].toFixed(2)}</output>
          </span>
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={recipe[key]}
            onChange={(event) =>
              apply({ ...recipe, [key]: Number(event.target.value) })
            }
          />
        </label>
      ))}
      <div className="button-row">
        <button
          aria-pressed={recipe.grayscale}
          onClick={() => apply({ ...recipe, grayscale: !recipe.grayscale })}
        >
          Grayscale
        </button>
        <button
          aria-pressed={recipe.invert}
          onClick={() => apply({ ...recipe, invert: !recipe.invert })}
        >
          Invert
        </button>
      </div>
      <label>
        Compare
        <select
          value={compare}
          aria-label="Compare"
          onChange={(event) => onCompare(event.target.value)}
        >
          <option value="processed">Adjusted preview</option>
          <option value="original">Original</option>
          {!live && <option value="split">Split · original left</option>}
        </select>
      </label>
      <div className="button-row">
        <button
          disabled={!undo.length}
          onClick={() => {
            setRedo([...redo, recipe]);
            onChange(undo.at(-1));
            setUndo(undo.slice(0, -1));
          }}
        >
          Undo adjustment
        </button>
        <button
          disabled={!redo.length}
          onClick={() => {
            setUndo([...undo, recipe]);
            onChange(redo.at(-1));
            setRedo(redo.slice(0, -1));
          }}
        >
          Redo adjustment
        </button>
        <button onClick={() => apply(DEFAULT_RECIPE)}>Reset</button>
        {onExport && (
          <button onClick={onExport}>Export derivative and recipe</button>
        )}
      </div>
    </details>
  );
}
