import { analyzeTrajectories, compareTrackingReference, simulatedTrajectory } from "./trajectories.js";

self.onmessage = ({ data: { rows, simulation, options, reference } }) => {
  try {
    const source = simulation ? simulatedTrajectory(simulation) : rows;
    const plots = analyzeTrajectories(source, simulation ? { ...options, calibration: null, fiducial: null } : options);
    const validation = reference && !simulation ? compareTrackingReference(rows, reference.points, reference.tolerance) : null;
    self.postMessage({ plots, validation });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
