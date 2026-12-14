/* ============================================================
 * standards.js — 临建指标计算与合规校验
 *
 * 规则来源（数值均可追溯到手册条文，详见每项的 ref 字段）：
 *   QY 《中建八局西南公司临建标准化手册（2021 版）》
 *   SZ 《深圳市建设工程安全文明施工标准》SJG 46-2023
 *   BJ 《北京市建设工程施工现场安全生产标准化管理图集》
 *   HB 《淮北市临时建筑与生活区要求》
 *   HZ 《惠州市安全文明施工标准化工作指引图集》
 *   DY 《东营区标准化文明工地技术图集》
 *   CQ 《重庆市建设工程施工现场围挡标准图集》
 * ============================================================ */
var Standards = (function () {
  'use strict';

  var REF = {
    QY: '中建八局西南公司临建标准化手册（2021版）',
    SZ: '深圳市安全文明施工标准 SJG 46-2023',
    BJ: '北京市施工现场安全生产标准化管理图集',
    HB: '淮北市临时建筑与生活区要求',
    HZ: '惠州市安全文明施工标准化工作指引图集',
    DY: '东营区标准化文明工地技术图集',
    CQ: '重庆市施工现场围挡标准图集',
    GB55034: 'GB 55034-2022 建筑与市政施工现场安全卫生与职业健康通用规范',
    GB50720: 'GB 50720-2011 建设工程施工现场消防安全技术规范',
    JGJ59: 'JGJ 59-2011 建筑施工安全检查标准'
  };

  /** 依据来源分类：国标 / 企标 / 地标 —— 校验结果按来源分别呈现，避免口径混用 */
  function kindOf(ref) {
    var s = String(ref || '');
    if (!s) return '';
    if (/GB\s*\d|\/T\s*\d|JGJ\s*\d/.test(s)) return '国标';
    if (s.indexOf(REF.QY) >= 0) return '企标';
    return '地标';
  }

  function r(n) { return Math.round(n * 10) / 10; }
  function up(n) { return Math.ceil(n - 1e-6); }

  /* 按类型统计面积 */
  function areaOf(props, ids) {
    var a = 0;
    props.forEach(function (p) {
      if (ids.indexOf(p.type) >= 0) a += p.w * p.d;
    });
    return a;
  }
  function countOf(props, ids) {
    var n = 0;
    props.forEach(function (p) { if (ids.indexOf(p.type) >= 0) n++; });
    return n;
  }

  /* 统计口径按构件功能 fn 聚合（宿舍/食堂由参数区分服务对象） */
  var FN_OFFICE = ['office', 'meet', 'toilet'];
  var FN_DORM_STAFF = ['dormStaff'];
  var FN_DORM_WORKER = ['dormWorker'];
  var FN_CANTEEN = ['canteenStaff', 'canteenWorker'];
  var FN_TEMP = ['office', 'meet', 'toilet', 'bath', 'service', 'dormStaff', 'dormWorker',
    'canteenStaff', 'canteenWorker', 'production'];
  /* 6 m 防火间距针对房屋类临建；排水沟、坡道、堆场等露天设施不套用该条。 */
  var FN_FIRE_BUILDING = ['office', 'meet', 'toilet', 'bath', 'service', 'dormStaff', 'dormWorker',
    'canteenStaff', 'canteenWorker'];
  /* 塔吊半径内禁止布置的“办公、生活用房”（生产设施允许，设防护棚即可） */
  var FN_LIVE = ['office', 'meet', 'toilet', 'bath', 'service', 'dormStaff', 'dormWorker',
    'canteenStaff', 'canteenWorker'];
  /* 需满足 3.5 m 防火间距的成排建筑（宿舍、办公、食堂） */
  var FN_MAIN = ['office', 'meet', 'dormStaff', 'dormWorker', 'canteenStaff', 'canteenWorker'];
  /* 可燃材料堆场及其加工场：与在建工程、办公生活用房防火间距应 ≥10 m */
  var TYPE_YARD = ['rebar', 'brick', 'aggregate', 'precast', 'cage', 'finishYard', 'shed', 'formYard'];
  /* 易燃易爆危险品库房：与在建工程、办公生活用房 ≥15 m */
  var TYPE_HAZ = ['hazStore', 'gasStore'];

  function fnOf(p) {
    return (typeof Catalog !== 'undefined' && Catalog.fnOf) ? Catalog.fnOf(p) : p.type;
  }
  function byFn(props, fns) {
    return props.filter(function (p) { return fns.indexOf(fnOf(p)) >= 0; });
  }
  function areaByFn(props, fns) {
    var a = 0;
    byFn(props, fns).forEach(function (p) { a += p.w * p.d; });
    return a;
  }

  /* ---------------- 需求计算 ---------------- */
  /**
   * @param {object} staff { m: 管理人员数, w: 高峰期劳动力 }
   * @returns {Array} [{ g, name, need, rule, ref }]
   */
  function needs(staff) {
    var m = Math.max(0, Math.round(staff.m || 0));
    var w = Math.max(0, Math.round(staff.w || 0));
    var out = [];
    var add = function (g, name, need, rule, ref) {
      out.push({ g: g, name: name, need: need, rule: rule, ref: ref, kind: kindOf(ref) });
    };

    /* --- 办公区 --- */
    if (m) {
      add('办公区', '办公用房', '≥ ' + r(m * 4.5) + ' ㎡', '其他管理人员 4.5 ㎡/人（经理室另计 18 ㎡）；企业手册值，国标未规定统一人均办公面积', REF.QY);
      add('办公区', '项目经理室', '18 ㎡ × 1', '不超过 18 ㎡，兼作洽谈室', REF.QY);
      add('办公区', '小会议室', '36 ㎡（2 箱）', '≤16 人，6×6 m', REF.QY);
      if (m >= 40) add('办公区', '中会议室', '54 ㎡（3 箱）', '≤32 人，6×9 m', REF.QY);
      if (m >= 80) add('办公区', '大会议室', '72 ㎡（4 箱）', '≤56 人，6×12 m', REF.QY);
      add('办公区', '卫生间', '1 间 / 层', '办公区一层必设，2 箱 36 ㎡', REF.QY);

      /* --- 管理人员生活区 --- */
      add('生活区', '管理人员宿舍', '≤ ' + r(m * 6) + ' ㎡', '人均居住面积 ≤6 ㎡，3 人间；企业手册控制值', REF.QY);
      var cookM = m <= 50 ? 36 : (m <= 100 ? 54 : 72);
      add('生活区', '食堂操作间', cookM + ' ㎡', '按就餐人数分档 36/54/72 ㎡', REF.QY);
      var eatM = m <= 30 ? 36 : (m <= 60 ? 54 : (m <= 90 ? 72 : 90));
      add('生活区', '食堂就餐区', eatM + ' ㎡', '按就餐人数分档 36/54/72/90 ㎡', REF.QY);
      add('生活区', '淋浴 / 洗漱点', up(m / 50) + ' 个标准功能箱', '每 50 人 1 个标准功能箱', REF.QY);
      add('生活区', '卫生间蹲位', up(m / 50) + ' 个', '每 50 人 1 个蹲位', REF.QY);
      add('生活区', '化粪池', (m <= 50 ? 3 : r(3 + up((m - 50) / 50) * 0.5)) + ' m³', '≤50 人 3 m³，每增 50 人 +0.5 m³', REF.QY);
      add('生活区', '隔油池', (m <= 50 ? 1 : (m <= 100 ? 2 : 3)) + ' m³', '按人数 1/2/3 m³', REF.QY);
    }

    /* --- 工人生活区 --- */
    if (w) {
      add('工人生活区', '工人宿舍', '≤ ' + r(w * 3.6) + ' ㎡', '人均居住面积 ≤3.6 ㎡（企业口径）；GB 50720 要求人均使用面积 ≥2.5 ㎡', REF.QY);
      add('工人生活区', '宿舍间数', up(w * 0.8 / 6) + ' 间', '按高峰劳动力 75%~85% 一次规划、分批建设', REF.QY);
      add('工人生活区', '食堂就餐区', r(w * 0.25 * 0.8) + ' ㎡', '按高峰 25% 就餐、0.8 ㎡/人', REF.QY);
      var cookW = w <= 100 ? 40 : (w <= 1000 ? 30 + up((w - 100) / 100) * 30 : 300 + up((w - 1000) / 100) * 20);
      add('工人生活区', '食堂操作间', '≈ ' + cookW + ' ㎡', '≤100 人 30~50 ㎡，每增 100 人 +30 ㎡', REF.QY);
      add('工人生活区', '淋浴花洒', up(w / 30) + ' 个', '每 30 人 1 个点位', REF.QY);
      add('工人生活区', '男卫生间蹲位', (w <= 100 ? 5 : 5 + up((w - 100) / 30)) + ' 个', '100 人以下 5 个，每增 30 人 +1', REF.QY);
      add('工人生活区', '女卫生间蹲位', Math.max(1, up(w * 0.1 / 15)) + ' 个', '按总人数 10% 为基数，每 15 人 1 个', REF.QY);
      add('工人生活区', '洗漱给水点', up(w / 15) + ' 个', '每 15 人 1 个点位', REF.QY);
      add('工人生活区', '洗衣机', up(w / 80) + ' 台', '每 80 人 1 台（投币式）', REF.QY);
      add('工人生活区', '化粪池', (w <= 100 ? 4 : r(4 + up((w - 100) / 50) * 0.5)) + ' m³', '≤100 人 4 m³，每增 50 人 +0.5 m³', REF.QY);
      add('工人生活区', '充电格', up(w / 5) + ' 个', '每 5 人 1 个充电格；宿舍内不设 220V 插座', REF.QY);
      add('工人生活区', '烧水器', up(w / 100) + ' 台', '每 100 人 1 台', REF.QY);
      add('工人生活区', '超市', (w <= 500 ? 36 : (w <= 1000 ? 54 : 72)) + ' ㎡', '按人数 36/54/72 ㎡', REF.QY);
      add('工人生活区', '农民工夜校', (w <= 500 ? 36 : (w <= 1000 ? 54 : 72)) + ' ㎡', '按人数 36/54/72 ㎡', REF.QY);
      add('工人生活区', '垃圾房', (w <= 500 ? 10 : (w <= 1000 ? 15 : 20)) + ' ㎡', '按人数 10/15/20 ㎡', REF.QY);
      add('工人生活区', '物业办公室（含仓库）', (w <= 500 ? 18 : (w <= 1000 ? 36 : 54)) + ' ㎡', '按人数分档', REF.QY);
      add('工人生活区', '晾衣区', r(w * 0.1) + ' ㎡', '住宿人数 0.1 ㎡/人', REF.QY);
      add('工人生活区', '非机动车库', r(w * 0.3) + ' ㎡', '规划人员 0.3 ㎡/人', REF.QY);
    }

    /* --- 围护与安全（与人数无关） --- */
    add('围护与安全', '围挡高度', '≥ 1.8 m（一般）；≥ 2.5 m（市区）', 'JGJ 59：一般路段 ≥1.8 m、市区主要路段 ≥2.5 m；企业手册按 2.0 / 2.5 / 4.0 m 分档', REF.JGJ59);
    add('围护与安全', '消防通道宽度', '≥ 4 m', '严禁堆料、挤占消防车道', REF.GB50720);
    add('围护与安全', '临时建筑与在建工程防火间距', '≥ 6 m', '办公生活用房不得位于坠落半径与塔吊作业半径内', REF.GB50720);
    add('围护与安全', '栋间距', '组内 ≥3.5 m；组间 ≥8 m', '每组临时用房不超过 10 幢、每组建筑面积 ≤3000 ㎡', REF.GB50720);
    add('围护与安全', '成排长度', '≤ 60 m', '宿舍、办公用房、食堂最大允许长度（地方/企业控制值）', REF.HB);
    add('围护与安全', '层数', '板房 ≤2 层；箱式房 ≤3 层；食堂 1 层', '办公生活用房层高按 3.0 m 计', REF.QY);
    add('围护与安全', '大门', '主入口 1 处 + 次入口', '主入口配门卫岗亭、七牌一图、实名制闸机', REF.SZ);
    return out;
  }

  /* ---------------- 合规校验 ---------------- */
  function rectOf(p) {
    var c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
    var hw = p.w / 2, hd = p.d / 2;
    var xs = [], zs = [];
    [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].forEach(function (q) {
      xs.push(p.x + q[0] * c - q[1] * s);
      zs.push(p.z + q[0] * s + q[1] * c);
    });
    return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), z0: Math.min.apply(null, zs), z1: Math.max.apply(null, zs) };
  }
  /** 两个矩形的最小间距（相交返回负值） */
  function gap(a, b) {
    var dx = Math.max(a.x0 - b.x1, b.x0 - a.x1);
    var dz = Math.max(a.z0 - b.z1, b.z0 - a.z1);
    if (dx < 0 && dz < 0) return -Math.min(-dx, -dz);
    return Math.max(dx, dz);
  }

  /** 点是否在任意多边形内（射线法，含边界）；异形红线不能用外包矩形判断 */
  function pointInPoly(x, z, pts) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], zi = pts[i][1];
      var xj = pts[j][0], zj = pts[j][1];
      var dx = xj - xi, dz = zj - zi;
      var cross = (x - xi) * dz - (z - zi) * dx;
      if (Math.abs(cross) < 1e-7 && x >= Math.min(xi, xj) - 1e-7 && x <= Math.max(xi, xj) + 1e-7 &&
          z >= Math.min(zi, zj) - 1e-7 && z <= Math.max(zi, zj) + 1e-7) return true;
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
  }

  /** 线段与多边形所有边的最小距离；相交返回 0 */
  function pointSegDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    var l2 = dx * dx + dz * dz;
    var t = l2 < 1e-9 ? 0 : ((px - ax) * dx + (pz - az) * dz) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  }
  function polySign(v) { return v >= 0 ? 1 : -1; }
  function polyEdgesIntersect(a, b, c, d) {
    var r1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    var r2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    var r3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]);
    var r4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
    return polySign(r1) !== polySign(r2) && polySign(r3) !== polySign(r4);
  }
  /** 旋转矩形四角是否全部落在多边形内，且不与边界相交 */
  function rectInsidePoly(p, pts, tol) {
    var c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
    var hw = p.w / 2, hd = p.d / 2;
    var corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (q) {
      return [p.x + q[0] * c - q[1] * s, p.z + q[0] * s + q[1] * c];
    });
    for (var i = 0; i < 4; i++) {
      if (!pointInPoly(corners[i][0], corners[i][1], pts)) return false;
      var a = corners[i], b = corners[(i + 1) % 4];
      for (var j = 0; j < pts.length; j++) {
        if (polyEdgesIntersect(a, b, pts[j], pts[(j + 1) % pts.length])) return false;
      }
    }
    return true;
  }

  /** 多边形面积（㎡） */
  function polyArea(pts) {
    var a = 0;
    for (var i = 0; i < pts.length; i++) {
      var j = (i + 1) % pts.length;
      a += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1];
    }
    return Math.abs(a) / 2;
  }

  /**
   * 临时用房成组（GB 50720 / 地方要求）：
   * 以 8 m 间距聚类为"组"（组内 ≤3.5 m 的分散楼栋也会被同一组收纳），
   * 检查组内栋距 ≥3.5 m、组间 ≥8 m、每组 ≤10 幢、每组建筑面积 ≤3000 ㎡。
   */
  function buildingGroups(mains) {
    var left = mains.slice(), groups = [];
    while (left.length) {
      var g = [left.shift()], changed = true;
      while (changed) {
        changed = false;
        for (var i = left.length - 1; i >= 0; i--) {
          var near = g.some(function (a) {
            return gap(rectOf(a), rectOf(left[i])) < 8;
          });
          if (near) { g.push(left.splice(i, 1)[0]); changed = true; }
        }
      }
      groups.push(g);
    }
    return groups;
  }

  /** 矩形到圆心的最近距离；< r 表示圆覆盖到矩形（含相交） */
  function rectCircleGap(rect, cx, cz) {
    var nx = Math.max(rect.x0, Math.min(cx, rect.x1));
    var nz = Math.max(rect.z0, Math.min(cz, rect.z1));
    return Math.hypot(cx - nx, cz - nz);
  }

  /** 两线段最短距离（相交为 0） */
  function segSegDist(a, b, c, d) {
    if (polyEdgesIntersect(a, b, c, d)) return 0;
    return Math.min(
      pointSegDist(a[0], a[1], c[0], c[1], d[0], d[1]),
      pointSegDist(b[0], b[1], c[0], c[1], d[0], d[1]),
      pointSegDist(c[0], c[1], a[0], a[1], b[0], b[1]),
      pointSegDist(d[0], d[1], a[0], a[1], b[0], b[1])
    );
  }

  /** 线段到旋转矩形的最小距离（矩形四边逐条比较） */
  function segRectDist(a, b, p) {
    var c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
    var hw = p.w / 2, hd = p.d / 2;
    var q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (v) {
      return [p.x + v[0] * c - v[1] * s, p.z + v[0] * s + v[1] * c];
    });
    if (pointInPoly(a[0], a[1], q) || pointInPoly(b[0], b[1], q)) return 0;
    var m = 1e9;
    for (var i = 0; i < 4; i++) m = Math.min(m, segSegDist(a, b, q[i], q[(i + 1) % 4]));
    return m;
  }

  /** 沿折线按 step 采样点 */
  function sampleLine(pts, step) {
    var out = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var p1 = pts[i], p2 = pts[i + 1];
      var len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      var n = Math.max(1, Math.ceil(len / (step || 1)));
      for (var k = 0; k < n; k++) {
        out.push([p1[0] + (p2[0] - p1[0]) * k / n, p1[1] + (p2[1] - p1[1]) * k / n]);
      }
    }
    if (pts.length) out.push(pts[pts.length - 1]);
    return out;
  }

  /**
   * 成排聚类：同朝向（容差 ±0.05 rad）且横向错位 ≤1.5 m 视为同一排，
   * 避免原来按 z 精确到 0.5 m 分组导致错开 1 m 就失效。
   */
  function buildRows(list) {
    var buckets = {};
    list.forEach(function (p) {
      var k = (Math.round((p.rot || 0) * 20) / 20).toFixed(2);
      (buckets[k] = buckets[k] || []).push(p);
    });
    var rows = [];
    Object.keys(buckets).forEach(function (k) {
      var arr = buckets[k].slice().sort(function (a, b) { return (a.z || 0) - (b.z || 0); });
      var cur = null;
      arr.forEach(function (p) {
        if (!cur || Math.abs((p.z || 0) - cur.z) > 1.5) {
          cur = { z: p.z || 0, items: [] };
          rows.push(cur);
        }
        cur.items.push(p);
      });
    });
    return rows;
  }

  function check(layout, staff) {
    var out = [];
    var add = function (level, text, ref) {
      out.push({ level: level, text: text, ref: ref || '', kind: kindOf(ref) });
    };
    var props = layout.props || [];
    var site = layout.site || { pts: [] };
    var layerOf = function (ids) { return props.filter(function (p) { return ids.indexOf(p.type) >= 0; }); };
    var temps = byFn(props, FN_TEMP);
    var fireBuildings = byFn(props, FN_FIRE_BUILDING);

    /* 1. 消防通道 */
    var roadMin = 99;
    (layout.roads || []).forEach(function (rd) { roadMin = Math.min(roadMin, rd.width || 0); });
    if (!(layout.roads || []).length) add('warn', '尚未绘制场内道路，消防通道应 ≥4 m 且成环或设回车场', REF.QY);
    else if (roadMin < 4) add('bad', '场内道路最窄 ' + r(roadMin) + ' m < 4 m，不满足消防通道要求', REF.QY);
    else add('ok', '场内道路最窄 ' + r(roadMin) + ' m ≥ 4 m，满足消防通道要求', REF.QY);

    /* 1b. 道路是否越出红线、是否被构件压占 */
    var rds = layout.roads || [];
    if (rds.length && (site.pts || []).length >= 3) {
      var outRoad = 0;
      rds.forEach(function (rd) {
        var pts = rd.pts || [];
        if (pts.length < 2) return;
        sampleLine(pts, 2).some(function (q) {
          if (!pointInPoly(q[0], q[1], site.pts)) { outRoad++; return true; }
          return false;
        });
      });
      if (outRoad) add('bad', outRoad + ' 段道路超出用地红线，请调整走向', REF.QY);

      var roadTargets = byFn(props, FN_FIRE_BUILDING)
        .concat(props.filter(function (p) { return TYPE_YARD.indexOf(p.type) >= 0; }));
      var blocked = [];
      rds.forEach(function (rd) {
        var pts = rd.pts || [], hw = (rd.width || 0) / 2;
        for (var i = 0; i < pts.length - 1; i++) {
          roadTargets.forEach(function (p) {
            if (segRectDist(pts[i], pts[i + 1], p) < hw - 0.2) blocked.push(nameOf(p));
          });
        }
      });
      var uniqBlocked = blocked.filter(function (v, i, a) { return a.indexOf(v) === i; });
      if (uniqBlocked.length) {
        add('warn', uniqBlocked.length + ' 处构件压在道路上：' + uniqBlocked.slice(0, 3).join('、') +
          (uniqBlocked.length > 3 ? ' 等' : '') + '，消防车道严禁占用', REF.QY);
      } else if (!outRoad) {
        add('ok', '场内道路未越红线、未被构件占压', REF.QY);
      }
    }

    /* 2. 围挡高度（国标一般路段 1.8 m / 市区 2.5 m；企业手册按 2.0 m 起） */
    var fh = layout.fenceH != null ? layout.fenceH : (site.fenceH == null ? 2.0 : site.fenceH);
    if (fh < 1.8) {
      add('bad', '围挡高度 ' + fh.toFixed(1) + ' m < 1.8 m，低于 JGJ 59 一般路段最低要求', REF.JGJ59);
    } else if (fh < 2.0) {
      add('warn', '围挡高度 ' + fh.toFixed(1) + ' m 满足国标一般路段 ≥1.8 m，低于企业手册 ≥2.0 m', REF.QY);
    } else {
      add('ok', '围挡高度 ' + fh.toFixed(1) + ' m（企业手册 ≥2.0 m；市区主要路段国标 ≥2.5 m）', REF.QY);
    }

    /* 3. 塔吊回转半径内不得布置办公生活区（土方/桩基/园林阶段不强制配置塔吊） */
    var cranes = layerOf(['crane']);
    var stageKey = layout.stageKey || 'general';
    var craneOptional = ['preparation', 'support', 'earth', 'pile', 'finish', 'landscape'].indexOf(stageKey) >= 0;
    if (!cranes.length) {
      if (craneOptional) add('ok', '本阶段未布置塔吊；如使用汽车吊/履带吊，应另核作业半径与站位', REF.QY);
      else add('warn', '未布置塔吊，无法校核回转半径覆盖', REF.QY);
    } else {
      var live = byFn(props, FN_LIVE);
      var bad = null, badCrane = null;
      cranes.forEach(function (c) {
        live.forEach(function (p) {
          if (bad) return;
          // 用"矩形到圆心最近距离"判定：半个屋顶伸进回转半径也要报
          if (rectCircleGap(rectOf(p), c.x, c.z) < (c.radius || 0)) { bad = p; badCrane = c; }
        });
      });
      add(bad ? 'bad' : 'ok',
        bad ? '塔吊回转半径内有「' + nameOf(bad) + '」（部分或全部被覆盖），须移出或设双层防护棚'
          : '塔吊回转半径内无办公生活用房', REF.QY);
    }

    /* 4. 与在建工程（含基坑）防火间距 ≥6 m */
    var perm = props.filter(function (p) { return p.type === 'building' || p.type === 'basement' || p.type === 'pit'; });
    var minGap = 1e9, pair = null;
    perm.forEach(function (a) {
      var ra = rectOf(a);
      fireBuildings.forEach(function (b) {
        var g = gap(ra, rectOf(b));
        if (g < minGap) { minGap = g; pair = [a, b]; }
      });
    });
    if (pair && perm.length && fireBuildings.length) {
      if (minGap < 6) add('bad', '「' + nameOf(pair[1]) + '」距在建工程仅 ' + r(minGap) + ' m，防火间距应 ≥6 m', REF.QY);
      else add('ok', '临建与在建工程最小间距 ' + r(minGap) + ' m ≥ 6 m', REF.QY);
    }

    /* 4b. 可燃材料堆场及其加工场与在建工程/临建 ≥10 m */
    var yards = props.filter(function (p) { return TYPE_YARD.indexOf(p.type) >= 0; });
    if (yards.length) {
      var yMin = 1e9, yPair = null;
      yards.forEach(function (y) {
        perm.concat(fireBuildings).forEach(function (b) {
          var g = gap(rectOf(y), rectOf(b));
          if (g < yMin) { yMin = g; yPair = [y, b]; }
        });
      });
      if (yPair && yMin < 10) {
        add('bad', '「' + nameOf(yPair[0]) + '」距「' + nameOf(yPair[1]) + '」仅 ' + r(yMin) +
          ' m，可燃材料堆场/加工场防火间距应 ≥10 m', REF.GB50720);
      } else if (yPair) {
        add('ok', '可燃材料堆场与在建工程、临建最小间距 ' + r(yMin) + ' m ≥ 10 m', REF.GB50720);
      }
    }

    /* 4c. 易燃易爆危险品库房 ≥15 m；配电室远离人员密集场所 */
    var haz = props.filter(function (p) { return TYPE_HAZ.indexOf(p.type) >= 0; });
    if (haz.length) {
      var hMin = 1e9, hPair = null;
      haz.forEach(function (h) {
        perm.concat(fireBuildings).concat(yards).forEach(function (b) {
          var g = gap(rectOf(h), rectOf(b));
          if (g < hMin) { hMin = g; hPair = [h, b]; }
        });
      });
      if (hPair && hMin < 15) {
        add('bad', '「危化品 / 易燃品库」距「' + nameOf(hPair[1]) + '」仅 ' + r(hMin) +
          ' m，易燃易爆危险品库房防火间距应 ≥15 m', REF.GB50720);
      } else if (hPair) {
        add('ok', '危化品库与其他设施最小间距 ' + r(hMin) + ' m ≥ 15 m', REF.GB50720);
      }
    }
    var pwr = props.filter(function (p) { return p.type === 'powerRoom'; });
    if (pwr.length) {
      var pMin = 1e9, pPair = null;
      pwr.forEach(function (a) {
        fireBuildings.forEach(function (b) {
          var g = gap(rectOf(a), rectOf(b));
          if (g < pMin) { pMin = g; pPair = b; }
        });
      });
      if (pPair && pMin < 5) {
        add('warn', '配电室距「' + nameOf(pPair) + '」仅 ' + r(pMin) + ' m，应远离人员密集场所并做防火隔离（建议 ≥5 m）', REF.SZ);
      } else if (pPair) {
        add('ok', '配电室与临时用房最小间距 ' + r(pMin) + ' m，满足防火隔离', REF.SZ);
      }
    }

    /* 4d. 消防器材点 / 灭火器箱 / 室外消火栓覆盖
          灭火器单点保护 25 m；室外消火栓保护半径按 75 m 计 */
    var fps = props.filter(function (p) {
      return p.type === 'firepoint' || p.type === 'extBox' || p.type === 'hydrant';
    });
    if (fps.length && fireBuildings.length) {
      var uncovered = [];
      fireBuildings.forEach(function (b) {
        var rb = rectOf(b);
        var covered = fps.some(function (f) {
          var lim = f.type === 'hydrant' ? 75 : 25;
          return rectCircleGap(rb, f.x, f.z) <= lim;
        });
        if (!covered) {
          var dmin = 1e9;
          fps.forEach(function (f) { dmin = Math.min(dmin, rectCircleGap(rb, f.x, f.z)); });
          uncovered.push(nameOf(b) + '（最近 ' + r(dmin) + ' m）');
        }
      });
      if (uncovered.length) {
        add('warn', uncovered.length + ' 栋临建超出消防器材 / 消火栓保护范围：' +
          uncovered.slice(0, 3).join('、') + (uncovered.length > 3 ? ' 等' : '') + '，请增设器材点或消火栓', REF.SZ);
      } else {
        add('ok', '消防器材点 / 消火栓覆盖全部办公生活用房', REF.SZ);
      }
    }

    /* 5. 临时用房成组：组内 ≥3.5 m、组间 ≥8 m、每组 ≤10 幢且 ≤3000 ㎡ */
    var mains = byFn(props, FN_MAIN);
    var groups = buildingGroups(mains);
    var minD = 1e9, pairD = null;
    groups.forEach(function (g) {
      for (var i = 0; i < g.length; i++) {
        for (var j = i + 1; j < g.length; j++) {
          var g2 = gap(rectOf(g[i]), rectOf(g[j]));
          if (g2 >= 0 && g2 < minD) { minD = g2; pairD = [g[i], g[j]]; }
        }
      }
    });
    if (pairD) {
      if (minD < 3.5) add('bad', '「' + nameOf(pairD[0]) + '」与「' + nameOf(pairD[1]) + '」间距 ' + r(minD) + ' m < 3.5 m', REF.GB50720);
      else add('ok', '组内临建栋间最小间距 ' + r(minD) + ' m ≥ 3.5 m', REF.GB50720);
    }
    var groupIssues = [];
    groups.forEach(function (g, gi) {
      var areaG = g.reduce(function (s, p) { return s + p.w * p.d; }, 0);
      if (g.length > 10) groupIssues.push('第 ' + (gi + 1) + ' 组 ' + g.length + ' 幢 > 10 幢');
      if (areaG > 3000) groupIssues.push('第 ' + (gi + 1) + ' 组建筑面积 ' + r(areaG) + ' ㎡ > 3000 ㎡');
    });
    if (groupIssues.length) add('bad', groupIssues.join('；') + '，应分组布置并留 ≥8 m 防火间距', REF.GB50720);
    else if (groups.length > 1) add('ok', '临时用房共 ' + groups.length + ' 组，每组均 ≤10 幢且 ≤3000 ㎡', REF.GB50720);

    // 组间净距：不同组的任意两栋楼都应 ≥8 m（聚类阈值保证 <8 m 已同组，这里复核最小者）
    var minGroupGap = 1e9, gpPair = null;
    for (var ga = 0; ga < groups.length; ga++) {
      for (var gb = ga + 1; gb < groups.length; gb++) {
        groups[ga].forEach(function (a) {
          groups[gb].forEach(function (b) {
            var gg = gap(rectOf(a), rectOf(b));
            if (gg < minGroupGap) { minGroupGap = gg; gpPair = [a, b]; }
          });
        });
      }
    }
    if (gpPair && minGroupGap < 8) {
      add('bad', '相邻临建组间距 ' + r(minGroupGap) + ' m < 8 m，组间应留 ≥8 m', REF.GB50720);
    } else if (gpPair) {
      add('ok', '相邻临建组最小间距 ' + r(minGroupGap) + ' m ≥ 8 m', REF.GB50720);
    }

    /* 6. 成排长度 ≤60 m（同朝向、横向错位 ≤1.5 m 视为一排；排内断开 >8 m 另计） */
    var overRow = null;
    buildRows(mains).forEach(function (row) {
      var list = row.items.slice().sort(function (a, b) { return rectOf(a).x0 - rectOf(b).x0; });
      var run = null;
      list.forEach(function (p) {
        var rr = rectOf(p);
        if (!run) { run = { x0: rr.x0, x1: rr.x1, n: 1 }; return; }
        if (rr.x0 - run.x1 > 8) {
          if (run.x1 - run.x0 > 60 && !overRow) overRow = { len: run.x1 - run.x0, n: run.n };
          run = { x0: rr.x0, x1: rr.x1, n: 1 };
        } else {
          run.x1 = Math.max(run.x1, rr.x1); run.n++;
        }
      });
      if (run && run.x1 - run.x0 > 60 && !overRow) overRow = { len: run.x1 - run.x0, n: run.n };
    });
    if (overRow) add('warn', '同排临时用房连续长度 ' + r(overRow.len) + ' m > 60 m（' + overRow.n + ' 幢），应分组并留 ≥8 m 通道', REF.HB);
    else add('ok', '临时用房成排长度均 ≤ 60 m', REF.HB);

    /* 7. 层数（板房 ≤2、箱式房 ≤3、食堂单层） */
    var floors = [];
    temps.forEach(function (p) {
      var fn = fnOf(p), pr = p.pr || {};
      var limit = 3;
      if (fn === 'canteenStaff' || fn === 'canteenWorker') limit = 1;
      else if (p.type === 'dorm' && pr.struct === '板房') limit = 2;
      else if (fn === 'office' || fn === 'dormStaff' || fn === 'dormWorker') limit = 3;
      else limit = 2;
      // 层数取参数 floors；只有未设该参数时才用高度估算，避免改高度导致层数失真
      var n = (pr.floors != null && pr.floors !== '') ? Number(pr.floors) : NaN;
      if (!isFinite(n) || n <= 0) n = Math.round(p.h / 3.0);
      if (n > limit) floors.push(nameOf(p) + ' ' + n + ' 层');
    });
    if (floors.length) add('warn', '层数超限：' + floors.join('、') + '（板房 ≤2 层、箱式房 ≤3 层、食堂单层）', REF.QY);
    else add('ok', '临时用房层数均符合要求', REF.QY);

    /* 8. 基坑 2 倍开挖深度范围内禁设宿舍 */
    var pits = layerOf(['pit', 'basement']);
    var badDorm = false;
    pits.forEach(function (pt) {
      var rp = rectOf(pt);
      byFn(props, FN_DORM_STAFF.concat(FN_DORM_WORKER)).forEach(function (dm) {
        var rd = rectOf(dm);
        if (gap(rp, rd) < 2 * (pt.h || 4)) badDorm = true;
      });
    });
    if (pits.length) {
      add(badDorm ? 'bad' : 'ok',
        badDorm ? '宿舍距基坑边小于 2 倍开挖深度，须移出' : '宿舍距基坑边 ≥2 倍开挖深度', REF.HB);
    }

    /* 9. 构件是否越出用地红线（按真实多边形，含 L 形/梯形/折角场地） */
    var sp = site.pts || [];
    if (sp.length >= 3) {
      var outList = [];
      props.forEach(function (p) {
        if (p.type === 'gate') return;   // 大门骑在红线上，属正常
        if (!rectInsidePoly(p, sp)) outList.push(nameOf(p));
      });
      if (outList.length) add('bad', outList.length + ' 个构件超出用地红线或压在红线上：' +
        outList.slice(0, 4).join('、') + (outList.length > 4 ? ' 等' : '') + '，请移回场地内', REF.QY);
      else add('ok', '所有构件均在用地红线范围内', REF.QY);
    }

    /* 9b. 功能分区：面积统计 + 办公/生活区与施工生产区的隔离提示 */
    var zones = layout.zones || [];
    if (zones.length) {
      var zArea = { site: 0, office: 0, living: 0 };
      zones.forEach(function (z) { if (zArea[z.kind] != null) zArea[z.kind] += polyArea(z.pts); });
      var liveZones = zones.filter(function (z) { return z.kind === 'office' || z.kind === 'living'; });
      var notInZone = [];
      var checkedKinds = {};
      if (liveZones.length) {
        byFn(props, FN_LIVE).forEach(function (p) {
          var c = rectOf(p), cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
          var isOffice = FN_OFFICE.indexOf(fnOf(p)) >= 0;
          var kind = isOffice ? 'office' : 'living';
          // 只校验用户实际划分了的分区类型，避免只画办公区却要求生活区也有边界
          if (!zones.some(function (z) { return z.kind === kind; })) return;
          checkedKinds[kind] = true;
          var hit = zones.some(function (z) {
            if (z.kind !== kind) return false;
            return pointInPoly(cx, cz, z.pts);
          });
          if (!hit) notInZone.push(nameOf(p));
        });
      }
      if (notInZone.length) add('warn', notInZone.length + ' 栋办公/生活用房未落入对应功能分区边界，请核对分区范围', REF.QY);
      else if (checkedKinds.office || checkedKinds.living) add('ok', '已划分分区内的办公、生活用房均位于边界范围内', REF.QY);
    }

    /* 9c. 构件平面重叠（互穿）：只查临建房屋与堆场，主体/机械/点状构件除外 */
    var seenOv = [];
    var overlapTargets = byFn(props, FN_TEMP).concat(
      props.filter(function (p) { return TYPE_YARD.indexOf(p.type) >= 0; })
    ).filter(function (p) {
      if (seenOv.indexOf(p) >= 0) return false;
      seenOv.push(p);
      return true;
    });
    var overlaps = [];
    for (var oi = 0; oi < overlapTargets.length; oi++) {
      for (var oj = oi + 1; oj < overlapTargets.length; oj++) {
        if (gap(rectOf(overlapTargets[oi]), rectOf(overlapTargets[oj])) < -0.3) {
          overlaps.push(nameOf(overlapTargets[oi]) + ' / ' + nameOf(overlapTargets[oj]));
        }
      }
    }
    if (overlaps.length) {
      add('bad', overlaps.length + ' 处构件平面重叠：' + overlaps.slice(0, 3).join('；') +
        (overlaps.length > 3 ? ' 等' : '') + '，请分开布置', REF.QY);
    } else if (overlapTargets.length > 1) {
      add('ok', '临建房屋与堆场之间无平面重叠', REF.QY);
    }

    /* 10. 必备配套（按阶段取舍，避免土方阶段套用主体阶段全部临建） */
    var permanentStage = ['basement', 'structure', 'finish'].indexOf(stageKey) >= 0 || stageKey === 'general';
    var must = [
      { ids: ['gate'], name: '施工大门', level: 'bad' },
      { ids: ['guard', 'accessGate'], name: '门卫室 / 实名制闸机', level: 'warn', only: permanentStage || stageKey === 'preparation' },
      { ids: ['washout', 'washPlatform', 'autoWash'], name: '洗车槽 / 自动冲洗平台', level: 'bad' },
      { ids: ['sedPool', 'washout', 'mudPool'], name: '沉淀 / 泥浆处理设施', level: 'warn' },
      { ids: ['firepoint', 'extBox', 'hydrant'], name: '消防器材点 / 消火栓', level: 'warn' },
      { ids: ['powerRoom', 'powerBox'], name: '配电室 / 配电箱', level: 'warn' },
      { ids: ['pumpRoom', 'fireTank'], name: '消防泵房 / 消防水池', level: 'warn', only: permanentStage },
      { ids: ['toilet'], name: '卫生间', level: 'warn', only: permanentStage || stageKey === 'preparation' }
    ];
    var miss = [];
    must.forEach(function (m) {
      if (m.only === false) return;
      if (!countOf(props, m.ids)) miss.push(m);
    });
    if (miss.length) {
      add(miss.some(function (m) { return m.level === 'bad'; }) ? 'bad' : 'warn',
        '缺少必要设施：' + miss.map(function (m) { return m.name; }).join('、'), REF.QY);
    } else add('ok', '大门、门卫、洗车、沉淀、消防、配电等必备设施齐全', REF.QY);

    /* 11. 人均面积（有人数时才校验） */
    if (staff) {
      var m = Math.max(0, Math.round(staff.m || 0)), w = Math.max(0, Math.round(staff.w || 0));
      if (m) {
        var aOff = areaByFn(props, FN_OFFICE);
        var aDorm = areaByFn(props, FN_DORM_STAFF);
        var needOff = m * 4.5, capDorm = m * 6;
        if (aOff && aOff < needOff) add('warn', '办公面积 ' + r(aOff) + ' ㎡ < 企业手册需求 ' + r(needOff) + ' ㎡（4.5 ㎡/人 × ' + m + ' 人；国标未规定统一人均办公面积）', REF.QY);
        else if (aOff) add('ok', '办公面积 ' + r(aOff) + ' ㎡ ≥ 企业手册需求 ' + r(needOff) + ' ㎡', REF.QY);
        if (aDorm && aDorm > capDorm) add('warn', '管理人员宿舍 ' + r(aDorm) + ' ㎡ > 企业手册控制值 ' + r(capDorm) + ' ㎡（6 ㎡/人）', REF.QY);
        else if (aDorm) add('ok', '管理人员宿舍 ' + r(aDorm) + ' ㎡ ≤ 企业手册控制值 ' + r(capDorm) + ' ㎡', REF.QY);
      }
      if (w) {
        var aW = areaByFn(props, FN_DORM_WORKER);
        var capW = w * 3.6, natW = w * 2.5;
        if (aW && aW > capW) {
          add('warn', '工人宿舍 ' + r(aW) + ' ㎡ > 企业手册控制值 ' + r(capW) + ' ㎡（3.6 ㎡/人）' +
            (aW >= natW ? '；仍满足 GB 50720 人均使用面积 ≥2.5 ㎡' : ''), REF.QY);
        } else if (aW) {
          add('ok', '工人宿舍 ' + r(aW) + ' ㎡ ≤ 企业手册控制值 ' + r(capW) + ' ㎡（3.6 ㎡/人）', REF.QY);
        }
        var aC = areaByFn(props, ['canteenWorker']);
        var needC = w * 0.25 * 0.8;
        if (aC && aC < needC) add('warn', '工人食堂就餐区 ' + r(aC) + ' ㎡ < 需求 ' + r(needC) + ' ㎡（25% 就餐、0.8 ㎡/人）', REF.QY);
        else if (aC) add('ok', '工人食堂就餐区 ' + r(aC) + ' ㎡ ≥ 需求 ' + r(needC) + ' ㎡', REF.QY);
      }
    }

    /* 12. 阶段专项提示：只提示本阶段通常需要的设施，不替代专项施工方案。
           工序搭接时，上一阶段设施尚未退场不应直接判为违规。 */
    var has = function (ids) { return countOf(props, ids) > 0; };
    var stageTip = function (text) { add('warn', '阶段提示：' + text, REF.QY); };
    if (stageKey === 'earth') {
      if (!has(['pit'])) stageTip('未画基坑/开挖边线，建议补充开挖深度、分层分段及坑边荷载控制范围');
      if (!has(['ramp'])) stageTip('未布置基坑坡道/马道，若采用坡道出土请补充宽度、坡度与承载要求');
      if (!has(['drain', 'sedPool'])) stageTip('建议形成坑顶截水、坑内排水、集水及三级沉淀系统');
    } else if (stageKey === 'support' || stageKey === 'pile') {
      if (!has(['pileRig'])) stageTip('未布置桩基/支护施工机械，请按实际桩型补充桩机行走与作业区域');
      if (stageKey === 'support' && !has(['cage', 'rebar'])) stageTip('支护桩施工通常需要钢筋笼加工及堆场，位置应靠近吊装区并避开孔口危险区');
      var wetRig = props.some(function (p) {
        return p.type === 'pileRig' && p.pr && p.pr.rig && p.pr.rig !== '静压桩机';
      });
      if (wetRig && !has(['mudPool'])) stageTip('旋挖/冲孔工艺如采用泥浆护壁，应布置泥浆池或分离设备并做防渗、防护');
    } else if (stageKey === 'structure') {
      if (!has(['hoist'])) stageTip('未布置施工电梯/物料提升机，请结合层数、垂直运输方案及后期幕墙施工复核');
      if (!has(['rebar', 'shed'])) stageTip('主体阶段请复核钢筋、模板、脚手架及砌体堆场是否满足塔吊覆盖和消防要求');
    } else if (stageKey === 'finish') {
      if (has(['rebar', 'shed', 'scaffold'])) stageTip('图中仍有钢筋/木工棚或脚手架；若已退场请删除，若工序搭接可保留并注明时间段');
      if (!has(['finishYard'])) stageTip('建议重新划分装修、幕墙及机电安装堆场，减少继续占用结构加工场地');
      if (!has(['refuse'])) stageTip('装饰阶段建议设置分类装修垃圾收集点并明确清运路线');
    } else if (stageKey === 'landscape') {
      if (has(['crane', 'hoist', 'shed'])) stageTip('塔吊、施工电梯和加工场如已退场请从本阶段图中移除；保留时应注明拆除/搬迁节点');
      if (!has(['nursery', 'finishYard'])) stageTip('室外园林阶段建议明确苗木、石材、管网及景观构件的卸货和堆放区');
    }
    return out;
  }

  function nameOf(x) {
    if (x && typeof x === 'object') {
      if (typeof Catalog !== 'undefined' && Catalog.titleOf) return Catalog.titleOf(x);
      x = x.type;
    }
    var ct = (typeof Catalog !== 'undefined' && Catalog.byId[x]) || null;
    return ct ? ct.name : x;
  }

  function summary(props) {
    return {
      office: r(areaByFn(props, FN_OFFICE)),
      dormStaff: r(areaByFn(props, FN_DORM_STAFF)),
      dormWorker: r(areaByFn(props, FN_DORM_WORKER)),
      canteen: r(areaByFn(props, FN_CANTEEN)),
      temp: r(areaByFn(props, FN_TEMP))
    };
  }

  return {
    REF: REF,
    kindOf: kindOf,
    needs: needs,
    check: check,
    summary: summary,
    areaOf: areaOf,
    countOf: countOf,
    rectOf: rectOf,
    gap: gap,
    pointInPoly: pointInPoly,
    polyArea: polyArea,
    buildingGroups: buildingGroups,
    buildRows: buildRows,
    rectCircleGap: rectCircleGap,
    segRectDist: segRectDist,
    GROUPS: { OFFICE: FN_OFFICE, DORM_STAFF: FN_DORM_STAFF, DORM_WORKER: FN_DORM_WORKER, CANTEEN: FN_CANTEEN, TEMP: FN_TEMP }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Standards;



