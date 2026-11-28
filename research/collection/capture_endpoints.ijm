// Original Peer macro. Uses ImageJ's documented getLine() API.
// Open the original DNA TIFF before running. This creates a NEW human session.
if (nImages == 0) exit("Open the original DNA TIFF first.");
if (getWidth()!=512 || getHeight()!=512) exit("Use the original 512 x 512 example image.");
if (getTitle()!="AS_09125_050116030001_D03f00d0.tif") exit("Open the source TIFF with its original filename.");
observer = getString("Your name or observer ID (record your own work):", "");
if (observer == "") exit("An observer ID is required.");
if (indexOf(observer, ",")>=0 || indexOf(observer, "\n")>=0) exit("Use an observer ID without commas or newlines.");
session = getString("New session ID, such as human_01:", "human_01");
if (session == "" || indexOf(session, ",")>=0 || indexOf(session, "\n")>=0) exit("Use a session ID without commas or newlines.");
run("Set Scale...", "distance=0 known=0 pixel=1 unit=pixel");
setTool("line");
csv = "measurement_id,image_id,cell_id,measurement_type,x1_px,y1_px,x2_px,y2_px,observer,session_id,distance_px\n";
for (i=1; i<=5; i++) {
    id = "N0" + i;
    for (j=0; j<2; j++) {
        kind = "LENGTH";
        if (j==1) kind="WIDTH";
        run("Select None");
        waitForUser(id + " " + kind, "Draw a straight line on the original image using the protocol, then click OK. Cancel stops this session.");
        if (selectionType()!=5) exit("A straight-line selection is required. No file was saved.");
        getLine(x1, y1, x2, y2, lineWidth);
        distance = sqrt((x2-x1)*(x2-x1)+(y2-y1)*(y2-y1));
        if (distance<=0) exit("Zero-length line. No file was saved.");
        csv += session + "_" + id + "_" + kind + ",examplehuman_D03f00_d0," + id + "," + kind + "," + x1 + "," + y1 + "," + x2 + "," + y2 + "," + observer + "," + session + "," + distance + "\n";
    }
}
target = File.saveDialog("Save NEW measurements separately from the demonstration", session + "_endpoints.csv");
if (target == "") exit("Canceled; no file saved.");
File.saveString(csv, target);
print("Saved human endpoint session: " + target);
