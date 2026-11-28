// Independent geometry reference using ImageJ's own Line ROI implementation.
// Usage: java -cp path/to/ij.jar collection/VerifyImageJ.java
import ij.ImagePlus;
import ij.IJ;
import ij.gui.Line;
import ij.process.ByteProcessor;
import java.nio.file.*;
import java.util.*;

class VerifyImageJ {
    public static void main(String[] args) throws Exception {
        var rows = Files.readAllLines(Path.of("collection/results/demo_measurements.csv"));
        var headers = Arrays.asList(rows.get(0).split(",", -1));
        var image = new ImagePlus("pixel geometry reference", new ByteProcessor(512, 512));
        var results = new ArrayList<String>();
        results.add("measurement_id,peer_distance_px,imagej_distance_px,absolute_difference_px,imagej_version");
        for (String row : rows.subList(1, rows.size())) {
            var values = row.split(",", -1);
            double x1 = Double.parseDouble(values[headers.indexOf("x1_px")]);
            double y1 = Double.parseDouble(values[headers.indexOf("y1_px")]);
            double x2 = Double.parseDouble(values[headers.indexOf("x2_px")]);
            double y2 = Double.parseDouble(values[headers.indexOf("y2_px")]);
            double peer = Double.parseDouble(values[headers.indexOf("distance_px")]);
            Line line = new Line(x1, y1, x2, y2);
            image.setRoi(line);
            double reference = line.getLength();
            double difference = Math.abs(peer - reference);
            if (difference > 1e-9) throw new AssertionError("Geometry mismatch");
            results.add(values[headers.indexOf("measurement_id")] + "," + peer + "," + reference + "," + difference + "," + IJ.getVersion());
        }
        Files.write(Path.of("collection/results/imagej_geometry_comparison.csv"), results);
        System.out.println("ImageJ " + IJ.getVersion() + ": " + (rows.size()-1) + " endpoint distances agree within 1e-9 px.");
    }
}
