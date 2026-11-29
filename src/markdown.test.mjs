import test from "node:test";
import assert from "node:assert/strict";
import { markdown } from "./markdown.js";
test("bundled document tables, ordered lists and code fences retain their structure", () => {
  const result = markdown(
    '# Title\n\n| Feature | Unit |\n| --- | --- |\n| Length | px |\n\n1. Preserve\n2. Measure\n\n```python\nprint("<sample>")\n```',
    "./research/",
  );
  assert.match(result, /<thead><tr><th scope="col">Feature/);
  assert.match(result, /<td>px<\/td>/);
  assert.match(result, /<ol start="1"><li>Preserve<\/li><li>Measure/);
  assert.match(result, /print\(&quot;&lt;sample&gt;&quot;\)/);
});
test("relative research paths resolve against the supplied base without changing external citations", () => {
  const result = markdown(
    "[Protocol](collection/PROTOCOL.md) ![Nuclei](collection/annotated_nuclei.png) [Paper](https://doi.org/example)",
    "/peer/research/",
  );
  assert.match(result, /href="\/peer\/research\/collection\/PROTOCOL.md"/);
  assert.match(
    result,
    /src="\/peer\/research\/collection\/annotated_nuclei.png"/,
  );
  assert.match(result, /href="https:\/\/doi.org\/example"/);
});
test("raw HTML and executable or protocol-relative link schemes cannot become markup", () => {
  const result = markdown(
    "<script>alert(1)</script> [bad](javascript:alert) ![bad](data:text/html,bad) [bad](//example.test)",
    "./research/",
  );
  assert.ok(!result.includes("<script>"));
  assert.ok(!result.includes('href="javascript:'));
  assert.ok(!result.includes('src="data:'));
  assert.ok(!result.includes('href="//'));
  assert.match(result, /&lt;script&gt;/);
});
test("document headings and internal anchors are scoped separately from application hash routes", () => {
  const result = markdown("## Calibration\n\n[Jump](#calibration)", "./", {
    prefix: "protocol",
    headingOffset: 1,
  });
  assert.match(result, /<h3 id="protocol-calibration"/);
  assert.match(result, /data-doc-anchor="protocol-calibration"/);
});
