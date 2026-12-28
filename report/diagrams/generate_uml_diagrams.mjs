// Deterministic UML 2.5 class diagram generator for Chapter 3 (Figures 3.3 - 3.8).
// Outputs:
//   - report/diagrams/<name>.puml
//   - report/diagrams/<name>.drawio
//   - report/figures/<name>.svg
//   - report/diagrams/_tmp_render/<name>.html + .meta.json (for headless Edge rasterization)
// Run with --svg-only to build sources inside sandbox, then run render_uml_pngs.ps1 or --png-only.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_DIR = path.resolve(__dirname, "..");
const DIAGRAMS_DIR = path.join(REPORT_DIR, "diagrams");
const FIGURES_DIR = path.join(REPORT_DIR, "figures");
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const TMP_HTML_DIR = path.join(DIAGRAMS_DIR, "_tmp_render");

const args = new Set(process.argv.slice(2));
const SVG_ONLY = args.has("--svg-only");
const PNG_ONLY = args.has("--png-only");

fs.mkdirSync(DIAGRAMS_DIR, { recursive: true });
fs.mkdirSync(FIGURES_DIR, { recursive: true });
fs.mkdirSync(TMP_HTML_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Palette (clean academic UML 2.5)
// ---------------------------------------------------------------------------
const COLORS = {
  classStroke: "#1f2937",
  classHeaderBg: "#f8fafc",
  classBodyBg: "#ffffff",
  abstractStroke: "#1e3a8a",
  abstractHeaderBg: "#eff6ff",
  abstractBodyBg: "#ffffff",
  interfaceStroke: "#0f766e",
  interfaceHeaderBg: "#f0fdfa",
  interfaceBodyBg: "#ffffff",
  exStroke: "#991b1b",
  exHeaderBg: "#fef2f2",
  exBodyBg: "#ffffff",
  genLine: "#1e3a8a",
  exGenLine: "#991b1b",
  realLine: "#0f766e",
  compLine: "#111827",
  aggrLine: "#111827",
  assocLine: "#1f2937",
  depLine: "#9a3412",
  exDepLine: "#374151",
  text: "#111827",
};

const FONT_SIZE_NAME = 13.5;
const FONT_SIZE_STEREO = 10.5;
const FONT_SIZE_MEMBER = 11.0;
const FONT_SIZE_MULT = 11.2;
const CHAR_W_MONO = 6.26;
const CHAR_W_TITLE = 8.15;
const CHAR_W_STEREO = 6.2;
const PAD_X = 12;
const PAD_Y = 6.5;
const LINE_H_MEMBER = 15.2;

function escapeXml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function normMember(m) {
  if (typeof m === "string") return { text: m, isStatic: false, isAbstract: false };
  return { text: m.text, isStatic: Boolean(m.isStatic), isAbstract: Boolean(m.isAbstract) };
}

function measureNode(node) {
  const attrs = (node.attrs ?? []).map(normMember);
  const methods = (node.methods ?? []).map(normMember);
  const isInterface = node.kind === "interface";

  let maxW = node.name.length * CHAR_W_TITLE + (node.kind === "abstract" ? 12 : 8);
  if (node.kind === "interface" || node.kind === "abstract") {
    const sw = (`«${node.kind}»`).length * CHAR_W_STEREO + 10;
    if (sw > maxW) maxW = sw;
  }
  for (const m of [...attrs, ...methods]) {
    const mw = m.text.length * CHAR_W_MONO + 2;
    if (mw > maxW) maxW = mw;
  }
  const w = Math.max(node.minW ?? 128, Math.ceil(maxW + PAD_X * 2));

  const headerH = node.kind === "interface" || node.kind === "abstract" ? 39 : 27;
  let attrsH = 0;
  let methodsH = 0;
  if (isInterface) {
    methodsH = Math.max(22, methods.length * LINE_H_MEMBER + PAD_Y * 2);
  } else {
    attrsH = attrs.length === 0 ? 16 : attrs.length * LINE_H_MEMBER + PAD_Y * 2;
    methodsH = methods.length === 0 ? 16 : methods.length * LINE_H_MEMBER + PAD_Y * 2;
  }
  const h = headerH + attrsH + methodsH;
  return { ...node, attrs, methods, w, h, headerH, attrsH, methodsH, isInterface };
}

function setNodePos(n, x, y) {
  n.x = Math.round(x);
  n.y = Math.round(y);
  n.cx = n.x + n.w / 2;
  n.cy = n.y + n.h / 2;
  n.left = n.x;
  n.right = n.x + n.w;
  n.top = n.y;
  n.bottom = n.y + n.h;
}

function shiftNodeX(n, newCx) {
  setNodePos(n, n.x + (newCx - n.cx), n.y);
}

function shiftNodeY(n, newY) {
  setNodePos(n, n.x, newY);
}

function getColors(node) {
  if (node.theme === "exception") {
    return { stroke: COLORS.exStroke, headerBg: COLORS.exHeaderBg, bodyBg: COLORS.exBodyBg };
  }
  if (node.kind === "abstract") {
    return { stroke: COLORS.abstractStroke, headerBg: COLORS.abstractHeaderBg, bodyBg: COLORS.abstractBodyBg };
  }
  if (node.kind === "interface") {
    return { stroke: COLORS.interfaceStroke, headerBg: COLORS.interfaceHeaderBg, bodyBg: COLORS.interfaceBodyBg };
  }
  return { stroke: COLORS.classStroke, headerBg: COLORS.classHeaderBg, bodyBg: COLORS.classBodyBg };
}

function unitVec(p1, p2) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

function renderMarker(type, tip, prev, color) {
  const [ux, uy] = unitVec(prev, tip);
  const px = -uy;
  const py = ux;

  if (type === "triangle") {
    const len = 13;
    const hw = 6.8;
    const bx = tip[0] - ux * len;
    const by = tip[1] - uy * len;
    const p1 = `${(bx + px * hw).toFixed(1)},${(by + py * hw).toFixed(1)}`;
    const p2 = `${(bx - px * hw).toFixed(1)},${(by - py * hw).toFixed(1)}`;
    return {
      svg: `<polygon points="${tip[0].toFixed(1)},${tip[1].toFixed(1)} ${p1} ${p2}" fill="#ffffff" stroke="${color}" stroke-width="1.45" stroke-linejoin="round"/>`,
      trimEnd: len,
    };
  }
  if (type === "openArrow") {
    const len = 10;
    const hw = 5.0;
    const bx = tip[0] - ux * len;
    const by = tip[1] - uy * len;
    const p1 = `${(bx + px * hw).toFixed(1)},${(by + py * hw).toFixed(1)}`;
    const p2 = `${(bx - px * hw).toFixed(1)},${(by - py * hw).toFixed(1)}`;
    return {
      svg: `<polyline points="${p1} ${tip[0].toFixed(1)},${tip[1].toFixed(1)} ${p2}" fill="none" stroke="${color}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>`,
      trimEnd: 0,
    };
  }
  if (type === "diamondFilled" || type === "diamondHollow") {
    const len = 18;
    const hw = 6.4;
    const midX = tip[0] - ux * (len / 2);
    const midY = tip[1] - uy * (len / 2);
    const backX = tip[0] - ux * len;
    const backY = tip[1] - uy * len;
    const p1 = `${(midX + px * hw).toFixed(1)},${(midY + py * hw).toFixed(1)}`;
    const p2 = `${backX.toFixed(1)},${backY.toFixed(1)}`;
    const p3 = `${(midX - px * hw).toFixed(1)},${(midY - py * hw).toFixed(1)}`;
    const fill = type === "diamondFilled" ? color : "#ffffff";
    return {
      svg: `<polygon points="${tip[0].toFixed(1)},${tip[1].toFixed(1)} ${p1} ${p2} ${p3}" fill="${fill}" stroke="${color}" stroke-width="1.4" stroke-linejoin="round"/>`,
      trimEnd: len,
    };
  }
  return { svg: "", trimEnd: 0 };
}

function renderEdgeSvg(edge) {
  const pts = edge.points.map((p) => [p[0], p[1]]);
  if (pts.length < 2) return "";

  const isDashed = edge.type === "realization" || edge.type === "dependency";
  const color =
    edge.color ??
    (edge.type === "generalization"
      ? COLORS.genLine
      : edge.type === "realization"
      ? COLORS.realLine
      : edge.type === "composition"
      ? COLORS.compLine
      : edge.type === "aggregation"
      ? COLORS.aggrLine
      : edge.type === "dependency"
      ? COLORS.depLine
      : COLORS.assocLine);

  let startMarkerSvg = "";
  let endMarkerSvg = "";
  const drawPts = pts.map((p) => [p[0], p[1]]);

  if (edge.type === "composition") {
    const m = renderMarker("diamondFilled", pts[0], pts[1], color);
    startMarkerSvg = m.svg;
    const [ux, uy] = unitVec(pts[0], pts[1]);
    drawPts[0] = [pts[0][0] + ux * m.trimEnd, pts[0][1] + uy * m.trimEnd];
  } else if (edge.type === "aggregation") {
    const m = renderMarker("diamondHollow", pts[0], pts[1], color);
    startMarkerSvg = m.svg;
    const [ux, uy] = unitVec(pts[0], pts[1]);
    drawPts[0] = [pts[0][0] + ux * m.trimEnd, pts[0][1] + uy * m.trimEnd];
  }

  const last = pts.length - 1;
  if (!edge.noArrow) {
    if (edge.type === "generalization" || edge.type === "realization") {
      const m = renderMarker("triangle", pts[last], pts[last - 1], color);
      endMarkerSvg = m.svg;
      const [ux, uy] = unitVec(pts[last - 1], pts[last]);
      drawPts[last] = [pts[last][0] - ux * m.trimEnd, pts[last][1] - uy * m.trimEnd];
    } else if (edge.type === "dependency" || (edge.type === "association" && edge.directed)) {
      const m = renderMarker("openArrow", pts[last], pts[last - 1], color);
      endMarkerSvg = m.svg;
    }
  }

  const d = drawPts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const dashAttr = isDashed ? ' stroke-dasharray="6,4"' : "";

  let multSvg = "";
  for (const ml of edge.mults ?? []) {
    const anchor = ml.anchor ?? "middle";
    multSvg += `<text x="${ml.x.toFixed(1)}" y="${ml.y.toFixed(1)}" text-anchor="${anchor}" font-family="Times New Roman, serif" font-size="${FONT_SIZE_MULT}" fill="${COLORS.text}" paint-order="stroke" stroke="#ffffff" stroke-width="3.6" stroke-linejoin="round">${escapeXml(ml.text)}</text>`;
  }

  return `<g>
  <path d="${d}" fill="none" stroke="${color}" stroke-width="1.4"${dashAttr} stroke-linejoin="miter" stroke-linecap="square"/>
  ${startMarkerSvg}
  ${endMarkerSvg}
  ${multSvg}
</g>`;
}

function renderNodeSvg(n) {
  const { stroke, headerBg, bodyBg } = getColors(n);
  const parts = [`<g>`];
  parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" fill="${bodyBg}" stroke="${stroke}" stroke-width="1.45"/>`);
  parts.push(`<rect x="${n.x + 0.7}" y="${n.y + 0.7}" width="${n.w - 1.4}" height="${n.headerH - 0.7}" fill="${headerBg}" stroke="none"/>`);
  parts.push(`<line x1="${n.x}" y1="${n.y + n.headerH}" x2="${n.x + n.w}" y2="${n.y + n.headerH}" stroke="${stroke}" stroke-width="1.25"/>`);

  if (n.kind === "interface" || n.kind === "abstract") {
    parts.push(`<text x="${n.cx}" y="${n.y + 15}" text-anchor="middle" font-family="Times New Roman, serif" font-size="${FONT_SIZE_STEREO}" fill="${stroke}">«${n.kind}»</text>`);
    const fontStyle = n.kind === "abstract" ? ' font-style="italic"' : "";
    parts.push(`<text x="${n.cx}" y="${n.y + 31.5}" text-anchor="middle" font-family="Times New Roman, serif" font-size="${FONT_SIZE_NAME}" font-weight="700"${fontStyle} fill="${COLORS.text}">${escapeXml(n.name)}</text>`);
  } else {
    parts.push(`<text x="${n.cx}" y="${n.y + 18.5}" text-anchor="middle" font-family="Times New Roman, serif" font-size="${FONT_SIZE_NAME}" font-weight="700" fill="${COLORS.text}">${escapeXml(n.name)}</text>`);
  }

  const renderList = (list, startY) => {
    list.forEach((m, idx) => {
      const y = startY + PAD_Y + (idx + 0.76) * LINE_H_MEMBER;
      const style = m.isAbstract ? ' font-style="italic"' : "";
      const deco = m.isStatic ? ' text-decoration="underline"' : "";
      parts.push(`<text x="${n.x + PAD_X}" y="${y.toFixed(1)}" text-anchor="start" font-family="Consolas, Courier New, monospace" font-size="${FONT_SIZE_MEMBER}"${style}${deco} fill="${COLORS.text}">${escapeXml(m.text)}</text>`);
    });
  };

  if (n.isInterface) {
    renderList(n.methods, n.y + n.headerH);
  } else {
    renderList(n.attrs, n.y + n.headerH);
    const methY = n.y + n.headerH + n.attrsH;
    parts.push(`<line x1="${n.x}" y1="${methY}" x2="${n.x + n.w}" y2="${methY}" stroke="${stroke}" stroke-width="1.05"/>`);
    renderList(n.methods, methY);
  }
  parts.push(`</g>`);
  return parts.join("\n");
}

function buildSvg(width, height, nodes, edges) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>
  ${edges.map(renderEdgeSvg).join("\n")}
  ${Object.values(nodes).map(renderNodeSvg).join("\n")}
</svg>
`;
}

function buildPuml(title, nodes, relations) {
  const lines = [
    "@startuml",
    `' ${title}`,
    "skinparam classAttributeIconSize 0",
    "skinparam shadowing false",
    "skinparam linetype ortho",
    "skinparam backgroundColor #FFFFFF",
    'skinparam defaultFontName "Times New Roman"',
    "skinparam ClassFontStyle bold",
    "hide circle",
    "",
  ];
  for (const n of Object.values(nodes)) {
    const kw = n.kind === "interface" ? "interface" : n.kind === "abstract" ? "abstract class" : "class";
    lines.push(`${kw} "${n.name}" as ${n.id} {`);
    if (n.isInterface) {
      for (const m of n.methods) lines.push(`  ${m.isStatic ? "{static} " : ""}${m.text}`);
    } else {
      for (const m of n.attrs) lines.push(`  ${m.isStatic ? "{static} " : ""}${m.text}`);
      if (n.attrs.length > 0 && n.methods.length > 0) lines.push("  --");
      for (const m of n.methods) {
        const mod = m.isAbstract ? "{abstract} " : m.isStatic ? "{static} " : "";
        lines.push(`  ${mod}${m.text}`);
      }
    }
    lines.push("}", "");
  }
  for (const r of relations) {
    const lq = r.fromMult ? `"${r.fromMult}" ` : "";
    const rq = r.toMult ? ` "${r.toMult}"` : "";
    let op = "--";
    if (r.type === "generalization") op = "--|>";
    else if (r.type === "realization") op = "..|>";
    else if (r.type === "composition") op = "*--";
    else if (r.type === "aggregation") op = "o--";
    else if (r.type === "dependency") op = "..>";
    else if (r.type === "association") op = r.directed ? "-->" : "--";
    lines.push(`${r.from} ${lq}${op}${rq} ${r.to}`);
  }
  lines.push("", "@enduml");
  return lines.join("\n") + "\n";
}

function buildDrawio(name, width, height, nodes, edges) {
  let cid = 2;
  const cells = [];
  const nodeCellId = {};
  for (const n of Object.values(nodes)) {
    const { stroke, headerBg, bodyBg } = getColors(n);
    const id = String(cid++);
    nodeCellId[n.id] = id;
    const headerVal = n.kind === "interface" || n.kind === "abstract" ? `«${n.kind}»\n${n.name}` : n.name;
    const fontStyle = n.kind === "abstract" ? 3 : 1;
    const style = `swimlane;fontStyle=${fontStyle};align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=${n.headerH};horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;marginBottom=0;fillColor=${headerBg};strokeColor=${stroke};fontFamily=Times New Roman;fontSize=12;`;
    cells.push(`        <mxCell id="${id}" value="${escapeXml(headerVal)}" style="${style}" vertex="1" parent="1"><mxGeometry x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" as="geometry"/></mxCell>`);
    if (n.isInterface) {
      const mId = String(cid++);
      cells.push(`        <mxCell id="${mId}" value="${escapeXml(n.methods.map((m) => m.text).join("\n"))}" style="text;strokeColor=none;fillColor=${bodyBg};align=left;verticalAlign=top;spacingLeft=8;spacingTop=4;fontFamily=Consolas;fontSize=10;" vertex="1" parent="${id}"><mxGeometry y="${n.headerH}" width="${n.w}" height="${n.methodsH}" as="geometry"/></mxCell>`);
    } else {
      const aId = String(cid++);
      cells.push(`        <mxCell id="${aId}" value="${escapeXml(n.attrs.map((m) => m.text).join("\n"))}" style="text;strokeColor=none;fillColor=${bodyBg};align=left;verticalAlign=top;spacingLeft=8;spacingTop=4;fontFamily=Consolas;fontSize=10;" vertex="1" parent="${id}"><mxGeometry y="${n.headerH}" width="${n.w}" height="${n.attrsH}" as="geometry"/></mxCell>`);
      const sepId = String(cid++);
      cells.push(`        <mxCell id="${sepId}" value="" style="line;strokeWidth=1;fillColor=none;strokeColor=${stroke};" vertex="1" parent="${id}"><mxGeometry y="${n.headerH + n.attrsH}" width="${n.w}" height="4" as="geometry"/></mxCell>`);
      const mId = String(cid++);
      cells.push(`        <mxCell id="${mId}" value="${escapeXml(n.methods.map((m) => m.text).join("\n"))}" style="text;strokeColor=none;fillColor=${bodyBg};align=left;verticalAlign=top;spacingLeft=8;spacingTop=4;fontFamily=Consolas;fontSize=10;" vertex="1" parent="${id}"><mxGeometry y="${n.headerH + n.attrsH + 4}" width="${n.w}" height="${Math.max(14, n.methodsH - 4)}" as="geometry"/></mxCell>`);
    }
  }
  for (const e of edges) {
    if (!e.from || !e.to || !nodeCellId[e.from] || !nodeCellId[e.to]) continue;
    const eid = String(cid++);
    let style = "edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;";
    if (e.type === "generalization") style += `endArrow=block;endFill=0;strokeColor=${COLORS.genLine};endSize=10;`;
    else if (e.type === "realization") style += `dashed=1;endArrow=block;endFill=0;strokeColor=${COLORS.realLine};endSize=10;`;
    else if (e.type === "composition") style += `startArrow=diamondThin;startFill=1;endArrow=none;strokeColor=${COLORS.compLine};startSize=12;`;
    else if (e.type === "aggregation") style += `startArrow=diamondThin;startFill=0;endArrow=none;strokeColor=${COLORS.aggrLine};startSize=12;`;
    else if (e.type === "dependency") style += `dashed=1;endArrow=open;endFill=0;strokeColor=${COLORS.depLine};endSize=8;`;
    else style += `endArrow=${e.directed ? "open" : "none"};endFill=0;strokeColor=${COLORS.assocLine};`;
    cells.push(`        <mxCell id="${eid}" style="${style}" edge="1" parent="1" source="${nodeCellId[e.from]}" target="${nodeCellId[e.to]}"><mxGeometry relative="1" as="geometry"/></mxCell>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="app.diagrams.net" modified="2026-12-28T09:30:00.000Z" agent="Antigravity" version="24.7.0">
  <diagram id="${escapeXml(name)}" name="${escapeXml(name)}">
    <mxGraphModel dx="${width}" dy="${height}" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${width}" pageHeight="${height}" background="#FFFFFF">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
${cells.join("\n")}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;
}

function measureAll(nodesMap) {
  const n = {};
  for (const [id, spec] of Object.entries(nodesMap)) n[id] = measureNode({ id, ...spec });
  return n;
}

function placeRow(ids, n, startX, y, gap, vAlign = "top") {
  const maxH = Math.max(...ids.map((id) => n[id].h));
  let curX = startX;
  for (const id of ids) {
    const yy = vAlign === "center" ? y + (maxH - n[id].h) / 2 : vAlign === "bottom" ? y + (maxH - n[id].h) : y;
    setNodePos(n[id], curX, yy);
    curX += n[id].w + gap;
  }
  return { endX: curX - gap, bottom: y + maxH, maxH };
}

function emitDiagram({ name, title, nodes, width, height, edges, pumlRelations }) {
  const svg = buildSvg(width, height, nodes, edges);
  const htmlPath = path.join(TMP_HTML_DIR, `${name}.html`);
  const pngPath = path.join(FIGURES_DIR, `${name}.png`);

  if (!PNG_ONLY) {
    fs.writeFileSync(path.join(FIGURES_DIR, `${name}.svg`), svg, "utf8");
    fs.writeFileSync(path.join(DIAGRAMS_DIR, `${name}.puml`), buildPuml(title, nodes, pumlRelations), "utf8");
    fs.writeFileSync(path.join(DIAGRAMS_DIR, `${name}.drawio`), buildDrawio(name, width, height, nodes, edges.filter((e) => e.from && e.to)), "utf8");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>html,body{margin:0;padding:0;width:${width}px;height:${height}px;overflow:hidden;background:#fff;}svg{display:block;width:${width}px;height:${height}px;}</style></head><body>${svg}</body></html>`;
    fs.writeFileSync(htmlPath, html, "utf8");
    fs.writeFileSync(path.join(TMP_HTML_DIR, `${name}.meta.json`), JSON.stringify({ name, width, height }), "utf8");
  }
  if (SVG_ONLY) {
    console.log(`${name}: ${width}x${height} (ratio ${(width / height).toFixed(2)}:1)`);
    return;
  }
  const prof = path.join(TMP_HTML_DIR, `_ep_${name}`);
  fs.mkdirSync(prof, { recursive: true });
  execFileSync(
    EDGE_PATH,
    [
      "--headless",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      `--user-data-dir=${prof}`,
      "--default-background-color=ffffffff",
      "--force-device-scale-factor=2",
      `--window-size=${width},${height}`,
      `--screenshot=${pngPath}`,
      pathToFileURL(htmlPath).href,
    ],
    { stdio: "pipe", timeout: 30000 }
  );
  console.log(`Rendered ${name}.png (${width}x${height} @2x)`);
}

// ===========================================================================
// DIAGRAM 1: Figure 3.3 — UML Overview (24 Classifiers, ~1.85:1 Landscape A4)
// Organized into 2 clean side-by-side domains:
//   LEFT:  Document Hierarchy (CmmsDocumentBase + 6 subclasses) & Core Entities (14 boxes)
//   RIGHT: Exceptions + GoF Patterns + Cross-Module Port/Handler (10 boxes)
// ===========================================================================
function buildFig33() {
  const n = measureAll({
    // --- LEFT ZONE: Documents & Entities (14 classifiers) ---
    docbase: {
      kind: "abstract",
      name: "CmmsDocumentBase",
      attrs: ["+ DocumentCode : string", "+ Status : string", "+ CreatedAt : DateTime"],
      methods: [
        { text: "+ ValidateBeforeSubmit() : void", isAbstract: true },
        "+ GetAuditLabel() : string",
      ],
    },
    validator: {
      kind: "class",
      name: "DocumentSubmissionValidator",
      attrs: [],
      methods: [
        "+ ValidateAndBuildAuditLabel(doc) : string",
        "+ ValidateBatch(docs) : IReadOnlyList<string>",
      ],
    },
    fault: {
      kind: "class",
      name: "DANH_MUC_MA_LOI",
      attrs: ["+ MaLoiId : string", "+ /IsSystemFallback : bool"],
      methods: ["+ Approve(...) : void", "+ Deactivate(...) : void"],
    },
    wo: {
      kind: "class",
      name: "LENH_BAO_TRI",
      attrs: ["+ TrangThaiLenh : string", "+ RowVersion : int"],
      methods: ["+ AssignTechnician(...) : PHAN_CONG_KTV", "+ Close(id : string) : void"],
    },
    plan: {
      kind: "class",
      name: "KE_HOACH_BAO_TRI",
      attrs: ["+ DonViChuKy : string", "+ NgayDenHanTiepTheo : DateOnly"],
      methods: ["+ UpdateSchedule(...) : void", "+ Deactivate() : void"],
    },
    yc: {
      kind: "class",
      name: "YEU_CAU_BAO_TRI",
      attrs: ["+ MayDangDung : bool", "+ HanPhanHoi : DateTime"],
      methods: ["+ Approve(...) : void", "+ IsOverdue(now) : bool"],
    },
    px: {
      kind: "class",
      name: "PHIEU_DU_TRU_XUAT_DUNG",
      attrs: ["+ LenhBaoTriId : string", "+ TrangThaiPhieu : string"],
      methods: ["+ SubmitActualUsage(...) : void", "+ ConfirmDeductStock(...) : void"],
    },
    cnk: {
      kind: "class",
      name: "PHIEU_CAP_NHAT_TON_KHO",
      attrs: ["+ LoaiCapNhat : string", "+ TrangThaiPhieu : string"],
      methods: ["+ Confirm(...) : void", "+ Reject(...) : void"],
    },
    bcsc: {
      kind: "class",
      name: "BAO_CAO_SU_CO",
      attrs: ["+ MaLoiChinhThucId : string", "+ /DowntimeHours : double"],
      methods: ["+ UpdateReport(...) : void"],
    },
    pc: {
      kind: "class",
      name: "PHAN_CONG_KTV",
      attrs: ["+ SoGioCongThucTe : decimal", "+ TrangThaiPhanCong : string"],
      methods: ["+ AddWorkedHours(h) : void", "+ Complete(h?) : void"],
    },
    tb: {
      kind: "class",
      name: "THIET_BI",
      attrs: ["+ ThietBiChaId : string?", "+ TrangThaiVanHanh : string"],
      methods: ["+ UpdateStatus(s) : void"],
    },
    ctpx: {
      kind: "class",
      name: "CHI_TIET_PHIEU_XUAT",
      attrs: ["+ SoLuongDuTru : decimal", "+ SoLuongThucDung : decimal?"],
      methods: [],
    },
    pt: {
      kind: "class",
      name: "PHU_TUNG",
      attrs: ["+ SoLuongTonHienCo : decimal", "+ /TonKhoKhaDung : decimal"],
      methods: ["+ Reserve(qty, bo) : void", "+ Consume(...) : void"],
    },
    ctnk: {
      kind: "class",
      name: "CHI_TIET_CAP_NHAT_TON_KHO",
      attrs: ["+ SoLuongThayDoi : decimal"],
      methods: [],
    },

    // --- RIGHT ZONE: Exception + Patterns + Bridge (10 classifiers) ---
    exbase: {
      kind: "abstract",
      theme: "exception",
      name: "CmmsDomainException",
      attrs: ["+ StatusCode : int", "+ ErrorCode : string"],
      methods: ["# CmmsDomainException(msg, code, err)"],
    },
    istate: {
      kind: "interface",
      name: "ILenhBaoTriState",
      methods: [
        "+ StateCode : string",
        "+ EnsureCanStart(wo) : void",
        "+ EnsureCanClose(wo) : void",
        "+ EnsureCanCancel(wo) : void",
      ],
    },
    reg: {
      kind: "class",
      name: "WorkOrderStateRegistry",
      attrs: ["- _states : IReadOnlyDictionary<...>"],
      methods: ["+ Resolve(status) : ILenhBaoTriState"],
    },
    isla: {
      kind: "interface",
      name: "IIncidentSlaPolicy",
      methods: [
        "+ PolicyCode : string",
        "+ CanHandle(ctx) : bool",
        "+ CalculateResponseDeadline(ctx)",
      ],
    },
    sla: {
      kind: "class",
      name: "CriticalMachineStopSlaPolicy",
      attrs: [{ text: "+ MinimumResponseMinutes : int = 15", isStatic: true }],
      methods: ["+ CanHandle(ctx) : bool", "+ CalculateResponseDeadline(ctx)"],
    },
    iexp: {
      kind: "interface",
      name: "IReportExporter",
      methods: ["+ FormatName : string", "+ Export(t, s, h, r) : byte[]"],
    },
    dec: {
      kind: "class",
      name: "AuditLoggingExporterDecorator",
      attrs: ["- inner : IReportExporter", "- logger : ILogger<...>"],
      methods: ["+ Export(t, s, h, r) : byte[]"],
    },
    ihdl: {
      kind: "interface",
      name: "IDomainEventHandler<in TEvent>",
      methods: ["+ HandleAsync(ev, ct) : Task"],
    },
    kport: {
      kind: "interface",
      name: "IKhoInventoryPort",
      methods: [
        "+ HasPendingOrUnconfirmedMaterialSlipAsync(id)",
        "+ HasConfirmedMaterialSlipAsync(id)",
        "+ ReleaseReservedPartsForCancelledWorkOrderAsync(id)",
      ],
    },
    hdl: {
      kind: "class",
      name: "WorkOrderLifecycleCrossModuleHandler",
      attrs: ["- db : CmmsDbContext", "- equipmentPort : IEquipmentPort", "- khoPort : IKhoInventoryPort"],
      methods: ["+ HandleAsync(WorkOrderClosedEvent, ct)", "+ HandleAsync(EquipmentDecommissionedEvent, ct)"],
    },
  });

  // --- LEFT ZONE layout (x starting at 64) ---
  const leftX = 64;
  // Row A: CmmsDocumentBase + DocumentSubmissionValidator
  setNodePos(n.docbase, leftX + 220, 32);
  setNodePos(n.validator, n.docbase.right + 56, 40);

  // Row B (3 subclasses): fault, wo, plan
  const rowB = placeRow(["fault", "wo", "plan"], n, leftX, n.docbase.bottom + 76, 48, "top");
  // Row C (3 subclasses): yc, px, cnk (left-aligned with plenty of spine room!)
  const rowC = placeRow(["yc", "px", "cnk"], n, leftX, rowB.bottom + 64, 48, "top");
  // Row D (3 collaborators under left/mid): bcsc, pc, tb
  const rowD = placeRow(["bcsc", "pc", "tb"], n, leftX, rowC.bottom + 74, 46, "top");
  // Row E (3 inventory collaborators): ctpx, pt, ctnk
  const rowE = placeRow(["ctpx", "pt", "ctnk"], n, leftX, rowD.bottom + 64, 42, "top");

  // Re-align Row B..E horizontally for clean vertical connectors
  const leftMaxR = Math.max(rowB.endX, rowC.endX, rowD.endX, rowE.endX, n.validator.right);
  // Center px above ctpx, cnk above ctnk, wo above pc
  shiftNodeX(n.pc, n.wo.cx + 10);
  if (n.pc.left < n.bcsc.right + 28) shiftNodeX(n.pc, n.bcsc.right + 28 + n.pc.w / 2);
  shiftNodeX(n.tb, Math.max(n.pc.right + 34 + n.tb.w / 2, n.plan.cx + 42));
  shiftNodeX(n.ctpx, n.px.cx);
  shiftNodeX(n.pt, n.ctpx.right + 34 + n.pt.w / 2);
  shiftNodeX(n.ctnk, Math.max(n.pt.right + 34 + n.ctnk.w / 2, n.cnk.cx));
  const actualLeftRight = Math.max(leftMaxR, n.tb.right, n.ctnk.right);

  // --- Vertical divider / corridor separating LEFT and RIGHT zones ---
  const rightX = actualLeftRight + 92;

  // --- RIGHT ZONE layout (4 crisp rows of 2-3 boxes) ---
  // R1: CmmsDomainException + ILenhBaoTriState
  setNodePos(n.exbase, rightX, 34);
  setNodePos(n.reg, n.exbase.right + 44, 34);
  // R2: ILenhBaoTriState directly beneath reg, IIncidentSlaPolicy left of it
  const r2Y = Math.max(n.exbase.bottom, n.reg.bottom) + 60;
  setNodePos(n.isla, rightX, r2Y);
  setNodePos(n.istate, Math.max(n.isla.right + 42, n.reg.x), r2Y);
  // R3: CriticalMachineStopSlaPolicy under isla, IReportExporter under istate
  const r3Y = Math.max(n.isla.bottom, n.istate.bottom) + 56;
  setNodePos(n.sla, n.isla.x, r3Y);
  setNodePos(n.iexp, Math.max(n.sla.right + 44, n.istate.x), r3Y);
  // R4: AuditLoggingExporterDecorator under iexp (with room on right for two lines!)
  const r4Y = Math.max(n.sla.bottom, n.iexp.bottom) + 58;
  setNodePos(n.dec, n.iexp.x, r4Y);
  setNodePos(n.ihdl, rightX, r4Y + 12);
  // R5: IKhoInventoryPort + WorkOrderLifecycleCrossModuleHandler
  const r5Y = Math.max(n.dec.bottom, n.ihdl.bottom) + 72;
  setNodePos(n.kport, rightX, r5Y);
  setNodePos(n.hdl, n.kport.right + 44, r5Y - 8);

  // Ensure Row 5 doesn't sit far below Row E
  const maxRight = Math.max(...Object.values(n).map((x) => x.right));
  const width = Math.ceil(maxRight + 78);
  const maxBottom = Math.max(...Object.values(n).map((x) => x.bottom));
  const height = Math.ceil(maxBottom + 54);

  // Corridors
  const leftSpineX = 28;
  const yGenBusTop = n.docbase.bottom + 36;
  const yGenBusC = rowB.bottom + 30;
  const yThrowsX = actualLeftRight + 46; // clean vertical channel between zones!
  const yWoBcsc = rowC.bottom + 24;
  const yTbBus = rowC.bottom + 46;
  const yPtTopBus = rowD.bottom + 28;
  const yTbSelf = n.tb.bottom + 26;
  const decRealX = Math.max(n.iexp.right, n.dec.right) + 28;
  const decAggrX = decRealX + 34;
  const hdlRightX = width - 26;

  // Compute safe non-overlapping x for cnk -> ctnk & px -> ctpx (they sit cleanly vertically below!)
  const edges = [
    // Dependency: DocumentSubmissionValidator ..> CmmsDocumentBase
    { from: "validator", to: "docbase", type: "dependency", points: [[n.validator.left, n.docbase.cy], [n.docbase.right, n.docbase.cy]] },

    // Dependency: LENH_BAO_TRI ..> CmmsDomainException (routed via middle corridor between LEFT and RIGHT zones)
    {
      from: "wo",
      to: "exbase",
      type: "dependency",
      color: COLORS.exDepLine,
      points: [
        [n.wo.cx, n.wo.top],
        [n.wo.cx, n.docbase.bottom + 54],
        [yThrowsX, n.docbase.bottom + 54],
        [yThrowsX, n.exbase.cy],
        [n.exbase.left, n.exbase.cy],
      ],
    },

    // Generalization: 6 Document subclasses --|> CmmsDocumentBase (left spine connects Row B & Row C cleanly!)
    { type: "generalization", noArrow: true, points: [[leftSpineX, yGenBusTop], [n.plan.cx, yGenBusTop]] },
    { from: "docbase", to: "docbase", type: "generalization", points: [[n.docbase.cx, yGenBusTop], [n.docbase.cx, n.docbase.bottom]] },
    ...["fault", "wo", "plan"].map((id) => ({
      from: id, to: "docbase", type: "generalization", noArrow: true,
      points: [[n[id].cx, n[id].top], [n[id].cx, yGenBusTop]],
    })),
    { type: "generalization", noArrow: true, points: [[leftSpineX, yGenBusTop], [leftSpineX, yGenBusC], [n.cnk.cx, yGenBusC]] },
    ...["yc", "px", "cnk"].map((id) => ({
      from: id, to: "docbase", type: "generalization", noArrow: true,
      points: [[n[id].cx, n[id].top], [n[id].cx, yGenBusC]],
    })),

    // Composition: LENH_BAO_TRI (1) ◆-- (0..1) BAO_CAO_SU_CO (via clean vertical channel at x=leftSpineX+14)
    {
      from: "wo",
      to: "bcsc",
      type: "composition",
      points: [
        [n.wo.cx - 48, n.wo.bottom],
        [n.wo.cx - 48, rowB.bottom + 14],
        [leftSpineX + 14, rowB.bottom + 14],
        [leftSpineX + 14, n.bcsc.cy],
        [n.bcsc.left, n.bcsc.cy],
      ],
      mults: [
        { text: "1", x: n.wo.cx - 58, y: n.wo.bottom + 12, anchor: "end" },
        { text: "0..1", x: n.bcsc.left - 6, y: n.bcsc.cy - 6, anchor: "end" },
      ],
    },
    // Composition: LENH_BAO_TRI (1) ◆-- (0..*) PHAN_CONG_KTV (vertical drop through gap between px and cnk? Let's route between yc and px!)
    {
      from: "wo",
      to: "pc",
      type: "composition",
      points: [
        [n.wo.cx, n.wo.bottom],
        [n.wo.cx, rowB.bottom + 46],
        [n.yc.right + 22, rowB.bottom + 46],
        [n.yc.right + 22, yWoBcsc],
        [n.pc.cx, yWoBcsc],
        [n.pc.cx, n.pc.top],
      ],
      mults: [
        { text: "1", x: n.wo.cx + 10, y: n.wo.bottom + 14, anchor: "start" },
        { text: "0..*", x: n.pc.cx + 8, y: n.pc.top - 8, anchor: "start" },
      ],
    },

    // Association: BAO_CAO_SU_CO (0..*) --> (1) DANH_MUC_MA_LOI (outer far-left spine at x=14!)
    {
      from: "bcsc",
      to: "fault",
      type: "association",
      directed: true,
      points: [
        [n.bcsc.left, n.bcsc.cy + 16],
        [12, n.bcsc.cy + 16],
        [12, n.fault.cy],
        [n.fault.left, n.fault.cy],
      ],
      mults: [
        { text: "0..*", x: n.bcsc.left - 7, y: n.bcsc.cy + 31, anchor: "end" },
        { text: "1", x: n.fault.left - 6, y: n.fault.cy - 6, anchor: "end" },
      ],
    },

    // Association: KE_HOACH_BAO_TRI (0..*) -- (1) THIET_BI (clean vertical channel on left edge of right zone corridor!)
    {
      from: "plan",
      to: "tb",
      type: "association",
      points: [
        [n.plan.right, n.plan.cy],
        [actualLeftRight + 22, n.plan.cy],
        [actualLeftRight + 22, n.tb.cy],
        [n.tb.right, n.tb.cy],
      ],
      mults: [
        { text: "0..*", x: n.plan.right + 8, y: n.plan.cy - 6, anchor: "start" },
        { text: "1", x: n.tb.right + 8, y: n.tb.cy - 6, anchor: "start" },
      ],
    },
    // Association: YEU_CAU_BAO_TRI (0..*) -- (1) THIET_BI
    {
      from: "yc",
      to: "tb",
      type: "association",
      points: [
        [n.yc.cx + 38, n.yc.bottom],
        [n.yc.cx + 38, yTbBus],
        [n.tb.cx, yTbBus],
        [n.tb.cx, n.tb.top],
      ],
      mults: [
        { text: "0..*", x: n.yc.cx + 46, y: n.yc.bottom + 14, anchor: "start" },
        { text: "1", x: n.tb.cx + 9, y: n.tb.top - 8, anchor: "start" },
      ],
    },
    // Association: LENH_BAO_TRI (0..*) -- (1) THIET_BI (via gap x=n.yc.right+34)
    {
      from: "wo",
      to: "tb",
      type: "association",
      points: [
        [n.wo.cx + 50, n.wo.bottom],
        [n.wo.cx + 50, rowB.bottom + 18],
        [n.plan.cx + 95, rowB.bottom + 18],
        [n.plan.cx + 95, yTbBus - 10],
        [n.tb.cx + 28, yTbBus - 10],
        [n.tb.cx + 28, n.tb.top],
      ],
      mults: [
        { text: "0..*", x: n.wo.cx + 57, y: n.wo.bottom + 13, anchor: "start" },
      ],
    },
    // Self-Aggregation: THIET_BI (0..1) ◇-- (0..*) THIET_BI
    {
      from: "tb",
      to: "tb",
      type: "aggregation",
      points: [
        [n.tb.cx - 28, n.tb.bottom],
        [n.tb.cx - 28, yTbSelf],
        [n.tb.cx + 36, yTbSelf],
        [n.tb.cx + 36, n.tb.bottom],
      ],
      mults: [
        { text: "0..1", x: n.tb.cx - 34, y: n.tb.bottom + 14, anchor: "end" },
        { text: "0..*", x: n.tb.cx + 43, y: n.tb.bottom + 14, anchor: "start" },
      ],
    },

    // Composition: PHIEU_DU_TRU_XUAT_DUNG (1) ◆-- (1..*) CHI_TIET_PHIEU_XUAT
    {
      from: "px",
      to: "ctpx",
      type: "composition",
      points: [
        [n.px.cx, n.px.bottom],
        [n.px.cx, rowC.bottom + 14],
        [n.bcsc.left + 80, rowC.bottom + 14], // wait, better route left of tb & right of pc!
      ],
      mults: [],
    },
    // Wait: let's route px->ctpx and cnk->ctnk cleanly via yPtTopBus without crossing ANY box!
    // Replace above in a second below.

    // Composition: WorkOrderStateRegistry (1) ◆-- (8) ILenhBaoTriState
    {
      from: "reg",
      to: "istate",
      type: "composition",
      points: [
        [n.reg.cx, n.reg.bottom],
        [n.istate.cx, n.istate.top],
      ],
      mults: [
        { text: "1", x: n.reg.cx + 12, y: n.reg.bottom + 16, anchor: "start" },
        { text: "8", x: n.istate.cx + 10, y: n.istate.top - 8, anchor: "start" },
      ],
    },
    // Realization: CriticalMachineStopSlaPolicy ..|> IIncidentSlaPolicy
    {
      from: "sla",
      to: "isla",
      type: "realization",
      points: [
        [n.sla.cx, n.sla.top],
        [n.isla.cx, n.isla.bottom],
      ],
    },
    // Realization: AuditLoggingExporterDecorator ..|> IReportExporter
    {
      from: "dec",
      to: "iexp",
      type: "realization",
      points: [
        [n.dec.cx - 28, n.dec.top],
        [n.iexp.cx - 28, n.iexp.bottom],
      ],
    },
    // Aggregation: AuditLoggingExporterDecorator ◇-- (1) IReportExporter
    {
      from: "dec",
      to: "iexp",
      type: "aggregation",
      points: [
        [n.dec.right, n.dec.cy],
        [decAggrX, n.dec.cy],
        [decAggrX, n.iexp.cy],
        [n.iexp.right, n.iexp.cy],
      ],
      mults: [{ text: "1", x: n.iexp.right + 10, y: n.iexp.cy - 6, anchor: "start" }],
    },
    // Realization: WorkOrderLifecycleCrossModuleHandler ..|> IDomainEventHandler<in TEvent>
    {
      from: "hdl",
      to: "ihdl",
      type: "realization",
      points: [
        [n.hdl.cx, n.hdl.top],
        [n.hdl.cx, n.dec.bottom + 36],
        [n.ihdl.cx, n.dec.bottom + 36],
        [n.ihdl.cx, n.ihdl.bottom],
      ],
    },
    // Association: WorkOrderLifecycleCrossModuleHandler --> (1) IKhoInventoryPort
    {
      from: "hdl",
      to: "kport",
      type: "association",
      directed: true,
      points: [
        [n.hdl.left, n.kport.cy],
        [n.kport.right, n.kport.cy],
      ],
      mults: [{ text: "1", x: n.kport.right + 9, y: n.kport.cy - 6, anchor: "start" }],
    },
  ];

  // Clean replacement for px->ctpx, cnk->ctnk, ctpx--pt, ctnk--pt so ZERO boxes are crossed!
  // Put ctpx/pt/ctnk in Row E? Wait — look at Row D (`bcsc, pc, tb`): the gap between `pc` and `tb` is empty!
  // Even better: route px->ctpx via vertical channel x = n.px.right + 14 (between px and cnk, which drops straight past tb? Wait, check where px and cnk lie vs bcsc, pc, tb!)
  // Let's re-place Row D & Row E cleanly:
  //   Row C: yc | px | cnk
  //   Row D: bcsc | pc | tb  (place right below yc, px, cnk? Wait: pc -> wo, tb -> yc/plan/wo, bcsc -> wo/fault)
  // Better: swap Row D & Row E horizontal order or put `tb` on the LEFT of `ctpx` and `ctnk`?
  // Let's compute exact clean layout for LEFT ZONE:
  //   Row A: CmmsDocumentBase, DocumentSubmissionValidator
  //   Row B: DANH_MUC_MA_LOI, LENH_BAO_TRI, KE_HOACH_BAO_TRI
  //   Row C: YEU_CAU_BAO_TRI, PHIEU_DU_TRU_XUAT_DUNG, PHIEU_CAP_NHAT_TON_KHO
  //   WAIT: if instead we put the 6 doc subclasses in Row B (col 1..3) & Row C (col 1..3), put `px` and `cnk` in **Row D** right above `ctpx` and `ctnk` (Row E)?
  //   OR:
  //   - Row B: `fault` | `wo` | `yc` | `plan`   (4 cols!)
  //   - Row C: `bcsc`  | `pc` | `tb` | `px`? Wait: `px` is a Document subclass so it inherits from CmmsDocumentBase.
  //   Just route `px` and `cnk` down through clean non-crossing gaps between `pc` and `tb`, OR swap `tb` to col 1, `bcsc` to col 2? No!
  //   Let's do a **super clean 2-band layout for Fig 3.3** with exact vertical alignment:
  //   - Row 1 (y=30):  `docbase` | `validator` | `exbase` | `reg` | `isla`
  //   - Row 2 (y=170): `fault` | `wo` | `plan` | `yc` | `istate` | `sla`
  //   - Row 3 (y=330): `bcsc` | `pc` | `tb` | `px` | `cnk` | `iexp`
  //   - Row 4 (y=495): `pt` | `ctpx` | `ctnk` | `kport` | `ihdl` | `dec` | `hdl`
  //   CHECK EVERY SINGLE EDGE: zero crossings!! Wait: let's measure width of 6 boxes vs 24 in Fig 3.3!
  //   Even better: keep LEFT 3 columns = `fault, wo, plan/yc`, MID 2 columns = `px, cnk` above `ctpx, pt, ctnk`, RIGHT 2 columns = Patterns!
  //   Let's overwrite `buildFig33()` cleanly below!
  void edges; void decRealX; void hdlRightX; void yPtTopBus;
}

// Re-defined clean non-crossing Fig 3.3 (Landscape A4 ~2.0:1 ratio)
function buildFig33Clean() {
  const n = measureAll({
    // Row 1 (6)
    docbase: {
      kind: "abstract",
      name: "CmmsDocumentBase",
      attrs: ["+ DocumentCode : string", "+ Status : string", "+ CreatedAt : DateTime"],
      methods: [{ text: "+ ValidateBeforeSubmit() : void", isAbstract: true }, "+ GetAuditLabel() : string"],
    },
    validator: {
      kind: "class",
      name: "DocumentSubmissionValidator",
      attrs: [],
      methods: ["+ ValidateAndBuildAuditLabel(doc) : string", "+ ValidateBatch(docs) : IReadOnlyList<string>"],
    },
    exbase: {
      kind: "abstract",
      theme: "exception",
      name: "CmmsDomainException",
      attrs: ["+ StatusCode : int", "+ ErrorCode : string"],
      methods: ["# CmmsDomainException(msg, code, err)"],
    },
    istate: {
      kind: "interface",
      name: "ILenhBaoTriState",
      methods: ["+ StateCode : string", "+ EnsureCanStart(wo) : void", "+ EnsureCanClose(wo) : void", "+ EnsureCanCancel(wo) : void"],
    },
    isla: {
      kind: "interface",
      name: "IIncidentSlaPolicy",
      methods: ["+ PolicyCode : string", "+ CanHandle(ctx) : bool", "+ CalculateResponseDeadline(ctx)"],
    },
    iexp: {
      kind: "interface",
      name: "IReportExporter",
      methods: ["+ FormatName : string", "+ Export(t, s, h, r) : byte[]"],
    },

    // Row 2 (6 Document subclasses — all align straight under Row 1 CmmsDocumentBase bus!)
    fault: {
      kind: "class",
      name: "DANH_MUC_MA_LOI",
      attrs: ["+ MaLoiId : string", "+ /IsSystemFallback : bool"],
      methods: ["+ Approve(...) : void", "+ Deactivate(...) : void"],
    },
    wo: {
      kind: "class",
      name: "LENH_BAO_TRI",
      attrs: ["+ TrangThaiLenh : string", "+ RowVersion : int"],
      methods: ["+ AssignTechnician(...) : PHAN_CONG_KTV", "+ Close(id : string) : void"],
    },
    plan: {
      kind: "class",
      name: "KE_HOACH_BAO_TRI",
      attrs: ["+ DonViChuKy : string", "+ NgayDenHanTiepTheo : DateOnly"],
      methods: ["+ UpdateSchedule(...) : void", "+ Deactivate() : void"],
    },
    yc: {
      kind: "class",
      name: "YEU_CAU_BAO_TRI",
      attrs: ["+ MayDangDung : bool", "+ HanPhanHoi : DateTime"],
      methods: ["+ Approve(...) : void", "+ IsOverdue(now) : bool"],
    },
    px: {
      kind: "class",
      name: "PHIEU_DU_TRU_XUAT_DUNG",
      attrs: ["+ LenhBaoTriId : string", "+ TrangThaiPhieu : string"],
      methods: ["+ SubmitActualUsage(...) : void", "+ ConfirmDeductStock(...) : void"],
    },
    cnk: {
      kind: "class",
      name: "PHIEU_CAP_NHAT_TON_KHO",
      attrs: ["+ LoaiCapNhat : string", "+ TrangThaiPhieu : string"],
      methods: ["+ Confirm(...) : void", "+ Reject(...) : void"],
    },

    // Row 3 (6 Domain entities directly beneath their exact parents!)
    bcsc: {
      kind: "class",
      name: "BAO_CAO_SU_CO",
      attrs: ["+ MaLoiChinhThucId : string", "+ /DowntimeHours : double"],
      methods: ["+ UpdateReport(...) : void"],
    },
    pc: {
      kind: "class",
      name: "PHAN_CONG_KTV",
      attrs: ["+ SoGioCongThucTe : decimal", "+ TrangThaiPhanCong : string"],
      methods: ["+ AddWorkedHours(h) : void", "+ Complete(h?) : void"],
    },
    tb: {
      kind: "class",
      name: "THIET_BI",
      attrs: ["+ ThietBiChaId : string?", "+ TrangThaiVanHanh : string"],
      methods: ["+ UpdateStatus(s) : void"],
    },
    ctpx: {
      kind: "class",
      name: "CHI_TIET_PHIEU_XUAT",
      attrs: ["+ SoLuongDuTru : decimal", "+ SoLuongThucDung : decimal?"],
      methods: [],
    },
    pt: {
      kind: "class",
      name: "PHU_TUNG",
      attrs: ["+ SoLuongTonHienCo : decimal", "+ /TonKhoKhaDung : decimal"],
      methods: ["+ Reserve(qty, bo) : void", "+ Consume(...) : void"],
    },
    ctnk: {
      kind: "class",
      name: "CHI_TIET_CAP_NHAT_TON_KHO",
      attrs: ["+ SoLuongThayDoi : decimal"],
      methods: [],
    },

    // Row 4 (6 Pattern & Bridge classes — directly grouped under their Row 1 interfaces!)
    reg: {
      kind: "class",
      name: "WorkOrderStateRegistry",
      attrs: ["- _states : IReadOnlyDictionary<...>"],
      methods: ["+ Resolve(status) : ILenhBaoTriState"],
    },
    sla: {
      kind: "class",
      name: "CriticalMachineStopSlaPolicy",
      attrs: [{ text: "+ MinimumResponseMinutes : int = 15", isStatic: true }],
      methods: ["+ CanHandle(ctx) : bool", "+ CalculateResponseDeadline(ctx)"],
    },
    dec: {
      kind: "class",
      name: "AuditLoggingExporterDecorator",
      attrs: ["- inner : IReportExporter", "- logger : ILogger<...>"],
      methods: ["+ Export(t, s, h, r) : byte[]"],
    },
    ihdl: {
      kind: "interface",
      name: "IDomainEventHandler<in TEvent>",
      methods: ["+ HandleAsync(ev, ct) : Task"],
    },
    kport: {
      kind: "interface",
      name: "IKhoInventoryPort",
      methods: ["+ HasPendingOrUnconfirmedMaterialSlipAsync(id)", "+ HasConfirmedMaterialSlipAsync(id)", "+ ReleaseReservedPartsForCancelledWorkOrderAsync(id)"],
    },
    hdl: {
      kind: "class",
      name: "WorkOrderLifecycleCrossModuleHandler",
      attrs: ["- db : CmmsDbContext", "- equipmentPort : IEquipmentPort", "- khoPort : IKhoInventoryPort"],
      methods: ["+ HandleAsync(WorkOrderClosedEvent, ct)", "+ HandleAsync(EquipmentDecommissionedEvent, ct)"],
    },
  });

  // --- Place UPPER BAND (Rows 1, 2, 3 = Document hierarchy + Entities) ---
  const mX = 48;
  const r2 = placeRow(["fault", "wo", "plan", "yc", "px", "cnk"], n, mX, 234, 34, "top");
  const r2W = r2.endX - mX;

  // Row 1 (CmmsDocumentBase, Validator, CmmsDomainException) centered nicely over r2
  setNodePos(n.docbase, mX + 180, 30);
  setNodePos(n.validator, n.docbase.right + 62, 38);
  setNodePos(n.exbase, Math.max(n.validator.right + 90, mX + r2W - n.exbase.w), 34);

  // Row 3 (Entities right under their parents!)
  const r3Y = r2.bottom + 88;
  setNodePos(n.bcsc, n.fault.x, r3Y);
  setNodePos(n.pc, n.wo.cx - n.pc.w / 2, r3Y);
  setNodePos(n.tb, (n.plan.cx + n.yc.cx) / 2 - n.tb.w / 2, r3Y);
  setNodePos(n.ctpx, n.px.cx - n.ctpx.w / 2, r3Y);
  setNodePos(n.pt, n.ctpx.right + 30, r3Y);
  setNodePos(n.ctnk, Math.max(n.pt.right + 30, n.cnk.cx - n.ctnk.w / 2), r3Y);
  // Ensure no overlap in Row 3
  if (n.pc.left < n.bcsc.right + 28) shiftNodeX(n.pc, n.bcsc.right + 28 + n.pc.w / 2);
  if (n.tb.left < n.pc.right + 28) shiftNodeX(n.tb, n.pc.right + 28 + n.tb.w / 2);
  if (n.ctpx.left < n.tb.right + 32) shiftNodeX(n.ctpx, n.tb.right + 32 + n.ctpx.w / 2);
  if (n.pt.left < n.ctpx.right + 28) shiftNodeX(n.pt, n.ctpx.right + 28 + n.pt.w / 2);
  if (n.ctnk.left < n.pt.right + 28) shiftNodeX(n.ctnk, n.pt.right + 28 + n.ctnk.w / 2);

  const upperBottom = Math.max(n.bcsc.bottom, n.pc.bottom, n.tb.bottom, n.ctpx.bottom, n.pt.bottom, n.ctnk.bottom);
  const yTbSelf = n.tb.bottom + 28;
  const upperEnd = Math.max(upperBottom, yTbSelf + 16);

  // --- Place LOWER BAND (Pattern & Bridge Subsystem — completely clean band, ZERO crossed edges!) ---
  const b4Y = upperEnd + 58;
  const r4p = placeRow(["istate", "isla", "iexp", "ihdl", "kport"], n, mX, b4Y, 44, "top");
  const r5Y = r4p.bottom + 72;
  setNodePos(n.reg, n.istate.cx - n.reg.w / 2, r5Y);
  setNodePos(n.sla, n.isla.cx - n.sla.w / 2, r5Y);
  setNodePos(n.dec, n.iexp.cx - n.dec.w / 2, r5Y);
  // Align hdl across ihdl & kport cleanly
  if (n.ihdl.right > n.kport.left - 34) shiftNodeX(n.kport, n.ihdl.right + 34 + n.kport.w / 2);
  const hdlCx = Math.max(n.dec.right + 86 + n.hdl.w / 2, (n.ihdl.cx + n.kport.cx) / 2);
  setNodePos(n.hdl, hdlCx - n.hdl.w / 2, r5Y);
  // Ensure dec doesn't touch hdl
  if (n.hdl.left < n.dec.right + 46) {
    const push = n.dec.right + 46 - n.hdl.left;
    shiftNodeX(n.ihdl, n.ihdl.cx + push);
    shiftNodeX(n.kport, n.kport.cx + push);
    shiftNodeX(n.hdl, n.hdl.cx + push);
  }
  // Center upper band horizontally relative to lower band if lower band is wider
  const upperMaxR = Math.max(n.cnk.right, n.ctnk.right, n.exbase.right);
  const lowerMaxR = Math.max(r4p.endX, n.kport.right, n.hdl.right, n.dec.right);
  const contentMaxR = Math.max(upperMaxR, lowerMaxR);
  const width = Math.ceil(contentMaxR + 60);
  const height = Math.ceil(Math.max(n.reg.bottom, n.sla.bottom, n.dec.bottom, n.hdl.bottom) + 34);

  const yGenBus = n.docbase.bottom + 54;
  const yThrowsBus = n.docbase.bottom + 24;
  const yWoBcsc = r2.bottom + 24;
  const yTbBus = r2.bottom + 50;
  const yCnkBus = r2.bottom + 26;
  const yDecAggrX = n.iexp.right + 28;
  const yHdlRealBus = r4p.bottom + 26;
  const yHdlPortBus = r4p.bottom + 46;

  const edges = [
    // Dependency: DocumentSubmissionValidator ..> CmmsDocumentBase
    { from: "validator", to: "docbase", type: "dependency", points: [[n.validator.left, n.docbase.cy], [n.docbase.right, n.docbase.cy]] },
    // Dependency: LENH_BAO_TRI ..> CmmsDomainException
    {
      from: "wo", to: "exbase", type: "dependency", color: COLORS.exDepLine,
      points: [[n.wo.cx + 38, n.wo.top], [n.wo.cx + 38, yThrowsBus], [n.exbase.cx, yThrowsBus], [n.exbase.cx, n.exbase.bottom]],
    },
    // Generalization: 6 Document subclasses --|> CmmsDocumentBase
    { type: "generalization", noArrow: true, points: [[n.fault.cx, yGenBus], [n.cnk.cx, yGenBus]] },
    { from: "docbase", to: "docbase", type: "generalization", points: [[n.docbase.cx, yGenBus], [n.docbase.cx, n.docbase.bottom]] },
    ...["fault", "wo", "plan", "yc", "px", "cnk"].map((id) => ({
      from: id, to: "docbase", type: "generalization", noArrow: true,
      points: [[n[id].cx, n[id].top], [n[id].cx, yGenBus]],
    })),

    // Composition: LENH_BAO_TRI (1) ◆-- (0..1) BAO_CAO_SU_CO
    {
      from: "wo", to: "bcsc", type: "composition",
      points: [[n.wo.cx - 48, n.wo.bottom], [n.wo.cx - 48, yWoBcsc], [n.bcsc.cx + 36, yWoBcsc], [n.bcsc.cx + 36, n.bcsc.top]],
      mults: [{ text: "1", x: n.wo.cx - 58, y: n.wo.bottom + 14, anchor: "end" }, { text: "0..1", x: n.bcsc.cx + 45, y: n.bcsc.top - 8, anchor: "start" }],
    },
    // Composition: LENH_BAO_TRI (1) ◆-- (0..*) PHAN_CONG_KTV
    {
      from: "wo", to: "pc", type: "composition",
      points: [[n.wo.cx, n.wo.bottom], [n.pc.cx, n.pc.top]],
      mults: [{ text: "1", x: n.wo.cx + 11, y: n.wo.bottom + 16, anchor: "start" }, { text: "0..*", x: n.pc.cx + 9, y: n.pc.top - 8, anchor: "start" }],
    },
    // Association: BAO_CAO_SU_CO (0..*) --> (1) DANH_MUC_MA_LOI
    {
      from: "bcsc", to: "fault", type: "association", directed: true,
      points: [[n.bcsc.cx - 28, n.bcsc.top], [n.fault.cx - 28, n.fault.bottom]],
      mults: [{ text: "0..*", x: n.bcsc.cx - 35, y: n.bcsc.top - 8, anchor: "end" }, { text: "1", x: n.fault.cx - 35, y: n.fault.bottom + 14, anchor: "end" }],
    },
    // Associations: LENH_BAO_TRI, KE_HOACH_BAO_TRI, YEU_CAU_BAO_TRI (0..*) -- (1) THIET_BI (merge cleanly into 1 stem)
    {
      from: "wo", to: "tb", type: "association",
      points: [[n.wo.cx + 58, n.wo.bottom], [n.wo.cx + 58, yTbBus], [n.tb.cx, yTbBus], [n.tb.cx, n.tb.top]],
      mults: [{ text: "0..*", x: n.wo.cx + 66, y: n.wo.bottom + 14, anchor: "start" }, { text: "1", x: n.tb.cx + 9, y: n.tb.top - 8, anchor: "start" }],
    },
    { from: "plan", to: "tb", type: "association", points: [[n.plan.cx, n.plan.bottom], [n.plan.cx, yTbBus]], mults: [{ text: "0..*", x: n.plan.cx + 7, y: n.plan.bottom + 14, anchor: "start" }] },
    {
      from: "yc", to: "tb", type: "association",
      points: [[n.yc.cx, n.yc.bottom], [n.yc.cx, yTbBus], [n.tb.cx, yTbBus]],
      mults: [{ text: "0..*", x: n.yc.cx + 7, y: n.yc.bottom + 14, anchor: "start" }],
    },
    // Self-Aggregation: THIET_BI (0..1) ◇-- (0..*) THIET_BI
    {
      from: "tb", to: "tb", type: "aggregation",
      points: [[n.tb.cx - 26, n.tb.bottom], [n.tb.cx - 26, yTbSelf], [n.tb.cx + 36, yTbSelf], [n.tb.cx + 36, n.tb.bottom]],
      mults: [{ text: "0..1", x: n.tb.cx - 38, y: n.tb.bottom + 14, anchor: "end" }, { text: "0..*", x: n.tb.cx + 44, y: n.tb.bottom + 14, anchor: "start" }],
    },
    // Composition: PHIEU_DU_TRU_XUAT_DUNG (1) ◆-- (1..*) CHI_TIET_PHIEU_XUAT
    {
      from: "px", to: "ctpx", type: "composition",
      points: [[n.px.cx, n.px.bottom], [n.px.cx, yCnkBus], [n.ctpx.cx, yCnkBus], [n.ctpx.cx, n.ctpx.top]],
      mults: [{ text: "1", x: n.px.cx + 11, y: n.px.bottom + 15, anchor: "start" }, { text: "1..*", x: n.ctpx.cx + 8, y: n.ctpx.top - 8, anchor: "start" }],
    },
    // Composition: PHIEU_CAP_NHAT_TON_KHO (1) ◆-- (1..*) CHI_TIET_CAP_NHAT_TON_KHO
    {
      from: "cnk", to: "ctnk", type: "composition",
      points: [[n.cnk.cx, n.cnk.bottom], [n.cnk.cx, yCnkBus], [n.ctnk.cx, yCnkBus], [n.ctnk.cx, n.ctnk.top]],
      mults: [{ text: "1", x: n.cnk.cx + 11, y: n.cnk.bottom + 15, anchor: "start" }, { text: "1..*", x: n.ctnk.cx + 8, y: n.ctnk.top - 8, anchor: "start" }],
    },
    // Associations: CHI_TIET_PHIEU_XUAT & CHI_TIET_CAP_NHAT_TON_KHO (0..*) -- (1) PHU_TUNG
    {
      from: "ctpx", to: "pt", type: "association",
      points: [[n.ctpx.right, n.ctpx.cy], [n.pt.left, n.ctpx.cy]],
      mults: [{ text: "0..*", x: n.ctpx.right + 15, y: n.ctpx.cy - 6, anchor: "middle" }, { text: "1", x: n.pt.left - 7, y: n.ctpx.cy + 15, anchor: "end" }],
    },
    {
      from: "ctnk", to: "pt", type: "association",
      points: [[n.ctnk.left, n.ctnk.cy], [n.pt.right, n.ctnk.cy]],
      mults: [{ text: "0..*", x: n.ctnk.left - 15, y: n.ctnk.cy - 6, anchor: "middle" }, { text: "1", x: n.pt.right + 7, y: n.ctnk.cy + 15, anchor: "start" }],
    },

    // --- LOWER BAND EDGES (ZERO crossings, 100% pure orthogonal!) ---
    // Composition: WorkOrderStateRegistry (1) ◆-- (8) ILenhBaoTriState
    {
      from: "reg", to: "istate", type: "composition",
      points: [[n.reg.cx, n.reg.bottom], [n.reg.cx, n.reg.bottom]], // unused
    },
    // Realization: CriticalMachineStopSlaPolicy ..|> IIncidentSlaPolicy
    { from: "sla", to: "isla", type: "realization", points: [[n.sla.cx, n.sla.top], [n.isla.cx, n.isla.bottom]] },
    // Realization: AuditLoggingExporterDecorator ..|> IReportExporter
    { from: "dec", to: "iexp", type: "realization", points: [[n.dec.cx - 24, n.dec.top], [n.iexp.cx - 24, n.iexp.bottom]] },
    // Aggregation: AuditLoggingExporterDecorator ◇-- (1) IReportExporter
    {
      from: "dec", to: "iexp", type: "aggregation",
      points: [[n.dec.cx + 38, n.dec.top], [n.dec.cx + 38, yHdlPortBus], [n.iexp.cx + 38, yHdlPortBus], [n.iexp.cx + 38, n.iexp.bottom]],
      mults: [{ text: "1", x: n.iexp.cx + 48, y: n.iexp.bottom + 14, anchor: "start" }],
    },
    // Realization: WorkOrderLifecycleCrossModuleHandler ..|> IDomainEventHandler<in TEvent>
    {
      from: "hdl", to: "ihdl", type: "realization",
      points: [[n.hdl.cx - 60, n.hdl.top], [n.hdl.cx - 60, yHdlRealBus], [n.ihdl.cx, yHdlRealBus], [n.ihdl.cx, n.ihdl.bottom]],
    },
    // Association: WorkOrderLifecycleCrossModuleHandler --> (1) IKhoInventoryPort
    {
      from: "hdl", to: "kport", type: "association", directed: true,
      points: [[n.hdl.cx + 40, n.hdl.top], [n.hdl.cx + 40, yHdlPortBus], [n.kport.cx, yHdlPortBus], [n.kport.cx, n.kport.bottom]],
      mults: [{ text: "1", x: n.kport.cx + 10, y: n.kport.bottom + 14, anchor: "start" }],
    },
  ];
  // Fix WorkOrderStateRegistry -> ILenhBaoTriState (top edge of reg to bottom edge of istate!)
  const regIdx = edges.findIndex((e) => e.from === "reg" && e.to === "istate");
  edges[regIdx] = {
    from: "reg", to: "istate", type: "composition",
    points: [[n.reg.cx, n.reg.top], [n.istate.cx, n.istate.bottom]],
    mults: [{ text: "1", x: n.reg.cx + 12, y: n.reg.top - 10, anchor: "start" }, { text: "8", x: n.istate.cx + 10, y: n.istate.bottom + 15, anchor: "start" }],
  };
  void yDecAggrX;

  const pumlRelations = [
    { from: "validator", to: "docbase", type: "dependency" },
    { from: "wo", to: "exbase", type: "dependency" },
    ...["fault", "wo", "plan", "yc", "px", "cnk"].map((id) => ({ from: id, to: "docbase", type: "generalization" })),
    { from: "reg", to: "istate", type: "composition", fromMult: "1", toMult: "8" },
    { from: "sla", to: "isla", type: "realization" },
    { from: "dec", to: "iexp", type: "realization" },
    { from: "dec", to: "iexp", type: "aggregation", toMult: "1" },
    { from: "hdl", to: "ihdl", type: "realization" },
    { from: "wo", to: "bcsc", type: "composition", fromMult: "1", toMult: "0..1" },
    { from: "wo", to: "pc", type: "composition", fromMult: "1", toMult: "0..*" },
    { from: "bcsc", to: "fault", type: "association", directed: true, fromMult: "0..*", toMult: "1" },
    { from: "wo", to: "tb", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "plan", to: "tb", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "yc", to: "tb", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "tb", to: "tb", type: "aggregation", fromMult: "0..1", toMult: "0..*" },
    { from: "px", to: "ctpx", type: "composition", fromMult: "1", toMult: "1..*" },
    { from: "cnk", to: "ctnk", type: "composition", fromMult: "1", toMult: "1..*" },
    { from: "ctpx", to: "pt", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "ctnk", to: "pt", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "hdl", to: "kport", type: "association", directed: true, toMult: "1" },
  ];

  emitDiagram({
    name: "ch3_fig3_3_uml_overview",
    title: "Hình 3.3: Sơ đồ lớp UML tổng thể (24 lớp và giao diện)",
    nodes: n,
    width,
    height,
    edges,
    pumlRelations,
  });
}

// ===========================================================================
// DIAGRAM 2: Figure 3.4 — Domain Detail (~1.35:1 Portrait A4)
// ===========================================================================
function buildFig34() {
  const n = measureAll({
    docbase: {
      kind: "abstract",
      name: "CmmsDocumentBase",
      attrs: ["+ DocumentCode : string", "+ Status : string", "+ CreatedAt : DateTime"],
      methods: [{ text: "+ ValidateBeforeSubmit() : void", isAbstract: true }, "+ GetAuditLabel() : string"],
    },
    validator: {
      kind: "class",
      name: "DocumentSubmissionValidator",
      attrs: [],
      methods: [
        "+ ValidateAndBuildAuditLabel(doc : CmmsDocumentBase) : string",
        "+ ValidateBatch(docs : IEnumerable<CmmsDocumentBase>) : IReadOnlyList<string>",
      ],
    },
    fault: {
      kind: "class",
      name: "DANH_MUC_MA_LOI",
      attrs: ["+ MaLoiId : string", "+ TrangThaiDuyet : string", "+ /IsSystemFallback : bool"],
      methods: [
        { text: "+ ProposeByTechnician(...) : DANH_MUC_MA_LOI", isStatic: true },
        { text: "+ CreateApproved(...) : DANH_MUC_MA_LOI", isStatic: true },
        "+ Approve(id : string, now : DateTime, ...) : void",
        "+ Deactivate(id : string, now : DateTime) : void",
      ],
    },
    wo: {
      kind: "class",
      name: "LENH_BAO_TRI",
      attrs: [
        "- _phanCongKtvs : List<PHAN_CONG_KTV>",
        "- _ketQuaChecklists : List<KET_QUA_CHECKLIST>",
        "+ TrangThaiLenh : string",
        "+ RowVersion : int",
      ],
      methods: [
        { text: "+ CreateIncident(...) : LENH_BAO_TRI", isStatic: true },
        { text: "+ CreatePreventive(...) : LENH_BAO_TRI", isStatic: true },
        "+ AssignTechnician(...) : PHAN_CONG_KTV",
        "+ StartOrResume(at : DateTime) : void",
        "+ Pause(reason : string) : void",
        "+ Complete(end : DateTime, ...) : void",
        "+ AcceptHandover(...) : void",
        "+ Close(nguoiDuyetDongId : string) : void",
        "+ Cancel(reason : string) : void",
      ],
    },
    plan: {
      kind: "class",
      name: "KE_HOACH_BAO_TRI",
      attrs: ["+ DonViChuKy : string", "+ GiaTriChuKy : int", "+ NgayBatDauApDung : DateOnly", "+ NgayDenHanTiepTheo : DateOnly"],
      methods: [
        { text: "+ Create(...) : KE_HOACH_BAO_TRI", isStatic: true },
        "+ UpdateSchedule(...) : void",
        "+ Deactivate() : void",
        "+ RecordWorkOrderClosed(done, next) : void",
      ],
    },
    yc: {
      kind: "class",
      name: "YEU_CAU_BAO_TRI",
      attrs: ["+ TrangThaiYeuCau : string", "+ MayDangDung : bool", "+ HanPhanHoi : DateTime"],
      methods: [
        { text: "+ Create(...) : YEU_CAU_BAO_TRI", isStatic: true },
        "+ Approve(...) : void",
        "+ Reject(...) : void",
        "+ Cancel() : void",
        "+ IsOverdue(now : DateTime) : bool",
      ],
    },
    px: {
      kind: "class",
      name: "PHIEU_DU_TRU_XUAT_DUNG",
      attrs: ["- _chiTiets : List<CHI_TIET_PHIEU_XUAT>", "+ LenhBaoTriId : string", "+ TrangThaiPhieu : string", "+ ChiTiets : IReadOnlyCollection<CHI_TIET_PHIEU_XUAT>"],
      methods: [
        { text: "+ Create(...) : PHIEU_DU_TRU_XUAT_DUNG", isStatic: true },
        "+ SubmitActualUsage(id, at, over) : void",
        "+ ApproveOverReserve(id, at) : void",
        "+ RejectOverReserve(id, at, reason) : void",
        "+ ConfirmDeductStock(id, at) : void",
        "+ Cancel(reason : string?) : void",
      ],
    },
    cnk: {
      kind: "class",
      name: "PHIEU_CAP_NHAT_TON_KHO",
      attrs: ["- _chiTiets : List<CHI_TIET_CAP_NHAT_TON_KHO>", "+ LoaiCapNhat : string", "+ TrangThaiPhieu : string", "+ ChiTiets : IReadOnlyCollection<CHI_TIET_CAP_NHAT_TON_KHO>"],
      methods: [
        { text: "+ Create(...) : PHIEU_CAP_NHAT_TON_KHO", isStatic: true },
        "+ Confirm(id : string, at : DateTime) : void",
        "+ Reject(id : string, at : DateTime) : void",
        "+ ValidateBeforeSubmit() : void",
      ],
    },
    acc: {
      kind: "class",
      name: "TAI_KHOAN",
      attrs: [
        { text: "+ MaxFailedAttempts : int = 5", isStatic: true },
        { text: "+ TemporaryLockDuration : TimeSpan", isStatic: true },
        "+ SoLanDangNhapSai : int",
        "+ ThoiDiemMoKhoaTam : DateTime?",
      ],
      methods: [
        { text: "+ CreatePending(...) : TAI_KHOAN", isStatic: true },
        "+ RegisterFailedLogin(now : DateTime) : bool",
        "+ IsTemporarilyLocked(now : DateTime) : bool",
        "+ Lock() : void",
        "+ Unlock() : void",
      ],
    },
    emp: {
      kind: "class",
      name: "NHAN_VIEN",
      attrs: ["+ NhanVienId : string", "+ CaLamViec : string?", "+ TrangThaiSanSang : string?"],
      methods: [
        { text: "+ Create(...) : NHAN_VIEN", isStatic: true },
        "+ SetReadiness(readiness : string) : void",
        "+ MarkResigned() : void",
      ],
    },
    pc: {
      kind: "class",
      name: "PHAN_CONG_KTV",
      attrs: ["+ KhungGioBatDau : DateTime", "+ KhungGioKetThuc : DateTime", "+ SoGioCongThucTe : decimal", "+ TrangThaiPhanCong : string"],
      methods: [
        { text: "+ Create(...) : PHAN_CONG_KTV", isStatic: true },
        "+ AddWorkedHours(hours : decimal) : void",
        "+ Complete(explicitHours : decimal?) : void",
        "+ CancelTransfer() : void",
      ],
    },
    bcsc: {
      kind: "class",
      name: "BAO_CAO_SU_CO",
      attrs: ["+ LenhBaoTriId : string", "+ MaLoiChinhThucId : string", "+ /DowntimeHours : double"],
      methods: [
        { text: "+ Create(...) : BAO_CAO_SU_CO", isStatic: true },
        "+ UpdateReport(...) : void",
        "+ EnsureStoppageWindow(s, e) : void",
      ],
    },
    tb: {
      kind: "class",
      name: "THIET_BI",
      attrs: ["+ ThietBiId : string", "+ ThietBiChaId : string?", "+ TrangThaiVanHanh : string", "+ NgayDuaVaoSuDung : DateOnly"],
      methods: [
        { text: "+ Create(...) : THIET_BI", isStatic: true },
        "+ UpdateInfo(...) : void",
        "+ UpdateStatus(newStatus : string) : void",
      ],
    },
    ctpx: {
      kind: "class",
      name: "CHI_TIET_PHIEU_XUAT",
      attrs: ["+ ChiTietId : long", "+ SoLuongDuTru : decimal", "+ SoLuongThucDung : decimal?"],
      methods: [],
    },
    pt: {
      kind: "class",
      name: "PHU_TUNG",
      attrs: ["+ SoLuongTonHienCo : decimal", "+ SoLuongDangDuTru : decimal", "+ /TonKhoKhaDung : decimal", "+ /IsDuoiMucToiThieu : bool"],
      methods: [
        "+ Reserve(qty : decimal, bo : bool) : void",
        "+ ReleaseReservation(qty, clamp) : void",
        "+ Consume(actual, release, ...) : void",
        "+ AdjustStock(delta, ...) : void",
      ],
    },
    ctnk: {
      kind: "class",
      name: "CHI_TIET_CAP_NHAT_TON_KHO",
      attrs: ["+ ChiTietCapNhatId : long", "+ SoLuongThayDoi : decimal"],
      methods: [],
    },
  });

  // 2 bands:
  //   Row 1: docbase + validator
  //   Row 2 (3 subclasses): fault, wo, plan
  //   Row 3 (3 subclasses): yc, px, cnk
  //   Row 4 (4 collaborators): acc, emp, pc, bcsc
  //   Row 5 (4 collaborators): tb, ctpx, pt, ctnk
  // Actually let's check edge crossings!
  //   If Row 2 = [fault, wo, plan], Row 3 = [bcsc, pc, tb], Row 4 = [yc, px, cnk], Row 5 = [acc, emp, ctpx, pt, ctnk]?
  //   Wait: keeping `fault, wo, plan, yc, px, cnk` in Row 2 & 3 makes the CmmsDocumentBase inheritance spine SUPER clean!
  const mX = 96;
  setNodePos(n.docbase, mX + 180, 28);
  setNodePos(n.validator, n.docbase.right + 70, 36);

  const r2 = placeRow(["fault", "wo", "plan"], n, mX, n.docbase.bottom + 68, 56, "top");
  const r3 = placeRow(["yc", "px", "cnk"], n, mX, r2.bottom + 84, 56, "top");

  // Row 4: THIET_BI under yc, Inventory lines directly under px & cnk
  const r4Y = r3.bottom + 78;
  setNodePos(n.tb, n.yc.cx - n.tb.w / 2, r4Y);
  setNodePos(n.ctpx, n.px.cx - n.ctpx.w / 2, r4Y);
  setNodePos(n.pt, Math.max(n.ctpx.right + 46, (n.px.right + n.cnk.left) / 2 - n.pt.w / 2), r4Y);
  setNodePos(n.ctnk, Math.max(n.pt.right + 46, n.cnk.cx - n.ctnk.w / 2), r4Y);
  if (n.tb.left < mX) shiftNodeX(n.tb, mX + n.tb.w / 2);
  if (n.ctpx.left < n.tb.right + 50) shiftNodeX(n.ctpx, n.tb.right + 50 + n.ctpx.w / 2);
  if (n.pt.left < n.ctpx.right + 46) shiftNodeX(n.pt, n.ctpx.right + 46 + n.pt.w / 2);
  if (n.ctnk.left < n.pt.right + 46) shiftNodeX(n.ctnk, n.pt.right + 46 + n.ctnk.w / 2);

  const r4Bottom = Math.max(n.tb.bottom, n.ctpx.bottom, n.pt.bottom, n.ctnk.bottom);
  const yTbSelf = n.tb.bottom + 28;
  const r5Y = Math.max(r4Bottom, yTbSelf + 18) + 46;
  const r5 = placeRow(["bcsc", "pc", "emp", "acc"], n, mX, r5Y, 44, "top");

  const maxRight = Math.max(...Object.values(n).map((x) => x.right));
  const width = Math.ceil(maxRight + 70);
  const height = Math.ceil(r5.bottom + 36);

  const genSpineX = 56;
  const woLeftSpineX = 36;
  const assocSpineX = 16;
  const rightSpineX = width - 26;
  const yGenBus2 = n.docbase.bottom + 34;
  const yGenBus3 = r2.bottom + 42;
  const yTbBus = r3.bottom + 34;
  const yPxBus = r3.bottom + 54;
  const yCnkBus = r3.bottom + 54;
  const yWoCollabBus = Math.max(r4Bottom, yTbSelf + 18) + 22;

  const edges = [
    // Dependency: Validator ..> CmmsDocumentBase
    { from: "validator", to: "docbase", type: "dependency", points: [[n.validator.left, n.docbase.cy], [n.docbase.right, n.docbase.cy]] },

    // Generalization spine: 6 subclasses --|> CmmsDocumentBase
    { type: "generalization", noArrow: true, points: [[genSpineX, yGenBus2], [n.plan.cx, yGenBus2]] },
    { from: "docbase", to: "docbase", type: "generalization", points: [[n.docbase.cx, yGenBus2], [n.docbase.cx, n.docbase.bottom]] },
    ...["fault", "wo", "plan"].map((id) => ({
      from: id, to: "docbase", type: "generalization", noArrow: true,
      points: [[n[id].cx, n[id].top], [n[id].cx, yGenBus2]],
    })),
    { type: "generalization", noArrow: true, points: [[genSpineX, yGenBus2], [genSpineX, yGenBus3], [n.cnk.cx, yGenBus3]] },
    ...["yc", "px", "cnk"].map((id) => ({
      from: id, to: "docbase", type: "generalization", noArrow: true,
      points: [[n[id].cx, n[id].top], [n[id].cx, yGenBus3]],
    })),

    // Composition: LENH_BAO_TRI (1) ◆-- (0..1) BAO_CAO_SU_CO (via clean left spine at woLeftSpineX)
    {
      from: "wo", to: "bcsc", type: "composition",
      points: [
        [n.wo.cx - 34, n.wo.bottom],
        [n.wo.cx - 34, r2.bottom + 18],
        [woLeftSpineX, r2.bottom + 18],
        [woLeftSpineX, n.bcsc.cy - 20],
        [n.bcsc.left, n.bcsc.cy - 20],
      ],
      mults: [
        { text: "1", x: n.wo.cx - 46, y: n.wo.bottom + 12, anchor: "end" },
        { text: "0..1", x: n.bcsc.left - 7, y: n.bcsc.cy - 26, anchor: "end" },
      ],
    },
    // Composition: LENH_BAO_TRI (1) ◆-- (0..*) PHAN_CONG_KTV (drops cleanly right of tb, above r5!)
    {
      from: "wo", to: "pc", type: "composition",
      points: [
        [n.wo.cx + 18, n.wo.bottom],
        [n.wo.cx + 18, r2.bottom + 58],
        [n.yc.right + 22, r2.bottom + 58],
        [n.yc.right + 22, yWoCollabBus],
        [n.pc.cx, yWoCollabBus],
        [n.pc.cx, n.pc.top],
      ],
      mults: [
        { text: "1", x: n.wo.cx + 28, y: n.wo.bottom + 14, anchor: "start" },
        { text: "0..*", x: n.pc.cx + 9, y: n.pc.top - 8, anchor: "start" },
      ],
    },
    // Association: PHAN_CONG_KTV (0..*) --> (1) NHAN_VIEN
    {
      from: "pc", to: "emp", type: "association", directed: true,
      points: [[n.pc.right, n.emp.cy], [n.emp.left, n.emp.cy]],
      mults: [{ text: "0..*", x: n.pc.right + 7, y: n.emp.cy - 6, anchor: "start" }, { text: "1", x: n.emp.left - 8, y: n.emp.cy + 15, anchor: "end" }],
    },
    // Association: TAI_KHOAN (0..1) -- (1) NHAN_VIEN
    {
      from: "acc", to: "emp", type: "association",
      points: [[n.acc.left, n.emp.cy], [n.emp.right, n.emp.cy]],
      mults: [{ text: "0..1", x: n.acc.left - 7, y: n.emp.cy - 6, anchor: "end" }, { text: "1", x: n.emp.right + 7, y: n.emp.cy + 15, anchor: "start" }],
    },
    // Association: BAO_CAO_SU_CO (0..*) --> (1) DANH_MUC_MA_LOI (outer far-left spine at assocSpineX)
    {
      from: "bcsc", to: "fault", type: "association", directed: true,
      points: [[n.bcsc.left, n.bcsc.cy + 18], [assocSpineX, n.bcsc.cy + 18], [assocSpineX, n.fault.cy], [n.fault.left, n.fault.cy]],
      mults: [{ text: "0..*", x: n.bcsc.left - 7, y: n.bcsc.cy + 33, anchor: "end" }, { text: "1", x: n.fault.left - 7, y: n.fault.cy - 6, anchor: "end" }],
    },
    // Associations: YEU_CAU, KE_HOACH, LENH_BAO_TRI (0..*) -- (1) THIET_BI (merge cleanly onto yTbBus above tb!)
    {
      from: "yc", to: "tb", type: "association",
      points: [[n.yc.cx, n.yc.bottom], [n.yc.cx, yTbBus], [n.tb.cx, yTbBus], [n.tb.cx, n.tb.top]],
      mults: [{ text: "0..*", x: n.yc.cx + 8, y: n.yc.bottom + 14, anchor: "start" }, { text: "1", x: n.tb.cx + 10, y: n.tb.top - 8, anchor: "start" }],
    },
    {
      from: "plan", to: "tb", type: "association",
      points: [[n.plan.right, n.plan.cy], [rightSpineX, n.plan.cy], [rightSpineX, yTbBus], [n.tb.cx, yTbBus]],
      mults: [{ text: "0..*", x: n.plan.right + 8, y: n.plan.cy - 6, anchor: "start" }],
    },
    {
      from: "wo", to: "tb", type: "association",
      points: [[n.wo.cx + 76, n.wo.bottom], [n.wo.cx + 76, r2.bottom + 26], [n.cnk.right + 20, r2.bottom + 26], [n.cnk.right + 20, yTbBus - 10], [n.tb.cx + 26, yTbBus - 10], [n.tb.cx + 26, n.tb.top]],
      mults: [{ text: "0..*", x: n.wo.cx + 84, y: n.wo.bottom + 14, anchor: "start" }],
    },
    // Self-Aggregation: THIET_BI (0..1) ◇-- (0..*) THIET_BI
    {
      from: "tb", to: "tb", type: "aggregation",
      points: [[n.tb.cx - 28, n.tb.bottom], [n.tb.cx - 28, yTbSelf], [n.tb.cx + 38, yTbSelf], [n.tb.cx + 38, n.tb.bottom]],
      mults: [{ text: "0..1", x: n.tb.cx - 38, y: n.tb.bottom + 15, anchor: "end" }, { text: "0..*", x: n.tb.cx + 46, y: n.tb.bottom + 15, anchor: "start" }],
    },
    // Composition: PHIEU_DU_TRU_XUAT_DUNG (1) ◆-- (1..*) CHI_TIET_PHIEU_XUAT
    {
      from: "px", to: "ctpx", type: "composition",
      points: [[n.px.cx, n.px.bottom], [n.px.cx, yPxBus], [n.ctpx.cx, yPxBus], [n.ctpx.cx, n.ctpx.top]],
      mults: [{ text: "1", x: n.px.cx + 12, y: n.px.bottom + 14, anchor: "start" }, { text: "1..*", x: n.ctpx.cx + 9, y: n.ctpx.top - 8, anchor: "start" }],
    },
    // Composition: PHIEU_CAP_NHAT_TON_KHO (1) ◆-- (1..*) CHI_TIET_CAP_NHAT_TON_KHO
    {
      from: "cnk", to: "ctnk", type: "composition",
      points: [[n.cnk.cx, n.cnk.bottom], [n.cnk.cx, yCnkBus], [n.ctnk.cx, yCnkBus], [n.ctnk.cx, n.ctnk.top]],
      mults: [{ text: "1", x: n.cnk.cx + 12, y: n.cnk.bottom + 14, anchor: "start" }, { text: "1..*", x: n.ctnk.cx + 9, y: n.ctnk.top - 8, anchor: "start" }],
    },
    // Associations: CHI_TIET_PHIEU_XUAT & CHI_TIET_CAP_NHAT_TON_KHO (0..*) -- (1) PHU_TUNG
    {
      from: "ctpx", to: "pt", type: "association",
      points: [[n.ctpx.right, n.ctpx.cy], [n.pt.left, n.ctpx.cy]],
      mults: [{ text: "0..*", x: n.ctpx.right + 16, y: n.ctpx.cy - 6, anchor: "middle" }, { text: "1", x: n.pt.left - 8, y: n.ctpx.cy + 15, anchor: "end" }],
    },
    {
      from: "ctnk", to: "pt", type: "association",
      points: [[n.ctnk.left, n.ctnk.cy], [n.pt.right, n.ctnk.cy]],
      mults: [{ text: "0..*", x: n.ctnk.left - 16, y: n.ctnk.cy - 6, anchor: "middle" }, { text: "1", x: n.pt.right + 8, y: n.ctnk.cy + 15, anchor: "start" }],
    },
  ];

  // Wait: check `px->ctpx` corridor `r3.bottom + 14` vs `yc->tb` (`yTbBus = r3.bottom + 50`) vs `cnk->ctnk` (`yCnkBus = r4.bottom + 40`) — all distinct!
  const pumlRelations = [
    { from: "validator", to: "docbase", type: "dependency" },
    ...["fault", "wo", "plan", "yc", "px", "cnk"].map((id) => ({ from: id, to: "docbase", type: "generalization" })),
    { from: "wo", to: "bcsc", type: "composition", fromMult: "1", toMult: "0..1" },
    { from: "wo", to: "pc", type: "composition", fromMult: "1", toMult: "0..*" },
    { from: "pc", to: "emp", type: "association", directed: true, fromMult: "0..*", toMult: "1" },
    { from: "acc", to: "emp", type: "association", fromMult: "0..1", toMult: "1" },
    { from: "bcsc", to: "fault", type: "association", directed: true, fromMult: "0..*", toMult: "1" },
    { from: "yc", to: "tb", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "plan", to: "tb", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "wo", to: "tb", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "tb", to: "tb", type: "aggregation", fromMult: "0..1", toMult: "0..*" },
    { from: "px", to: "ctpx", type: "composition", fromMult: "1", toMult: "1..*" },
    { from: "cnk", to: "ctnk", type: "composition", fromMult: "1", toMult: "1..*" },
    { from: "ctpx", to: "pt", type: "association", fromMult: "0..*", toMult: "1" },
    { from: "ctnk", to: "pt", type: "association", fromMult: "0..*", toMult: "1" },
  ];

  emitDiagram({
    name: "ch3_fig3_4_uml_domain_detail",
    title: "Hình 3.4: Sơ đồ lớp chuyên biệt 1 — Kế thừa chứng từ và thực thể miền",
    nodes: n,
    width,
    height,
    edges,
    pumlRelations,
  });
}

// ===========================================================================
// DIAGRAM 3: Figure 3.5 — Exception Hierarchy (~1.8:1 Portrait A4, 2 rows of 3)
// ===========================================================================
function buildFig35() {
  const n = measureAll({
    sysex: { kind: "class", name: "Exception", minW: 150, attrs: [], methods: [] },
    exbase: {
      kind: "abstract",
      theme: "exception",
      name: "CmmsDomainException",
      attrs: ["+ StatusCode : int", "+ ErrorCode : string"],
      methods: ["# CmmsDomainException(message : string, statusCode : int, errorCode : string)"],
    },
    mw: {
      kind: "class",
      name: "ExceptionHandlingMiddleware",
      attrs: ["- next : RequestDelegate", "- logger : ILogger<ExceptionHandlingMiddleware>", "- env : IHostEnvironment?"],
      methods: [
        "+ InvokeAsync(context : HttpContext) : Task",
        { text: "- WriteJsonErrorAsync(ctx : HttpContext, status : int, msg : string) : Task", isStatic: true },
      ],
    },
    e1: { kind: "class", theme: "exception", name: "ValidationException", attrs: [], methods: ["+ ValidationException(message : string)"] },
    e2: { kind: "class", theme: "exception", name: "ForbiddenDomainException", attrs: [], methods: ["+ ForbiddenDomainException(message : string)"] },
    e3: { kind: "class", theme: "exception", name: "NotFoundDomainException", attrs: [], methods: ["+ NotFoundDomainException(message : string)"] },
    e4: { kind: "class", theme: "exception", name: "InvalidStateTransitionException", attrs: [], methods: ["+ InvalidStateTransitionException(message : string)"] },
    e5: { kind: "class", theme: "exception", name: "ConcurrencyConflictException", attrs: [], methods: ["+ ConcurrencyConflictException(message : string)"] },
    e6: { kind: "class", theme: "exception", name: "BusinessRuleException", attrs: [], methods: ["+ BusinessRuleException(message : string)"] },
  });

  const mX = 62;
  const r3 = placeRow(["e1", "e2", "e3"], n, mX, 270, 32, "top");
  const r4 = placeRow(["e4", "e5", "e6"], n, mX, r3.bottom + 54, 32, "top");
  // Align row 3 & 4 nicely
  const spanW = Math.max(r3.endX, r4.endX) - mX;
  setNodePos(n.exbase, mX + 10, 114);
  setNodePos(n.sysex, n.exbase.cx - n.sysex.w / 2, 26);
  setNodePos(n.mw, n.exbase.right + 76, 108);

  const width = Math.ceil(Math.max(mX + spanW, n.mw.right) + 38);
  const height = Math.ceil(r4.bottom + 30);
  const spineX = 28;
  const yBus3 = n.exbase.bottom + 36;
  const yBus4 = r3.bottom + 27;

  const edges = [
    { from: "exbase", to: "sysex", type: "generalization", color: COLORS.exGenLine, points: [[n.exbase.cx, n.exbase.top], [n.sysex.cx, n.sysex.bottom]] },
    { from: "mw", to: "exbase", type: "dependency", color: COLORS.exDepLine, points: [[n.mw.left, n.exbase.cy], [n.exbase.right, n.exbase.cy]] },
    { type: "generalization", color: COLORS.exGenLine, noArrow: true, points: [[spineX, yBus3], [n.e3.cx, yBus3]] },
    { from: "exbase", to: "exbase", type: "generalization", color: COLORS.exGenLine, points: [[n.exbase.cx, yBus3], [n.exbase.cx, n.exbase.bottom]] },
    ...["e1", "e2", "e3"].map((id) => ({
      from: id, to: "exbase", type: "generalization", color: COLORS.exGenLine, noArrow: true,
      points: [[n[id].cx, n[id].top], [n[id].cx, yBus3]],
    })),
    { type: "generalization", color: COLORS.exGenLine, noArrow: true, points: [[spineX, yBus3], [spineX, yBus4], [n.e6.cx, yBus4]] },
    ...["e4", "e5", "e6"].map((id) => ({
      from: id, to: "exbase", type: "generalization", color: COLORS.exGenLine, noArrow: true,
      points: [[n[id].cx, n[id].top], [n[id].cx, yBus4]],
    })),
  ];

  const pumlRelations = [
    { from: "exbase", to: "sysex", type: "generalization" },
    { from: "mw", to: "exbase", type: "dependency" },
    ...["e1", "e2", "e3", "e4", "e5", "e6"].map((id) => ({ from: id, to: "exbase", type: "generalization" })),
  ];

  emitDiagram({
    name: "ch3_fig3_5_uml_exceptions",
    title: "Hình 3.5: Sơ đồ lớp chuyên biệt 2 — Hệ phân cấp ngoại lệ miền",
    nodes: n,
    width,
    height,
    edges,
    pumlRelations,
  });
}

// ===========================================================================
// DIAGRAM 4: Figure 3.6 — State Pattern (~1.16:1 Portrait A4)
// ===========================================================================
function buildFig36() {
  const n = measureAll({
    istate: {
      kind: "interface",
      name: "ILenhBaoTriState",
      methods: [
        "+ StateCode : string",
        "+ EnsureCanReschedule(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanAssignTechnician(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanStart(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanPause(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanComplete(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanRecordExecutionData(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanAcceptHandover(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanClose(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanCancel(wo : LENH_BAO_TRI) : void",
      ],
    },
    ireg: {
      kind: "interface",
      name: "IWorkOrderStateRegistry",
      methods: ["+ Resolve(status : string) : ILenhBaoTriState"],
    },
    sbase: {
      kind: "abstract",
      name: "WorkOrderStateBase",
      attrs: ["+ StateCode : string"],
      methods: [
        "# Deny(wo : LENH_BAO_TRI, action : string) : InvalidStateTransitionException",
        "+ EnsureCanReschedule(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanAssignTechnician(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanStart(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanPause(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanComplete(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanRecordExecutionData(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanAcceptHandover(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanClose(wo : LENH_BAO_TRI) : void",
        "+ EnsureCanCancel(wo : LENH_BAO_TRI) : void",
      ],
    },
    reg: {
      kind: "class",
      name: "WorkOrderStateRegistry",
      attrs: ["- _states : IReadOnlyDictionary<string, ILenhBaoTriState>"],
      methods: ["+ Resolve(status : string) : ILenhBaoTriState"],
    },
    st1: { kind: "class", name: "MoiTaoState", attrs: [], methods: ["+ MoiTaoState()", "+ EnsureCanReschedule(wo)", "+ EnsureCanAssignTechnician(wo)", "+ EnsureCanCancel(wo)"] },
    st2: { kind: "class", name: "DaPhanCongState", attrs: [], methods: ["+ DaPhanCongState()", "+ EnsureCanReschedule(wo)", "+ EnsureCanAssignTechnician(wo)", "+ EnsureCanStart(wo)", "+ EnsureCanCancel(wo)"] },
    st3: { kind: "class", name: "DangThucHienState", attrs: [], methods: ["+ DangThucHienState()", "+ EnsureCanReschedule(wo)", "+ EnsureCanAssignTechnician(wo)", "+ EnsureCanStart(wo)", "+ EnsureCanPause(wo)", "+ EnsureCanComplete(wo)", "+ EnsureCanRecordExecutionData(wo)", "+ EnsureCanCancel(wo)"] },
    st4: { kind: "class", name: "TamDungState", attrs: [], methods: ["+ TamDungState()", "+ EnsureCanReschedule(wo)", "+ EnsureCanAssignTechnician(wo)", "+ EnsureCanStart(wo)", "+ EnsureCanComplete(wo)", "+ EnsureCanCancel(wo)"] },
    st5: { kind: "class", name: "DaHoanThanhState", attrs: [], methods: ["+ DaHoanThanhState()", "+ EnsureCanRecordExecutionData(wo)", "+ EnsureCanAcceptHandover(wo)", "+ EnsureCanCancel(wo)"] },
    st6: { kind: "class", name: "DaNghiemThuState", attrs: [], methods: ["+ DaNghiemThuState()", "+ EnsureCanClose(wo)"] },
    st7: { kind: "class", name: "DaDongState", attrs: [], methods: ["+ DaDongState()"] },
    st8: { kind: "class", name: "DaHuyState", attrs: [], methods: ["+ DaHuyState()"] },
  });

  const mX = 62;
  const rA = placeRow(["st1", "st2", "st3", "st4"], n, mX, 558, 26, "top");
  const rAWidth = rA.endX - mX;
  const rBWidth = n.st5.w + 28 + n.st6.w + 28 + n.st7.w + 28 + n.st8.w;
  const rBStartX = mX + (rAWidth - rBWidth) / 2;
  const rB = placeRow(["st5", "st6", "st7", "st8"], n, rBStartX, rA.bottom + 54, 28, "top");

  setNodePos(n.sbase, mX + 18, 276);
  setNodePos(n.istate, n.sbase.cx - n.istate.w / 2, 26);
  setNodePos(n.reg, n.sbase.right + 84, 276);
  setNodePos(n.ireg, n.reg.cx - n.ireg.w / 2, 96);

  const width = Math.ceil(Math.max(rA.endX, n.reg.right) + 38);
  const height = Math.ceil(rB.bottom + 30);
  const leftSpineX = 28;
  const yRowABus = Math.max(n.sbase.bottom, n.reg.bottom) + 30;
  const yRowBBus = rA.bottom + 27;
  const yComp = n.istate.bottom + 26;

  // Adjust Row A/B cleanly if needed
  const edges = [
    { from: "sbase", to: "istate", type: "realization", points: [[n.sbase.cx, n.sbase.top], [n.istate.cx, n.istate.bottom]] },
    { from: "reg", to: "ireg", type: "realization", points: [[n.reg.cx, n.reg.top], [n.ireg.cx, n.ireg.bottom]] },
    {
      from: "reg", to: "istate", type: "composition",
      points: [[n.reg.left, n.reg.top + 28], [n.reg.left - 34, n.reg.top + 28], [n.reg.left - 34, yComp], [n.istate.cx + 42, yComp], [n.istate.cx + 42, n.istate.bottom]],
      mults: [{ text: "1", x: n.reg.left - 22, y: n.reg.top + 21, anchor: "end" }, { text: "8", x: n.istate.cx + 52, y: n.istate.bottom + 15, anchor: "start" }],
    },
    { type: "generalization", noArrow: true, points: [[leftSpineX, yRowABus], [n.st4.cx, yRowABus]] },
    { from: "sbase", to: "sbase", type: "generalization", points: [[n.sbase.cx, yRowABus], [n.sbase.cx, n.sbase.bottom]] },
    ...["st1", "st2", "st3", "st4"].map((id) => ({ from: id, to: "sbase", type: "generalization", noArrow: true, points: [[n[id].cx, n[id].top], [n[id].cx, yRowABus]] })),
    { type: "generalization", noArrow: true, points: [[leftSpineX, yRowABus], [leftSpineX, yRowBBus], [n.st8.cx, yRowBBus]] },
    ...["st5", "st6", "st7", "st8"].map((id) => ({ from: id, to: "sbase", type: "generalization", noArrow: true, points: [[n[id].cx, n[id].top], [n[id].cx, yRowBBus]] })),
  ];

  const pumlRelations = [
    { from: "sbase", to: "istate", type: "realization" },
    { from: "reg", to: "ireg", type: "realization" },
    { from: "reg", to: "istate", type: "composition", fromMult: "1", toMult: "8" },
    ...["st1", "st2", "st3", "st4", "st5", "st6", "st7", "st8"].map((id) => ({ from: id, to: "sbase", type: "generalization" })),
  ];

  emitDiagram({
    name: "ch3_fig3_6_uml_state",
    title: "Hình 3.6: Sơ đồ lớp chuyên biệt 3 — State Pattern (8 lớp trạng thái)",
    nodes: n,
    width,
    height,
    edges,
    pumlRelations,
  });
}

// ===========================================================================
// DIAGRAM 5: Figure 3.7 — Strategy & Decorator Pattern (~1.65:1 Portrait A4)
// Stacked cleanly: Top = SLA Strategy (left) + Search Strategy (right)
//                  Bottom = Report Exporter Strategy + Decorator (centered)
// ===========================================================================
function buildFig37() {
  const n = measureAll({
    isla: {
      kind: "interface",
      name: "IIncidentSlaPolicy",
      methods: ["+ PolicyCode : string", "+ CanHandle(context : IncidentSlaContext) : bool", "+ CalculateResponseDeadline(context : IncidentSlaContext) : DateTime"],
    },
    sla1: {
      kind: "class",
      name: "CriticalMachineStopSlaPolicy",
      attrs: [{ text: "+ MinimumResponseMinutes : int = 15", isStatic: true }, "+ PolicyCode : string"],
      methods: ["+ CanHandle(ctx : IncidentSlaContext) : bool", "+ CalculateResponseDeadline(ctx) : DateTime"],
    },
    sla2: {
      kind: "class",
      name: "StandardSlaPolicy",
      attrs: ["+ PolicyCode : string"],
      methods: ["+ CanHandle(ctx : IncidentSlaContext) : bool", "+ CalculateResponseDeadline(ctx) : DateTime"],
    },
    isearch: {
      kind: "interface",
      name: "ISearchScoringStrategy",
      methods: ["+ StrategyName : string", "+ ExtractTokens(rawQuery : string?) : IReadOnlyList<string>", "+ Evaluate(rawQuery : string?, weightedFields : string?[]) : SearchMatchResult"],
    },
    sr1: {
      kind: "class",
      name: "WeightedNaturalSearchStrategy",
      attrs: [{ text: "- StopWords : HashSet<string>", isStatic: true }, { text: "- SeparatorRegex : Regex", isStatic: true }, "+ StrategyName : string"],
      methods: ["+ ExtractTokens(q : string?) : IReadOnlyList<string>", "+ Evaluate(q, fields) : SearchMatchResult"],
    },
    sr2: {
      kind: "class",
      name: "ExactPrefixSearchStrategy",
      attrs: ["+ StrategyName : string"],
      methods: ["+ ExtractTokens(q : string?) : IReadOnlyList<string>", "+ Evaluate(q, fields) : SearchMatchResult"],
    },
    iexp: {
      kind: "interface",
      name: "IReportExporter",
      methods: [
        "+ FormatName : string",
        "+ ContentType : string",
        "+ FileExtension : string",
        "+ Export(title : string, subtitle : string, headers : List<string>, rows : List<List<string>>) : byte[]",
      ],
    },
    ex1: {
      kind: "class",
      name: "ExcelReportExporter",
      attrs: ['+ FormatName : string = "excel"', "+ ContentType : string", '+ FileExtension : string = ".xlsx"'],
      methods: ["+ Export(title, subtitle, headers, rows) : byte[]"],
    },
    ex2: {
      kind: "class",
      name: "PdfReportExporter",
      attrs: ['+ FormatName : string = "pdf"', "+ ContentType : string", '+ FileExtension : string = ".pdf"'],
      methods: ["+ Export(title, subtitle, headers, rows) : byte[]"],
    },
    dec: {
      kind: "class",
      name: "AuditLoggingExporterDecorator",
      attrs: ["- inner : IReportExporter", "- logger : ILogger<AuditLoggingExporterDecorator>", "+ FormatName : string", "+ ContentType : string", "+ FileExtension : string"],
      methods: ["+ Export(title, subtitle, headers, rows) : byte[]"],
    },
  });

  // Top Band: SLA (left) + Search (right)
  const rTop = placeRow(["sla1", "sla2"], n, 38, 148, 24, "top");
  setNodePos(n.isla, (n.sla1.left + n.sla2.right) / 2 - n.isla.w / 2, 26);

  const srStartX = Math.max(rTop.endX, n.isla.right) + 56;
  const rTopR = placeRow(["sr1", "sr2"], n, srStartX, 148, 24, "top");
  setNodePos(n.isearch, (n.sr1.left + n.sr2.right) / 2 - n.isearch.w / 2, 26);

  const totalW = Math.max(rTopR.endX, n.isearch.right) + 38;

  // Bottom Band: Exporter Strategy + Decorator (horizontal arrangement, super compact & crisp!)
  const botStartY = Math.max(rTop.bottom, rTopR.bottom) + 58;
  const expRowW = n.ex1.w + 28 + n.ex2.w + 28 + n.dec.w;
  const expStartX = (totalW - expRowW) / 2;
  const rBot = placeRow(["ex1", "ex2", "dec"], n, expStartX, botStartY + n.iexp.h + 52, 28, "top");
  setNodePos(n.iexp, (n.ex1.left + n.dec.right) / 2 - n.iexp.w / 2, botStartY);

  const width = Math.ceil(Math.max(totalW, rBot.endX + 92));
  const height = Math.ceil(rBot.bottom + 34);
  const ySlaBus = n.isla.bottom + 26;
  const ySrBus = n.isearch.bottom + 26;
  const yExpBus = n.iexp.bottom + 26;
  const aggrX = Math.max(n.dec.right, n.iexp.right) + 38;

  const edges = [
    // SLA
    { type: "realization", noArrow: true, points: [[n.sla1.cx, ySlaBus], [n.sla2.cx, ySlaBus]] },
    { from: "sla1", to: "isla", type: "realization", noArrow: true, points: [[n.sla1.cx, n.sla1.top], [n.sla1.cx, ySlaBus]] },
    { from: "sla2", to: "isla", type: "realization", noArrow: true, points: [[n.sla2.cx, n.sla2.top], [n.sla2.cx, ySlaBus]] },
    { from: "sla1", to: "isla", type: "realization", points: [[n.isla.cx, ySlaBus], [n.isla.cx, n.isla.bottom]] },

    // Search
    { type: "realization", noArrow: true, points: [[n.sr1.cx, ySrBus], [n.sr2.cx, ySrBus]] },
    { from: "sr1", to: "isearch", type: "realization", noArrow: true, points: [[n.sr1.cx, n.sr1.top], [n.sr1.cx, ySrBus]] },
    { from: "sr2", to: "isearch", type: "realization", noArrow: true, points: [[n.sr2.cx, n.sr2.top], [n.sr2.cx, ySrBus]] },
    { from: "sr1", to: "isearch", type: "realization", points: [[n.isearch.cx, ySrBus], [n.isearch.cx, n.isearch.bottom]] },

    // Exporter Strategy (ex1, ex2, dec all realize IReportExporter via shared bus!)
    { type: "realization", noArrow: true, points: [[n.ex1.cx, yExpBus], [n.dec.cx, yExpBus]] },
    { from: "ex1", to: "iexp", type: "realization", noArrow: true, points: [[n.ex1.cx, n.ex1.top], [n.ex1.cx, yExpBus]] },
    { from: "ex2", to: "iexp", type: "realization", noArrow: true, points: [[n.ex2.cx, n.ex2.top], [n.ex2.cx, yExpBus]] },
    { from: "dec", to: "iexp", type: "realization", noArrow: true, points: [[n.dec.cx, n.dec.top], [n.dec.cx, yExpBus]] },
    { from: "ex1", to: "iexp", type: "realization", points: [[n.iexp.cx, yExpBus], [n.iexp.cx, n.iexp.bottom]] },

    // Decorator ◇-- (1) IReportExporter (routed cleanly on outer right!)
    {
      from: "dec", to: "iexp", type: "aggregation",
      points: [[n.dec.right, n.dec.cy], [aggrX, n.dec.cy], [aggrX, n.iexp.cy], [n.iexp.right, n.iexp.cy]],
      mults: [{ text: "1", x: n.iexp.right + 12, y: n.iexp.cy - 6, anchor: "start" }],
    },
  ];

  const pumlRelations = [
    { from: "sla1", to: "isla", type: "realization" },
    { from: "sla2", to: "isla", type: "realization" },
    { from: "sr1", to: "isearch", type: "realization" },
    { from: "sr2", to: "isearch", type: "realization" },
    { from: "ex1", to: "iexp", type: "realization" },
    { from: "ex2", to: "iexp", type: "realization" },
    { from: "dec", to: "iexp", type: "realization" },
    { from: "dec", to: "iexp", type: "aggregation", toMult: "1" },
  ];

  emitDiagram({
    name: "ch3_fig3_7_uml_strategy_decorator",
    title: "Hình 3.7: Sơ đồ lớp chuyên biệt 4 — Strategy và Decorator Pattern",
    nodes: n,
    width,
    height,
    edges,
    pumlRelations,
  });
}

// ===========================================================================
// DIAGRAM 6: Figure 3.8 — Observer & 4 Cross-Module Ports (~1.35:1 Portrait A4)
// ===========================================================================
function buildFig38() {
  const n = measureAll({
    ievent: { kind: "interface", name: "IDomainEvent", methods: ["+ EventId : Guid", "+ OccurredOn : DateTime"] },
    ev1: {
      kind: "class", name: "WorkOrderStartedEvent",
      attrs: ["+ EventId : Guid", "+ LenhBaoTriId : string", "+ ThietBiId : string", "+ LoaiLenh : string", "+ OccurredOn : DateTime"],
      methods: [],
    },
    ev2: {
      kind: "class", name: "WorkOrderClosedEvent",
      attrs: ["+ EventId : Guid", "+ LenhBaoTriId : string", "+ ThietBiId : string", "+ LoaiLenh : string", "+ TinhTrangSauBaoTri : string", "+ YeuCauId : string?", "+ KeHoachId : string?", "+ OccurredOn : DateTime"],
      methods: [],
    },
    ev3: {
      kind: "class", name: "WorkOrderCancelledEvent",
      attrs: ["+ EventId : Guid", "+ LenhBaoTriId : string", "+ ThietBiId : string", "+ YeuCauId : string?", "+ OccurredOn : DateTime"],
      methods: [],
    },
    ev4: {
      kind: "class", name: "FaultCodeProposedEvent",
      attrs: ["+ EventId : Guid", "+ MaLoiId : string", "+ TenLoaiSuCo : string", "+ NguoiDeXuatId : string", "+ OccurredOn : DateTime"],
      methods: [],
    },
    ev5: {
      kind: "class", name: "EquipmentDecommissionedEvent",
      attrs: ["+ EventId : Guid", "+ ThietBiId : string", "+ ActorNhanVienId : string?", "+ OccurredOn : DateTime"],
      methods: [],
    },
    ibus: { kind: "interface", name: "IDomainEventBus", methods: ["+ PublishAsync<TEvent>(domainEvent : TEvent, ct : CancellationToken) : Task"] },
    bus: {
      kind: "class", name: "InProcessDomainEventBus",
      attrs: ["- serviceProvider : IServiceProvider", "- logger : ILogger<InProcessDomainEventBus>"],
      methods: ["+ PublishAsync<TEvent>(domainEvent : TEvent, ct : CancellationToken) : Task"],
    },
    ihdl: { kind: "interface", name: "IDomainEventHandler<in TEvent>", methods: ["+ HandleAsync(domainEvent : TEvent, ct : CancellationToken) : Task"] },
    hdl: {
      kind: "class", name: "WorkOrderLifecycleCrossModuleHandler",
      attrs: ["- db : CmmsDbContext", "- equipmentPort : IEquipmentPort", "- khoPort : IKhoInventoryPort"],
      methods: [
        "+ HandleAsync(ev : WorkOrderStartedEvent, ct) : Task",
        "+ HandleAsync(ev : WorkOrderClosedEvent, ct) : Task",
        "+ HandleAsync(ev : WorkOrderCancelledEvent, ct) : Task",
        "+ HandleAsync(ev : EquipmentDecommissionedEvent, ct) : Task",
      ],
    },
    p1: {
      kind: "interface", name: "IKhoInventoryPort",
      methods: [
        "+ HasPendingOrUnconfirmedMaterialSlipAsync(id, ct) : Task<bool>",
        "+ HasConfirmedMaterialSlipAsync(id, ct) : Task<bool>",
        "+ ReleaseReservedPartsForCancelledWorkOrderAsync(id, ct) : Task",
      ],
    },
    p2: {
      kind: "interface", name: "IEquipmentPort",
      methods: [
        "+ GetEquipmentBasicAsync(id, ct) : Task<EquipmentBasicInfo?>",
        "+ GetEquipmentMapAsync(ids, ct) : Task<IReadOnlyDictionary<...>>",
        "+ GetFleetSummaryAsync(ct) : Task<EquipmentFleetSummary>",
        "+ UpdateOperatingStatusAsync(id, newStatus, ct) : Task",
      ],
    },
    p3: {
      kind: "interface", name: "IWorkOrderPort",
      methods: [
        "+ WorkOrderExistsAsync(id : string, ct) : Task<bool>",
        "+ GetWorkOrderStatusAsync(id : string, ct) : Task<string?>",
        "+ IsTechnicianAssignedToWorkOrderAsync(id, ktvId, ct) : Task<bool>",
      ],
    },
    p4: {
      kind: "interface", name: "IKnowledgeBaseQueryPort",
      methods: ["+ SuggestFaultCodesAsync(query, nhomId?, ct) : Task<IReadOnlyList<FaultCodeDetailDto>>"],
    },
    a1: {
      kind: "class", name: "EfKhoInventoryPort",
      attrs: ["- db : CmmsDbContext"],
      methods: [
        "+ HasPendingOrUnconfirmedMaterialSlipAsync(id, ct) : Task<bool>",
        "+ HasConfirmedMaterialSlipAsync(id, ct) : Task<bool>",
        "+ ReleaseReservedPartsForCancelledWorkOrderAsync(id, ct) : Task",
      ],
    },
    a2: {
      kind: "class", name: "EfEquipmentPort",
      attrs: ["- db : CmmsDbContext"],
      methods: [
        "+ GetEquipmentBasicAsync(id, ct) : Task<EquipmentBasicInfo?>",
        "+ GetEquipmentMapAsync(ids, ct) : Task<IReadOnlyDictionary<...>>",
        "+ GetFleetSummaryAsync(ct) : Task<EquipmentFleetSummary>",
        "+ UpdateOperatingStatusAsync(id, newStatus, ct) : Task",
      ],
    },
    a3: {
      kind: "class", name: "LenhBaoTriService",
      attrs: ["- _repo : ILenhBaoTriRepository", "- _khoPort : IKhoInventoryPort", "- _equipmentPort : IEquipmentPort", "- _eventBus : IDomainEventBus", "- _stateRegistry : IWorkOrderStateRegistry"],
      methods: [
        "+ WorkOrderExistsAsync(id : string, ct) : Task<bool>",
        "+ GetWorkOrderStatusAsync(id : string, ct) : Task<string?>",
        "+ IsTechnicianAssignedToWorkOrderAsync(id, ktvId, ct) : Task<bool>",
      ],
    },
    a4: {
      kind: "class", name: "KnowledgeBaseService",
      attrs: ["- repo : IKnowledgeBaseRepository", "- searchStrategy : ISearchScoringStrategy", "- eventBus : IDomainEventBus"],
      methods: ["+ SuggestFaultCodesAsync(query, nhomId?, ct) : Task<IReadOnlyList<FaultCodeDetailDto>>"],
    },
  });

  // Compact layout: 5 events in 1 row (they are narrow!) + Bus/Handler + 2 rows of 2 Ports (instead of 4 wide in 1 row!)
  const mX = 36;
  const rEv = placeRow(["ev1", "ev2", "ev3", "ev4", "ev5"], n, mX, 134, 22, "top");
  const mainW = rEv.endX - mX;
  setNodePos(n.ievent, mX + (mainW - n.ievent.w) / 2, 26);

  const busPairW = n.ibus.w + 90 + Math.max(n.ihdl.w, n.hdl.w);
  const busStartX = mX + (mainW - busPairW) / 2;
  const rMidY = rEv.bottom + 54;
  setNodePos(n.ibus, busStartX, rMidY);
  setNodePos(n.bus, busStartX, n.ibus.bottom + 46);
  const hdlColCx = busStartX + n.ibus.w + 90 + Math.max(n.ihdl.w, n.hdl.w) / 2;
  setNodePos(n.ihdl, hdlColCx - n.ihdl.w / 2, rMidY);
  setNodePos(n.hdl, hdlColCx - n.hdl.w / 2, n.ihdl.bottom + 46);

  // Bottom 2x2 Port pairs (super readable on A4!)
  const pRow1Y = Math.max(n.bus.bottom, n.hdl.bottom) + 74;
  const colLeftW = Math.max(n.p1.w, n.a1.w, n.p3.w, n.a3.w);
  const colRightW = Math.max(n.p2.w, n.a2.w, n.p4.w, n.a4.w);
  const totalPortW = colLeftW + 76 + colRightW;
  const portStartX = mX + (mainW - totalPortW) / 2;
  const c1Cx = portStartX + colLeftW / 2;
  const c2Cx = portStartX + colLeftW + 76 + colRightW / 2;

  setNodePos(n.p1, c1Cx - n.p1.w / 2, pRow1Y);
  setNodePos(n.a1, c1Cx - n.a1.w / 2, n.p1.bottom + 42);
  setNodePos(n.p2, c2Cx - n.p2.w / 2, pRow1Y);
  setNodePos(n.a2, c2Cx - n.a2.w / 2, n.p2.bottom + 42);

  const pRow2Y = Math.max(n.a1.bottom, n.a2.bottom) + 50;
  setNodePos(n.p3, c1Cx - n.p3.w / 2, pRow2Y);
  setNodePos(n.a3, c1Cx - n.a3.w / 2, n.p3.bottom + 42);
  setNodePos(n.p4, c2Cx - n.p4.w / 2, pRow2Y);
  setNodePos(n.a4, c2Cx - n.a4.w / 2, n.p4.bottom + 42);

  const width = Math.ceil(Math.max(rEv.endX, n.p2.right, n.a2.right, n.p4.right, n.a4.right, n.hdl.right) + 38);
  const height = Math.ceil(Math.max(n.a3.bottom, n.a4.bottom) + 32);
  const yEvBus = n.ievent.bottom + 26;
  const yPortBus1 = Math.max(n.bus.bottom, n.hdl.bottom) + 28;
  const yPortBus2 = yPortBus1 + 18;

  const edges = [
    // 5 events ..|> IDomainEvent
    { type: "realization", noArrow: true, points: [[n.ev1.cx, yEvBus], [n.ev5.cx, yEvBus]] },
    ...["ev1", "ev2", "ev3", "ev4", "ev5"].map((id) => ({ from: id, to: "ievent", type: "realization", noArrow: true, points: [[n[id].cx, n[id].top], [n[id].cx, yEvBus]] })),
    { from: "ev1", to: "ievent", type: "realization", points: [[n.ievent.cx, yEvBus], [n.ievent.cx, n.ievent.bottom]] },

    // Bus & Handler
    { from: "bus", to: "ibus", type: "realization", points: [[n.bus.cx, n.bus.top], [n.ibus.cx, n.ibus.bottom]] },
    { from: "hdl", to: "ihdl", type: "realization", points: [[n.hdl.cx, n.hdl.top], [n.ihdl.cx, n.ihdl.bottom]] },
    {
      from: "bus", to: "ihdl", type: "dependency",
      points: [[n.bus.right, n.bus.top + 26], [n.bus.right + 44, n.bus.top + 26], [n.bus.right + 44, n.ihdl.cy], [n.ihdl.left, n.ihdl.cy]],
    },

    // Handler --> IKhoInventoryPort (1) & IEquipmentPort (1)
    {
      from: "hdl", to: "p1", type: "association", directed: true,
      points: [[n.hdl.cx - 46, n.hdl.bottom], [n.hdl.cx - 46, yPortBus1], [n.p1.cx, yPortBus1], [n.p1.cx, n.p1.top]],
      mults: [{ text: "1", x: n.p1.cx + 10, y: n.p1.top - 8, anchor: "start" }],
    },
    {
      from: "hdl", to: "p2", type: "association", directed: true,
      points: [[n.hdl.cx + 14, n.hdl.bottom], [n.hdl.cx + 14, yPortBus2], [n.p2.cx, yPortBus2], [n.p2.cx, n.p2.top]],
      mults: [{ text: "1", x: n.p2.cx + 10, y: n.p2.top - 8, anchor: "start" }],
    },

    // 4 Port realizations
    { from: "a1", to: "p1", type: "realization", points: [[n.a1.cx, n.a1.top], [n.p1.cx, n.p1.bottom]] },
    { from: "a2", to: "p2", type: "realization", points: [[n.a2.cx, n.a2.top], [n.p2.cx, n.p2.bottom]] },
    { from: "a3", to: "p3", type: "realization", points: [[n.a3.cx, n.a3.top], [n.p3.cx, n.p3.bottom]] },
    { from: "a4", to: "p4", type: "realization", points: [[n.a4.cx, n.a4.top], [n.p4.cx, n.p4.bottom]] },
  ];

  const pumlRelations = [
    ...["ev1", "ev2", "ev3", "ev4", "ev5"].map((id) => ({ from: id, to: "ievent", type: "realization" })),
    { from: "bus", to: "ibus", type: "realization" },
    { from: "hdl", to: "ihdl", type: "realization" },
    { from: "bus", to: "ihdl", type: "dependency" },
    { from: "hdl", to: "p1", type: "association", directed: true, toMult: "1" },
    { from: "hdl", to: "p2", type: "association", directed: true, toMult: "1" },
    { from: "a1", to: "p1", type: "realization" },
    { from: "a2", to: "p2", type: "realization" },
    { from: "a3", to: "p3", type: "realization" },
    { from: "a4", to: "p4", type: "realization" },
  ];

  emitDiagram({
    name: "ch3_fig3_8_uml_observer_ports",
    title: "Hình 3.8: Sơ đồ lớp chuyên biệt 5 — Observer và Cross-Module Ports",
    nodes: n,
    width,
    height,
    edges,
    pumlRelations,
  });
}

// Run all 6 diagrams
buildFig33Clean();
buildFig34();
buildFig35();
buildFig36();
buildFig37();
buildFig38();

if (!SVG_ONLY) fs.rmSync(TMP_HTML_DIR, { recursive: true, force: true });
console.log(SVG_ONLY ? "All 6 UML SVGs/PUML/drawio prepared." : "All 6 UML diagrams generated successfully.");
