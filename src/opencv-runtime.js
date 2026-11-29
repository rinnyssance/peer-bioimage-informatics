import cvModule from "@techstark/opencv-js";
export async function initialize() {
  // Emscripten 4.12 has a self-resolving legacy thenable. Never await it or
  // return it directly from an async function. Keep it behind a plain wrapper.
  const cv = cvModule instanceof Promise ? await cvModule : cvModule;
  if (!cv?.Mat)
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () =>
          reject(
            new Error("OpenCV initialization timed out. Reload to retry."),
          ),
        60000,
      );
      cv.onRuntimeInitialized = () => {
        clearTimeout(timeout);
        resolve();
      };
      cv.onAbort = (reason) => {
        clearTimeout(timeout);
        reject(new Error(String(reason)));
      };
    });
  if (!cv?.Mat) throw new Error("OpenCV is unavailable.");
  return { cv };
}
