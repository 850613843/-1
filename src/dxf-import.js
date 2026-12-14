/* ============================================================
 * dxf-import.js — 轻量 DXF 读取（底图用）
 * 只提取几何：LINE / LWPOLYLINE / POLYLINE / CIRCLE / ARC / INSERT(块展开)
 * / SOLID / 3DFACE；文字、标注、填充一律忽略（底图只需要线）。
 * 输出扁平线段数组，供 3D 渲染与出图复用。
 * ============================================================ */
var DxfImport = (function () {
  'use strict';

  var MAX_DEPTH = 8;

  function pairs(text) {
    var lines = text.split(/\r\n|\r|\n/);
    var out = [];
    for (var i = 0; i + 1 < lines.length; i += 2) {
      var c = parseInt(lines[i], 10);
      if (isNaN(c)) continue;
      out.push([c, lines[i + 1]]);
    }
    return out;
  }

  function num(e, code, def) {
    for (var i = 0; i < e.codes.length; i++) {
      if (e.codes[i][0] === code) {
        var v = parseFloat(e.codes[i][1]);
        return isNaN(v) ? (def || 0) : v;
      }
    }
    return def || 0;
  }
  function str(e, code, def) {
    for (var i = 0; i < e.codes.length; i++) {
      if (e.codes[i][0] === code) return e.codes[i][1].trim();
    }
    return def || '';
  }
  function all(e, code) {
    var out = [];
    for (var i = 0; i < e.codes.length; i++) {
      if (e.codes[i][0] === code) out.push(parseFloat(e.codes[i][1]) || 0);
    }
    return out;
  }

  /* ---------------- 解析结构 ---------------- */
  function parse(text) {
    var ps = pairs(text);
    var section = '';
    var wantSection = false;
    var ent = null;
    var block = null;
    var blocks = {};
    var top = [];

    function flush() {
      if (!ent) return;
      var t = ent.type;
      if (t === 'BLOCK') {
        block = { name: str(ent, 2), base: [num(ent, 10), num(ent, 20)], ents: [] };
      } else if (t === 'ENDBLK') {
        if (block) { blocks[block.name] = block; block = null; }
      } else if (section === 'ENTITIES' || block) {
        (block ? block.ents : top).push(ent);
      }
      ent = null;
    }

    for (var i = 0; i < ps.length; i++) {
      var code = ps[i][0], val = ps[i][1];
      if (code === 0) {
        var t = val.trim().toUpperCase();
        if (t === 'SECTION') { flush(); wantSection = true; section = ''; continue; }
        if (t === 'ENDSEC') {
          flush();
          if (block) { blocks[block.name] = block; block = null; }
          section = '';
          continue;
        }
        if (t === 'EOF') { flush(); break; }
        flush();
        ent = { type: t, codes: [] };
        continue;
      }
      if (wantSection && code === 2) { section = val.trim().toUpperCase(); wantSection = false; continue; }
      if (ent) ent.codes.push([code, val]);
    }
    flush();
    return { blocks: blocks, entities: top, blockCount: Object.keys(blocks).length };
  }

  /* ---------------- 仿射（2×3） ---------------- */
  function I() { return [1, 0, 0, 1, 0, 0]; }
  function mul(m, n) {
    // m ∘ n
    return [
      m[0] * n[0] + m[2] * n[1],
      m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3],
      m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4],
      m[1] * n[4] + m[3] * n[5] + m[5]
    ];
  }
  function ap(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  function insertMatrix(e) {
    var x = num(e, 10), y = num(e, 20);
    var sx = num(e, 41, 1) || 1, sy = num(e, 42, 1) || 1;
    var rot = num(e, 50, 0) * Math.PI / 180;
    var c = Math.cos(rot), s = Math.sin(rot);
    // T(x,y) · R · S
    return [c * sx, s * sx, -s * sy, c * sy, x, y];
  }

  /* ---------------- 实体 → 线段 ---------------- */
  function emit(e, m, out, ctx) {
    var t = e.type, i, n;
    var P = function (x, y) { var p = ap(m, x, y); out.push(p[0], p[1]); };

    if (t === 'LINE') {
      P(num(e, 10), num(e, 20)); P(num(e, 11), num(e, 21));
    } else if (t === 'LWPOLYLINE') {
      var xs = [], ys = [];
      for (i = 0; i < e.codes.length; i++) {
        if (e.codes[i][0] === 10) xs.push(parseFloat(e.codes[i][1]) || 0);
        if (e.codes[i][0] === 20) ys.push(parseFloat(e.codes[i][1]) || 0);
      }
      n = Math.min(xs.length, ys.length);
      for (i = 0; i < n - 1; i++) { P(xs[i], ys[i]); P(xs[i + 1], ys[i + 1]); }
      if ((num(e, 70) & 1) && n > 2) { P(xs[n - 1], ys[n - 1]); P(xs[0], ys[0]); }
    } else if (t === 'POLYLINE') {
      // 顶点在后续 VERTEX 实体里，由 ctx 累积
      ctx.poly = { pts: [], closed: !!(num(e, 70) & 1) };
    } else if (t === 'VERTEX') {
      if (ctx.poly) ctx.poly.pts.push([num(e, 10), num(e, 20)]);
    } else if (t === 'SEQEND') {
      if (ctx.poly && ctx.poly.pts.length > 1) {
        var p = ctx.poly.pts;
        for (i = 0; i < p.length - 1; i++) { P(p[i][0], p[i][1]); P(p[i + 1][0], p[i + 1][1]); }
        if (ctx.poly.closed) { P(p[p.length - 1][0], p[p.length - 1][1]); P(p[0][0], p[0][1]); }
      }
      ctx.poly = null;
    } else if (t === 'CIRCLE' || t === 'ARC') {
      var cx = num(e, 10), cy = num(e, 20), r = num(e, 40);
      if (r <= 0) return;
      var a0 = 0, a1 = Math.PI * 2, seg = 32;
      if (t === 'ARC') {
        a0 = num(e, 50) * Math.PI / 180;
        a1 = num(e, 51) * Math.PI / 180;
        if (a1 <= a0) a1 += Math.PI * 2;
        seg = Math.max(6, Math.round((a1 - a0) / Math.PI * 18));
      } else {
        seg = 28;
      }
      var px = null, py = null, fx = null, fy = null;
      for (i = 0; i <= seg; i++) {
        var a = a0 + (a1 - a0) * i / seg;
        var qx = cx + r * Math.cos(a), qy = cy + r * Math.sin(a);
        if (i === 0) { fx = qx; fy = qy; }
        if (px !== null) { P(px, py); P(qx, qy); }
        px = qx; py = qy;
      }
      if (t === 'CIRCLE' && fx !== null) { P(px, py); P(fx, fy); }
    } else if (t === 'SOLID' || t === '3DFACE') {
      var ax = num(e, 10), ay = num(e, 20), bx = num(e, 11), by = num(e, 21);
      var cx2 = num(e, 12), cy2 = num(e, 22), dx = num(e, 13), dy = num(e, 23);
      P(ax, ay); P(bx, by); P(bx, by); P(cx2, cy2);
      if (dx || dy) { P(cx2, cy2); P(dx, dy); P(dx, dy); P(ax, ay); }
      else { P(cx2, cy2); P(ax, ay); }
    } else if (t === 'INSERT') {
      if (ctx.depth >= MAX_DEPTH) return;
      var nm = str(e, 2);
      var blk = ctx.blocks[nm];
      if (!blk || ctx.stack.indexOf(nm) >= 0) return;
      var m2 = mul(m, insertMatrix(e));
      // 块基点平移
      var m3 = mul(m2, [1, 0, 0, 1, -blk.base[0], -blk.base[1]]);
      ctx.depth++; ctx.stack.push(nm);
      var savedPoly = ctx.poly; ctx.poly = null;
      for (var k = 0; k < blk.ents.length; k++) emit(blk.ents[k], m3, out, ctx);
      ctx.poly = savedPoly;
      ctx.stack.pop(); ctx.depth--;
    }
    // 其余（TEXT/MTEXT/DIMENSION/HATCH/SPLINE/ELLIPSE…）忽略
  }

  /* ---------------- 对外 ---------------- */
  /**
   * @param {string} text  DXF 文本
   * @param {object} opt   { unit: 0.001|0.01|1, maxSeg: 200000 }
   * @returns {object}     { raw: Float32Array(x,y 成对，已乘单位系数), count, bbox }
   */
  function read(text, opt) {
    opt = opt || {};
    var unit = opt.unit == null ? 0.001 : opt.unit;   // 默认按 mm
    var maxSeg = opt.maxSeg || 200000;

    var parsed = parse(text);
    var out = [];
    var ctx = { blocks: parsed.blocks, depth: 0, stack: [], poly: null };
    var m = I();

    for (var i = 0; i < parsed.entities.length; i++) {
      emit(parsed.entities[i], m, out, ctx);
      if (out.length > maxSeg * 2 * 6) break;
    }

    var count = out.length / 2;
    // 抽稀
    var stride = 1;
    if (count / 2 > maxSeg) stride = Math.ceil((count / 2) / maxSeg);

    var raw = new Float32Array(Math.floor(count / stride) * 2);
    var bbox = { x0: 1e20, y0: 1e20, x1: -1e20, y1: -1e20 };
    var w = 0;
    for (var j = 0; j < count; j += stride) {
      var x = out[j * 2] * unit, y = out[j * 2 + 1] * unit;
      raw[w++] = x; raw[w++] = y;
      if (x < bbox.x0) bbox.x0 = x;
      if (y < bbox.y0) bbox.y0 = y;
      if (x > bbox.x1) bbox.x1 = x;
      if (y > bbox.y1) bbox.y1 = y;
    }
    if (bbox.x0 > bbox.x1) { bbox = { x0: 0, y0: 0, x1: 0, y1: 0 }; }
    return {
      raw: raw,
      segCount: Math.floor(count / stride) / 2,
      bbox: bbox,
      blocks: parsed.blockCount,
      skipped: count / 2 > maxSeg * 4
    };
  }

  /** 底图变换：raw(DXF 米) → 场地平面米 */
  function toPlan(raw, bm) {
    var out = new Float32Array(raw.length);
    var rot = bm.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
    var ox = bm.ox || 0, oz = bm.oz || 0;
    for (var i = 0; i < raw.length; i += 2) {
      var u = raw[i], v = -raw[i + 1];          // DXF 的 Y 轴向上 → 平面 Z 向下
      out[i] = ox + u * c - v * s;
      out[i + 1] = oz + u * s + v * c;
    }
    return out;
  }

  /** 自动居中到场地中心 */
  function centerOn(bm, sitePts) {
    var cx = 0, cz = 0;
    sitePts.forEach(function (p) { cx += p[0]; cz += p[1]; });
    cx /= sitePts.length; cz /= sitePts.length;
    var b = bm.bbox || bm._bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
    // raw 的包围盒在 (u, -v) 空间下旋转后求中心
    var rot = bm.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
    var ux = (b.x0 + b.x1) / 2, vy = -(b.y0 + b.y1) / 2;
    var mx = ux * c - vy * s, mz = ux * s + vy * c;
    bm.ox = cx - mx;
    bm.oz = cz - mz;
    return bm;
  }

  return { read: read, parse: parse, toPlan: toPlan, centerOn: centerOn };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DxfImport;
