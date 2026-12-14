/* ============================================================
 * dxf-writer.js — 轻量 DXF 写出器（AC1021 / AutoCAD 2007，UTF-8）
 * 只依赖原生 JS，浏览器与 Node 均可运行。
 * 支持：LINE / LWPOLYLINE / CIRCLE / ARC / TEXT / SOLID / INSERT / 图层 / 线型 / 块
 * ============================================================ */
var DxfWriter = (function () {
  'use strict';

  var LTYPES = {
    Continuous: { desc: 'Solid line', pat: [] },
    DASHED: { desc: '__ __ __ ', pat: [1.0, -0.5] },
    HIDDEN: { desc: '__ __ __ ', pat: [0.35, -0.25] },
    CENTER: { desc: '____ _ ____ ', pat: [1.6, -0.3, 0.3, -0.3] }
  };

  function fmt(n) {
    if (typeof n !== 'number' || !isFinite(n)) n = 0;
    var s = n.toFixed(4);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s === '-0' ? '0' : s;
  }

  function Dxf(layers, styles) {
    this.h = 0x20;
    this.ents = [];
    this.blocks = [];
    this.ext = { x0: 1e20, y0: 1e20, x1: -1e20, y1: -1e20 };

    this.layers = layers.map(function (l) {
      return {
        name: l.name,
        color: l.color == null ? 7 : l.color,
        linetype: l.linetype || 'Continuous',
        lineweight: l.lineweight == null ? -3 : l.lineweight,
        frozen: !!l.frozen
      };
    });
    // 确保 0 层与 DEFPOINTS 存在
    if (!this.layers.some(function (l) { return l.name === '0'; })) {
      this.layers.unshift({ name: '0', color: 7, linetype: 'Continuous', lineweight: -3, frozen: false });
    }

    this.styles = (styles && styles.length ? styles : [
      { name: 'Standard', font: 'txt.shx', bigfont: '', width: 1.0 },
      { name: 'GB', font: 'txt.shx', bigfont: 'gbcbig.shx', width: 0.7 }
    ]);
    this.defaultStyle = this.styles[this.styles.length - 1].name;

    // 固定句柄
    this.T = {
      VPORT: '2', LTYPE: '3', LAYER: '4', STYLE: '5', VIEW: '6',
      UCS: '7', APPID: '8', DIMSTYLE: '9', BLOCK_RECORD: 'A'
    };
    this.h = 0x40;
    this.modelBlockRecord = 'B';
  }

  Dxf.prototype.hx = function () { return (this.h++).toString(16).toUpperCase(); };

  /** 创建一个只在块内收集实体的子构建器（共享句柄计数器） */
  Dxf.prototype.sub = function () {
    var self = this;
    var p = Object.create(this);
    p.ents = [];
    p.hx = function () { return self.hx(); };
    p._ext = function () {};
    p.blocks = this.blocks;
    return p;
  };

  Dxf.prototype._ext = function (x, y) {
    if (x < this.ext.x0) this.ext.x0 = x;
    if (y < this.ext.y0) this.ext.y0 = y;
    if (x > this.ext.x1) this.ext.x1 = x;
    if (y > this.ext.y1) this.ext.y1 = y;
  };

  /* ---------------- 实体 ---------------- */
  Dxf.prototype.line = function (layer, x1, y1, x2, y2) {
    var e = { t: 'LINE', h: this.hx(), layer: layer, p: [x1, y1, x2, y2] };
    this.ents.push(e); this._ext(x1, y1); this._ext(x2, y2); return e;
  };

  Dxf.prototype.poly = function (layer, pts, closed) {
    var e = { t: 'LWPOLYLINE', h: this.hx(), layer: layer, pts: pts, closed: !!closed };
    this.ents.push(e);
    for (var i = 0; i < pts.length; i++) this._ext(pts[i][0], pts[i][1]);
    return e;
  };

  Dxf.prototype.circle = function (layer, cx, cy, r) {
    var e = { t: 'CIRCLE', h: this.hx(), layer: layer, p: [cx, cy, r] };
    this.ents.push(e);
    this._ext(cx - r, cy - r); this._ext(cx + r, cy + r); return e;
  };

  Dxf.prototype.arc = function (layer, cx, cy, r, a0, a1) {
    var e = { t: 'ARC', h: this.hx(), layer: layer, p: [cx, cy, r, a0, a1] };
    this.ents.push(e);
    this._ext(cx - r, cy - r); this._ext(cx + r, cy + r); return e;
  };

  /** 实心三角/四边形（箭头） */
  Dxf.prototype.solid = function (layer, pts) {
    var e = { t: 'SOLID', h: this.hx(), layer: layer, pts: pts };
    this.ents.push(e);
    for (var i = 0; i < pts.length; i++) this._ext(pts[i][0], pts[i][1]);
    return e;
  };

  /** 单行文字 */
  Dxf.prototype.text = function (layer, x, y, h, s, o) {
    o = o || {};
    var e = {
      t: 'TEXT', h: this.hx(), layer: layer,
      x: x, y: y, hgt: h, s: String(s),
      rot: o.rot || 0,
      ha: o.halign || 'l',
      va: o.valign || 'b',
      style: o.style || this.defaultStyle,
      wfac: o.widthFactor || 0
    };
    this.ents.push(e);
    this._ext(x, y);
    return e;
  };

  /** 块引用 */
  Dxf.prototype.insert = function (layer, name, x, y, sx, sy, rot) {
    var e = { t: 'INSERT', h: this.hx(), layer: layer, name: name, x: x, y: y, sx: sx, sy: sy == null ? sx : sy, rot: rot || 0 };
    this.ents.push(e);
    this._ext(x, y);
    return e;
  };

  /** 定义块（entities 为已构造的实体数组，只在块内） */
  Dxf.prototype.block = function (name, ents) {
    var self = this;
    var rec = { name: name, h: this.hx(), ents: [] };
    rec.recordHandle = this.hx();
    ents.forEach(function (e) { e.h = self.hx(); rec.ents.push(e); });
    this.blocks.push(rec);
    return rec;
  };

  /* ---------------- 序列化 ---------------- */
  function w(buf, code, val) { buf.push(code); buf.push(val == null ? '' : String(val)); }

  Dxf.prototype._entBlock = function (buf, e, owner) {
    var self = this;
    switch (e.t) {
      case 'LINE':
        w(buf, 0, 'LINE'); w(buf, 5, e.h || self.hx()); w(buf, 330, owner);
        w(buf, 100, 'AcDbEntity'); w(buf, 8, e.layer); w(buf, 100, 'AcDbLine');
        w(buf, 10, fmt(e.p[0])); w(buf, 20, fmt(e.p[1])); w(buf, 30, 0);
        w(buf, 11, fmt(e.p[2])); w(buf, 21, fmt(e.p[3])); w(buf, 31, 0);
        break;
      case 'LWPOLYLINE':
        w(buf, 0, 'LWPOLYLINE'); w(buf, 5, e.h || self.hx()); w(buf, 330, owner);
        w(buf, 100, 'AcDbEntity'); w(buf, 8, e.layer); w(buf, 100, 'AcDbPolyline');
        w(buf, 90, e.pts.length); w(buf, 70, e.closed ? 1 : 0);
        for (var i = 0; i < e.pts.length; i++) {
          w(buf, 10, fmt(e.pts[i][0])); w(buf, 20, fmt(e.pts[i][1]));
        }
        break;
      case 'CIRCLE':
        w(buf, 0, 'CIRCLE'); w(buf, 5, e.h || self.hx()); w(buf, 330, owner);
        w(buf, 100, 'AcDbEntity'); w(buf, 8, e.layer); w(buf, 100, 'AcDbCircle');
        w(buf, 10, fmt(e.p[0])); w(buf, 20, fmt(e.p[1])); w(buf, 30, 0);
        w(buf, 40, fmt(e.p[2]));
        break;
      case 'ARC':
        w(buf, 0, 'ARC'); w(buf, 5, e.h || self.hx()); w(buf, 330, owner);
        w(buf, 100, 'AcDbEntity'); w(buf, 8, e.layer); w(buf, 100, 'AcDbCircle');
        w(buf, 10, fmt(e.p[0])); w(buf, 20, fmt(e.p[1])); w(buf, 30, 0);
        w(buf, 40, fmt(e.p[2]));
        w(buf, 100, 'AcDbArc'); w(buf, 50, fmt(e.p[3])); w(buf, 51, fmt(e.p[4]));
        break;
      case 'SOLID':
        w(buf, 0, 'SOLID'); w(buf, 5, e.h || self.hx()); w(buf, 330, owner);
        w(buf, 100, 'AcDbEntity'); w(buf, 8, e.layer); w(buf, 100, 'AcDbTrace');
        w(buf, 10, fmt(e.pts[0][0])); w(buf, 20, fmt(e.pts[0][1])); w(buf, 30, 0);
        w(buf, 11, fmt(e.pts[1][0])); w(buf, 21, fmt(e.pts[1][1])); w(buf, 31, 0);
        w(buf, 12, fmt(e.pts[2][0])); w(buf, 22, fmt(e.pts[2][1])); w(buf, 32, 0);
        w(buf, 13, fmt((e.pts[3] || e.pts[2])[0])); w(buf, 23, fmt((e.pts[3] || e.pts[2])[1])); w(buf, 33, 0);
        break;
      case 'TEXT':
        var ha = { l: 0, c: 1, r: 2 }[e.ha] || 0;
        var va = { b: 0, m: 2, t: 3 }[e.va] || 0;
        w(buf, 0, 'TEXT'); w(buf, 5, e.h || self.hx()); w(buf, 330, owner);
        w(buf, 100, 'AcDbEntity'); w(buf, 8, e.layer); w(buf, 100, 'AcDbText');
        w(buf, 10, fmt(e.x)); w(buf, 20, fmt(e.y)); w(buf, 30, 0);
        w(buf, 40, fmt(e.hgt)); w(buf, 1, e.s);
        if (e.rot) w(buf, 50, fmt(e.rot));
        if (e.wfac) w(buf, 41, fmt(e.wfac));
        w(buf, 7, e.style);
        w(buf, 72, ha);
        if (ha || va) { w(buf, 11, fmt(e.x)); w(buf, 21, fmt(e.y)); w(buf, 31, 0); }
        w(buf, 100, 'AcDbText');
        w(buf, 73, va);
        break;
      case 'INSERT':
        w(buf, 0, 'INSERT'); w(buf, 5, e.h || self.hx()); w(buf, 330, owner);
        w(buf, 100, 'AcDbEntity'); w(buf, 8, e.layer); w(buf, 100, 'AcDbBlockReference');
        w(buf, 2, e.name);
        w(buf, 10, fmt(e.x)); w(buf, 20, fmt(e.y)); w(buf, 30, 0);
        w(buf, 41, fmt(e.sx)); w(buf, 42, fmt(e.sy)); w(buf, 43, 1);
        if (e.rot) w(buf, 50, fmt(e.rot));
        break;
    }
  };

  /** 生成 HEADER 段。seed 为 $HANDSEED（必须大于全文件最大句柄，否则 AutoCAD 判为损坏） */
  Dxf.prototype._header = function (seed) {
    var b = [];
    var ex0 = this.ext.x0 === 1e20 ? 0 : this.ext.x0;
    var ey0 = this.ext.y0 === 1e20 ? 0 : this.ext.y0;
    var ex1 = this.ext.x1 === -1e20 ? 420 : this.ext.x1;
    var ey1 = this.ext.y1 === -1e20 ? 297 : this.ext.y1;

    w(b, 0, 'SECTION'); w(b, 2, 'HEADER');
    w(b, 9, '$ACADVER'); w(b, 1, 'AC1021');
    w(b, 9, '$DWGCODEPAGE'); w(b, 3, 'ANSI_936');
    w(b, 9, '$INSBASE'); w(b, 10, '0'); w(b, 20, '0'); w(b, 30, '0');
    w(b, 9, '$EXTMIN'); w(b, 10, fmt(ex0)); w(b, 20, fmt(ey0)); w(b, 30, '0');
    w(b, 9, '$EXTMAX'); w(b, 10, fmt(ex1)); w(b, 20, fmt(ey1)); w(b, 30, '0');
    w(b, 9, '$LIMMIN'); w(b, 10, '0'); w(b, 20, '0');
    w(b, 9, '$LIMMAX'); w(b, 10, '420'); w(b, 20, '297');
    w(b, 9, '$LTSCALE'); w(b, 40, '1');
    w(b, 9, '$TEXTSTYLE'); w(b, 7, this.defaultStyle);
    w(b, 9, '$CLAYER'); w(b, 8, '0');
    w(b, 9, '$CELTYPE'); w(b, 6, 'ByLayer');
    w(b, 9, '$INSUNITS'); w(b, 70, '4');
    w(b, 9, '$MEASUREMENT'); w(b, 70, '1');
    w(b, 9, '$PDMODE'); w(b, 70, '3');
    w(b, 9, '$PDSIZE'); w(b, 40, '-1');
    w(b, 9, '$HANDSEED'); w(b, 5, seed);
    w(b, 0, 'ENDSEC');
    return b;
  };

  Dxf.prototype.toDXF = function () {
    var buf = [];
    var self = this;

    // OBJECTS 段字典句柄动态分配：实体句柄从 0x40 递增，固定 C0~C3 会和实体撞号
    var rootDict = this.hx(), grpDict = this.hx(), layDict = this.hx(), layoutH = this.hx();
    this.layoutHandle = layoutH;
    // 打印样式：AC1021 起 LAYER 记录必须带 390（打印样式句柄），否则 AutoCAD 报
    // 「LAYER 表中有错 / 未收到打印样式名」并整体放弃图形
    this.psDict = this.hx();
    this.psHold = this.hx();
    // 图纸空间块记录与布局：AutoCAD 要求 BLOCK_RECORD 中必须有 *Paper_Space
    this.paperBlockRecord = this.hx();
    this.paperLayout = this.hx();

    var ex0 = this.ext.x0 === 1e20 ? 0 : this.ext.x0;
    var ey0 = this.ext.y0 === 1e20 ? 0 : this.ext.y0;
    var ex1 = this.ext.x1 === -1e20 ? 420 : this.ext.x1;
    var ey1 = this.ext.y1 === -1e20 ? 297 : this.ext.y1;

    /* ---------- CLASSES（AC1015+ 允许为空段，AutoCAD 更兼容） ---------- */
    w(buf, 0, 'SECTION'); w(buf, 2, 'CLASSES'); w(buf, 0, 'ENDSEC');

    /* ---------- TABLES ---------- */
    w(buf, 0, 'SECTION'); w(buf, 2, 'TABLES');

    // VPORT
    w(buf, 0, 'TABLE'); w(buf, 2, 'VPORT'); w(buf, 5, this.T.VPORT); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, 1);
    w(buf, 0, 'VPORT'); w(buf, 5, this.hx()); w(buf, 330, this.T.VPORT);
    w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbViewportTableRecord');
    w(buf, 2, '*Active'); w(buf, 70, 0);
    w(buf, 10, 0); w(buf, 20, 0); w(buf, 11, 1); w(buf, 21, 1);
    w(buf, 12, (ex0 + ex1) / 2); w(buf, 22, (ey0 + ey1) / 2);
    w(buf, 13, 0); w(buf, 23, 0); w(buf, 14, 10); w(buf, 24, 10);
    w(buf, 15, 10); w(buf, 25, 10); w(buf, 16, 0); w(buf, 26, 0); w(buf, 36, 1);
    w(buf, 17, 0); w(buf, 27, 0); w(buf, 37, 0);
    var diag = Math.max(ex1 - ex0, ey1 - ey0) || 420;
    w(buf, 40, fmt(diag)); w(buf, 41, 1.0); w(buf, 42, 50); w(buf, 43, 0); w(buf, 44, 0);
    w(buf, 50, 0); w(buf, 51, 0); w(buf, 71, 0); w(buf, 72, 1000); w(buf, 73, 1);
    w(buf, 74, 3); w(buf, 75, 0); w(buf, 76, 0); w(buf, 77, 0); w(buf, 78, 0);
    w(buf, 281, 0); w(buf, 65, 1); w(buf, 146, 0);
    w(buf, 0, 'ENDTAB');

    // LTYPE
    w(buf, 0, 'TABLE'); w(buf, 2, 'LTYPE'); w(buf, 5, this.T.LTYPE); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, 2 + Object.keys(LTYPES).length);
    w(buf, 0, 'LTYPE'); w(buf, 5, this.hx()); w(buf, 330, this.T.LTYPE);
    w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbLinetypeTableRecord');
    w(buf, 2, 'ByBlock'); w(buf, 70, 0); w(buf, 3, ''); w(buf, 72, 65); w(buf, 73, 0); w(buf, 40, 0);
    w(buf, 0, 'LTYPE'); w(buf, 5, this.hx()); w(buf, 330, this.T.LTYPE);
    w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbLinetypeTableRecord');
    w(buf, 2, 'ByLayer'); w(buf, 70, 0); w(buf, 3, ''); w(buf, 72, 65); w(buf, 73, 0); w(buf, 40, 0);
    Object.keys(LTYPES).forEach(function (name) {
      var lt = LTYPES[name];
      w(buf, 0, 'LTYPE'); w(buf, 5, self.hx()); w(buf, 330, self.T.LTYPE);
      w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbLinetypeTableRecord');
      w(buf, 2, name); w(buf, 70, 0); w(buf, 3, lt.desc); w(buf, 72, 65);
      w(buf, 73, lt.pat.length);
      w(buf, 40, fmt(lt.pat.reduce(function (a, b) { return a + Math.abs(b); }, 0)));
      lt.pat.forEach(function (d) { w(buf, 49, fmt(d)); w(buf, 74, 0); });
    });
    w(buf, 0, 'ENDTAB');

    // LAYER
    w(buf, 0, 'TABLE'); w(buf, 2, 'LAYER'); w(buf, 5, this.T.LAYER); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, this.layers.length);
    this.layers.forEach(function (l) {
      w(buf, 0, 'LAYER'); w(buf, 5, self.hx()); w(buf, 330, self.T.LAYER);
      w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbLayerTableRecord');
      w(buf, 2, l.name); w(buf, 70, l.frozen ? 1 : 0); w(buf, 62, l.color); w(buf, 6, l.linetype);
      w(buf, 370, l.lineweight); w(buf, 390, self.psHold);
    });
    w(buf, 0, 'ENDTAB');

    // STYLE
    w(buf, 0, 'TABLE'); w(buf, 2, 'STYLE'); w(buf, 5, this.T.STYLE); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, this.styles.length);
    this.styles.forEach(function (s) {
      w(buf, 0, 'STYLE'); w(buf, 5, self.hx()); w(buf, 330, self.T.STYLE);
      w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbTextStyleTableRecord');
      w(buf, 2, s.name); w(buf, 70, 0); w(buf, 40, 0); w(buf, 41, s.width == null ? 1.0 : s.width);
      w(buf, 50, 0); w(buf, 71, 0); w(buf, 42, 2.5);
      w(buf, 3, s.font || 'txt.shx'); w(buf, 4, s.bigfont || '');
    });
    w(buf, 0, 'ENDTAB');

    // VIEW / UCS / APPID
    w(buf, 0, 'TABLE'); w(buf, 2, 'VIEW'); w(buf, 5, this.T.VIEW); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, 0); w(buf, 0, 'ENDTAB');
    w(buf, 0, 'TABLE'); w(buf, 2, 'UCS'); w(buf, 5, this.T.UCS); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, 0); w(buf, 0, 'ENDTAB');
    w(buf, 0, 'TABLE'); w(buf, 2, 'APPID'); w(buf, 5, this.T.APPID); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, 1);
    w(buf, 0, 'APPID'); w(buf, 5, this.hx()); w(buf, 330, this.T.APPID);
    w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbRegAppTableRecord');
    w(buf, 2, 'ACAD'); w(buf, 70, 0);
    w(buf, 0, 'ENDTAB');

    // DIMSTYLE
    w(buf, 0, 'TABLE'); w(buf, 2, 'DIMSTYLE'); w(buf, 5, this.T.DIMSTYLE); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, 1); w(buf, 100, 'AcDbDimStyleTable');
    w(buf, 0, 'DIMSTYLE'); w(buf, 105, this.hx()); w(buf, 330, this.T.DIMSTYLE);
    w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbDimStyleTableRecord');
    w(buf, 2, 'Standard'); w(buf, 70, 0);
    [[40, 1], [41, 2.5], [42, 1.0], [43, 3.75], [44, 1.25], [45, 0], [46, 0], [47, 0], [48, 0], [49, 2.5],
      [140, 2.5], [141, 2.5], [142, 0], [143, 1], [144, 1], [145, 0], [146, 1], [147, 0.625], [148, 0],
      [69, 0], [70, 0], [71, 0], [72, 0], [73, 0], [74, 0], [75, 0], [76, 0], [77, 1], [78, 8],
      [79, 3], [170, 0], [171, 2], [172, 1], [173, 0], [174, 0], [175, 0], [176, 0], [177, 0], [178, 0],
      [179, 2], [271, 2], [272, 2], [273, 2], [274, 3], [275, 0], [276, 0], [277, 2], [278, 44], [279, 0],
      [280, 0], [281, 0], [282, 0], [283, 0], [284, 8], [285, 0], [286, 0], [288, 0], [289, 2],
      [290, 0], [371, -2], [372, -2]
    ].forEach(function (kv) { w(buf, kv[0], kv[1]); });
    w(buf, 0, 'ENDTAB');

    // BLOCK_RECORD
    w(buf, 0, 'TABLE'); w(buf, 2, 'BLOCK_RECORD'); w(buf, 5, this.T.BLOCK_RECORD); w(buf, 330, '0');
    w(buf, 100, 'AcDbSymbolTable'); w(buf, 70, 2 + this.blocks.length);
    w(buf, 0, 'BLOCK_RECORD'); w(buf, 5, this.modelBlockRecord); w(buf, 330, this.T.BLOCK_RECORD);
    w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbBlockTableRecord');
    w(buf, 2, '*Model_Space'); w(buf, 340, this.layoutHandle || '0'); w(buf, 70, 0); w(buf, 280, 1); w(buf, 281, 0);
    w(buf, 0, 'BLOCK_RECORD'); w(buf, 5, this.paperBlockRecord); w(buf, 330, this.T.BLOCK_RECORD);
    w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbBlockTableRecord');
    w(buf, 2, '*Paper_Space'); w(buf, 340, this.paperLayout || '0'); w(buf, 70, 0); w(buf, 280, 1); w(buf, 281, 0);
    this.blocks.forEach(function (b) {
      w(buf, 0, 'BLOCK_RECORD'); w(buf, 5, b.recordHandle); w(buf, 330, self.T.BLOCK_RECORD);
      w(buf, 100, 'AcDbSymbolTableRecord'); w(buf, 100, 'AcDbBlockTableRecord');
      w(buf, 2, b.name); w(buf, 70, 0); w(buf, 280, 1); w(buf, 281, 0);
    });
    w(buf, 0, 'ENDTAB');
    w(buf, 0, 'ENDSEC');

    /* ---------- BLOCKS ---------- */
    w(buf, 0, 'SECTION'); w(buf, 2, 'BLOCKS');
    w(buf, 0, 'BLOCK'); w(buf, 5, this.hx()); w(buf, 330, this.modelBlockRecord);
    w(buf, 100, 'AcDbEntity'); w(buf, 8, '0'); w(buf, 100, 'AcDbBlockBegin');
    w(buf, 2, '*Model_Space'); w(buf, 70, 0);
    w(buf, 10, 0); w(buf, 20, 0); w(buf, 30, 0);
    w(buf, 3, '*Model_Space'); w(buf, 1, '');
    w(buf, 0, 'ENDBLK'); w(buf, 5, this.hx()); w(buf, 330, this.modelBlockRecord);
    w(buf, 100, 'AcDbEntity'); w(buf, 8, '0'); w(buf, 100, 'AcDbBlockEnd');

    w(buf, 0, 'BLOCK'); w(buf, 5, this.hx()); w(buf, 330, this.paperBlockRecord);
    w(buf, 100, 'AcDbEntity'); w(buf, 8, '0'); w(buf, 100, 'AcDbBlockBegin');
    w(buf, 2, '*Paper_Space'); w(buf, 70, 0);
    w(buf, 10, 0); w(buf, 20, 0); w(buf, 30, 0);
    w(buf, 3, '*Paper_Space'); w(buf, 1, '');
    w(buf, 0, 'ENDBLK'); w(buf, 5, this.hx()); w(buf, 330, this.paperBlockRecord);
    w(buf, 100, 'AcDbEntity'); w(buf, 8, '0'); w(buf, 100, 'AcDbBlockEnd');

    this.blocks.forEach(function (b) {
      w(buf, 0, 'BLOCK'); w(buf, 5, self.hx()); w(buf, 330, b.recordHandle);
      w(buf, 100, 'AcDbEntity'); w(buf, 8, '0'); w(buf, 100, 'AcDbBlockBegin');
      w(buf, 2, b.name); w(buf, 70, 0);
      w(buf, 10, 0); w(buf, 20, 0); w(buf, 30, 0);
      w(buf, 3, b.name); w(buf, 1, '');
      b.ents.forEach(function (e) { self._entBlock(buf, e, b.recordHandle); });
      w(buf, 0, 'ENDBLK'); w(buf, 5, self.hx()); w(buf, 330, b.recordHandle);
      w(buf, 100, 'AcDbEntity'); w(buf, 8, '0'); w(buf, 100, 'AcDbBlockEnd');
    });
    w(buf, 0, 'ENDSEC');

    /* ---------- ENTITIES ---------- */
    w(buf, 0, 'SECTION'); w(buf, 2, 'ENTITIES');
    this.ents.forEach(function (e) { self._entBlock(buf, e, self.modelBlockRecord); });
    w(buf, 0, 'ENDSEC');

    /* ---------- OBJECTS ---------- */
    w(buf, 0, 'SECTION'); w(buf, 2, 'OBJECTS');
    w(buf, 0, 'DICTIONARY'); w(buf, 5, rootDict); w(buf, 330, '0');
    w(buf, 100, 'AcDbDictionary'); w(buf, 281, 1);
    w(buf, 3, 'ACAD_GROUP'); w(buf, 350, grpDict);
    w(buf, 3, 'ACAD_LAYOUT'); w(buf, 350, layDict);
    w(buf, 3, 'ACAD_PLOTSTYLENAME'); w(buf, 350, this.psDict);

    w(buf, 0, 'DICTIONARY'); w(buf, 5, grpDict); w(buf, 330, rootDict);
    w(buf, 100, 'AcDbDictionary'); w(buf, 281, 1);

    w(buf, 0, 'ACDBDICTIONARYWDFLT'); w(buf, 5, this.psDict); w(buf, 330, rootDict);
    w(buf, 100, 'AcDbDictionary'); w(buf, 281, 1);
    w(buf, 3, 'Normal'); w(buf, 350, this.psHold);
    w(buf, 100, 'AcDbDictionaryWithDefault'); w(buf, 340, this.psHold);

    w(buf, 0, 'ACDBPLACEHOLDER'); w(buf, 5, this.psHold); w(buf, 330, this.psDict);

    w(buf, 0, 'DICTIONARY'); w(buf, 5, layDict); w(buf, 330, rootDict);
    w(buf, 100, 'AcDbDictionary'); w(buf, 281, 1);
    w(buf, 3, 'Model'); w(buf, 350, layoutH);
    w(buf, 3, 'Layout1'); w(buf, 350, this.paperLayout);

    var emitLayout = function (h, name, tabOrder, ownerRec) {
      w(buf, 0, 'LAYOUT'); w(buf, 5, h); w(buf, 330, layDict);
      w(buf, 100, 'AcDbPlotSettings');
      w(buf, 1, ''); w(buf, 4, 'ISO_A3_(420.00_x_297.00_MM)'); w(buf, 6, '');
      w(buf, 40, 0); w(buf, 41, 0); w(buf, 42, 0); w(buf, 43, 0);
      w(buf, 44, 420); w(buf, 45, 297); w(buf, 46, 0); w(buf, 47, 0); w(buf, 48, 0); w(buf, 49, 0);
      w(buf, 140, 0); w(buf, 141, 0); w(buf, 142, 1); w(buf, 143, 1);
      w(buf, 70, 1024); w(buf, 72, 1); w(buf, 73, 0); w(buf, 74, 5); w(buf, 7, '');
      w(buf, 75, 16); w(buf, 76, 0); w(buf, 77, 2); w(buf, 78, 300);
      w(buf, 147, 1); w(buf, 148, 0); w(buf, 149, 0);
      w(buf, 100, 'AcDbLayout');
      w(buf, 1, name); w(buf, 70, tabOrder + 1); w(buf, 71, tabOrder);
      w(buf, 10, 0); w(buf, 20, 0);
      w(buf, 11, 420); w(buf, 21, 297);
      w(buf, 12, 0); w(buf, 22, 0); w(buf, 32, 0);
      w(buf, 14, 1e20); w(buf, 24, 1e20); w(buf, 34, 1e20);
      w(buf, 15, -1e20); w(buf, 25, -1e20); w(buf, 35, -1e20);
      w(buf, 146, 0);
      w(buf, 13, 0); w(buf, 23, 0); w(buf, 33, 0);
      w(buf, 16, 1); w(buf, 26, 0); w(buf, 36, 0);
      w(buf, 17, 0); w(buf, 27, 1); w(buf, 37, 0);
      w(buf, 76, 0);
      w(buf, 330, ownerRec);
    };
    emitLayout(layoutH, 'Model', 0, this.modelBlockRecord);
    emitLayout(this.paperLayout, 'Layout1', 1, this.paperBlockRecord);
    w(buf, 0, 'ENDSEC');

    w(buf, 0, 'EOF');

    // $HANDSEED 必须大于全文件最大句柄，否则 AutoCAD 判定文件损坏
    var head = this._header((this.h + 1).toString(16).toUpperCase());
    return head.join('\r\n') + '\r\n' + buf.join('\r\n') + '\r\n';
  };

  return { Dxf: Dxf, fmt: fmt };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DxfWriter;
