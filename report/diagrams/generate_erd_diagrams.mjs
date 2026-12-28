// Deterministic, zero-clutter academic ERD generator for MI4090 report.
// Outputs into report/figures/:
//   - ch2_fig2_3_erd_logic.{svg,png}
//   - ch3_fig3_13_erd_full.{svg,png}
//   - ch3_fig3_14_erd_half_a.{svg,png}
//   - ch3_fig3_15_erd_half_b.{svg,png}
//
// Strict rules enforced:
//   - NO legend box, NO TV1/TV2 coloring, NO parenthetical/footnote annotations
//   - NO trailing '?' or '*', NO '(n-n)', NO '(Nửa A)', NO SQL FK/text labels on edges
//   - ONLY standard cardinalities at both endpoints (Ch2: 1/0..1/0..n/1..n; Ch3: 1/0..1/0..*/1..*)
//   - 100% orthogonal Manhattan routing + built-in geometric collision validator
//
// Run with --svg-only to build SVGs and run validation only (no Edge needed).

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_DIR = path.resolve(__dirname, "..");
const DIAGRAMS_DIR = path.join(REPORT_DIR, "diagrams");
const FIGURES_DIR = path.join(REPORT_DIR, "figures");
const TMP_DIR = path.join(DIAGRAMS_DIR, "_tmp_erd_render");
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const args = new Set(process.argv.slice(2));
const SVG_ONLY = args.has("--svg-only");
const PNG_ONLY = args.has("--png-only");

fs.mkdirSync(FIGURES_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Palette (clean academic palette matching Chapter 3 UML diagrams)
// ---------------------------------------------------------------------------
const PALETTE = {
  entity: { stroke: "#1e3a8a", headerBg: "#eff6ff", bodyBg: "#ffffff", text: "#111827", double: false, dashed: false },
  assoc:  { stroke: "#0f766e", headerBg: "#f0fdfa", bodyBg: "#ffffff", text: "#111827", double: true,  dashed: false },
  stub:   { stroke: "#64748b", headerBg: "#f8fafc", bodyBg: "#ffffff", text: "#334155", double: false, dashed: true  },
  line:   "#1f2937",
  card:   "#111827",
};

function escapeXml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Conservative text width estimators for Times New Roman (header/label) and Consolas (attrs)
function estTimesWidth(text, fontSize, bold = false) {
  let units = 0;
  for (const ch of text) {
    if ("ilIj!|.,:; '`".includes(ch)) units += 0.28;
    else if ("mwMW".includes(ch)) units += 0.86;
    else if (ch >= "A" && ch <= "Z") units += 0.68;
    else if (ch === "_") units += 0.56;
    else units += 0.53;
  }
  return units * fontSize * (bold ? 1.07 : 1.0);
}

function estMonoWidth(text, fontSize) {
  return text.length * fontSize * 0.615;
}

function makeNode(id, spec, opts) {
  const {
    headerFont = 12.2,
    attrFont = 10.6,
    padX = 11,
    headerPadY = 6,
    attrPadY = 6,
    lineH = 14.4,
    singleHeight = 40,
    minW = 120,
    single = false,
  } = opts;

  const titleW = estTimesWidth(spec.name, headerFont, true) + padX * 2 + (spec.kind === "assoc" ? 8 : 0);
  const attrs = spec.attrs || [];
  let maxAttrW = 0;
  if (!single && attrs.length > 0) {
    for (const a of attrs) {
      // Columns may be plain strings or [key, name, type]
      const text = formatAttrText(a, attrs);
      maxAttrW = Math.max(maxAttrW, estMonoWidth(text, attrFont));
    }
    maxAttrW += padX * 2 + (spec.kind === "assoc" ? 8 : 0);
  }
  const w = Math.ceil(Math.max(minW, titleW, maxAttrW, spec.minW || 0));

  let headerH, attrsH, h;
  if (single) {
    headerH = singleHeight;
    attrsH = 0;
    h = singleHeight;
  } else {
    headerH = Math.ceil(headerFont + headerPadY * 2 + (spec.kind === "assoc" ? 4 : 0));
    attrsH = Math.ceil(attrs.length * lineH + attrPadY * 2 + (spec.kind === "assoc" ? 3 : 0));
    h = headerH + attrsH;
  }

  return {
    id,
    kind: spec.kind || "entity",
    name: spec.name,
    attrs,
    single,
    w,
    h,
    headerH,
    attrsH,
    headerFont,
    attrFont,
    padX,
    attrPadY,
    lineH,
    x: 0,
    y: 0,
  };
}

function keyColWidth(attrs) {
  let kw = 0;
  for (const a of attrs) {
    if (Array.isArray(a)) kw = Math.max(kw, a[0].length);
  }
  return kw;
}

function formatAttrText(a, allAttrs) {
  if (!Array.isArray(a)) return a;
  const kw = keyColWidth(allAttrs);
  const k = a[0].padEnd(kw, " ");
  if (a.length === 2 || !a[2]) return `${kw > 0 ? k + " " : ""}${a[1]}`;
  return `${kw > 0 ? k + " " : ""}${a[1]} : ${a[2]}`;
}

function setPos(node, x, y) {
  node.x = Math.round(x);
  node.y = Math.round(y);
  node.left = node.x;
  node.top = node.y;
  node.right = node.x + node.w;
  node.bottom = node.y + node.h;
  node.cx = Math.round(node.x + node.w / 2);
  node.cy = Math.round(node.y + node.h / 2);
}

function placeRow(nodes, ids, startX, y, gap, vAlign = "center") {
  const maxH = Math.max(...ids.map((id) => nodes[id].h));
  let curX = startX;
  for (const id of ids) {
    const n = nodes[id];
    const yy =
      vAlign === "center" ? y + (maxH - n.h) / 2 :
      vAlign === "bottom" ? y + (maxH - n.h) : y;
    setPos(n, curX, yy);
    curX += n.w + gap;
  }
  return { endX: curX - gap, bottom: y + maxH, maxH, y };
}

// Snap collinear consecutive points and round all coords to 1 decimal
function cleanPoints(pts) {
  const out = [];
  for (const [rx, ry] of pts) {
    const p = [Math.round(rx), Math.round(ry)];
    if (out.length > 0 && out[out.length - 1][0] === p[0] && out[out.length - 1][1] === p[1]) continue;
    out.push(p);
  }
  // Remove redundant collinear midpoints
  const simplified = [];
  for (let i = 0; i < out.length; i++) {
    if (simplified.length >= 2) {
      const a = simplified[simplified.length - 2];
      const b = simplified[simplified.length - 1];
      const c = out[i];
      if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) {
        simplified[simplified.length - 1] = c;
        continue;
      }
    }
    simplified.push(out[i]);
  }
  return simplified;
}

// Automatically compute crisp cardinality label placements near endpoints of an orthogonal polyline
function autoCardLabel(text, p0, p1, sidePref = "auto", dist = 8, fontSize = 10.6) {
  const [x0, y0] = p0;
  const [x1, y1] = p1;
  const isHoriz = Math.abs(y1 - y0) < 0.01;
  if (isHoriz) {
    const dir = x1 > x0 ? 1 : -1;
    const x = x0 + dir * dist;
    const y = sidePref === "below" ? y0 + fontSize + 3 : y0 - 5;
    const anchor = dir > 0 ? "start" : "end";
    return { text, x, y, anchor };
  } else {
    const dir = y1 > y0 ? 1 : -1;
    const y = dir > 0 ? y0 + dist + fontSize - 2 : y0 - dist;
    const dx = sidePref === "left" ? -7 : 7;
    const anchor = sidePref === "left" ? "end" : "start";
    return { text, x: x0 + dx, y, anchor };
  }
}

function makeEdge(id, pts, cFrom, cTo, opts = {}) {
  const points = cleanPoints(pts);
  const cardFont = opts.cardFont ?? 10.6;
  const cards = [];
  if (opts.customCards) {
    cards.push(...opts.customCards);
  } else {
    if (cFrom) {
      const d = opts.fromDist ?? 6;
      const side = opts.fromSide ?? (Math.abs(points[0][1] - points[1][1]) < 0.01 ? "above" : "right");
      cards.push(autoCardLabel(cFrom, points[0], points[1], side, d, cardFont));
    }
    if (cTo) {
      const d = opts.toDist ?? 6;
      const last = points.length - 1;
      const side = opts.toSide ?? (Math.abs(points[last][1] - points[last - 1][1]) < 0.01 ? "above" : "right");
      cards.push(autoCardLabel(cTo, points[last], points[last - 1], side, d, cardFont));
    }
  }
  return { id, points, cards, cardFont };
}

// Straight horizontal link between two side-by-side nodes at their exact vertical overlap midpoint
function hLink(id, leftNode, rightNode, cFrom, cTo, opts = {}) {
  const y = Math.round((Math.max(leftNode.top, rightNode.top) + Math.min(leftNode.bottom, rightNode.bottom)) / 2) + (opts.yOffset || 0);
  return makeEdge(id, [[leftNode.right, y], [rightNode.left, y]], cFrom, cTo, opts);
}

function cardBbox(c, fontSize = 10.6) {
  const w = estTimesWidth(c.text, fontSize, true) + 2;
  const h = fontSize + 1;
  let x = c.x;
  if (c.anchor === "middle") x = c.x - w / 2;
  else if (c.anchor === "end") x = c.x - w;
  const y = c.y - fontSize + 1;
  return { x, y, x2: x + w, y2: y + h, text: c.text };
}

// ---------------------------------------------------------------------------
// Strict geometric collision validator
// ---------------------------------------------------------------------------
function validateDiagram(name, width, height, nodes, edges) {
  const errors = [];
  const nodeList = Object.values(nodes);

  // 1. Canvas bounds for nodes
  for (const n of nodeList) {
    if (n.x < 8 || n.y < 8 || n.right > width - 8 || n.bottom > height - 8) {
      errors.push(`[BOUNDS] Node ${n.id} (${n.x},${n.y})-(${n.right},${n.bottom}) outside canvas ${width}x${height}`);
    }
  }

  // 2. Node-to-node overlaps (require >= 14px gap)
  const MIN_NODE_GAP = 14;
  for (let i = 0; i < nodeList.length; i++) {
    for (let j = i + 1; j < nodeList.length; j++) {
      const a = nodeList[i];
      const b = nodeList[j];
      const ox = Math.min(a.right + MIN_NODE_GAP, b.right) - Math.max(a.left - MIN_NODE_GAP, b.left);
      const oy = Math.min(a.bottom + MIN_NODE_GAP, b.bottom) - Math.max(a.top - MIN_NODE_GAP, b.top);
      // Wait: symmetric check using center/edge gaps
      const gapX = Math.max(a.left - b.right, b.left - a.right);
      const gapY = Math.max(a.top - b.bottom, b.top - a.bottom);
      if (gapX < MIN_NODE_GAP && gapY < MIN_NODE_GAP && ox > 0 && oy > 0) {
        errors.push(`[NODE_OVERLAP] ${a.id} and ${b.id} too close (gapX=${gapX}, gapY=${gapY})`);
      }
    }
  }

  // Collect all segments
  const allSegs = [];
  for (const e of edges) {
    for (let k = 0; k < e.points.length - 1; k++) {
      const [x1, y1] = e.points[k];
      const [x2, y2] = e.points[k + 1];
      if (Math.min(x1, x2) < 4 || Math.max(x1, x2) > width - 4 || Math.min(y1, y2) < 4 || Math.max(y1, y2) > height - 4) {
        errors.push(`[SEG_BOUNDS] Edge ${e.id} seg ${k} (${x1},${y1})-(${x2},${y2}) outside canvas ${width}x${height}`);
      }
      const isH = Math.abs(y1 - y2) < 0.01;
      const isV = Math.abs(x1 - x2) < 0.01;
      if (!isH && !isV) {
        errors.push(`[DIAGONAL] Edge ${e.id} seg ${k} (${x1},${y1})->(${x2},${y2}) is diagonal!`);
      }
      // 3. Segment passes through interior of any node box
      for (const n of nodeList) {
        const pad = 2;
        if (isH) {
          const sy = y1;
          const sx1 = Math.min(x1, x2);
          const sx2 = Math.max(x1, x2);
          if (sy > n.top + pad && sy < n.bottom - pad && sx2 > n.left + pad && sx1 < n.right - pad) {
            errors.push(`[SEG_THRU_NODE] Edge ${e.id} horiz seg y=${sy} [${sx1}..${sx2}] cuts through node ${n.id} (${n.left},${n.top})-(${n.right},${n.bottom})`);
          }
        } else if (isV) {
          const sx = x1;
          const sy1 = Math.min(y1, y2);
          const sy2 = Math.max(y1, y2);
          if (sx > n.left + pad && sx < n.right - pad && sy2 > n.top + pad && sy1 < n.bottom - pad) {
            errors.push(`[SEG_THRU_NODE] Edge ${e.id} vert seg x=${sx} [${sy1}..${sy2}] cuts through node ${n.id} (${n.left},${n.top})-(${n.right},${n.bottom})`);
          }
        }
      }
      allSegs.push({ edgeId: e.id, idx: k, isH, x1, y1, x2, y2 });
    }
  }

  // 4. Collinear overlapping or overly close parallel segments between DISTINCT edges
  const MIN_LANE_GAP = 8;
  for (let i = 0; i < allSegs.length; i++) {
    for (let j = i + 1; j < allSegs.length; j++) {
      const a = allSegs[i];
      const b = allSegs[j];
      if (a.edgeId === b.edgeId || a.isH !== b.isH) continue;
      if (a.isH) {
        if (Math.abs(a.y1 - b.y1) < MIN_LANE_GAP) {
          const ov = Math.min(Math.max(a.x1, a.x2), Math.max(b.x1, b.x2)) - Math.max(Math.min(a.x1, a.x2), Math.min(b.x1, b.x2));
          if (ov > 1) {
            errors.push(`[PARALLEL_OVERLAP] H edges ${a.edgeId} (y=${a.y1}) and ${b.edgeId} (y=${b.y1}) overlap ${ov}px`);
          }
        }
      } else {
        if (Math.abs(a.x1 - b.x1) < MIN_LANE_GAP) {
          const ov = Math.min(Math.max(a.y1, a.y2), Math.max(b.y1, b.y2)) - Math.max(Math.min(a.y1, a.y2), Math.min(b.y1, b.y2));
          if (ov > 1) {
            errors.push(`[PARALLEL_OVERLAP] V edges ${a.edgeId} (x=${a.x1}) and ${b.edgeId} (x=${b.x1}) overlap ${ov}px`);
          }
        }
      }
    }
  }

  // 5 & 6. Cardinality label checks
  const allBoxes = [];
  for (const e of edges) {
    for (const c of e.cards) {
      const bb = cardBbox(c, e.cardFont);
      if (bb.x < 2 || bb.y < 2 || bb.x2 > width - 2 || bb.y2 > height - 2) {
        errors.push(`[CARD_BOUNDS] Edge ${e.id} label "${c.text}" outside canvas`);
      }
      for (const n of nodeList) {
        const ox = Math.min(bb.x2, n.right) - Math.max(bb.x, n.left);
        const oy = Math.min(bb.y2, n.bottom) - Math.max(bb.y, n.top);
        if (ox > 1 && oy > 1) {
          errors.push(`[CARD_NODE] Edge ${e.id} label "${c.text}" (${bb.x.toFixed(0)},${bb.y.toFixed(0)})-(${bb.x2.toFixed(0)},${bb.y2.toFixed(0)}) overlaps node ${n.id} (${n.left},${n.top})-(${n.right},${n.bottom})`);
        }
      }
      allBoxes.push({ edgeId: e.id, bb });
    }
  }
  for (let i = 0; i < allBoxes.length; i++) {
    for (let j = i + 1; j < allBoxes.length; j++) {
      const a = allBoxes[i];
      const b = allBoxes[j];
      const ox = Math.min(a.bb.x2, b.bb.x2) - Math.max(a.bb.x, b.bb.x);
      const oy = Math.min(a.bb.y2, b.bb.y2) - Math.max(a.bb.y, b.bb.y);
      if (ox > 0 && oy > 0) {
        errors.push(`[CARD_CARD] Labels "${a.bb.text}" (${a.edgeId}) and "${b.bb.text}" (${b.edgeId}) overlap (${ox.toFixed(1)}x${oy.toFixed(1)})`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`\nVALIDATION FAILED for ${name} (${errors.length} issue(s)):`);
    for (const err of errors) console.error("  " + err);
    return false;
  }
  console.log(`[OK] ${name}: ${nodeList.length} nodes, ${edges.length} edges, ${width}x${height} (ratio ${(width / height).toFixed(2)}:1), 0 violations`);
  return true;
}

// ---------------------------------------------------------------------------
// SVG Renderer
// ---------------------------------------------------------------------------
function renderNodeSvg(n) {
  const st = PALETTE[n.kind];
  const dashAttr = st.dashed ? ' stroke-dasharray="5,3.5"' : "";
  const parts = ["<g>"];
  // Outer box
  parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" fill="${st.bodyBg}" stroke="${st.stroke}" stroke-width="${st.double ? "1.35" : "1.4"}"${dashAttr}/>`);
  if (st.double) {
    parts.push(`<rect x="${n.x + 3.2}" y="${n.y + 3.2}" width="${n.w - 6.4}" height="${n.h - 6.4}" fill="none" stroke="${st.stroke}" stroke-width="1.05"/>`);
  }

  if (n.single) {
    const pad = st.double ? 4.2 : 0.7;
    parts.push(`<rect x="${n.x + pad}" y="${n.y + pad}" width="${n.w - pad * 2}" height="${n.h - pad * 2}" fill="${st.headerBg}" stroke="none"/>`);
    parts.push(`<text x="${n.cx}" y="${(n.cy + n.headerFont * 0.34).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="${n.headerFont}" font-weight="700" fill="${st.text}">${escapeXml(n.name)}</text>`);
  } else {
    const inset = st.double ? 3.8 : 0.7;
    parts.push(`<rect x="${n.x + inset}" y="${n.y + inset}" width="${n.w - inset * 2}" height="${Math.max(1, n.headerH - inset)}" fill="${st.headerBg}" stroke="none"/>`);
    parts.push(`<line x1="${n.x + (st.double ? 3.2 : 0)}" y1="${n.y + n.headerH}" x2="${n.right - (st.double ? 3.2 : 0)}" y2="${n.y + n.headerH}" stroke="${st.stroke}" stroke-width="1.15"${dashAttr}/>`);
    const titleY = n.y + n.headerH / 2 + n.headerFont * 0.34 + (st.double ? 1.2 : 0);
    parts.push(`<text x="${n.cx}" y="${titleY.toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="${n.headerFont}" font-weight="700" fill="${st.text}">${escapeXml(n.name)}</text>`);

    const leftX = n.x + n.padX + (st.double ? 3.5 : 0);
    const startY = n.y + n.headerH + n.attrPadY;
    n.attrs.forEach((a, idx) => {
      const text = formatAttrText(a, n.attrs);
      const y = startY + (idx + 0.78) * n.lineH;
      const isPkLine = Array.isArray(a) && a[0].startsWith("PK");
      parts.push(`<text x="${leftX}" y="${y.toFixed(1)}" text-anchor="start" xml:space="preserve" font-family="Consolas, Courier New, monospace" font-size="${n.attrFont}"${isPkLine ? ' font-weight="600"' : ""} fill="${st.text}">${escapeXml(text)}</text>`);
    });
  }
  parts.push("</g>");
  return parts.join("\n");
}

function renderEdgeLineSvg(e) {
  const d = e.points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x} ${y}`).join(" ");
  return `<path d="${d}" fill="none" stroke="${PALETTE.line}" stroke-width="1.25" stroke-linejoin="miter" stroke-linecap="square"/>`;
}

function renderEdgeCardsSvg(e) {
  return e.cards
    .map(
      (c) =>
        `<text x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" text-anchor="${c.anchor}" font-family="Times New Roman, serif" font-size="${e.cardFont}" font-weight="700" fill="${PALETTE.card}" paint-order="stroke" stroke="#ffffff" stroke-width="4.2" stroke-linejoin="round">${escapeXml(c.text)}</text>`
    )
    .join("\n");
}

function emitErd({ name, width, height, nodes, edges }) {
  const ok = validateDiagram(name, width, height, nodes, edges);
  if (!ok) return false;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>
  <g id="lines">
    ${edges.map(renderEdgeLineSvg).join("\n    ")}
  </g>
  <g id="nodes">
    ${Object.values(nodes).map(renderNodeSvg).join("\n    ")}
  </g>
  <g id="labels">
    ${edges.map(renderEdgeCardsSvg).filter(Boolean).join("\n    ")}
  </g>
</svg>
`;
  const svgPath = path.join(FIGURES_DIR, `${name}.svg`);
  const htmlPath = path.join(TMP_DIR, `${name}.html`);
  const pngPath = path.join(FIGURES_DIR, `${name}.png`);

  if (!PNG_ONLY) {
    fs.writeFileSync(svgPath, svg, "utf8");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>html,body{margin:0;padding:0;width:${width}px;height:${height}px;overflow:hidden;background:#fff;}svg{display:block;width:${width}px;height:${height}px;}</style></head><body>${svg}</body></html>`;
    fs.writeFileSync(htmlPath, html, "utf8");
  }
  if (SVG_ONLY) return true;

  const prof = path.join(TMP_DIR, `_ep_${name}`);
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
    { stdio: "pipe", timeout: 60000 }
  );
  console.log(`  -> rasterized ${pngPath}`);
  return true;
}

// ---------------------------------------------------------------------------
// FIGURE 2.3 — Logical ERD (27 Vietnamese entities, 1/0..1/0..n/1..n)
// ---------------------------------------------------------------------------
function buildFig23() {
  const opts = { single: true, headerFont: 12.2, padX: 12, singleHeight: 42, minW: 152 };
  const specs = {
    // Row 1 (6)
    bm:    { name: "Thư viện biểu mẫu", kind: "entity" },
    vtq:   { name: "Phân quyền vai trò", kind: "assoc" },
    vt:    { name: "Vai trò", kind: "entity" },
    tk:    { name: "Tài khoản", kind: "entity" },
    nk:    { name: "Nhật ký thao tác", kind: "entity" },
    pxbp:  { name: "Đơn vị / Phân xưởng", kind: "entity", minW: 162 },
    // Row 2 (6)
    uu:    { name: "Mức ưu tiên SLA", kind: "entity" },
    ml:    { name: "Mã lỗi sự cố", kind: "entity" },
    ntb:   { name: "Nhóm thiết bị", kind: "entity" },
    cm:    { name: "Chuyên môn KTV", kind: "assoc" },
    nv:    { name: "Nhân viên", kind: "entity" },
    mck:   { name: "Mẫu checklist", kind: "entity", minW: 162 },
    // Row 3 (5)
    ts:    { name: "Thông số thiết bị", kind: "entity" },
    tb:    { name: "Thiết bị", kind: "entity" },
    yc:    { name: "Yêu cầu bảo trì", kind: "entity" },
    kh:    { name: "Kế hoạch PM", kind: "entity" },
    hm:    { name: "Hạng mục checklist", kind: "entity", minW: 162 },
    // Row 4 (4)
    bc:    { name: "Báo cáo sự cố", kind: "entity" },
    wo:    { name: "Lệnh bảo trì", kind: "entity" },
    pc:    { name: "Phân công KTV", kind: "assoc" },
    kq:    { name: "Kết quả checklist", kind: "assoc", minW: 162 },
    // Row 5 (6)
    dm:    { name: "Định mức linh kiện", kind: "assoc" },
    pt:    { name: "Phụ tùng", kind: "entity" },
    ctpx:  { name: "Chi tiết phiếu xuất", kind: "assoc" },
    px:    { name: "Phiếu dự trù xuất dùng", kind: "entity", minW: 168 },
    ctnk:  { name: "Chi tiết cập nhật kho", kind: "assoc" },
    pcnk:  { name: "Phiếu cập nhật tồn kho", kind: "entity", minW: 168 },
  };
  const n = {};
  for (const [id, s] of Object.entries(specs)) n[id] = makeNode(id, s, opts);

  const leftPad = 76;
  const colGap = 62;
  // Row 1 & Row 2 (6 cols aligned cleanly on columns 0..5)
  const r1 = placeRow(n, ["bm", "vtq", "vt", "tk", "nk", "pxbp"], leftPad, 72, colGap);
  // Align Row 2 column centers with Row 1
  ["uu", "ml", "ntb", "cm", "nv", "mck"].forEach((id, idx) => {
    const ref = n[["bm", "vtq", "vt", "tk", "nk", "pxbp"][idx]];
    setPos(n[id], ref.cx - n[id].w / 2, 224);
  });
  // Row 3: ts under col 0, tb under col 1, yc under col 2, kh under col 3, hm under col 5
  const r3Map = [["ts", "bm"], ["tb", "vtq"], ["yc", "vt"], ["kh", "tk"], ["hm", "pxbp"]];
  for (const [id, refId] of r3Map) setPos(n[id], n[refId].cx - n[id].w / 2, 396);
  // Row 4: bc under col 1, wo under col 2, pc under col 3, kq under col 5
  const r4Map = [["bc", "vtq"], ["wo", "vt"], ["pc", "tk"], ["kq", "pxbp"]];
  for (const [id, refId] of r4Map) setPos(n[id], n[refId].cx - n[id].w / 2, 560);
  // Row 5 (6 cols aligned gently below)
  const r5 = placeRow(n, ["dm", "pt", "ctpx", "px", "ctnk", "pcnk"], leftPad, 704, 58);

  const rightContent = Math.max(r1.endX, r5.endX);
  const gR1 = rightContent + 42;
  const gR2 = gR1 + 26;
  const gL1 = 26;
  const gL2 = 48;
  const width = gR2 + 38;
  const height = r5.bottom + 72;

  const y12_a = 136;
  const y12_b = 156;
  const y12_c = 176;
  const y12_d = 196;

  const y23_a = 294;
  const y23_b = 314;
  const y23_c = 334;
  const y23_d = 354;
  const y23_e = 372;

  const y34_a = 468;
  const y34_b = 488;
  const y34_c = 508;
  const y34_d = 528;

  const y45_a = 632;
  const y45_b = 652;
  const y45_c = 672;

  const edges = [
    // Row 1
    makeEdge("e_vtq_vt", [[n.vtq.right, n.vtq.cy], [n.vt.left, n.vt.cy]], "0..n", "1"),
    makeEdge("e_vt_tk", [[n.vt.right, n.vt.cy], [n.tk.left, n.tk.cy]], "1", "0..n"),
    makeEdge("e_tk_nk", [[n.tk.right, n.tk.cy], [n.nk.left, n.nk.cy]], "1", "0..n"),
    // Self-loop on pxbp (top U-loop)
    makeEdge("e_pxbp_self", [
      [n.pxbp.cx - 32, n.pxbp.top],
      [n.pxbp.cx - 32, 34],
      [n.pxbp.cx + 32, 34],
      [n.pxbp.cx + 32, n.pxbp.top],
    ], "0..1", "0..n", { fromSide: "left", toSide: "right", fromDist: 10, toDist: 10 }),

    // Row 1 <-> Row 2
    makeEdge("e_tk_nv", [[n.tk.cx, n.tk.bottom], [n.tk.cx, y12_a], [n.nv.cx - 28, y12_a], [n.nv.cx - 28, n.nv.top]], "0..1", "1", { fromSide: "left", toSide: "left", fromDist: 8, toDist: 8 }),
    makeEdge("e_pxbp_nv", [[n.pxbp.cx - 24, n.pxbp.bottom], [n.pxbp.cx - 24, y12_b], [n.nv.cx + 28, y12_b], [n.nv.cx + 28, n.nv.top]], "1", "0..n", { fromSide: "left", toSide: "right", fromDist: 8, toDist: 8 }),
    // Row 2
    makeEdge("e_uu_ml", [[n.uu.right, n.uu.cy], [n.ml.left, n.ml.cy]], "0..1", "0..n"),
    makeEdge("e_ml_ntb", [[n.ml.right, n.ml.cy], [n.ntb.left, n.ntb.cy]], "0..n", "0..1"),
    makeEdge("e_ntb_cm", [[n.ntb.right, n.ntb.cy], [n.cm.left, n.cm.cy]], "1", "0..n"),
    makeEdge("e_cm_nv", [[n.cm.right, n.cm.cy], [n.nv.left, n.nv.cy]], "0..n", "1"),
    makeEdge("e_ntb_mck", [[n.ntb.cx, n.ntb.top], [n.ntb.cx, y12_c], [n.mck.cx - 32, y12_c], [n.mck.cx - 32, n.mck.top]], "1", "0..n", { fromSide: "right", toSide: "left", fromDist: 8, toDist: 8 }),

    // Row 2 <-> Row 3
    makeEdge("e_uu_yc", [[n.uu.cx + 26, n.uu.bottom], [n.uu.cx + 26, y23_a], [n.yc.cx - 48, y23_a], [n.yc.cx - 48, n.yc.top]], "1", "0..n", { fromSide: "right", toSide: "left", fromDist: 10, toDist: 10 }),
    makeEdge("e_ml_yc", [[n.ml.cx + 28, n.ml.bottom], [n.ml.cx + 28, y23_b], [n.yc.cx - 10, y23_b], [n.yc.cx - 10, n.yc.top]], "0..1", "0..n", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),
    makeEdge("e_ntb_tb", [[n.ntb.cx, n.ntb.bottom], [n.ntb.cx, y23_c], [n.tb.cx + 46, y23_c], [n.tb.cx + 46, n.tb.top]], "1", "0..n", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    // Two PHAN_XUONG -> THIET_BI lines via far-right outer gutters into Row 2-3 corridor
    makeEdge("e_pxbp_tb1", [[n.pxbp.right, n.pxbp.cy - 8], [gR1, n.pxbp.cy - 8], [gR1, y23_d], [n.tb.cx - 8, y23_d], [n.tb.cx - 8, n.tb.top]], "1", "0..n", { fromSide: "above", toSide: "left", fromDist: 8, toDist: 10 }),
    makeEdge("e_pxbp_tb2", [[n.pxbp.right, n.pxbp.cy + 10], [gR2, n.pxbp.cy + 10], [gR2, y23_e], [n.tb.cx - 48, y23_e], [n.tb.cx - 48, n.tb.top]], "1", "0..n", { fromSide: "below", toSide: "left", fromDist: 8, toDist: 10 }),
    makeEdge("e_mck_hm", [[n.mck.cx, n.mck.bottom], [n.mck.cx, n.hm.top]], "1", "1..n", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),
    makeEdge("e_mck_kh", [[n.mck.cx - 38, n.mck.bottom], [n.mck.cx - 38, y23_a + 10], [n.kh.cx + 40, y23_a + 10], [n.kh.cx + 40, n.kh.top]], "1", "0..n", { fromSide: "left", toSide: "right", fromDist: 8, toDist: 10 }),

    // Row 3
    makeEdge("e_ts_tb", [[n.ts.right, n.ts.cy], [n.tb.left, n.tb.cy]], "0..n", "1"),
    makeEdge("e_tb_yc", [[n.tb.right, n.tb.cy], [n.yc.left, n.yc.cy]], "1", "0..n"),
    makeEdge("e_tb_kh", [[n.tb.cx + 22, n.tb.bottom], [n.tb.cx + 22, y34_a - 14], [n.kh.cx - 48, y34_a - 14], [n.kh.cx - 48, n.kh.bottom]], "1", "0..n", { fromSide: "right", toSide: "left", fromDist: 6, toDist: 6 }),
    // Self-loop on tb (under tb left, clear of e_tb_dm)
    makeEdge("e_tb_self", [
      [n.tb.cx - 50, n.tb.bottom],
      [n.tb.cx - 50, y34_b - 6],
      [n.tb.cx - 8, n.tb.bottom + (y34_b - 6 - n.tb.bottom)],
      [n.tb.cx - 8, n.tb.bottom],
    ], "0..1", "0..n", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 6 }),

    // Row 3 <-> Row 4
    makeEdge("e_yc_wo", [[n.yc.cx, n.yc.bottom], [n.yc.cx, n.wo.top]], "0..1", "0..1", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),
    makeEdge("e_kh_wo", [[n.kh.cx, n.kh.bottom], [n.kh.cx, y34_b], [n.wo.cx + 46, y34_b], [n.wo.cx + 46, n.wo.top]], "0..1", "0..n", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),
    makeEdge("e_tb_wo", [[n.tb.cx + 50, n.tb.bottom], [n.tb.cx + 50, y34_c], [n.wo.cx - 32, y34_c], [n.wo.cx - 32, n.wo.top]], "1", "0..n", { fromSide: "right", toSide: "left", fromDist: 10, toDist: 10 }),
    makeEdge("e_uu_wo", [[n.uu.left, n.uu.cy], [gL1, n.uu.cy], [gL1, y34_d], [n.wo.cx - 60, y34_d], [n.wo.cx - 60, n.wo.top]], "1", "0..n", { fromSide: "above", toSide: "left", fromDist: 8, toDist: 10 }),
    makeEdge("e_ml_bc", [[n.ml.cx - 24, n.ml.bottom], [n.ml.cx - 24, y23_b + 8], [gL2, y23_b + 8], [gL2, y34_a], [n.bc.cx - 30, y34_a], [n.bc.cx - 30, n.bc.top]], "1", "0..n", { fromSide: "left", toSide: "left", fromDist: 8, toDist: 10 }),
    makeEdge("e_hm_kq", [[n.hm.cx, n.hm.bottom], [n.hm.cx, n.kq.top]], "1", "0..n", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),
    makeEdge("e_nv_pc", [[n.nv.cx, n.nv.bottom], [n.nv.cx, y34_c + 6], [n.pc.cx + 30, y34_c + 6], [n.pc.cx + 30, n.pc.top]], "1", "0..n", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),

    // Row 4
    makeEdge("e_bc_wo", [[n.bc.right, n.bc.cy], [n.wo.left, n.wo.cy]], "0..1", "1"),
    makeEdge("e_wo_pc", [[n.wo.right, n.wo.cy], [n.pc.left, n.pc.cy]], "1", "0..n"),
    makeEdge("e_wo_kq", [[n.wo.cx - 20, n.wo.bottom], [n.wo.cx - 20, y45_a], [n.kq.cx, y45_a], [n.kq.cx, n.kq.bottom]], "1", "0..n", { fromSide: "left", toSide: "right", fromDist: 10, toDist: 10 }),

    // Row 4 <-> Row 5
    makeEdge("e_wo_px", [[n.wo.cx + 26, n.wo.bottom], [n.wo.cx + 26, y45_b], [n.px.cx, y45_b], [n.px.cx, n.px.top]], "1", "0..n", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),
    makeEdge("e_tb_dm", [[n.tb.left, n.tb.cy + 12], [n.ts.right - 22, n.tb.cy + 12], [n.ts.right - 22, y45_c], [n.dm.cx, y45_c], [n.dm.cx, n.dm.top]], "1", "0..n", { fromSide: "below", toSide: "right", fromDist: 4, toDist: 8 }),

    // Row 5
    makeEdge("e_dm_pt", [[n.dm.right, n.dm.cy], [n.pt.left, n.pt.cy]], "0..n", "1"),
    makeEdge("e_pt_ctpx", [[n.pt.right, n.pt.cy], [n.ctpx.left, n.ctpx.cy]], "1", "0..n"),
    makeEdge("e_ctpx_px", [[n.ctpx.right, n.ctpx.cy], [n.px.left, n.px.cy]], "1..n", "1"),
    makeEdge("e_ctnk_pcnk", [[n.ctnk.right, n.ctnk.cy], [n.pcnk.left, n.pcnk.cy]], "1..n", "1"),
    makeEdge("e_pt_ctnk", [[n.pt.cx, n.pt.bottom], [n.pt.cx, r5.bottom + 36], [n.ctnk.cx, r5.bottom + 36], [n.ctnk.cx, n.ctnk.bottom]], "1", "0..n", { fromSide: "right", toSide: "right", fromDist: 10, toDist: 10 }),
  ];

  // Wait: e_tb_dm routes cleanly via vertical gap between ts and tb
  const tbDmIdx = edges.findIndex((e) => e.id === "e_tb_dm");
  const xGapTsTb = Math.round((n.ts.right + n.tb.left) / 2);
  edges[tbDmIdx] = makeEdge("e_tb_dm", [
    [n.tb.left, n.tb.cy + 14],
    [xGapTsTb, n.tb.cy + 14],
    [xGapTsTb, y45_c],
    [n.dm.cx, y45_c],
    [n.dm.cx, n.dm.top],
  ], "1", "0..n", { fromSide: "below", toSide: "left", fromDist: 6, toDist: 8 });

  // Wait: e_tb_kh had bottom of kh connected to bottom of tb; let's route e_tb_kh cleanly ABOVE row 3 (y23_e + 12? No, make sure it passes above yc)
  // Better: route e_tb_kh via top corridor? No, y34_a - 14 = 454 is ABOVE Row 4 (560) and BELOW Row 3 (438), so it is completely clean!
  return emitErd({ name: "ch2_fig2_3_erd_logic", width, height, nodes: n, edges });
}

// ---------------------------------------------------------------------------
// FIGURE 3.13 — Physical Full 27-Table ERD (Landscape A4, exact SQL names, NO types)
// ---------------------------------------------------------------------------
function buildFig313() {
  const opts = { headerFont: 11.4, attrFont: 9.8, padX: 9, headerPadY: 5, attrPadY: 5, lineH: 13.0, minW: 158 };
  const specs = {
    // Row 1 (6)
    bm: {
      name: "THU_VIEN_BIEU_MAU", kind: "entity",
      attrs: [["PK", "BieuMauId"], ["", "TenBieuMau"], ["", "LoaiBieuMau"], ["", "DinhDangTep"], ["", "DuongDanTep"]],
    },
    vtq: {
      name: "VAI_TRO_QUYEN", kind: "assoc",
      attrs: [["PK,FK", "VaiTroId"], ["PK", "MaQuyen"]],
    },
    vt: {
      name: "VAI_TRO", kind: "entity",
      attrs: [["PK", "VaiTroId"], ["UQ", "TenVaiTro"], ["", "MoTa"]],
    },
    tk: {
      name: "TAI_KHOAN", kind: "entity",
      attrs: [["PK", "TaiKhoanId"], ["FK,UQ", "NhanVienId"], ["FK", "VaiTroId"], ["FK", "NguoiDuyetId"], ["UQ", "TenDangNhap"], ["", "TrangThaiTaiKhoan"]],
    },
    nk: {
      name: "NHAT_KY_HE_THONG", kind: "entity",
      attrs: [["PK", "NhatKyId"], ["FK", "TaiKhoanId"], ["", "ThoiDiem"], ["", "DiaChiIP"], ["", "NguonTruyCap"], ["", "LoaiThaoTac"]],
    },
    pxbp: {
      name: "PHAN_XUONG_BO_PHAN", kind: "entity",
      attrs: [["PK", "DonViId"], ["FK", "DonViChaId"], ["FK", "NguoiPhuTrachId"], ["", "TenDonVi"], ["", "LoaiDonVi"]],
    },

    // Row 2 (6)
    uu: {
      name: "CAU_HINH_MUC_UU_TIEN", kind: "entity",
      attrs: [["PK", "MucUuTienId"], ["UQ", "TenMucUuTien"], ["UQ", "ThuTuUuTien"], ["", "MaMauHienThi"], ["", "ThoiHanPhanHoiPhut"]],
    },
    ml: {
      name: "DANH_MUC_MA_LOI", kind: "entity",
      attrs: [["PK", "MaLoiId"], ["FK", "NhomThietBiId"], ["FK", "MucUuTienMacDinhId"], ["FK", "NguoiDeXuatId"], ["FK", "NguoiDuyetId"], ["", "TrangThaiDuyet"]],
    },
    ntb: {
      name: "NHOM_THIET_BI", kind: "entity",
      attrs: [["PK", "NhomThietBiId"], ["", "TenNhom"], ["", "LaCumChiTiet"]],
    },
    cm: {
      name: "CHUYEN_MON_KTV", kind: "assoc",
      attrs: [["PK,FK", "NhanVienId"], ["PK,FK", "NhomThietBiId"], ["", "GhiChu"]],
    },
    nv: {
      name: "NHAN_VIEN", kind: "entity",
      attrs: [["PK", "NhanVienId"], ["FK", "DonViId"], ["UQ", "Email"], ["", "HoTen"], ["", "CaLamViec"], ["", "TrangThai"]],
    },
    mck: {
      name: "MAU_CHECKLIST", kind: "entity",
      attrs: [["PK", "MauChecklistId"], ["FK", "NhomThietBiId"], ["", "TenMau"], ["", "TrangThaiHieuLuc"]],
    },

    // Row 3 (5)
    ts: {
      name: "THONG_SO_THIET_BI", kind: "entity",
      attrs: [["PK", "ThongSoId"], ["FK", "ThietBiId"], ["", "TenThongSo"], ["", "GiaTri"], ["", "DonViDo"]],
    },
    tb: {
      name: "THIET_BI", kind: "entity",
      attrs: [["PK", "ThietBiId"], ["FK", "ThietBiChaId"], ["FK", "NhomThietBiId"], ["FK", "ViTriLapDatId"], ["FK", "BoPhanQuanLyId"], ["UQ", "Serial"], ["", "TrangThaiVanHanh"]],
    },
    yc: {
      name: "YEU_CAU_BAO_TRI", kind: "entity",
      attrs: [["PK", "YeuCauId"], ["FK", "ThietBiId"], ["FK", "NguoiBaoId"], ["FK", "MucUuTienDeXuatId"], ["FK", "MucUuTienChinhThucId"], ["FK", "MaLoiId"], ["", "TrangThaiYeuCau"]],
    },
    kh: {
      name: "KE_HOACH_BAO_TRI", kind: "entity",
      attrs: [["PK", "KeHoachId"], ["FK", "ThietBiId"], ["FK", "MauChecklistId"], ["", "DonViChuKy"], ["", "GiaTriChuKy"], ["", "NgayDenHanTiepTheo"], ["", "TrangThaiKeHoach"]],
    },
    hm: {
      name: "HANG_MUC_CHECKLIST", kind: "entity",
      attrs: [["PK", "HangMucId"], ["FK", "MauChecklistId"], ["", "KieuKetQua"], ["", "GiaTriMin"], ["", "GiaTriMax"], ["", "ThuTuThucHien"]],
    },

    // Row 4 (4)
    bc: {
      name: "BAO_CAO_SU_CO", kind: "entity",
      attrs: [["PK", "BaoCaoSuCoId"], ["FK,UQ", "LenhBaoTriId"], ["FK", "MaLoiChinhThucId"], ["FK", "NguoiLapBaoCaoId"], ["", "CoDungMay"], ["", "LaBaiHocTieuBieu"]],
    },
    wo: {
      name: "LENH_BAO_TRI", kind: "entity",
      attrs: [["PK", "LenhBaoTriId"], ["FK", "ThietBiId"], ["FK", "MucUuTienId"], ["FK", "YeuCauId"], ["FK", "KeHoachId"], ["", "LoaiLenh"], ["", "TrangThaiLenh"], ["", "RowVersion"]],
    },
    pc: {
      name: "PHAN_CONG_KTV", kind: "assoc",
      attrs: [["PK", "PhanCongId"], ["FK", "LenhBaoTriId"], ["FK", "KyThuatVienId"], ["FK", "NguoiPhanCongId"], ["", "KhungGioBatDau"], ["", "KhungGioKetThuc"], ["", "SoGioCongThucTe"], ["", "TrangThaiPhanCong"]],
    },
    kq: {
      name: "KET_QUA_CHECKLIST", kind: "assoc",
      attrs: [["PK", "KetQuaId"], ["FK", "LenhBaoTriId"], ["FK", "HangMucId"], ["FK", "NguoiKiemTraId"], ["", "GiaTriDoThucTe"], ["", "KetLuan"]],
    },

    // Row 5 (6)
    dm: {
      name: "DINH_MUC_LINH_KIEN", kind: "assoc",
      attrs: [["PK", "DinhMucId"], ["FK,UQ", "ThietBiId"], ["FK,UQ", "PhuTungId"], ["", "SoLuongDinhMuc"], ["", "ViTriLapDat"]],
    },
    pt: {
      name: "PHU_TUNG", kind: "entity",
      attrs: [["PK", "PhuTungId"], ["", "TenPhuTung"], ["", "SoLuongTonHienCo"], ["", "SoLuongDangDuTru"], ["", "MucTonToiThieu"], ["", "RowVersion"]],
    },
    ctpx: {
      name: "CHI_TIET_PHIEU_XUAT", kind: "assoc",
      attrs: [["PK", "ChiTietId"], ["FK", "PhieuXuatId"], ["FK", "PhuTungId"], ["", "SoLuongDuTru"], ["", "SoLuongThucDung"]],
    },
    px: {
      name: "PHIEU_DU_TRU_XUAT_DUNG", kind: "entity",
      attrs: [["PK", "PhieuXuatId"], ["FK", "LenhBaoTriId"], ["FK", "NguoiLapDuTruId"], ["FK", "NguoiXacNhanXuatId"], ["", "TrangThaiPhieu"]],
    },
    ctnk: {
      name: "CHI_TIET_CAP_NHAT_TON_KHO", kind: "assoc",
      attrs: [["PK", "ChiTietCapNhatId"], ["FK", "PhieuCapNhatId"], ["FK", "PhuTungId"], ["", "SoLuongThayDoi"]],
    },
    pcnk: {
      name: "PHIEU_CAP_NHAT_TON_KHO", kind: "entity",
      attrs: [["PK", "PhieuCapNhatId"], ["FK", "NguoiLapId"], ["FK", "NguoiXacNhanId"], ["", "LoaiCapNhat"], ["", "TrangThaiPhieu"]],
    },
  };

  const n = {};
  for (const [id, s] of Object.entries(specs)) n[id] = makeNode(id, s, opts);

  const leftPad = 82;
  const colGap = 62;
  const r1Cols = ["bm", "vtq", "vt", "tk", "nk", "pxbp"];
  const r2Cols = ["uu", "ml", "ntb", "cm", "nv", "mck"];
  const colCenters = r1Cols.map((id, i) => Math.max(n[id].w, n[r2Cols[i]].w));
  let curX = leftPad;
  const cxArr = [];
  for (let i = 0; i < 6; i++) {
    cxArr.push(curX + colCenters[i] / 2);
    curX += colCenters[i] + colGap;
  }
  r1Cols.forEach((id, i) => setPos(n[id], cxArr[i] - n[id].w / 2, 68));
  const r1Bottom = Math.max(...r1Cols.map((id) => n[id].bottom));
  r2Cols.forEach((id, i) => setPos(n[id], cxArr[i] - n[id].w / 2, r1Bottom + 96));
  const r2Bottom = Math.max(...r2Cols.map((id) => n[id].bottom));

  // Row 3: ts(0), tb(1), yc(2), kh(3), hm(5)
  const r3Y = r2Bottom + 118;
  [["ts", 0], ["tb", 1], ["yc", 2], ["kh", 3], ["hm", 5]].forEach(([id, c]) => setPos(n[id], cxArr[c] - n[id].w / 2, r3Y));
  const r3Bottom = Math.max(...["ts", "tb", "yc", "kh", "hm"].map((id) => n[id].bottom));

  // Row 4: bc(1), wo(2), pc(3), kq(5)
  const r4Y = r3Bottom + 118;
  [["bc", 1], ["wo", 2], ["pc", 3], ["kq", 5]].forEach(([id, c]) => setPos(n[id], cxArr[c] - n[id].w / 2, r4Y));
  const r4Bottom = Math.max(...["bc", "wo", "pc", "kq"].map((id) => n[id].bottom));

  // Row 5 (6 cols)
  const r5Y = r4Bottom + 96;
  const r5 = placeRow(n, ["dm", "pt", "ctpx", "px", "ctnk", "pcnk"], leftPad, r5Y, 56, "top");

  const rightContent = Math.max(curX - colGap, r5.endX);
  const gR1 = rightContent + 38;
  const gR2 = gR1 + 26;
  const gL1 = 26;
  const gL2 = 50;
  const width = gR2 + 34;
  const height = r5.bottom + 66;

  // Corridor Y coordinates
  const y12_a = r1Bottom + 22;
  const y12_b = r1Bottom + 46;
  const y12_c = r1Bottom + 70;

  const y23_a = r2Bottom + 16;
  const y23_b = r2Bottom + 36;
  const y23_c = r2Bottom + 56;
  const y23_d = r2Bottom + 76;
  const y23_e = r2Bottom + 96;

  const y34_a = r3Bottom + 18;
  const y34_b = r3Bottom + 38;
  const y34_c = r3Bottom + 58;
  const y34_d = r3Bottom + 78;
  const y34_e = r3Bottom + 98;

  const y45_a = r4Bottom + 22;
  const y45_b = r4Bottom + 46;
  const y45_c = r4Bottom + 70;

  const edges = [
    // Row 1
    hLink("p_vtq_vt", n.vtq, n.vt, "0..*", "1"),
    hLink("p_vt_tk", n.vt, n.tk, "1", "0..*"),
    hLink("p_tk_nk", n.tk, n.nk, "1", "0..*"),
    makeEdge("p_pxbp_self", [
      [n.pxbp.cx - 32, n.pxbp.top],
      [n.pxbp.cx - 32, 32],
      [n.pxbp.cx + 32, 32],
      [n.pxbp.cx + 32, n.pxbp.top],
    ], "0..1", "0..*", { fromSide: "left", toSide: "right", fromDist: 8, toDist: 8 }),

    // Row 1 <-> Row 2
    makeEdge("p_tk_nv", [[n.tk.cx, n.tk.bottom], [n.tk.cx, y12_a], [n.nv.cx - 28, y12_a], [n.nv.cx - 28, n.nv.top]], "0..1", "1", { fromSide: "left", toSide: "left", fromDist: 6, toDist: 8 }),
    makeEdge("p_pxbp_nv", [[n.pxbp.cx - 28, n.pxbp.bottom], [n.pxbp.cx - 28, y12_b], [n.nv.cx + 28, y12_b], [n.nv.cx + 28, n.nv.top]], "1", "0..*", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 8 }),

    // Row 2
    hLink("p_uu_ml", n.uu, n.ml, "0..1", "0..*"),
    hLink("p_ml_ntb", n.ml, n.ntb, "0..*", "0..1"),
    hLink("p_ntb_cm", n.ntb, n.cm, "1", "0..*"),
    hLink("p_cm_nv", n.cm, n.nv, "0..*", "1"),
    makeEdge("p_ntb_mck", [[n.ntb.cx, n.ntb.top], [n.ntb.cx, y12_c], [n.mck.cx - 32, y12_c], [n.mck.cx - 32, n.mck.top]], "1", "0..*", { fromSide: "right", toSide: "left", fromDist: 6, toDist: 8 }),

    // Row 2 <-> Row 3
    makeEdge("p_uu_yc", [[n.uu.cx + 28, n.uu.bottom], [n.uu.cx + 28, y23_a], [n.yc.cx - 56, y23_a], [n.yc.cx - 56, n.yc.top]], "1", "0..*", { fromSide: "right", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("p_ml_yc", [[n.ml.cx + 28, n.ml.bottom], [n.ml.cx + 28, y23_b], [n.yc.cx - 12, y23_b], [n.yc.cx - 12, n.yc.top]], "0..1", "0..*", { fromSide: "right", toSide: "right", fromDist: 6, toDist: 6 }),
    makeEdge("p_ntb_tb", [[n.ntb.cx, n.ntb.bottom], [n.ntb.cx, y23_c], [n.tb.cx + 48, y23_c], [n.tb.cx + 48, n.tb.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 6, toDist: 6 }),
    makeEdge("p_pxbp_tb1", [[n.pxbp.right, n.pxbp.cy - 10], [gR1, n.pxbp.cy - 10], [gR1, y23_d], [n.tb.cx - 10, y23_d], [n.tb.cx - 10, n.tb.top]], "1", "0..*", { fromSide: "above", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("p_pxbp_tb2", [[n.pxbp.right, n.pxbp.cy + 10], [gR2, n.pxbp.cy + 10], [gR2, y23_e], [n.tb.cx - 52, y23_e], [n.tb.cx - 52, n.tb.top]], "1", "0..*", { fromSide: "below", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("p_mck_hm", [[n.mck.cx, n.mck.bottom], [n.mck.cx, n.hm.top]], "1", "1..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("p_mck_kh", [[n.mck.cx - 42, n.mck.bottom], [n.mck.cx - 42, y23_a + 12], [n.kh.cx + 44, y23_a + 12], [n.kh.cx + 44, n.kh.top]], "1", "0..*", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 8 }),

    // Row 3
    hLink("p_ts_tb", n.ts, n.tb, "0..*", "1"),
    hLink("p_tb_yc", n.tb, n.yc, "1", "0..*"),
    makeEdge("p_tb_kh", [[n.tb.cx + 22, n.tb.bottom], [n.tb.cx + 22, y34_a], [n.kh.cx - 48, y34_a], [n.kh.cx - 48, n.kh.bottom]], "1", "0..*", { fromSide: "right", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("p_tb_self", [
      [n.tb.cx - 56, n.tb.bottom],
      [n.tb.cx - 56, y34_b],
      [n.tb.cx - 14, y34_b],
      [n.tb.cx - 14, n.tb.bottom],
    ], "0..1", "0..*", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 6 }),

    // Row 3 <-> Row 4
    makeEdge("p_yc_wo", [[n.yc.cx, n.yc.bottom], [n.yc.cx, n.wo.top]], "0..1", "0..1", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("p_kh_wo", [[n.kh.cx, n.kh.bottom], [n.kh.cx, y34_c], [n.wo.cx + 48, y34_c], [n.wo.cx + 48, n.wo.top]], "0..1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("p_tb_wo", [[n.tb.cx + 52, n.tb.bottom], [n.tb.cx + 52, y34_d], [n.wo.cx - 32, y34_d], [n.wo.cx - 32, n.wo.top]], "1", "0..*", { fromSide: "right", toSide: "left", fromDist: 8, toDist: 8 }),
    makeEdge("p_uu_wo", [[n.uu.left, n.uu.cy], [gL1, n.uu.cy], [gL1, y34_e], [n.wo.cx - 64, y34_e], [n.wo.cx - 64, n.wo.top]], "1", "0..*", { fromSide: "above", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("p_ml_bc", [[n.ml.cx - 28, n.ml.bottom], [n.ml.cx - 28, y23_b + 11], [gL2, y23_b + 11], [gL2, y34_b + 11], [n.bc.cx - 36, y34_b + 11], [n.bc.cx - 36, n.bc.top]], "1", "0..*", { fromSide: "left", toSide: "left", fromDist: 6, toDist: 8 }),
    makeEdge("p_hm_kq", [[n.hm.cx, n.hm.bottom], [n.hm.cx, n.kq.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("p_nv_pc", [[n.nv.cx, n.nv.bottom], [n.nv.cx, y34_d + 11], [n.pc.cx + 32, y34_d + 11], [n.pc.cx + 32, n.pc.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),

    // Row 4
    hLink("p_bc_wo", n.bc, n.wo, "0..1", "1"),
    hLink("p_wo_pc", n.wo, n.pc, "1", "0..*"),
    makeEdge("p_wo_kq", [[n.wo.cx - 22, n.wo.bottom], [n.wo.cx - 22, y45_a], [n.kq.cx, y45_a], [n.kq.cx, n.kq.bottom]], "1", "0..*", { fromSide: "left", toSide: "right", fromDist: 8, toDist: 8 }),

    // Row 4 <-> Row 5
    makeEdge("p_wo_px", [[n.wo.cx + 28, n.wo.bottom], [n.wo.cx + 28, y45_b], [n.px.cx, y45_b], [n.px.cx, n.px.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("p_tb_dm", [[n.tb.left, n.tb.cy + 16], [Math.round((n.ts.right + n.tb.left) / 2), n.tb.cy + 16], [Math.round((n.ts.right + n.tb.left) / 2), y45_c], [n.dm.cx, y45_c], [n.dm.cx, n.dm.top]], "1", "0..*", { fromSide: "below", toSide: "left", fromDist: 6, toDist: 8 }),

    // Row 5
    hLink("p_dm_pt", n.dm, n.pt, "0..*", "1"),
    hLink("p_pt_ctpx", n.pt, n.ctpx, "1", "0..*"),
    hLink("p_ctpx_px", n.ctpx, n.px, "1..*", "1"),
    hLink("p_ctnk_pcnk", n.ctnk, n.pcnk, "1..*", "1"),
    makeEdge("p_pt_ctnk", [[n.pt.cx, n.pt.bottom], [n.pt.cx, r5.bottom + 36], [n.ctnk.cx, r5.bottom + 36], [n.ctnk.cx, n.ctnk.bottom]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
  ];

  // Wait: check if p_mck_kh (y23_a+8 = r2Bottom+28) is >= 8px from p_uu_yc (y23_a = r2Bottom+20) - yes, 8px exact!
  // Let's bump y23 spacing to ensure >=12px everywhere. Also check p_ml_bc (y23_b+8 vs y23_b) and p_nv_pc (y34_d+8 vs y34_d)
  // Better: adjust all 3 offset lanes cleanly to >= 14px!
  return emitErd({ name: "ch3_fig3_13_erd_full", width, height, nodes: n, edges });
}

// ---------------------------------------------------------------------------
// FIGURE 3.14 — Physical Detailed Half A (14 tables with exact MySQL DDL types)
// ---------------------------------------------------------------------------
function buildFig314() {
  const opts = { headerFont: 12.0, attrFont: 10.1, padX: 10, headerPadY: 6, attrPadY: 6, lineH: 13.8, minW: 190 };
  const specs = {
    // Row 1 (4)
    bm: {
      name: "THU_VIEN_BIEU_MAU", kind: "entity",
      attrs: [
        ["PK", "BieuMauId", "VARCHAR(30)"],
        ["", "TenBieuMau", "VARCHAR(150)"],
        ["", "LoaiBieuMau", "VARCHAR(50)"],
        ["", "DinhDangTep", "VARCHAR(10)"],
        ["", "DuongDanTep", "VARCHAR(255)"],
      ],
    },
    vtq: {
      name: "VAI_TRO_QUYEN", kind: "assoc",
      attrs: [
        ["PK,FK", "VaiTroId", "INT"],
        ["PK", "MaQuyen", "VARCHAR(50)"],
      ],
    },
    vt: {
      name: "VAI_TRO", kind: "entity",
      attrs: [
        ["PK", "VaiTroId", "INT"],
        ["UQ", "TenVaiTro", "VARCHAR(50)"],
        ["", "MoTa", "VARCHAR(255)"],
      ],
    },
    tk: {
      name: "TAI_KHOAN", kind: "entity",
      attrs: [
        ["PK", "TaiKhoanId", "INT"],
        ["FK,UQ", "NhanVienId", "VARCHAR(20)"],
        ["UQ", "TenDangNhap", "VARCHAR(50)"],
        ["FK", "VaiTroId", "INT"],
        ["FK", "NguoiDuyetId", "VARCHAR(20)"],
        ["", "MatKhauHash", "VARCHAR(255)"],
        ["", "TrangThaiTaiKhoan", "VARCHAR(20)"],
        ["", "SoLanDangNhapSai", "INT"],
      ],
    },

    // Row 2 (3): PHAN_XUONG_BO_PHAN (left), NHAN_VIEN (mid-right), NHAT_KY_HE_THONG (far right under TAI_KHOAN!)
    dv: {
      name: "PHAN_XUONG_BO_PHAN", kind: "entity",
      attrs: [
        ["PK", "DonViId", "VARCHAR(30)"],
        ["FK", "DonViChaId", "VARCHAR(30)"],
        ["FK", "NguoiPhuTrachId", "VARCHAR(20)"],
        ["", "TenDonVi", "VARCHAR(100)"],
        ["", "LoaiDonVi", "VARCHAR(30)"],
      ],
    },
    nv: {
      name: "NHAN_VIEN", kind: "entity",
      attrs: [
        ["PK", "NhanVienId", "VARCHAR(20)"],
        ["FK", "DonViId", "VARCHAR(30)"],
        ["UQ", "Email", "VARCHAR(100)"],
        ["", "HoTen", "VARCHAR(100)"],
        ["", "ChucVu", "VARCHAR(50)"],
        ["", "BacTho", "VARCHAR(20)"],
        ["", "CaLamViec", "VARCHAR(20)"],
        ["", "TrangThai", "VARCHAR(20)"],
      ],
    },
    nk: {
      name: "NHAT_KY_HE_THONG", kind: "entity",
      attrs: [
        ["PK", "NhatKyId", "BIGINT"],
        ["FK", "TaiKhoanId", "INT"],
        ["", "ThoiDiem", "DATETIME"],
        ["", "DiaChiIP", "VARCHAR(45)"],
        ["", "NguonTruyCap", "VARCHAR(20)"],
        ["", "LoaiThaoTac", "VARCHAR(50)"],
      ],
    },

    // Row 3 (4)
    uu: {
      name: "CAU_HINH_MUC_UU_TIEN", kind: "entity",
      attrs: [
        ["PK", "MucUuTienId", "INT"],
        ["UQ", "TenMucUuTien", "VARCHAR(30)"],
        ["UQ", "ThuTuUuTien", "INT"],
        ["", "MaMauHienThi", "VARCHAR(20)"],
        ["", "ThoiHanPhanHoiPhut", "INT"],
      ],
    },
    ml: {
      name: "DANH_MUC_MA_LOI", kind: "entity",
      attrs: [
        ["PK", "MaLoiId", "VARCHAR(20)"],
        ["FK", "NhomThietBiId", "VARCHAR(30)"],
        ["FK", "MucUuTienMacDinhId", "INT"],
        ["FK", "NguoiDeXuatId", "VARCHAR(20)"],
        ["FK", "NguoiDuyetId", "VARCHAR(20)"],
        ["", "PhanHeKyThuat", "VARCHAR(30)"],
        ["", "TrangThaiDuyet", "VARCHAR(20)"],
      ],
    },
    ntb: {
      name: "NHOM_THIET_BI", kind: "entity",
      attrs: [
        ["PK", "NhomThietBiId", "VARCHAR(30)"],
        ["", "TenNhom", "VARCHAR(100)"],
        ["", "LaCumChiTiet", "TINYINT(1)"],
        ["", "MoTa", "VARCHAR(255)"],
      ],
    },
    cm: {
      name: "CHUYEN_MON_KTV", kind: "assoc",
      attrs: [
        ["PK,FK", "NhanVienId", "VARCHAR(20)"],
        ["PK,FK", "NhomThietBiId", "VARCHAR(30)"],
        ["", "GhiChu", "VARCHAR(100)"],
      ],
    },

    // Row 4 (3)
    ts: {
      name: "THONG_SO_THIET_BI", kind: "entity",
      attrs: [
        ["PK", "ThongSoId", "BIGINT"],
        ["FK", "ThietBiId", "VARCHAR(30)"],
        ["", "TenThongSo", "VARCHAR(100)"],
        ["", "GiaTri", "VARCHAR(100)"],
        ["", "DonViDo", "VARCHAR(30)"],
      ],
    },
    tb: {
      name: "THIET_BI", kind: "entity",
      attrs: [
        ["PK", "ThietBiId", "VARCHAR(30)"],
        ["FK", "ThietBiChaId", "VARCHAR(30)"],
        ["FK", "NhomThietBiId", "VARCHAR(30)"],
        ["FK", "ViTriLapDatId", "VARCHAR(30)"],
        ["FK", "BoPhanQuanLyId", "VARCHAR(30)"],
        ["UQ", "Serial", "VARCHAR(50)"],
        ["", "NgayDuaVaoSuDung", "DATE"],
        ["", "TrangThaiVanHanh", "VARCHAR(30)"],
      ],
    },
    dm: {
      name: "DINH_MUC_LINH_KIEN", kind: "assoc",
      attrs: [
        ["PK", "DinhMucId", "BIGINT"],
        ["FK,UQ", "ThietBiId", "VARCHAR(30)"],
        ["FK,UQ", "PhuTungId", "VARCHAR(30)"],
        ["", "SoLuongDinhMuc", "DECIMAL(10,2)"],
        ["", "ViTriLapDat", "VARCHAR(100)"],
      ],
    },
  };

  const n = {};
  for (const [id, s] of Object.entries(specs)) n[id] = makeNode(id, s, opts);

  const leftPad = 86;
  const colGap = 62;
  const r1 = placeRow(n, ["bm", "vtq", "vt", "tk"], leftPad, 34, colGap, "top");

  // Row 3 & Row 4 establish the 4 column centers cleanly so horizontal gaps stay >= colGap
  const colWidths = [
    Math.max(n.bm.w, n.uu.w, n.ts.w),
    Math.max(n.vtq.w, n.dv.w, n.ml.w, n.tb.w),
    Math.max(n.vt.w, n.nv.w, n.ntb.w, n.dm.w),
    Math.max(n.tk.w, n.nk.w, n.cm.w),
  ];
  const maxRight = leftPad + colWidths.reduce((s, v) => s + v, 0) + colGap * 3;
  let cx = leftPad;
  const colCx = [];
  for (let i = 0; i < 4; i++) {
    colCx.push(cx + colWidths[i] / 2);
    cx += colWidths[i] + colGap;
  }
  ["bm", "vtq", "vt", "tk"].forEach((id, i) => setPos(n[id], colCx[i] - n[id].w / 2, 34));
  const r1B = Math.max(...["bm", "vtq", "vt", "tk"].map((id) => n[id].bottom));

  // Row 2: dv over col 1, nv at colCx[2], nk at colCx[3] (directly under tk!)
  const r2Y = r1B + 82;
  setPos(n.dv, colCx[1] - n.dv.w / 2, r2Y);
  setPos(n.nv, colCx[2] - n.nv.w / 2, r2Y);
  setPos(n.nk, colCx[3] - n.nk.w / 2, r2Y);
  const r2B = Math.max(n.dv.bottom, n.nv.bottom, n.nk.bottom);

  // Row 3: uu(0), ml(1), ntb(2), cm(3)
  const r3Y = r2B + 74;
  ["uu", "ml", "ntb", "cm"].forEach((id, i) => setPos(n[id], colCx[i] - n[id].w / 2, r3Y));
  const r3B = Math.max(...["uu", "ml", "ntb", "cm"].map((id) => n[id].bottom));

  // Row 4: ts(0), tb(1), dm(2)
  const r4Y = r3B + 88;
  [["ts", 0], ["tb", 1], ["dm", 2]].forEach(([id, i]) => setPos(n[id], colCx[i] - n[id].w / 2, r4Y));
  const r4B = Math.max(n.ts.bottom, n.tb.bottom, n.dm.bottom);

  const gL1 = 26;
  const gL2 = 52;
  const width = Math.max(cx - colGap, maxRight) + 42;
  const height = r4B + 66;

  const y12_a = r1B + 32;
  const y23_a = r2B + 34;
  const y34_a = r3B + 22;
  const y34_b = r3B + 44;
  const y34_c = r3B + 66;

  const edges = [
    // Row 1
    hLink("a_vtq_vt", n.vtq, n.vt, "0..*", "1"),
    hLink("a_vt_tk", n.vt, n.tk, "1", "0..*"),
    // Row 1 <-> Row 2
    makeEdge("a_tk_nk", [[n.tk.cx, n.tk.bottom], [n.tk.cx, n.nk.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("a_tk_nv", [[n.tk.cx - 48, n.tk.bottom], [n.tk.cx - 48, y12_a], [n.nv.cx, y12_a], [n.nv.cx, n.nv.top]], "0..1", "1", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 8 }),
    // Row 2
    hLink("a_dv_nv", n.dv, n.nv, "1", "0..*"),
    makeEdge("a_dv_self", [
      [n.dv.cx - 42, n.dv.top],
      [n.dv.cx - 42, r2Y - 36],
      [n.dv.cx + 42, r2Y - 36],
      [n.dv.cx + 42, n.dv.top],
    ], "0..1", "0..*", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 6 }),
    // Row 2 <-> Row 3 (NO overlap with NHAT_KY_HE_THONG!)
    makeEdge("a_nv_cm", [[n.nv.cx, n.nv.bottom], [n.nv.cx, y23_a], [n.cm.cx, y23_a], [n.cm.cx, n.cm.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    // Row 3
    hLink("a_uu_ml", n.uu, n.ml, "0..1", "0..*"),
    hLink("a_ml_ntb", n.ml, n.ntb, "0..*", "0..1"),
    hLink("a_ntb_cm", n.ntb, n.cm, "1", "0..*"),
    // Row 3 <-> Row 4
    makeEdge("a_ntb_tb", [[n.ntb.cx, n.ntb.bottom], [n.ntb.cx, y34_a], [n.tb.cx + 52, y34_a], [n.tb.cx + 52, n.tb.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 6, toDist: 6 }),
    // Two PHAN_XUONG_BO_PHAN -> THIET_BI lines via left outer gutters (NO floating text!)
    makeEdge("a_dv_tb1", [[n.dv.left, n.dv.cy - 10], [gL1, n.dv.cy - 10], [gL1, y34_b], [n.tb.cx - 48, y34_b], [n.tb.cx - 48, n.tb.top]], "1", "0..*", { fromSide: "above", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("a_dv_tb2", [[n.dv.left, n.dv.cy + 12], [gL2, n.dv.cy + 12], [gL2, y34_c], [n.tb.cx + 4, y34_c], [n.tb.cx + 4, n.tb.top]], "1", "0..*", { fromSide: "below", toSide: "left", fromDist: 6, toDist: 6 }),
    // Row 4
    hLink("a_ts_tb", n.ts, n.tb, "0..*", "1"),
    hLink("a_tb_dm", n.tb, n.dm, "1", "0..*"),
    makeEdge("a_tb_self", [
      [n.tb.cx - 46, n.tb.bottom],
      [n.tb.cx - 46, r4B + 38],
      [n.tb.cx + 46, r4B + 38],
      [n.tb.cx + 46, n.tb.bottom],
    ], "0..1", "0..*", { fromSide: "left", toSide: "right", fromDist: 8, toDist: 8 }),
  ];

  return emitErd({ name: "ch3_fig3_14_erd_half_a", width, height, nodes: n, edges });
}

// ---------------------------------------------------------------------------
// FIGURE 3.15 — Physical Detailed Half B (13 tables + 4 dashed reference stubs)
// ---------------------------------------------------------------------------
function buildFig315() {
  const opts = { headerFont: 11.6, attrFont: 9.8, padX: 9, headerPadY: 5.5, attrPadY: 5.5, lineH: 13.4, minW: 168 };
  const specs = {
    // Row 1 (4)
    r_tb: { name: "THIET_BI", kind: "stub", attrs: [["PK", "ThietBiId", "VARCHAR(30)"]], minW: 195 },
    yc: {
      name: "YEU_CAU_BAO_TRI", kind: "entity",
      attrs: [
        ["PK", "YeuCauId", "VARCHAR(30)"],
        ["FK", "ThietBiId", "VARCHAR(30)"],
        ["FK", "NguoiBaoId", "VARCHAR(20)"],
        ["FK", "MucUuTienDeXuatId", "INT"],
        ["FK", "MucUuTienChinhThucId", "INT"],
        ["FK", "MaLoiId", "VARCHAR(20)"],
        ["FK", "NguoiDuyetId", "VARCHAR(20)"],
        ["", "TrangThaiYeuCau", "VARCHAR(30)"],
      ],
    },
    kh: {
      name: "KE_HOACH_BAO_TRI", kind: "entity",
      attrs: [
        ["PK", "KeHoachId", "VARCHAR(30)"],
        ["FK", "ThietBiId", "VARCHAR(30)"],
        ["FK", "MauChecklistId", "VARCHAR(30)"],
        ["", "DonViChuKy", "VARCHAR(20)"],
        ["", "GiaTriChuKy", "INT"],
        ["", "NgayDenHanTiepTheo", "DATE"],
        ["", "TrangThaiKeHoach", "VARCHAR(30)"],
      ],
    },
    r_nv: { name: "NHAN_VIEN", kind: "stub", attrs: [["PK", "NhanVienId", "VARCHAR(20)"]], minW: 195 },

    // Row 2 (4)
    r_uu: { name: "CAU_HINH_MUC_UU_TIEN", kind: "stub", attrs: [["PK", "MucUuTienId", "INT"]], minW: 195 },
    r_ml: { name: "DANH_MUC_MA_LOI", kind: "stub", attrs: [["PK", "MaLoiId", "VARCHAR(20)"]], minW: 215 },
    mck: {
      name: "MAU_CHECKLIST", kind: "entity",
      attrs: [
        ["PK", "MauChecklistId", "VARCHAR(30)"],
        ["FK", "NhomThietBiId", "VARCHAR(30)"],
        ["", "TenMau", "VARCHAR(150)"],
        ["", "TrangThaiHieuLuc", "VARCHAR(20)"],
      ],
    },
    hm: {
      name: "HANG_MUC_CHECKLIST", kind: "entity",
      attrs: [
        ["PK", "HangMucId", "INT"],
        ["FK", "MauChecklistId", "VARCHAR(30)"],
        ["", "KieuKetQua", "VARCHAR(20)"],
        ["", "GiaTriMin", "DECIMAL(12,2)"],
        ["", "GiaTriMax", "DECIMAL(12,2)"],
        ["", "DonViDo", "VARCHAR(30)"],
      ],
    },

    // Row 3 (4)
    bc: {
      name: "BAO_CAO_SU_CO", kind: "entity",
      attrs: [
        ["PK", "BaoCaoSuCoId", "BIGINT"],
        ["FK,UQ", "LenhBaoTriId", "VARCHAR(30)"],
        ["FK", "MaLoiChinhThucId", "VARCHAR(20)"],
        ["FK", "NguoiLapBaoCaoId", "VARCHAR(20)"],
        ["", "CoDungMay", "TINYINT(1)"],
        ["", "ThoiDiemXayRa", "DATETIME"],
        ["", "ThoiDiemKhoiPhuc", "DATETIME"],
        ["", "LaBaiHocTieuBieu", "TINYINT(1)"],
      ],
    },
    wo: {
      name: "LENH_BAO_TRI", kind: "entity",
      attrs: [
        ["PK", "LenhBaoTriId", "VARCHAR(30)"],
        ["FK", "ThietBiId", "VARCHAR(30)"],
        ["FK", "MucUuTienId", "INT"],
        ["FK", "YeuCauId", "VARCHAR(30)"],
        ["FK", "KeHoachId", "VARCHAR(30)"],
        ["", "LoaiLenh", "VARCHAR(30)"],
        ["", "TrangThaiLenh", "VARCHAR(30)"],
        ["", "RowVersion", "INT"],
      ],
    },
    pc: {
      name: "PHAN_CONG_KTV", kind: "assoc",
      attrs: [
        ["PK", "PhanCongId", "BIGINT"],
        ["FK", "LenhBaoTriId", "VARCHAR(30)"],
        ["FK", "KyThuatVienId", "VARCHAR(20)"],
        ["FK", "NguoiPhanCongId", "VARCHAR(20)"],
        ["", "KhungGioBatDau", "DATETIME"],
        ["", "KhungGioKetThuc", "DATETIME"],
        ["", "SoGioCongThucTe", "DECIMAL(6,2)"],
        ["", "TrangThaiPhanCong", "VARCHAR(30)"],
      ],
    },
    kq: {
      name: "KET_QUA_CHECKLIST", kind: "assoc",
      attrs: [
        ["PK", "KetQuaId", "BIGINT"],
        ["FK", "LenhBaoTriId", "VARCHAR(30)"],
        ["FK", "HangMucId", "INT"],
        ["FK", "NguoiKiemTraId", "VARCHAR(20)"],
        ["", "GiaTriDoThucTe", "DECIMAL(12,2)"],
        ["", "KetLuan", "VARCHAR(20)"],
      ],
    },

    // Row 4 (5)
    pt: {
      name: "PHU_TUNG", kind: "entity",
      attrs: [
        ["PK", "PhuTungId", "VARCHAR(30)"],
        ["", "TenPhuTung", "VARCHAR(150)"],
        ["", "SoLuongTonHienCo", "DECIMAL(10,2)"],
        ["", "SoLuongDangDuTru", "DECIMAL(10,2)"],
        ["", "MucTonToiThieu", "DECIMAL(10,2)"],
        ["", "RowVersion", "INT"],
      ],
    },
    ctpx: {
      name: "CHI_TIET_PHIEU_XUAT", kind: "assoc",
      attrs: [
        ["PK", "ChiTietId", "BIGINT"],
        ["FK", "PhieuXuatId", "VARCHAR(30)"],
        ["FK", "PhuTungId", "VARCHAR(30)"],
        ["", "SoLuongDuTru", "DECIMAL(10,2)"],
        ["", "SoLuongThucDung", "DECIMAL(10,2)"],
      ],
    },
    px: {
      name: "PHIEU_DU_TRU_XUAT_DUNG", kind: "entity",
      attrs: [
        ["PK", "PhieuXuatId", "VARCHAR(30)"],
        ["FK", "LenhBaoTriId", "VARCHAR(30)"],
        ["FK", "NguoiLapDuTruId", "VARCHAR(20)"],
        ["FK", "NguoiXacNhanXuatId", "VARCHAR(20)"],
        ["", "TrangThaiPhieu", "VARCHAR(30)"],
      ],
    },
    ctnk: {
      name: "CHI_TIET_CAP_NHAT_TON_KHO", kind: "assoc",
      attrs: [
        ["PK", "ChiTietCapNhatId", "BIGINT"],
        ["FK", "PhieuCapNhatId", "VARCHAR(30)"],
        ["FK", "PhuTungId", "VARCHAR(30)"],
        ["", "SoLuongThayDoi", "DECIMAL(10,2)"],
      ],
    },
    pcnk: {
      name: "PHIEU_CAP_NHAT_TON_KHO", kind: "entity",
      attrs: [
        ["PK", "PhieuCapNhatId", "VARCHAR(30)"],
        ["FK", "NguoiLapId", "VARCHAR(20)"],
        ["FK", "NguoiXacNhanId", "VARCHAR(20)"],
        ["", "LoaiCapNhat", "VARCHAR(30)"],
        ["", "TrangThaiPhieu", "VARCHAR(30)"],
      ],
    },
  };

  const n = {};
  for (const [id, s] of Object.entries(specs)) n[id] = makeNode(id, s, opts);

  const leftPad = 68;
  // Lay out Row 4 (5 tables) first so we know total width
  const r4Tmp = placeRow(n, ["pt", "ctpx", "px", "ctnk", "pcnk"], leftPad, 0, 56, "top");
  const totalContentW = r4Tmp.endX - leftPad;

  // 4-column grid centered comfortably over totalContentW
  const colGap = 62;
  const colW = [
    Math.max(n.r_tb.w, n.r_uu.w, n.bc.w),
    Math.max(n.yc.w, n.r_ml.w, n.wo.w),
    Math.max(n.kh.w, n.mck.w, n.pc.w),
    Math.max(n.r_nv.w, n.hm.w, n.kq.w),
  ];
  const grid4W = colW.reduce((s, v) => s + v, 0) + colGap * 3;
  const g4Start = leftPad + Math.max(0, (totalContentW - grid4W) / 2);
  const colCx = [];
  let cx = g4Start;
  for (let i = 0; i < 4; i++) {
    colCx.push(cx + colW[i] / 2);
    cx += colW[i] + colGap;
  }

  // Place Rows 1, 2, 3
  const r1Y = 66;
  ["r_tb", "yc", "kh", "r_nv"].forEach((id, i) => setPos(n[id], colCx[i] - n[id].w / 2, r1Y));
  const r1B = Math.max(...["r_tb", "yc", "kh", "r_nv"].map((id) => n[id].bottom));
  // Center stub vertically on Row 1 for cleaner horizontal line
  setPos(n.r_tb, colCx[0] - n.r_tb.w / 2, r1Y + (r1B - r1Y - n.r_tb.h) / 2);
  setPos(n.r_nv, colCx[3] - n.r_nv.w / 2, r1Y + (r1B - r1Y - n.r_nv.h) / 2);

  const r2Y = r1B + 92;
  ["r_uu", "r_ml", "mck", "hm"].forEach((id, i) => setPos(n[id], colCx[i] - n[id].w / 2, r2Y));
  const r2B = Math.max(...["r_uu", "r_ml", "mck", "hm"].map((id) => n[id].bottom));
  setPos(n.r_uu, colCx[0] - n.r_uu.w / 2, r2Y + (r2B - r2Y - n.r_uu.h) / 2);
  setPos(n.r_ml, colCx[1] - n.r_ml.w / 2, r2Y + (r2B - r2Y - n.r_ml.h) / 2);

  const r3Y = r2B + 114;
  ["bc", "wo", "pc", "kq"].forEach((id, i) => setPos(n[id], colCx[i] - n[id].w / 2, r3Y));
  const r3B = Math.max(...["bc", "wo", "pc", "kq"].map((id) => n[id].bottom));

  // Place Row 4 (5 tables)
  const r4Y = r3B + 86;
  const r4 = placeRow(n, ["pt", "ctpx", "px", "ctnk", "pcnk"], leftPad, r4Y, 56, "top");

  const gL1 = 28;
  const width = Math.max(r4.endX, cx - colGap) + 42;
  const height = r4.bottom + 66;

  // Corridors
  const y12_a = r1B + 22;
  const y12_b = r1B + 44;
  const y12_c = r1B + 66;

  const y23_a = r2B + 20;
  const y23_b = r2B + 40;
  const y23_c = r2B + 60;
  const y23_d = r2B + 80;
  const y23_e = r2B + 98;

  // Vertical channels between col 1 (r_ml) & col 2 (mck), and col 2 (mck) & col 3 (hm)
  const xC12_a = Math.round((n.r_ml.right + n.mck.left) / 2) - 10;
  const xC12_b = xC12_a + 18;
  const xC23 = Math.round((n.mck.right + n.hm.left) / 2);

  const y34_a = r3B + 28;
  const y34_b = r3B + 52;

  const edges = [
    // Row 1
    hLink("b_tb_yc", n.r_tb, n.yc, "1", "0..*"),
    makeEdge("b_tb_kh", [[n.r_tb.cx, n.r_tb.top], [n.r_tb.cx, 30], [n.kh.cx, 30], [n.kh.cx, n.kh.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),

    // Row 1 <-> Row 2
    makeEdge("b_uu_yc", [[n.r_uu.cx + 22, n.r_uu.top], [n.r_uu.cx + 22, y12_a], [n.yc.cx - 48, y12_a], [n.yc.cx - 48, n.yc.bottom]], "1", "0..*", { fromSide: "right", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("b_ml_yc", [[n.r_ml.cx, n.r_ml.top], [n.r_ml.cx, n.yc.bottom]], "0..1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("b_kh_mck", [[n.kh.cx, n.kh.bottom], [n.kh.cx, n.mck.top]], "0..*", "1", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),

    // Row 2
    hLink("b_mck_hm", n.mck, n.hm, "1", "1..*"),

    // Row 2 <-> Row 3 (and long links through clean channels!)
    makeEdge("b_tb_wo", [[n.r_tb.left, n.r_tb.cy], [gL1, n.r_tb.cy], [gL1, y23_a], [n.wo.cx - 64, y23_a], [n.wo.cx - 64, n.wo.top]], "1", "0..*", { fromSide: "above", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("b_uu_wo", [[n.r_uu.cx, n.r_uu.bottom], [n.r_uu.cx, y23_b], [n.wo.cx - 26, y23_b], [n.wo.cx - 26, n.wo.top]], "1", "0..*", { fromSide: "right", toSide: "left", fromDist: 6, toDist: 6 }),
    makeEdge("b_ml_bc", [[n.r_ml.cx - 56, n.r_ml.bottom], [n.r_ml.cx - 56, y23_c], [n.bc.cx + 22, y23_c], [n.bc.cx + 22, n.bc.top]], "1", "0..*", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 8 }),
    makeEdge("b_yc_wo", [[n.yc.cx + 46, n.yc.bottom], [n.yc.cx + 46, y12_b], [xC12_a, y12_b], [xC12_a, y23_d], [n.wo.cx + 12, y23_d], [n.wo.cx + 12, n.wo.top]], "0..1", "0..1", { fromSide: "right", toSide: "right", fromDist: 6, toDist: 6 }),
    makeEdge("b_kh_wo", [[n.kh.cx - 48, n.kh.bottom], [n.kh.cx - 48, y12_c], [xC12_b, y12_c], [xC12_b, y23_e], [n.wo.cx + 50, y23_e], [n.wo.cx + 50, n.wo.top]], "0..1", "0..*", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 6 }),
    makeEdge("b_nv_pc", [[n.r_nv.cx, n.r_nv.bottom], [n.r_nv.cx, y12_b], [xC23, y12_b], [xC23, y23_c], [n.pc.cx + 20, y23_c], [n.pc.cx + 20, n.pc.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
    makeEdge("b_hm_kq", [[n.hm.cx, n.hm.bottom], [n.hm.cx, n.kq.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),

    // Row 3
    hLink("b_bc_wo", n.bc, n.wo, "0..1", "1"),
    hLink("b_wo_pc", n.wo, n.pc, "1", "0..*"),
    makeEdge("b_wo_kq", [[n.wo.cx - 28, n.wo.bottom], [n.wo.cx - 28, y34_a], [n.kq.cx, y34_a], [n.kq.cx, n.kq.bottom]], "1", "0..*", { fromSide: "left", toSide: "right", fromDist: 6, toDist: 8 }),

    // Row 3 <-> Row 4
    makeEdge("b_wo_px", [[n.wo.cx + 28, n.wo.bottom], [n.wo.cx + 28, y34_b], [n.px.cx, y34_b], [n.px.cx, n.px.top]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 6, toDist: 8 }),

    // Row 4
    hLink("b_pt_ctpx", n.pt, n.ctpx, "1", "0..*"),
    hLink("b_ctpx_px", n.ctpx, n.px, "1..*", "1"),
    hLink("b_ctnk_pcnk", n.ctnk, n.pcnk, "1..*", "1"),
    makeEdge("b_pt_ctnk", [[n.pt.cx, n.pt.bottom], [n.pt.cx, r4.bottom + 36], [n.ctnk.cx, r4.bottom + 36], [n.ctnk.cx, n.ctnk.bottom]], "1", "0..*", { fromSide: "right", toSide: "right", fromDist: 8, toDist: 8 }),
  ];

  // Wait: b_wo_kq goes to kq.bottom -> y34_a, check it doesn't cross p_wo_px? Only 1 perpendicular crossing if px.cx < kq.cx, fine!
  // Also note b_tb_wo passes y23_a which is horizontal, crossing b_uu_wo & b_ml_bc perpendicularly — totally fine!
  return emitErd({ name: "ch3_fig3_15_erd_half_b", width, height, nodes: n, edges });
}

// Execute all 4 diagrams
const results = [buildFig23(), buildFig313(), buildFig314(), buildFig315()];
if (!SVG_ONLY) fs.rmSync(TMP_DIR, { recursive: true, force: true });

if (results.some((ok) => !ok)) {
  process.exitCode = 1;
} else {
  console.log(SVG_ONLY ? "All 4 ERD SVGs generated & validated cleanly." : "All 4 ERD SVG/PNG diagrams generated & validated cleanly.");
}
