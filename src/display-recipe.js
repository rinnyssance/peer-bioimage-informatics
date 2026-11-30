export const DEFAULT_RECIPE = Object.freeze({
  version: 1,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  grayscale: false,
  invert: false,
});

export function validateDisplayRecipe(recipe) {
  if (recipe === undefined) return DEFAULT_RECIPE;
  if (!recipe || recipe.version !== 1)
    throw new Error("Unsupported display recipe.");
  for (const name of ["brightness", "contrast", "saturation"]) {
    if (
      !Number.isFinite(recipe[name]) ||
      recipe[name] < 0 ||
      recipe[name] > 2
    ) {
      throw new Error("Invalid display adjustment.");
    }
  }
  if (
    typeof recipe.grayscale !== "boolean" ||
    typeof recipe.invert !== "boolean"
  ) {
    throw new Error("Invalid display adjustment.");
  }
  const { version, brightness, contrast, saturation, grayscale, invert } =
    recipe;
  return { version, brightness, contrast, saturation, grayscale, invert };
}

export function displayFilter({
  brightness,
  contrast,
  saturation,
  grayscale,
  invert,
}) {
  return `brightness(${brightness}) contrast(${contrast}) saturate(${saturation}) grayscale(${Number(grayscale)}) invert(${Number(invert)})`;
}
