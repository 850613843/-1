/* ============================================================
 * drawing.js — 布置数据 → 施工总平面图（DXF / A3 图幅）
 * 承 1:1 实尺寸建模，按 1:50~1:1000 缩放到图纸毫米坐标出图。
 * ============================================================ */
var Drawing = (function () {
  'use strict';

  var SCALES = [50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000];

  var LAYERS = [
    { name: '0', color: 7, linetype: 'Continuous', lineweight: -3 },
    { name: 'A0-底图参考', color: 8, linetype: 'Continuous', lineweight: 13 },
    { name: 'A0-图框标题栏', color: 7, linetype: 'Continuous', lineweight: 50 },
    { name: 'A1-用地红线', color: 1, linetype: 'DASHED', lineweight: 50 },
    { name: 'A2-围挡', color: 2, linetype: 'Continuous', lineweight: 35 },
    { name: 'A3-场内道路', color: 4, linetype: 'Continuous', lineweight: 25 },
    { name: 'A4-拟建建筑', color: 7, linetype: 'Continuous', lineweight: 50 },
    { name: 'A5-临建设施', color: 3, linetype: 'Continuous', lineweight: 30 },
    { name: 'A6-施工机械', color: 6, linetype: 'Continuous', lineweight: 30 },
    { name: 'A7-材料堆场', color: 30, linetype: 'Continuous', lineweight: 30 },
    { name: 'A8-基坑范围', color: 5, linetype: 'DASHED', lineweight: 30 },
    { name: 'A9-绿化', color: 92, linetype: 'Continuous', lineweight: 18 },
    { name: 'A10-功能分区', color: 140, linetype: 'DASHED', lineweight: 18 },
    { name: 'B1-尺寸标注', color: 9, linetype: 'Continuous', lineweight: 13 },
    { name: 'B2-文字说明', color: 7, linetype: 'Continuous', lineweight: 13 },
    { name: 'B3-图例表格', color: 7, linetype: 'Continuous', lineweight: 25 },
    { name: 'C1-辅助线', color: 254, linetype: 'DASHED', lineweight: 9 }
  ];

  var LMAP = {
    'SITE-BLDG': 'A4-拟建建筑',
    'SITE-TEMP': 'A5-临建设施',
    'SITE-MACH': 'A6-施工机械',
    'SITE-MAT': 'A7-材料堆场',
    'SITE-PIT': 'A8-基坑范围',
    'SITE-GREEN': 'A9-绿化'
  };

  var L = {
    FRAME: 'A0-图框标题栏', RED: 'A1-用地红线', FENCE: 'A2-围挡', ROAD: 'A3-场内道路',
    DIM: 'B1-尺寸标注', TXT: 'B2-文字说明', TB: 'B3-图例表格', AUX: 'C1-辅助线'
  };

  // A3 横式图幅（mm）
  var SHEET = { w: 420, h: 297 };
  var INNER = { x0: 25, y0: 5, x1: 415, y1: 292 };   // 装订边 25
  var TBLOCK = { x0: 235, y0: 5, w: 180, h: 40 };     // 标题栏
  var PLAN = { x: 30, y: 52, w: 256, h: 232 };
  var INFO = { x: 294, y: 52, w: 120, h: 232 };

  /* ---------------- 几何工具 ---------------- */
  function bbox(pts) {
    var b = { x0: 1e20, z0: 1e20, x1: -1e20, z1: -1e20 };
    pts.forEach(function (p) {
      b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]);
      b.z0 = Math.min(b.z0, p[1]); b.z1 = Math.max(b.z1, p[1]);
    });
    return b;
  }
  function propCorners(p) {
    var c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
    var hw = p.w / 2, hd = p.d / 2;
    return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (q) {
      return [p.x + q[0] * c - q[1] * s, p.z + q[0] * s + q[1] * c];
    });
  }
  function clip45(x0, y0, x1, y1, c, slope) {
    // 求 y = slope*x + c 与矩形边的交点
    var pts = [], y;
    y = slope * x0 + c; if (y >= y0 - 1e-9 && y <= y1 + 1e-9) pts.push([x0, y]);
    y = slope * x1 + c; if (y >= y0 - 1e-9 && y <= y1 + 1e-9) pts.push([x1, y]);
    var x = (y0 - c) / slope; if (x >= x0 - 1e-9 && x <= x1 + 1e-9) pts.push([x, y0]);
    x = (y1 - c) / slope; if (x >= x0 - 1e-9 && x <= x1 + 1e-9) pts.push([x, y1]);
    if (pts.length < 2) return null;
    return [pts[0], pts[pts.length - 1]];
  }

  /** Liang-Barsky 线段裁剪 */
  function clipSeg(x1, y1, x2, y2, r) {
    var dx = x2 - x1, dy = y2 - y1, p = [-dx, dx, -dy, dy];
    var q = [x1 - r.x0, r.x1 - x1, y1 - r.y0, r.y1 - y1];
    var u1 = 0, u2 = 1;
    for (var i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-12) { if (q[i] < 0) return null; }
      else {
        var t = q[i] / p[i];
        if (p[i] < 0) { if (t > u2) return null; if (t > u1) u1 = t; }
        else { if (t < u1) return null; if (t < u2) u2 = t; }
      }
    }
    return [x1 + u1 * dx, y1 + u1 * dy, x1 + u2 * dx, y1 + u2 * dy];
  }

  /** 折线按矩形裁剪后分段输出 */
  function clipPolyline(dxf, layer, pts, closed, rect) {
    var src = pts.slice();
    if (closed) src.push(pts[0]);
    for (var i = 0; i < src.length - 1; i++) {
      var s = clipSeg(src[i][0], src[i][1], src[i + 1][0], src[i + 1][1], rect);
      if (s) dxf.line(layer, s[0], s[1], s[2], s[3]);
    }
  }

  /* ---------------- 图元 → 块内实体 ---------------- */
  function emitPlan(b, layer, prim) {
    var k = prim[0];
    if (k === 'l') {
      b.line(layer, prim[1], -prim[2], prim[3], -prim[4]);
    } else if (k === 'r') {
      var x = prim[1], y = prim[2], ww = prim[3], hh = prim[4];
      b.poly(layer, [[x, -y], [x + ww, -y], [x + ww, -(y + hh)], [x, -(y + hh)]], true);
    } else if (k === 'c') {
      b.circle(layer, prim[1], -prim[2], prim[3]);
    } else if (k === 'a') {
      var a1 = -prim[4], a2 = -prim[3];
      if (a1 < 0) a1 += 360; if (a2 < 0) a2 += 360;
      b.arc(layer, prim[1], -prim[2], prim[3], a2, a1);
    } else if (k === 'o' || k === 'p') {
      var pts = [];
      for (var i = 1; i < prim.length; i += 2) pts.push([prim[i], -prim[i + 1]]);
      b.poly(layer, pts, k === 'p');
    } else if (k === 'h') {
      var x0 = prim[1], y0 = prim[2], w2 = prim[3], h2 = prim[4], st = prim[5], dir = prim[6] || 1;
      if (dir === 3) {
        for (var xx = x0; xx <= x0 + w2 + 1e-9; xx += st) b.line(layer, xx, -y0, xx, -(y0 + h2));
      } else {
        var sl = dir === 2 ? -1 : 1;
        var cs = [y0 - sl * x0, y0 - sl * (x0 + w2), (y0 + h2) - sl * x0, (y0 + h2) - sl * (x0 + w2)];
        var c0 = Math.min.apply(null, cs), c1 = Math.max.apply(null, cs);
        for (var c = c0 + st; c < c1; c += st) {
          var seg = clip45(x0, y0, x0 + w2, y0 + h2, c, sl);
          if (seg) b.line(layer, seg[0][0], -seg[0][1], seg[1][0], -seg[1][1]);
        }
      }
    }
  }

  /* ---------------- 主流程 ---------------- */
  function build(layout, opt) {
    opt = opt || {};
    var meta = layout.meta || {};
    var sitePts = (layout.site && layout.site.pts) || [];
    var props = layout.props || [];
    var roads = layout.roads || [];

    if (sitePts.length < 3) throw new Error('场地轮廓至少需要 3 个点');

    var dxf = new DxfWriter.Dxf(LAYERS);

    /* ---- 1. 定比例 ---- */
    var sb = bbox(sitePts);
    var availW = PLAN.w - 26, availH = PLAN.h - 24;
    var extW = (sb.x1 - sb.x0) || 1, extH = (sb.z1 - sb.z0) || 1;
    var scale = SCALES[SCALES.length - 1];
    for (var si = 0; si < SCALES.length; si++) {
      var s0 = SCALES[si];
      if (extW * 1000 / s0 <= availW && extH * 1000 / s0 <= availH) { scale = s0; break; }
    }
    var ppk = 1000 / scale;                 // 1 m = ppk mm(图纸)
    var W = extW * ppk, H = extH * ppk;
    var ox = PLAN.x + (PLAN.w - W) / 2;
    var oy = PLAN.y + (PLAN.h - H) / 2;
    function X(x) { return ox + (x - sb.x0) * ppk; }
    function Y(z) { return oy + H - (z - sb.z0) * ppk; }
    function P(p) { return [X(p[0]), Y(p[1])]; }

    /* ---- 2. 构件块 ---- */
    var used = {};
    props.forEach(function (p) { used[p.type] = (used[p.type] || 0) + 1; });
    var made = {};
    props.forEach(function (p) {
      if (made[p.type]) return;
      var ct = Catalog.byId[p.type];
      if (!ct) return;
      made[p.type] = true;
      var layer = LMAP[ct.layer] || L.FENCE;
      var b = dxf.sub();
      ct.plan.forEach(function (prim) { emitPlan(b, layer, prim); });
      dxf.block('LJ-' + ct.code, b.ents);
    });

    /* ---- 3b. 底图参考线（可选，裁剪到图面区域） ---- */
    var bm = layout.basemap;
    if (bm && bm.inDxf && bm.visible && bm.raw && typeof DxfImport !== 'undefined') {
      var plan = DxfImport.toPlan(bm.raw, bm);
      var nSeg = Math.floor(plan.length / 4);
      var stepSeg = Math.max(1, Math.ceil(nSeg / 20000));
      var bmRect = { x0: PLAN.x, y0: PLAN.y, x1: PLAN.x + PLAN.w, y1: PLAN.y + PLAN.h };
      for (var j = 0; j < nSeg; j += stepSeg) {
        var qa = P([plan[j * 4], plan[j * 4 + 1]]);
        var qb = P([plan[j * 4 + 2], plan[j * 4 + 3]]);
        var cs = clipSeg(qa[0], qa[1], qb[0], qb[1], bmRect);
        if (cs) dxf.line('A0-底图参考', cs[0], cs[1], cs[2], cs[3]);
      }
    }

    /* ---- 3. 场地红线 ---- */
    dxf.poly(L.RED, sitePts.map(P), true);
    drawSiteCoords(dxf, sitePts, P, sb);

    /* ---- 4. 功能分区（先画，置于所有图元之下） ---- */
    drawZones(dxf, layout.zones || [], P, ppk);

    /* ---- 5. 围挡（沿红线内侧双线，大门处断开） ---- */
    drawFence(dxf, sitePts, P, ppk, layout.props || []);

    /* ---- 5. 场内道路 ---- */
    roads.forEach(function (rd) {
      if (!rd.pts || rd.pts.length < 2) return;
      drawRoad(dxf, rd, P, ppk);
    });

    /* ---- 6. 构件（按图层层次排序，基坑/主体先绘制） ---- */
    var ZORDER = { pit: 0, basement: 1, green: 2, building: 3 };
    var sorted = props.slice().sort(function (a, b) {
      var za = ZORDER[a.type] == null ? 5 : ZORDER[a.type];
      var zb = ZORDER[b.type] == null ? 5 : ZORDER[b.type];
      return za - zb;
    });
    var planRect = {
      x0: X(sb.x0) - 8 * ppk, y0: Y(sb.z1) - 8 * ppk,
      x1: X(sb.x1) + 8 * ppk, y1: Y(sb.z0) + 8 * ppk
    };
    var CN = '①②③④⑤⑥⑦⑧⑨⑩';
    var gateNo = 0;
    sorted.forEach(function (p) {
      var ct = Catalog.byId[p.type];
      if (!ct) return;
      var layer = LMAP[ct.layer] || L.FENCE;
      var c = P([p.x, p.z]);
      dxf.insert(layer, 'LJ-' + ct.code, c[0], c[1], p.w * ppk, p.d * ppk, -(p.rot || 0) * 180 / Math.PI);
      // 塔吊回转半径（裁剪到图面区域，避免压住图例与标题栏）
      if (p.radius) {
        var rr = p.radius * ppk, seg = [];
        for (var a = 0; a <= 360; a += 3) {
          seg.push([c[0] + rr * Math.cos(a * Math.PI / 180), c[1] + rr * Math.sin(a * Math.PI / 180)]);
        }
        clipPolyline(dxf, L.AUX, seg, true, planRect);
        dxf.line(L.AUX, c[0] - 2, c[1], c[0] + 2, c[1]);
        dxf.line(L.AUX, c[0], c[1] - 2, c[0], c[1] + 2);
      }
      // 名称标注（大门另作出入口编号 + 宽度标注）
      var ly = c[1] - p.d * ppk / 2 - 2.4;
      if (ct.id === 'gate') {
        gateNo++;
        var mark = CN.charAt(Math.min(gateNo - 1, 9));
        dxf.text(layer, c[0], ly, 2.8, mark + ' 出入口 宽 ' + (p.w || 6).toFixed(1) + ' m',
          { halign: 'c', valign: 't' });
      } else if (opt.labels !== false) {
        dxf.text(layer, c[0], ly, 2.6, ct.name, { halign: 'c', valign: 't' });
      }
    });

    /* ---- 6b. 主要构件间距标注 ---- */
    drawSpacing(dxf, props, P, ppk);

    /* ---- 7. 尺寸标注 ---- */
    var dl = 10;   // 尺寸线距图元距离
    dimH(dxf, X(sb.x0), X(sb.x1), oy - dl, oy, (extW).toFixed(2));
    dimV(dxf, Y(sb.z1), Y(sb.z0), ox - dl, ox, (extH).toFixed(2));

    // 建筑主体轮廓标注
    var main = props.filter(function (p) { return p.type === 'building' || p.type === 'basement'; })[0];
    if (main) {
      var mc = propCorners(main).map(P);
      var mb = bboxXY(mc);
      dimH(dxf, mb.x0, mb.x1, mb.y1 + 8, mb.y1, main.w.toFixed(2));
      dimV(dxf, mb.y1, mb.y0, mb.x0 - 8, mb.x0, main.d.toFixed(2));
    }

    /* ---- 7b. 场地设计标高 ---- */
    drawLevelMark(dxf, ox + 8, oy - 20, '±0.000');

    /* ---- 8. 指北针 ---- */
    northArrow(dxf, PLAN.x + PLAN.w - 12, PLAN.y + PLAN.h - 14);

    /* ---- 9. 图框 + 标题栏 ---- */
    frame(dxf, meta, scale, layout);

    /* ---- 10. 右侧图例 / 指标 / 说明 ---- */
    infoPanel(dxf, layout, scale, used, props, extW, extH);

    return { text: dxf.toDXF(), scale: scale, width: W, height: H, counts: used };
  }

  /* ---------------- 红线角点坐标（D-04） ---------------- */
  function drawSiteCoords(dxf, pts, P, sb) {
    var cx = 0, cz = 0;
    pts.forEach(function (q) { cx += q[0]; cz += q[1]; });
    cx /= pts.length; cz /= pts.length;
    var midY = P([cx, cz])[1];
    pts.forEach(function (q, i) {
      var p = P(q);
      var right = q[0] >= cx;
      var top = p[1] >= midY;
      var tx = p[0] + (right ? 2.6 : -2.6);
      var ty = p[1] + (top ? -2.2 : 2.2);
      tx = Math.max(INNER.x0 + 2, Math.min(INNER.x1 - 2, tx));
      ty = Math.max(INNER.y0 + 3, Math.min(INNER.y1 - 3, ty));
      var s = 'J' + (i + 1) + '(' + (q[0] - sb.x0).toFixed(2) + ',' + (q[1] - sb.z0).toFixed(2) + ')';
      dxf.circle(L.DIM, p[0], p[1], 0.9);
      dxf.text(L.DIM, tx, ty, 2.2, s, { halign: right ? 'l' : 'r', valign: top ? 't' : 'b' });
    });
  }

  /* ---------------- 场地标高符号（D-04） ---------------- */
  function drawLevelMark(dxf, x, y, txt) {
    dxf.line(L.DIM, x - 1.4, y - 2.4, x + 1.4, y - 2.4);
    dxf.line(L.DIM, x, y, x - 1.4, y - 2.4);
    dxf.line(L.DIM, x, y, x + 1.4, y - 2.4);
    dxf.line(L.DIM, x, y, x, y + 4);
    dxf.line(L.DIM, x, y + 4, x + 6, y + 4);
    dxf.text(L.DIM, x + 6.6, y + 4, 2.6, txt, { halign: 'l', valign: 'm' });
  }

  /* ---------------- 主要构件间距标注（D-06） ---------------- */
  function bboxXY(pts) {
    var b = { x0: 1e20, y0: 1e20, x1: -1e20, y1: -1e20 };
    pts.forEach(function (q) {
      b.x0 = Math.min(b.x0, q[0]); b.x1 = Math.max(b.x1, q[0]);
      b.y0 = Math.min(b.y0, q[1]); b.y1 = Math.max(b.y1, q[1]);
    });
    return b;
  }
  function drawSpacing(dxf, props, P, ppk) {
    var FN = ['office', 'meet', 'dormStaff', 'dormWorker', 'canteenStaff', 'canteenWorker'];
    var list = props.filter(function (p) {
      return Catalog.byId[p.type] && typeof Catalog.fnOf === 'function' && FN.indexOf(Catalog.fnOf(p)) >= 0;
    });
    if (list.length < 2 || !ppk) return;
    var boxes = list.map(function (p) { return bboxXY(propCorners(p).map(P)); });
    var cand = [];
    for (var i = 0; i < boxes.length; i++) {
      for (var j = i + 1; j < boxes.length; j++) {
        var a = boxes[i], b = boxes[j];
        var gx = Math.max(a.x0 - b.x1, b.x0 - a.x1);
        var gz = Math.max(a.y0 - b.y1, b.y0 - a.y1);
        var gapPx = Math.max(gx, gz);
        var gapM = gapPx / ppk;
        if (gapM < 0.3 || gapM > 12) continue;
        cand.push({ a: a, b: b, gx: gx, gz: gz, gap: gapM });
      }
    }
    cand.sort(function (u, v) { return u.gap - v.gap; });
    cand.slice(0, 10).forEach(function (r) {
      var txt = r.gap.toFixed(1);
      if (r.gx >= r.gz) {
        /* 横向间距：在两条相对竖边之间标注 */
        var x1, x2;
        if (r.b.x0 >= r.a.x1) { x1 = r.a.x1; x2 = r.b.x0; }
        else { x1 = r.b.x1; x2 = r.a.x0; }
        var oz0 = Math.max(r.a.y0, r.b.y0), oz1 = Math.min(r.a.y1, r.b.y1);
        var y = oz1 > oz0 ? (oz0 + oz1) / 2 : (r.a.y0 + r.a.y1 + r.b.y0 + r.b.y1) / 4;
        dimH(dxf, Math.min(x1, x2), Math.max(x1, x2), y, y, txt);
      } else {
        /* 纵向间距：在两条相对横边之间标注 */
        var y1, y2;
        if (r.b.y0 >= r.a.y1) { y1 = r.a.y1; y2 = r.b.y0; }
        else { y1 = r.b.y1; y2 = r.a.y0; }
        var ox0 = Math.max(r.a.x0, r.b.x0), ox1 = Math.min(r.a.x1, r.b.x1);
        var x = ox1 > ox0 ? (ox0 + ox1) / 2 : (r.a.x0 + r.a.x1 + r.b.x0 + r.b.x1) / 4;
        dimV(dxf, Math.min(y1, y2), Math.max(y1, y2), x, x, txt);
      }
    });
  }

  /* ---------------- 功能分区 ---------------- */
  var ZONE_STYLE = {
    site: { color: 30, name: '施工生产区' },
    office: { color: 5, name: '办公区' },
    living: { color: 3, name: '生活区' }
  };
  function drawZones(dxf, zones, P) {
    zones.forEach(function (z) {
      if (!z.pts || z.pts.length < 3) return;
      dxf.poly('A10-功能分区', z.pts.map(P), true);
      var c = { x: 0, y: 0 };
      z.pts.forEach(function (q) { c.x += q[0]; c.y += q[1]; });
      c.x /= z.pts.length; c.y /= z.pts.length;
      var st = ZONE_STYLE[z.kind] || ZONE_STYLE.site;
      dxf.text('B2-文字说明', P([c.x, c.y])[0], P([c.x, c.y])[1], 3.2,
        z.name || st.name, { halign: 'c', valign: 'm' });
    });
  }

  /* ---------------- 围挡 ---------------- */
  function drawFence(dxf, pts, P, ppk, props) {
    var cx = 0, cz = 0;
    pts.forEach(function (p) { cx += p[0]; cz += p[1]; });
    cx /= pts.length; cz /= pts.length;
    var o1 = 0.35, o2 = 0.75;   // 围挡双线：红线内偏 0.35 / 0.75 m

    // 大门在红线上的开口区间（沿每条边的弧长区间）
    var gates = (props || []).filter(function (p) { return p.type === 'gate'; });

    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      var dx = b[0] - a[0], dz = b[1] - a[1];
      var len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      var ux = dx / len, uz = dz / len;
      var nx = -uz, nz = ux;
      // 法线指向场地内部
      if ((cx - mx) * nx + (cz - mz) * nz < 0) { nx = -nx; nz = -nz; }

      // 收集本边上需要断开的区间 [s0,s1]（弧长，m）
      var gaps = [];
      gates.forEach(function (g) {
        var gx = g.x, gz = g.z;
        var s = (gx - a[0]) * ux + (gz - a[1]) * uz;
        var perp = Math.abs((gx - a[0]) * uz - (gz - a[1]) * ux);
        var half = Math.max(2.5, (g.w || 6) / 2 + 0.6);
        if (perp <= 2.0 && s > -half && s < len + half) {
          gaps.push([Math.max(0, s - half), Math.min(len, s + half)]);
        }
      });
      gaps.sort(function (q1, q2) { return q1[0] - q2[0]; });
      var merged = [];
      gaps.forEach(function (q) {
        if (!merged.length || q[0] > merged[merged.length - 1][1]) merged.push(q.slice());
        else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], q[1]);
      });

      // 按断口切分后边段绘制
      var cuts = [[0, len]];
      merged.forEach(function (q) {
        var next = [];
        cuts.forEach(function (seg) {
          if (q[1] <= seg[0] || q[0] >= seg[1]) { next.push(seg); return; }
          if (q[0] > seg[0]) next.push([seg[0], q[0]]);
          if (q[1] < seg[1]) next.push([q[1], seg[1]]);
        });
        cuts = next;
      });

      cuts.forEach(function (seg) {
        if (seg[1] - seg[0] < 0.15) return;
        var pa = [a[0] + ux * seg[0], a[1] + uz * seg[0]];
        var pb = [a[0] + ux * seg[1], a[1] + uz * seg[1]];
        var a1 = [pa[0] + nx * o1, pa[1] + nz * o1], b1 = [pb[0] + nx * o1, pb[1] + nz * o1];
        var a2 = [pa[0] + nx * o2, pa[1] + nz * o2], b2 = [pb[0] + nx * o2, pb[1] + nz * o2];

        dxf.line(L.FENCE, P(a1)[0], P(a1)[1], P(b1)[0], P(b1)[1]);
        dxf.line(L.FENCE, P(a2)[0], P(a2)[1], P(b2)[0], P(b2)[1]);
        dxf.line(L.FENCE, P(a1)[0], P(a1)[1], P(a2)[0], P(a2)[1]);
        dxf.line(L.FENCE, P(b1)[0], P(b1)[1], P(b2)[0], P(b2)[1]);
      });

      // 断口两端加门柱小竖线，明确"此处是出入口"
      merged.forEach(function (q) {
        [q[0], q[1]].forEach(function (s) {
          if (s < 0 || s > len) return;
          var gx0 = a[0] + ux * s, gz0 = a[1] + uz * s;
          var p1 = [gx0 + nx * o1, gz0 + nz * o1];
          var p2 = [gx0 + nx * (o2 + 0.5), gz0 + nz * (o2 + 0.5)];
          dxf.line(L.FENCE, P(p1)[0], P(p1)[1], P(p2)[0], P(p2)[1]);
        });
      });
    }
  }

  /* ---------------- 道路 ---------------- */
  function drawRoad(dxf, rd, P, ppk) {
    var w = (rd.width || 4.5) / 2;
    var pts = rd.pts;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      var dx = b[0] - a[0], dz = b[1] - a[1];
      var len = Math.hypot(dx, dz);
      if (len < 1e-6) continue;
      var nx = -dz / len * w, nz = dx / len * w;
      var p1 = P([a[0] + nx, a[1] + nz]), p2 = P([b[0] + nx, b[1] + nz]);
      var p3 = P([a[0] - nx, a[1] - nz]), p4 = P([b[0] - nx, b[1] - nz]);
      dxf.line(L.ROAD, p1[0], p1[1], p2[0], p2[1]);
      dxf.line(L.ROAD, p3[0], p3[1], p4[0], p4[1]);
    }
    // 中心虚线
    var cpts = pts.map(P);
    dxf.poly(L.AUX, cpts, false);
    // 两端封口
    [[pts[0]], [pts[pts.length - 1]]].forEach(function () { });
    var e0 = pts[0], e1 = pts[pts.length - 1];
    [[e0, pts[1]], [e1, pts[pts.length - 2]]].forEach(function (pair) {
      var a = pair[0], b = pair[1];
      if (!b) return;
      var dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 1e-6) return;
      var nx = -dz / len * w, nz = dx / len * w;
      var q1 = P([a[0] + nx, a[1] + nz]), q2 = P([a[0] - nx, a[1] - nz]);
      dxf.line(L.ROAD, q1[0], q1[1], q2[0], q2[1]);
    });
    // 道路标注
    if (pts.length >= 2) {
      var m = P([(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2]);
      dxf.text(L.ROAD, m[0], m[1] + 1.6, 2.4, '宽 ' + (rd.width || 4.5).toFixed(1) + ' m',
        { halign: 'c', valign: 'b' });
    }
  }

  /* ---------------- 标注 ---------------- */
  function arrow(dxf, layer, x, y, ang) {
    var a = ang * Math.PI / 180, L1 = 2.2, W1 = 0.7;
    var bx = x - L1 * Math.cos(a), by = y - L1 * Math.sin(a);
    var px = -Math.sin(a) * W1, py = Math.cos(a) * W1;
    dxf.solid(layer, [[x, y], [bx + px, by + py], [bx - px, by - py]]);
  }
  function dimH(dxf, x1, x2, y, yFrom, txt) {
    dxf.line(L.DIM, x1, yFrom, x1, y + 1.6);
    dxf.line(L.DIM, x2, yFrom, x2, y + 1.6);
    dxf.line(L.DIM, x1, y, x2, y);
    arrow(dxf, L.DIM, x1, y, 0);
    arrow(dxf, L.DIM, x2, y, 180);
    dxf.text(L.DIM, (x1 + x2) / 2, y + 1.0, 3.2, txt, { halign: 'c', valign: 'b' });
  }
  function dimV(dxf, y1, y2, x, xFrom, txt) {
    dxf.line(L.DIM, xFrom, y1, x - 1.6, y1);
    dxf.line(L.DIM, xFrom, y2, x - 1.6, y2);
    dxf.line(L.DIM, x, y1, x, y2);
    arrow(dxf, L.DIM, x, y1, 270);
    arrow(dxf, L.DIM, x, y2, 90);
    dxf.text(L.DIM, x - 1.0, (y1 + y2) / 2, 3.2, txt, { halign: 'c', valign: 'b', rot: 90 });
  }

  /* ---------------- 指北针 ---------------- */
  function northArrow(dxf, cx, cy) {
    dxf.circle(L.FRAME, cx, cy, 9);
    dxf.line(L.FRAME, cx, cy - 9, cx, cy + 8);
    dxf.solid(L.FRAME, [[cx, cy + 9], [cx - 2.2, cy + 1.5], [cx + 2.2, cy + 1.5]]);
    dxf.text(L.FRAME, cx, cy + 10.5, 3.2, 'N', { halign: 'c', valign: 'b' });
  }

  /* ---------------- 图框 / 标题栏 ---------------- */
  function frame(dxf, meta, scale, layout) {
    dxf.poly(L.FRAME, [[0, 0], [SHEET.w, 0], [SHEET.w, SHEET.h], [0, SHEET.h]], true);
    dxf.poly(L.FRAME, [[INNER.x0, INNER.y0], [INNER.x1, INNER.y0], [INNER.x1, INNER.y1], [INNER.x0, INNER.y1]], true);

    // 会签栏
    var hq = { x0: INNER.x0, y0: INNER.y1 - 45, w: 20, h: 45 };
    dxf.poly(L.FRAME, [[hq.x0, hq.y0], [hq.x0 + hq.w, hq.y0], [hq.x0 + hq.w, hq.y0 + hq.h], [hq.x0, hq.y0 + hq.h]], true);
    for (var i = 1; i < 4; i++) {
      var yy = hq.y0 + hq.h * i / 4;
      dxf.line(L.FRAME, hq.x0, yy, hq.x0 + hq.w, yy);
    }
    dxf.text(L.FRAME, hq.x0 + hq.w / 2, hq.y0 + hq.h - 3, 2.6, '会签', { halign: 'c', valign: 'b' });

    // 标题栏 180 × 40
    var t = TBLOCK;
    dxf.poly(L.FRAME, [[t.x0, t.y0], [t.x0 + t.w, t.y0], [t.x0 + t.w, t.y0 + t.h], [t.x0, t.y0 + t.h]], true);
    // 行分隔
    var rows = [t.y0 + 8, t.y0 + 16, t.y0 + 24, t.y0 + 32];
    rows.forEach(function (yy) { dxf.line(L.FRAME, t.x0, yy, t.x0 + t.w, yy); });
    // 列分隔
    var cols = [t.x0 + 30, t.x0 + 66, t.x0 + 100, t.x0 + 132];
    for (var r = 0; r < 4; r++) {
      for (var cIdx = 0; cIdx < cols.length; cIdx++) {
        dxf.line(L.FRAME, cols[cIdx], rows[r], cols[cIdx], rows[r + 1]);
      }
    }
    dxf.line(L.FRAME, cols[1], rows[4], cols[1], t.y0 + t.h);

    function cell(x, y, w, hh, label, value) {
      dxf.text(L.FRAME, x + 1.5, y + hh / 2, 2.4, label, { halign: 'l', valign: 'm' });
      if (value) dxf.text(L.FRAME, x + 10, y + hh / 2, 3.0, value, { halign: 'l', valign: 'm' });
    }

    // 大标题
    dxf.text(L.FRAME, t.x0 + 2, t.y0 + 35, 5.0, meta.unit || '××× 建筑工程', { halign: 'l', valign: 'm' });
    var drawingTitle = layout.stageName && layout.stageName !== '总平面布置'
      ? layout.stageName + '施工平面布置图' : '施工总平面布置图';
    if (drawingTitle.length > 21) drawingTitle = layout.stageName + '平面图';
    dxf.text(L.FRAME, t.x0 + 2, t.y0 + 29, 3.2, drawingTitle, { halign: 'l', valign: 'm' });
    dxf.text(L.FRAME, t.x0 + 2, t.y0 + 25.4, 2.4, 'CONSTRUCTION STAGE LAYOUT PLAN', { halign: 'l', valign: 'm' });

    cell(t.x0, t.y0 + 16, 30, 8, '设计', meta.designer || '');
    cell(t.x0 + 30, t.y0 + 16, 36, 8, '制图', meta.drafter || '');
    cell(t.x0 + 66, t.y0 + 16, 34, 8, '审核', meta.checker || '');
    cell(t.x0 + 100, t.y0 + 16, 32, 8, '比例', '1:' + scale);
    var lv = layout.level ? layout.level + '临建 · ' : (meta.level ? meta.level + '临建 · ' : '');
    dxf.text(L.FRAME, t.x0 + 133, t.y0 + 20, 2.8, lv + (meta.project || ''), { halign: 'l', valign: 'm' });

    cell(t.x0, t.y0 + 8, 30, 8, '日期', '');
    dxf.text(L.FRAME, t.x0 + 40, t.y0 + 12, 3.0, layout.date || meta.date || '', { halign: 'l', valign: 'm' });
    cell(t.x0 + 66, t.y0 + 8, 34, 8, '图号', '');
    dxf.text(L.FRAME, t.x0 + 78, t.y0 + 12, 3.0, layout.sheetNo || meta.sheetNo || '建施-场布-01', { halign: 'l', valign: 'm' });
    var stageSeq = layout.stageCount > 1
      ? '阶段 ' + layout.stageIndex + '/' + layout.stageCount + ' · 本图第 1 张'
      : '共 1 张  第 1 张';
    dxf.text(L.FRAME, t.x0 + 133, t.y0 + 12, 2.6, stageSeq, { halign: 'l', valign: 'm' });

    cell(t.x0, t.y0, 30, 8, '单位', '');
    dxf.text(L.FRAME, t.x0 + 40, t.y0 + 4, 2.8, meta.company || '', { halign: 'l', valign: 'm' });

    dxf.text(L.FRAME, t.x0 + 133, t.y0 + 4, 2.2, '尺寸单位：m   标高单位：m', { halign: 'l', valign: 'm' });
  }

  /* ---------------- 右侧信息板 ---------------- */
  function infoPanel(dxf, layout, scale, used, props, extW, extH) {
    var x = INFO.x, yTop = INFO.y + INFO.h, w = INFO.w;
    var y = yTop;

    // --- 图例表 ---
    var rows = [];
    Catalog.types.forEach(function (ct) {
      if (used[ct.id]) rows.push({ id: ct.id, name: ct.name, spec: ct.spec || '', n: used[ct.id] });
    });

    var maxLegendH = 70;
    var headH = 6.5;
    // 构件较多时分两栏，避免行高被压得看不清
    var twoCol = rows.length > 10;
    var half = Math.ceil(rows.length / 2);
    var tables = twoCol ? [rows.slice(0, half), rows.slice(half)] : [rows];
    var tw = twoCol ? (w - 4) / 2 : w;
    var rowH = Math.min(5.6, (maxLegendH - headH) / Math.max(tables[0].length, 1));
    var legendH = Math.min(maxLegendH, headH + rowH * tables[0].length);

    dxf.text(L.TB, x, y + 3, 3.0, '构件图例表', { halign: 'l', valign: 'm' });
    y -= 6;

    tables.forEach(function (list, ti) {
      var xx = x + ti * (tw + 4);
      var colX = twoCol ? [xx, xx + 11, xx + 42, xx + tw] : [xx, xx + 14, xx + 54, xx + 94, xx + tw];
      dxf.poly(L.TB, [[xx, y - legendH], [xx + tw, y - legendH], [xx + tw, y], [xx, y]], true);
      dxf.line(L.TB, xx, y - headH, xx + tw, y - headH);
      for (var cIdx = 1; cIdx < colX.length - 1; cIdx++) {
        dxf.line(L.TB, colX[cIdx], y, colX[cIdx], y - legendH);
      }
      var heads = twoCol ? ['图例', '名称', '数量'] : ['图例', '名称', '规格', '数量'];
      heads.forEach(function (s, i) {
        dxf.text(L.TB, (colX[i] + colX[i + 1]) / 2, y - headH / 2, 2.2, s, { halign: 'c', valign: 'm' });
      });

      list.forEach(function (r, i) {
        var yc = y - headH - rowH * (i + 1);
        if (i < list.length - 1) dxf.line(L.TB, xx, yc, xx + tw, yc);
        var ct = Catalog.byId[r.id];
        var ps = Math.min(8, rowH * 0.72);
        var fs = Math.min(2.3, Math.max(1.7, rowH * 0.66));
        // 图例按构件默认长宽比缩放，避免同一符号在图例与平面里形状不一致
        var dft = (typeof Catalog.defaults === 'function') ? Catalog.defaults(r.id) : null;
        var ar = (dft && dft.w > 0 && dft.d > 0) ? dft.w / dft.d : 1;
        var sx = ps, sy = ps;
        if (ar >= 1) sy = ps / ar; else sx = ps * ar;
        dxf.insert(L.TB, 'LJ-' + ct.code, (colX[0] + colX[1]) / 2, yc + rowH / 2, sx, sy, 0);
        dxf.text(L.TB, colX[1] + 1.2, yc + rowH / 2, fs, r.name, { halign: 'l', valign: 'm' });
        if (twoCol) {
          dxf.text(L.TB, (colX[2] + colX[3]) / 2, yc + rowH / 2, fs, String(r.n), { halign: 'c', valign: 'm' });
        } else {
          dxf.text(L.TB, colX[2] + 1.2, yc + rowH / 2, fs * 0.86, r.spec, { halign: 'l', valign: 'm' });
          dxf.text(L.TB, (colX[3] + colX[4]) / 2, yc + rowH / 2, fs, String(r.n), { halign: 'c', valign: 'm' });
        }
      });
    });

    y -= legendH + 7;

    // --- 线型与符号图例（非构件类图元） ---
    var symRows = [
      { name: '用地红线', layer: L.RED, kind: 'dash' },
      { name: '围挡（大门断开）', layer: L.FENCE, kind: 'fence' },
      { name: '场内道路', layer: L.ROAD, kind: 'road' },
      { name: '基坑 / 建管范围', layer: 'A8-基坑范围', kind: 'dash' },
      { name: '功能分区界线', layer: 'A10-功能分区', kind: 'dash' },
      { name: '塔吊回转范围', layer: 'C1-辅助线', kind: 'circle' }
    ];
    var sHead = 5.6, sRow = 4.0, symH = sHead + sRow * symRows.length;
    dxf.text(L.TB, x, y + 2.6, 2.8, '线型与符号', { halign: 'l', valign: 'm' });
    y -= 5;
    dxf.poly(L.TB, [[x, y - symH], [x + w, y - symH], [x + w, y], [x, y]], true);
    dxf.line(L.TB, x, y - sHead, x + w, y - sHead);
    dxf.line(L.TB, x + 34, y, x + 34, y - symH);
    dxf.text(L.TB, x + 17, y - sHead / 2, 2.1, '图例', { halign: 'c', valign: 'm' });
    dxf.text(L.TB, x + 36, y - sHead / 2, 2.1, '名称', { halign: 'l', valign: 'm' });
    symRows.forEach(function (r, i) {
      var yc = y - sHead - sRow * (i + 0.5);
      if (i) dxf.line(L.TB, x, yc - sRow / 2, x + w, yc - sRow / 2);
      var xa = x + 5, xb = x + 29;
      if (r.kind === 'dash') {
        for (var xx = xa; xx < xb; xx += 5) dxf.line(r.layer, xx, yc, Math.min(xx + 2.6, xb), yc);
      } else if (r.kind === 'fence') {
        dxf.line(r.layer, xa, yc - 0.8, xb, yc - 0.8);
        dxf.line(r.layer, xa, yc + 0.8, xb, yc + 0.8);
        for (var xf = xa + 1; xf < xb; xf += 3) {
          dxf.line(r.layer, xf, yc - 0.8, xf, yc + 0.8);
        }
      } else if (r.kind === 'road') {
        dxf.line(r.layer, xa, yc - 1.1, xb, yc - 1.1);
        dxf.line(r.layer, xa, yc + 1.1, xb, yc + 1.1);
        for (var xr = xa; xr < xb; xr += 5) dxf.line(r.layer, xr, yc, Math.min(xr + 2.4, xb), yc);
      } else {
        dxf.circle(r.layer, (xa + xb) / 2, yc, 2.0);
      }
      dxf.text(L.TB, x + 36, yc, 2.2, r.name, { halign: 'l', valign: 'm' });
    });
    y -= symH + 8;

    // --- 主要技术指标 ---
    var area = 0;
    var sp = layout.site.pts;
    for (var i = 0; i < sp.length; i++) {
      var j = (i + 1) % sp.length;
      area += sp[i][0] * sp[j][1] - sp[j][0] * sp[i][1];
    }
    area = Math.abs(area) / 2;
    var foot = 0;
    props.forEach(function (p) {
      if (p.type === 'building' || p.type === 'basement') foot += p.w * p.d;
    });

    var metrics = [
      ['场地面积', area.toFixed(1) + ' m²'],
      ['场地尺寸', extW.toFixed(1) + ' × ' + extH.toFixed(1) + ' m'],
      ['建筑占地', foot.toFixed(1) + ' m²（' + (area ? (foot / area * 100).toFixed(1) : '—') + ' %）']
    ];
    if (typeof Standards !== 'undefined') {
      var sum = Standards.summary(props);
      var st = layout.staff || {};
      metrics.push(['临建总面积', sum.temp + ' m²']);
      metrics.push(['办公 / 宿舍 / 食堂', (sum.office || 0) + ' / ' + (sum.dormStaff + sum.dormWorker) +
        ' / ' + (sum.canteen || 0) + ' ㎡']);
      var zones = layout.zones || [];
      if (zones.length) {
        var za = { site: 0, office: 0, living: 0 };
        zones.forEach(function (z) { if (za[z.kind] != null) za[z.kind] += Standards.polyArea(z.pts); });
        metrics.push(['分区 施 / 办 / 生', Math.round(za.site) + ' / ' + Math.round(za.office) + ' / ' +
          Math.round(za.living) + ' ㎡']);
      }
      if (st.m) metrics.push(['管理人员 / 人均办公', st.m + ' 人 / ' + (sum.office ? (sum.office / st.m).toFixed(1) : '—') + ' ㎡']);
      if (st.w) metrics.push(['劳动力 / 人均宿舍', st.w + ' 人 / ' + (sum.dormWorker ? (sum.dormWorker / st.w).toFixed(2) : '—') + ' ㎡']);
    }
    metrics.push(['围挡高度', (layout.fenceH != null ? layout.fenceH
      : ((layout.site && layout.site.fenceH) || 2.0)).toFixed(1) + ' m']);
    metrics.push(['出图比例', '1:' + scale]);
    dxf.text(L.TB, x, y + 3, 3.0, '主要技术指标', { halign: 'l', valign: 'm' });
    y -= 5;
    var mH = 4.6;
    dxf.poly(L.TB, [[x, y - mH * metrics.length], [x + w, y - mH * metrics.length], [x + w, y], [x, y]], true);
    metrics.forEach(function (m, i) {
      var yc = y - mH * (i + 1);
      if (i < metrics.length - 1) dxf.line(L.TB, x, yc, x + w, yc);
      dxf.line(L.TB, x + 54, yc, x + 54, yc + mH);
      dxf.text(L.TB, x + 2, yc + mH / 2, 2.4, m[0], { halign: 'l', valign: 'm' });
      dxf.text(L.TB, x + 56, yc + mH / 2, 2.4, m[1], { halign: 'l', valign: 'm' });
    });

    y -= mH * metrics.length + 8;

    // --- 编制依据（D-05） ---
    var bases = [
      '1. GB 55034-2022 建筑与市政施工现场安全卫生与职业健康通用规范',
      '2. GB 50720-2011 建设工程施工现场消防安全技术规范',
      '3. JGJ 59-2011 建筑施工安全检查标准',
      '4. 《中建八局西南公司临建标准化手册（2021 版）》及 SJG 46-2023 等地方图集',
      '5. 本工程施工组织设计、施工总平面图及甲方提供的用地红线'
    ];
    dxf.text(L.TB, x, y + 3, 2.8, '编制依据', { halign: 'l', valign: 'm' });
    y -= 3.4;
    var baseBoxH = 3.0 * bases.length + 1.2;
    dxf.poly(L.TB, [[x, y - baseBoxH], [x + w, y - baseBoxH], [x + w, y], [x, y]], true);
    bases.forEach(function (n) {
      dxf.text(L.TXT, x + 1.6, y - 1.8, 1.8, n, { halign: 'l', valign: 'm' });
      y -= 3.0;
    });
    y -= 3.8;

    // --- 施工说明 ---
    var fh = (layout.fenceH != null ? layout.fenceH : ((layout.site && layout.site.fenceH) || 2.0)).toFixed(1);
    var stageLabel = layout.stageName || '施工总平面';
    var stagePhrase = /阶段$/.test(stageLabel) ? stageLabel : stageLabel + '阶段';
    var notes = [
      '1. 本图为' + stagePhrase + '施工平面布置图，尺寸以 m 计，比例见标题栏。',
      '2. 红线角点 J1~Jn 为坐标点，原点取外包矩形西北角，X 向东、Y 向南。',
      '3. 图面标高为相对标高，场地平整后为 ±0.000，绝对高程由甲方交桩确定。',
      '4. 场地四周连续设置 ' + fh + ' m 高装配式围挡（市区主要路段 ≥2.5 m），',
      '   大门处设门卫室、实名制通道及五牌一图。',
      '5. 场内道路宽 ≥4 m 兼作消防通道；成排 ≤60 m，组内栋距 ≥3.5 m、组间 ≥8 m。',
      '6. 塔吊回转半径内不得布置办公生活用房；宿舍距基坑边 ≥2 倍开挖深度。',
      '7. 图中间距标注为相邻临建净距（m），请与校验结果一并核对后用于现场。'
    ];
    dxf.text(L.TB, x, y + 2.6, 2.8, '施工说明', { halign: 'l', valign: 'm' });
    y -= 4;
    var room = Math.max(12, y - INFO.y - 1);
    var step = Math.max(2.3, Math.min(3.6, room / notes.length));
    var nfs = Math.max(1.55, Math.min(2.0, step * 0.6));
    notes.forEach(function (n) {
      dxf.text(L.TXT, x, y - step * 0.9, nfs, n, { halign: 'l', valign: 'm' });
      y -= step;
    });
  }

  return { build: build, LAYERS: LAYERS, SCALES: SCALES };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Drawing;
