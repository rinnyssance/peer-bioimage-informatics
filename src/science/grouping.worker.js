import { groupCandidates } from "./grouping.js";

self.onmessage = ({ data: { objects, features, count } }) => {
  try {
    self.postMessage({ result: groupCandidates(objects, features, count) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
