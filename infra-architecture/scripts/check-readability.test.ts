import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import {
  bboxOfPath,
  type Cell,
  extractGeometry,
  type Finding,
  parseDrawio,
  parsePolyline,
  parseTranslate,
  pointInRect,
  run,
  segCrossesBorder,
  segEntersRect,
  segIntersect,
} from "./check-readability.ts";

// ---- geometry primitives -------------------------------------------------

test("segIntersect: transversal crossing", () => {
  expect(
    segIntersect(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: -5 },
      {
        x: 5,
        y: 5,
      },
    ),
  ).toStrictEqual("cross");
});

test("segIntersect: collinear overlap", () => {
  expect(
    segIntersect(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 0 },
      {
        x: 15,
        y: 0,
      },
    ),
  ).toStrictEqual("collinear-overlap");
});

test("segIntersect: collinear but disjoint", () => {
  expect(
    segIntersect(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      {
        x: 30,
        y: 0,
      },
    ),
  ).toStrictEqual("none");
});

test("segIntersect: parallel non-collinear", () => {
  expect(
    segIntersect(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 5 },
      {
        x: 10,
        y: 5,
      },
    ),
  ).toStrictEqual("none");
});

test("segEntersRect: passes through interior", () => {
  const rect = { x: 0, y: 0, w: 10, h: 10 };
  expect(segEntersRect({ x: 5, y: -5 }, { x: 5, y: 15 }, rect)).toStrictEqual(
    true,
  );
});

test("segEntersRect: fully outside", () => {
  const rect = { x: 0, y: 0, w: 10, h: 10 };
  expect(segEntersRect({ x: 20, y: 20 }, { x: 30, y: 30 }, rect)).toStrictEqual(
    false,
  );
});

test("segEntersRect: grazing the border is not entering (INSET)", () => {
  const rect = { x: 0, y: 0, w: 10, h: 10 };
  // y=0 ちょうどの線は内側マージン (INSET) の外なので貫通扱いにしない。
  expect(segEntersRect({ x: -5, y: 0 }, { x: 15, y: 0 }, rect)).toStrictEqual(
    false,
  );
});

test("segCrossesBorder: counts entry and exit edges", () => {
  const rect = { x: 0, y: 0, w: 10, h: 10 };
  expect(
    segCrossesBorder({ x: 5, y: -5 }, { x: 5, y: 15 }, rect),
  ).toStrictEqual(2);
});

test("pointInRect", () => {
  const rect = { x: 0, y: 0, w: 10, h: 10 };
  expect(pointInRect({ x: 5, y: 5 }, rect)).toStrictEqual(true);
  expect(pointInRect({ x: 15, y: 5 }, rect)).toStrictEqual(false);
});

// ---- parsing -------------------------------------------------------------

test("parseTranslate: two args and one arg", () => {
  expect(parseTranslate("translate(0.5,0.5)")).toStrictEqual({
    x: 0.5,
    y: 0.5,
  });
  expect(parseTranslate("translate(3)")).toStrictEqual({ x: 3, y: 0 });
});

test("parsePolyline: M/L vertices with offset", () => {
  const pts = parsePolyline("M 100 20 L 400 20 L 400 213.63", { x: 0, y: 0 });
  expect(pts).toStrictEqual([
    { x: 100, y: 20 },
    { x: 400, y: 20 },
    { x: 400, y: 213.63 },
  ]);
});

test("bboxOfPath: closed rectangle path", () => {
  const r = bboxOfPath("M 40 240 L 118 240 L 118 318 L 40 318 Z", {
    x: 0,
    y: 0,
  });
  expect(r).toStrictEqual({ x: 40, y: 240, w: 78, h: 78 });
});

test("parseDrawio: classifies edge / node / group", () => {
  const xml = `
    <root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="vpc" style="container=1;shape=mxgraph.aws4.group;grIcon=mxgraph.aws4.group_vpc;" vertex="1" parent="1"><mxGeometry/></mxCell>
      <mxCell id="ec2" style="shape=mxgraph.aws4.resourceIcon;" vertex="1" parent="vpc"><mxGeometry/></mxCell>
      <mxCell id="rds" style="shape=mxgraph.aws4.resourceIcon;" vertex="1" parent="1"><mxGeometry/></mxCell>
      <mxCell id="e1" edge="1" source="ec2" target="rds" parent="1"><mxGeometry/></mxCell>
    </root>`;
  const cells = parseDrawio(xml);
  expect(cells.get("vpc")?.kind).toStrictEqual("group"); // container=1
  expect(cells.get("ec2")?.kind).toStrictEqual("node");
  expect(cells.get("rds")?.kind).toStrictEqual("node");
  const e1 = cells.get("e1");
  expect(e1?.kind).toStrictEqual("edge");
  expect(e1?.source).toStrictEqual("ec2");
  expect(e1?.target).toStrictEqual("rds");
  // root cells (0, 1) are not tracked as vertices/edges
  expect(cells.has("0")).toStrictEqual(false);
});

test("parseDrawio: vertex with children is treated as a group", () => {
  const xml = `
    <root>
      <mxCell id="1" parent="0"/>
      <mxCell id="band" style="rounded=0;" vertex="1" parent="1"><mxGeometry/></mxCell>
      <mxCell id="child" style="shape=mxgraph.aws4.resourceIcon;" vertex="1" parent="band"><mxGeometry/></mxCell>
    </root>`;
  const cells = parseDrawio(xml);
  // band は container 指定が無くても、子を持つので枠とみなす。
  expect(cells.get("band")?.kind).toStrictEqual("group");
  expect(cells.get("child")?.kind).toStrictEqual("node");
});

// ---- integration over real drawio export fixtures ------------------------

async function findingsFor(name: string): Promise<Finding[]> {
  const xml = await Bun.file(
    new URL(`./testdata/${name}.drawio`, import.meta.url),
  ).text();
  const svg = await Bun.file(
    new URL(`./testdata/${name}.svg`, import.meta.url),
  ).text();
  const cells: Map<string, Cell> = parseDrawio(xml);
  const { rects, polylines } = extractGeometry(svg, cells);
  return run(cells, rects, polylines, "legend");
}

function countByCheck(findings: Finding[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of findings) {
    out[f.check] = (out[f.check] ?? 0) + 1;
  }
  return out;
}

test("integration: clean diagram has no findings", async () => {
  const findings = await findingsFor("clean");
  expect(findings).toStrictEqual([]);
});

test("integration: bad diagram fires all four checks", async () => {
  const findings = await findingsFor("bad");
  const errors = findings.filter((f) => f.severity === "error");
  const warns = findings.filter((f) => f.severity === "warn");
  expect(errors.length).toStrictEqual(5);
  expect(warns.length).toStrictEqual(0);
  expect(countByCheck(errors)).toStrictEqual({
    overlaps: 1, // e_ab1 と e_ab2 の共線重なり
    "legend-hits": 1, // e_cd が凡例を横切る
    "node-cross": 2, // e_ab1 / e_ab2 が mid を貫く
    "group-cross": 1, // e_ef が vpc を貫く
  });
});

// ---- CLI -----------------------------------------------------------------

const scriptsDir = fileURLToPath(new URL(".", import.meta.url));

function cli(...args: string[]) {
  const r = Bun.spawnSync([
    process.execPath,
    `--cwd=${scriptsDir}`,
    "check-readability.ts",
    ...args,
  ]);
  return {
    exitCode: r.exitCode,
    stdout: r.stdout.toString(),
    stderr: r.stderr.toString(),
  };
}

test("cli: accepts --option=value", () => {
  const r = cli(
    `--drawio=${scriptsDir}testdata/clean.drawio`,
    `--svg=${scriptsDir}testdata/clean.svg`,
  );
  expect(r).toStrictEqual({
    exitCode: 0,
    stdout: "OK: 見やすさの幾何チェックで指摘なし\n",
    stderr: "",
  });
});

test.each(["--drawio", "--svg"])("cli: rejects a relative %s path", (flag) => {
  const paths: Record<string, string> = {
    "--drawio": `${scriptsDir}testdata/clean.drawio`,
    "--svg": `${scriptsDir}testdata/clean.svg`,
  };
  paths[flag] = "testdata/clean.svg";
  const r = cli(...Object.entries(paths).flat());
  expect(r.exitCode).toStrictEqual(2);
  expect(r.stdout).toStrictEqual("");
  expect(r.stderr).toStartWith(`error: ${flag} must be an absolute path`);
});

test.each([[["--legend-id="]], [["--legend-id", ""]], [["--legend-id"]]])(
  "cli: rejects an empty legend id (%j)",
  (legend) => {
    const r = cli(
      `--drawio=${scriptsDir}testdata/clean.drawio`,
      `--svg=${scriptsDir}testdata/clean.svg`,
      ...legend,
    );
    expect(r.exitCode).toStrictEqual(2);
    expect(r.stdout).toStrictEqual("");
    expect(r.stderr).toStartWith("error: usage:");
  },
);
