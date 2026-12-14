/* ============================================================
 * site-props.js — 施工生产、堆場、基坑及通用设施细化
 * 仅替换视觉 builder；不改变 catalog 尺寸、参数和统计。
 * ============================================================ */
(function () {
  'use strict';
  var K = VisualKit, C = K.C;
  var box = K.box, boxC = K.boxC, cyl = K.cyl;

  function padBase(g, w, d, color) {
    g.add(box(w, 0.1, d, color || 0x9b9b8d, 0, 0, 0));
  }

  function utilityRoom(kind) {
    return function (w, h, d) {
      var g = new THREE.Group();
      var wall = kind === 'power' ? 0xd9d8c9 : kind === 'pump' ? 0xdde1d8 : 0xd9cfba;
      var info = K ? null : null;
      g.add(box(w, h - 0.12, d, wall, 0, 0.12, 0));
      g.add(box(w + 0.12, 0.16, d + 0.12, C.roof, 0, h, 0));
      g.add(box(w + 0.04, 0.24, d + 0.04, 0x92998f, 0, 0.12, 0));
      var z = d / 2 + 0.04;
      K.doorOn(g, -w * 0.22, 0.2, z, Math.min(1.25, w * 0.35), 2.15,
        { color: kind === 'haz' ? 0x9a6b37 : 0x526f79, double: true, glass: false });
      if (kind === 'power') {
        K.sign(g, '配 电 室', Math.min(2.1, w * 0.65), 0.42, w * 0.12, 2.55, z + 0.04, { bg: '#385d70' });
        K.warningStrip(g, w * 0.8, 0, 0.55, z + 0.05);
        K.louverOn(g, w * 0.24, 1.75, z, 0.8, 0.8);
        // 柜顶绝缘子与电缆
        for (var i = 0; i < 3; i++) {
          cyl(0.07, 0.09, 0.28, 8, 0xb7b8a7, -w * 0.25 + i * 0.35, h + 0.16, 0);
        }
        g.add(boxC(w * 0.7, 0.55, 0.24, 0x667b80, w * 0.1, 0.85, -d / 2 - 0.2));
      } else if (kind === 'pump') {
        K.sign(g, '消 防 泵 房', Math.min(2.6, w * 0.7), 0.42, 0, 2.62, z + 0.04, { bg: '#9b4439' });
        K.louverOn(g, w * 0.28, 1.7, z, 1.1, 0.75);
        // 室外泵组、稳压罐和红色管道
        for (var p = 0; p < 2; p++) {
          var x = -w * 0.18 + p * 1.15;
          g.add(boxC(0.62, 0.55, 0.85, 0x4f7180, x, 0.55, d / 2 + 0.72));
          g.add(cyl(0.16, 0.16, 0.75, 10, 0xb84b3f, x + 0.48, 0.18, d / 2 + 0.72));
        }
        g.add(cyl(0.42, 0.42, 1.55, 14, 0xaeb9b6, w / 2 + 0.65, 0.1, 0));
        g.add(cyl(0.08, 0.08, w * 0.75, 8, 0xb84b3f, 0, 0.65, d / 2 + 0.75)).rotation.z = Math.PI / 2;
      } else {
        K.sign(g, '危化品库', Math.min(2.5, w * 0.7), 0.42, 0, 2.55, z + 0.04, { bg: '#a34836' });
        K.sign(g, '严禁烟火', 1.4, 0.32, 0, 2.1, z + 0.05, { bg: '#e7d7b4', fg: '#a33e32' });
        K.louverOn(g, w * 0.25, 1.7, z, 0.9, 0.65);
        K.warningStrip(g, w * 0.82, 0, 0.5, z + 0.05);
        // 防爆灯、围堰与灭火器
        g.add(boxC(0.42, 0.16, 0.2, 0xd7c17a, 0, 2.85, z + 0.1));
        g.add(box(w + 0.5, 0.18, d + 0.5, 0x9b8f75, 0, 0, 0));
        g.add(cyl(0.12, 0.12, 0.55, 8, 0xb84b3f, w / 2 - 0.3, 0.2, d / 2 + 0.5));
      }
      K.mergeStatic(g); return g;
    };
  }

  function shed(w, h, d, p) {
    var g = new THREE.Group();
    var bays = Math.max(2, Math.round(w / 4.5));
    padBase(g, w + 0.4, d + 0.3, 0xa6a596);
    var n = Math.max(2, bays);
    for (var i = 0; i <= n; i++) {
      var x = -w / 2 + w * i / n;
      [-1, 1].forEach(function (s) {
        var z = s * (d / 2 - 0.12);
        g.add(box(0.14, h - 0.35, 0.14, 0x326783, x, 0.1, z));
        g.add(boxC(0.28, 0.12, 0.28, 0x9ba4a1, x, 0.18, z));
      });
      // 横向屋架与斜撑
      g.add(boxC(0.12, 0.16, d, 0x416f83, x, h - 0.42, 0));
      [-1, 1].forEach(function (s) {
        var brace = box(0.08, 1.6, 0.08, 0x6f858b, x + 0.45, h - 1.25, s * (d / 2 - 0.12));
        brace.rotation.z = s * 0.55; g.add(brace);
      });
    }
    // 双层防砸顶：上下两层彩钢板及中间檩条
    g.add(box(w + 0.45, 0.1, d + 0.4, 0x3d718b, 0, h - 0.12, 0));
    g.add(box(w + 0.35, 0.08, d + 0.3, 0x7894a0, 0, h - 0.62, 0));
    for (var r = 0; r < Math.ceil(w / 1.1); r++) {
      g.add(box(0.035, 0.05, d + 0.38, 0x9bb2b9, -w / 2 + r * 1.1, h - 0.01, 0));
    }
    K.sign(g, '钢筋加工棚', Math.min(4.2, w * 0.5), 0.48, 0, h - 0.85, d / 2 + 0.08, { bg: '#28546b' });
    K.warningStrip(g, w, 0, 0.28, d / 2 + 0.08);
    // 操作台、切断机、弯曲机及半成品
    var tableN = Math.max(1, Math.floor(w / 5));
    for (var t = 0; t < tableN; t++) {
      var tx = -w * 0.32 + t * Math.min(4.5, w * 0.3);
      g.add(box(2.2, 0.12, 0.85, 0x8b7657, tx, 0.82, 0.35));
      [-0.9, 0.9].forEach(function (sx) { g.add(box(0.08, 0.8, 0.7, 0x596a69, tx + sx, 0.08, 0.35)); });
      g.add(boxC(0.65, 0.65, 0.65, 0x4c7480, tx + 1.45, 0.55, -0.65));
      g.add(cyl(0.28, 0.28, 0.16, 12, 0x6d7775, tx + 1.45, 1.18, -0.65));
      for (var b = 0; b < 4; b++) g.add(cyl(0.025, 0.025, 2.4, 5, 0x8c765b, tx - 0.4, 0.96 + b * 0.07, 0.35)).rotation.z = Math.PI / 2;
    }
    K.mergeStatic(g); return g;
  }

  function passage(w, h, d) {
    var g = new THREE.Group();
    for (var i = 0; i <= 3; i++) {
      var x = -w / 2 + w * i / 3;
      [-1, 1].forEach(function (s) {
        g.add(box(0.12, h, 0.12, 0x326783, x, 0, s * d / 2));
      });
      g.add(boxC(0.12, 0.14, d, 0x326783, x, h - 0.2, 0));
    }
    g.add(box(w + 0.2, 0.12, d + 0.25, 0x3d718b, 0, h - 0.05, 0));
    g.add(box(w + 0.1, 0.08, d + 0.15, 0x8aa0a6, 0, h - 0.55, 0));
    K.railingX(g, -w / 2, w / 2, 0.1, -d / 2, 1.1, 0x789097);
    K.sign(g, '安全通道', 2.4, 0.42, 0, h - 0.75, d / 2 + 0.08, { bg: '#2f6882' });
    K.mergeStatic(g); return g;
  }

  function fenceLine(g, w, d, h) {
    var n = Math.max(2, Math.round(w / 2));
    for (var i = 0; i <= n; i++) {
      var x = -w / 2 + w * i / n;
      g.add(box(0.07, h, 0.07, 0x596d72, x, 0, -d / 2));
    }
    g.add(boxC(w, 0.05, 0.05, 0x596d72, 0, h * 0.35, -d / 2));
    g.add(boxC(w, 0.05, 0.05, 0x596d72, 0, h * 0.85, -d / 2));
  }

  function rebar(w, h, d, p) {
    if (p && p.type === 'cage') return cage(w, h, d);
    var g = new THREE.Group();
    padBase(g, w, d, 0xa39d8d);
    fenceLine(g, w, d, 1.35);
    var rows = Math.max(1, Math.floor(d / 1.15));
    var packs = Math.max(2, Math.floor(w / 3));
    for (var r = 0; r < rows; r++) {
      var z = -d / 2 + (r + 0.65) * d / rows;
      for (var i = 0; i < packs; i++) {
        var x = -w / 2 + (i + 0.5) * w / packs;
        var len = Math.min(w / packs * 0.8, 10);
        [-0.65, 0.65].forEach(function (sx) { g.add(box(0.16, 0.16, 0.85, 0x76634b, x + sx, 0.12, z)); });
        for (var layer = 0; layer < 3; layer++) {
          for (var j = 0; j < 5; j++) {
            var rod = cyl(0.035, 0.035, len, 5, layer ? 0x765f49 : 0x8a7257,
              x, 0.32 + layer * 0.12, z - 0.26 + j * 0.12);
            rod.rotation.z = Math.PI / 2;
          }
        }
        // 分规格牌
        K.sign(g, '钢筋', 0.55, 0.3, x - len * 0.35, 0.65, z + 0.4,
          { bg: '#e6e1ce', fg: '#4c4a3e', border: true });
      }
    }
    K.mergeStatic(g); return g;
  }

  function cage(w, h, d) {
    var g = new THREE.Group();
    padBase(g, w, d, 0xa39d8d);
    var n = Math.max(2, Math.floor(d / 1.5));
    var len = Math.max(2, w * 0.82);
    for (var r = 0; r < n; r++) {
      var z = -d / 2 + (r + 0.5) * d / n;
      g.add(box(0.18, 0.18, 0.8, 0x75614a, 0, 0.12, z - 0.65));
      g.add(box(0.18, 0.18, 0.8, 0x75614a, 0, 0.12, z + 0.65));
      var ringN = 7;
      for (var i = 0; i < ringN; i++) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(0.58, d / n * 0.32), 0.035, 5, 14),
          Scene3D.mat(0x80684e));
        ring.rotation.y = Math.PI / 2;
        ring.position.set(-len / 2 + len * i / (ringN - 1), 0.75, z);
        g.add(ring);
      }
      for (var j = 0; j < 6; j++) {
        var a = j / 6 * Math.PI * 2;
        var rod = cyl(0.028, 0.028, len, 5, 0x8d7456,
          0, 0.75 + Math.sin(a) * 0.5, z + Math.cos(a) * 0.5);
        rod.rotation.z = Math.PI / 2;
      }
    }
    K.mergeStatic(g); return g;
  }

  function brick(w, h, d) {
    var g = new THREE.Group();
    padBase(g, w, d, 0xa79d8b);
    var nx = Math.max(1, Math.floor(w / 1.5)), nz = Math.max(1, Math.floor(d / 1.2));
    for (var ix = 0; ix < nx; ix++) for (var iz = 0; iz < nz; iz++) {
      var x = -w / 2 + (ix + 0.5) * w / nx, z = -d / 2 + (iz + 0.5) * d / nz;
      g.add(box(1.25, 0.12, 0.9, 0x766b58, x, 0.08, z));
      var layers = Math.max(3, Math.min(9, Math.round(h / 0.18)));
      for (var l = 0; l < layers; l++) {
        g.add(box(1.12, 0.14, 0.78, l % 2 ? 0xa86f50 : 0xb57b58, x, 0.22 + l * 0.16, z));
        // 砖缝以少量深色线条表达，避免逐砖建模
        for (var line = 0; line < 3; line++) {
          g.add(boxC(1.13, 0.018, 0.018, 0x8d5e47, x, 0.28 + l * 0.16, z - 0.26 + line * 0.25));
        }
      }
    }
    K.mergeStatic(g); return g;
  }

  function aggregate(w, h, d) {
    var g = new THREE.Group();
    padBase(g, w, d, 0x99927f);
    var bins = 2, bw = w / bins;
    for (var i = 0; i <= bins; i++) {
      g.add(box(0.24, 1.6, d, 0x9c9b8d, -w / 2 + i * bw, 0.1, 0));
    }
    g.add(box(w, 1.4, 0.24, 0x9c9b8d, 0, 0.1, -d / 2));
    var colors = [0xb2a17d, 0x8f9288];
    for (var b = 0; b < bins; b++) {
      var cx = -w / 2 + bw * (b + 0.5);
      var pile = new THREE.Mesh(new THREE.ConeGeometry(Math.min(bw, d) * 0.42, Math.min(h, 2.2), 4),
        Scene3D.mat(colors[b], { roughness: 1 }));
      pile.rotation.y = Math.PI / 4;
      pile.scale.z = d / bw * 0.8;
      pile.position.set(cx, 0.15 + Math.min(h, 2.2) / 2, 0.3);
      g.add(pile);
      K.sign(g, b ? '石子' : '中砂', 0.8, 0.34, cx, 1.05, d / 2 + 0.15,
        { bg: '#e5dfcb', fg: '#535044' });
    }
    K.mergeStatic(g); return g;
  }

  function precast(w, h, d) {
    var g = new THREE.Group();
    padBase(g, w, d, 0xa4a397);
    var n = Math.max(2, Math.floor(w / 3));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + (i + 0.5) * w / n;
      [-0.65, 0.65].forEach(function (s) { g.add(box(0.24, 0.24, d * 0.8, 0x746b59, x, 0.12, s)); });
      for (var l = 0; l < 3; l++) {
        g.add(box(Math.min(2.6, w / n * 0.8), 0.28, d * 0.72, 0xb9b9ad, x, 0.42 + l * 0.34, 0));
        // 吊环
        [-0.7, 0.7].forEach(function (sx) {
          var ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 5, 10), Scene3D.mat(0x68716f));
          ring.position.set(x + sx, 0.59 + l * 0.34, 0); g.add(ring);
        });
      }
    }
    K.mergeStatic(g); return g;
  }

  function pit(w, h, d) {
    var g = new THREE.Group();
    var depth = Math.max(1.5, h || 5);
    g.add(box(w, 0.12, d, 0x766852, 0, -depth, 0));
    g.add(box(w, depth, 0.25, 0x8a775c, 0, -depth, -d / 2));
    g.add(box(w, depth, 0.25, 0x948064, 0, -depth, d / 2));
    g.add(box(0.25, depth, d, 0x87745a, -w / 2, -depth, 0));
    g.add(box(0.25, depth, d, 0x87745a, w / 2, -depth, 0));
    // 坑边定型化护栏与踢脚板，保留一个出土口
    var segments = Math.max(4, Math.round(w / 3));
    for (var i = 0; i <= segments; i++) {
      var x = -w / 2 + w * i / segments;
      if (Math.abs(x) < 2.2) continue;
      g.add(box(0.07, 1.25, 0.07, 0xc2a44d, x, 0, d / 2 + 0.25));
      g.add(boxC(w / segments, 0.06, 0.06, 0xc2a44d, x + w / segments / 2, 1.15, d / 2 + 0.25));
      g.add(boxC(w / segments, 0.06, 0.06, 0xc2a44d, x + w / segments / 2, 0.62, d / 2 + 0.25));
      g.add(box(w / segments, 0.18, 0.05, 0x8b743c, x + w / segments / 2, 0.05, d / 2 + 0.25));
    }
    // 上下爬梯
    var lx = -w / 2 + 1.2, lz = -d / 2 + 0.7;
    [-0.3, 0.3].forEach(function (sx) { g.add(box(0.05, depth + 1.1, 0.05, 0x667579, lx + sx, -depth, lz)); });
    for (var r = 0; r < Math.floor(depth / 0.32); r++) {
      g.add(boxC(0.65, 0.035, 0.035, 0x879498, lx, -depth + 0.25 + r * 0.32, lz));
    }
    K.sign(g, '基坑临边  禁止靠近', 2.8, 0.38, w * 0.22, 0.85, d / 2 + 0.32,
      { bg: '#d0ad45', fg: '#343329' });
    K.mergeStatic(g); return g;
  }

  function tank(w, h, d, p) {
    var g = new THREE.Group();
    var stages = p && p.pr && p.pr.stages || Math.max(2, Math.round(w / 2));
    padBase(g, w + 0.2, d + 0.2, 0x9b9d91);
    g.add(box(w, 0.12, d, 0x536a70, 0, 0.08, 0));
    for (var i = 0; i <= stages; i++) {
      var x = -w / 2 + w * i / stages;
      g.add(box(0.16, 1.1, d + 0.12, 0xa6aaa0, x, 0.12, 0));
    }
    g.add(box(w, 0.85, 0.14, 0xa6aaa0, 0, 0.12, -d / 2));
    g.add(box(w, 0.45, 0.12, 0x969e96, 0, 0.12, d / 2));
    for (var s = 0; s < stages; s++) {
      var cx = -w / 2 + w * (s + 0.5) / stages;
      g.add(box(w / stages - 0.18, 0.035, d - 0.25, s === stages - 1 ? 0x668b88 : 0x61777b, cx, 0.18, 0));
      K.sign(g, s === stages - 1 ? '清水' : '沉淀' + (s + 1), 0.85, 0.28, cx, 0.75, d / 2 + 0.1,
        { bg: '#e4e3d5', fg: '#42565a' });
    }
    // 进排水管与溢流口
    g.add(cyl(0.09, 0.09, w + 0.8, 8, 0x657a80, 0, 0.55, -d / 2 - 0.22)).rotation.z = Math.PI / 2;
    if (p && p.type === 'mudPool') {
      var rig = boxC(1.0, 1.0, 1.0, 0x506d75, w / 2 + 0.8, 0.7, 0);
      g.add(rig);
      g.add(cyl(0.32, 0.32, 1.4, 12, 0x788b8c, w / 2 + 0.8, 1.2, 0));
    }
    K.mergeStatic(g); return g;
  }

  function washout(w, h, d) {
    var g = new THREE.Group();
    padBase(g, w, d, 0x929b96);
    g.add(box(w * 0.72, 0.1, d * 0.72, 0x4e6469, -w * 0.08, 0.08, 0));
    // 洗轮机格栅和两侧喷头
    for (var i = 0; i < Math.floor(w / 0.45); i++) {
      g.add(box(0.08, 0.08, d * 0.66, 0x879694, -w * 0.4 + i * 0.45, 0.2, 0));
    }
    [-1, 1].forEach(function (s) {
      var z = s * d * 0.38;
      g.add(box(w * 0.75, 0.16, 0.16, 0x526f78, -w * 0.08, 0.25, z));
      for (var j = 0; j < 6; j++) {
        g.add(cyl(0.035, 0.05, 0.22, 6, 0xb3c3c2, -w * 0.38 + j * 0.8, 0.4, z));
      }
    });
    // 沉淀池和高压水枪
    g.add(boxC(1.4, 0.8, 1.1, 0x6f8587, w / 2 - 0.5, 0.5, -d * 0.3));
    g.add(cyl(0.05, 0.05, 1.4, 6, 0x536b72, w / 2 - 0.3, 0.8, d * 0.35));
    K.sign(g, '车辆冲洗', 1.5, 0.32, -w * 0.12, 0.65, d / 2 + 0.08,
      { bg: '#315f70', fg: '#f0f2e9' });
    K.mergeStatic(g); return g;
  }

  function weighbridge(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.22, d, 0x6f7b7d, 0, 0, 0));
    g.add(box(w - 0.3, 0.08, d - 0.25, 0x9aa5a4, 0, 0.22, 0));
    for (var i = 0; i < 12; i++) {
      g.add(box(0.04, 0.025, d - 0.35, 0x737f80, -w / 2 + 0.6 + i * (w - 1.2) / 11, 0.31, 0));
    }
    // 两端引坡
    [-1, 1].forEach(function (s) {
      var ramp = box(1.5, 0.12, d, 0x899391, s * (w / 2 + 0.7), 0.02, 0);
      ramp.rotation.z = s * 0.08; g.add(ramp);
    });
    // 称重仪表房/立柱
    g.add(boxC(0.55, 1.1, 0.42, 0xd6d8cd, w * 0.28, 0.85, d / 2 + 0.55));
    g.add(boxC(0.4, 0.25, 0.03, 0x263d42, w * 0.28, 1.12, d / 2 + 0.78));
    K.sign(g, '100 t', 0.42, 0.16, w * 0.28, 1.12, d / 2 + 0.8,
      { bg: '#1d3035', fg: '#8fe0a2', border: false });
    K.mergeStatic(g); return g;
  }

  function firepoint(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.08, d, 0x8e8f82, 0, 0, 0));
    g.add(box(w, 1.35, 0.08, 0xa8483c, 0, 0.08, -d / 2));
    K.sign(g, '消防器材点', w * 0.82, 0.3, 0, 1.15, -d / 2 + 0.06, { bg: '#a8483c' });
    for (var i = 0; i < 2; i++) {
      var x = -w * 0.22 + i * w * 0.32;
      g.add(cyl(0.12, 0.14, 0.62, 10, 0xc34f40, x, 0.15, 0.05));
      g.add(boxC(0.1, 0.12, 0.1, 0x4f5653, x, 0.82, 0.05));
      g.add(boxC(0.2, 0.04, 0.04, 0x3e4948, x + 0.08, 0.88, 0.05));
    }
    K.mergeStatic(g); return g;
  }

  function gate(w, h, d) {
    var g = new THREE.Group();
    [-1, 1].forEach(function (s) {
      var x = s * w * 0.43;
      g.add(box(0.42, h, 0.42, 0x315f78, x, 0, 0));
      g.add(boxC(0.58, 0.18, 0.58, 0xd4d6cb, x, 0.18, 0));
    });
    g.add(box(w * 0.95, 0.65, 0.32, 0x315f78, 0, h - 0.75, 0));
    K.sign(g, '中国建筑', w * 0.55, 0.44, 0, h - 0.42, 0.18, { bg: '#28536b' });
    // 伸缩门与实名制闸机
    var gateW = w * 0.55;
    for (var i = 0; i <= 8; i++) {
      var x = -gateW / 2 + gateW * i / 8;
      g.add(box(0.045, 1.25, 0.045, 0xaab7b8, x, 0.1, 0.15));
      if (i < 8) {
        var diag = box(0.035, 1.55, 0.035, 0x7f9297, x + gateW / 16, 0.35, 0.15);
        diag.rotation.z = i % 2 ? 0.65 : -0.65; g.add(diag);
      }
    }
    for (var t = 0; t < 3; t++) {
      g.add(boxC(0.34, 1.0, 0.9, 0x4f7380, w * 0.25 + t * 0.42, 0.65, d + 0.2));
      g.add(boxC(0.26, 0.18, 0.03, 0x263f46, w * 0.25 + t * 0.42, 0.95, d + 0.67));
    }
    K.mergeStatic(g); return g;
  }

  function flag(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.35, d, 0xb7b4a5, 0, 0, 0));
    g.add(box(w * 0.86, 0.12, d * 0.8, 0xd0cbbd, 0, 0.35, 0));
    for (var i = 0; i < 3; i++) {
      var x = -w * 0.28 + i * w * 0.28;
      var height = i === 1 ? 12 : 9;
      g.add(cyl(0.045, 0.065, height, 10, 0xc3c9c6, x, 0.45, 0, { metalness: 0.65 }));
      var shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(1.55, -0.38); shape.lineTo(0, -0.85); shape.lineTo(0, 0);
      var flagMesh = new THREE.Mesh(new THREE.ShapeGeometry(shape),
        Scene3D.mat(i === 1 ? 0xb74235 : 0x315f78, { side: THREE.DoubleSide }));
      flagMesh.position.set(x + 0.05, 0.45 + height - 0.35, 0);
      g.add(flagMesh);
    }
    K.mergeStatic(g); return g;
  }

  function green(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.12, d, 0x657456, 0, 0, 0));
    var n = Math.max(1, Math.floor(w / 1.5));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + (i + 0.5) * w / n;
      g.add(cyl(0.07, 0.1, h * 0.45, 7, 0x6c5439, x, 0.1, 0));
      var crown = new THREE.Mesh(new THREE.IcosahedronGeometry(Math.min(w / n, d) * 0.42, 1),
        Scene3D.mat(i % 2 ? 0x6f8b55 : 0x7d965e, { roughness: 1 }));
      crown.position.set(x, h * 0.62, 0); crown.scale.y = 1.15; g.add(crown);
    }
    K.mergeStatic(g); return g;
  }

  function sport(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.08, d, 0x637b62, 0, 0, 0));
    var lineMat = new THREE.LineBasicMaterial({ color: 0xe6e7d9 });
    var pts = [];
    function seg(x1, z1, x2, z2) { pts.push(new THREE.Vector3(x1, 0.09, z1), new THREE.Vector3(x2, 0.09, z2)); }
    seg(-w/2+1, -d/2+1, w/2-1, -d/2+1); seg(w/2-1, -d/2+1, w/2-1, d/2-1);
    seg(w/2-1, d/2-1, -w/2+1, d/2-1); seg(-w/2+1, d/2-1, -w/2+1, -d/2+1);
    seg(0, -d/2+1, 0, d/2-1);
    var circle=[]; for(var i=0;i<=40;i++){var a=i/40*Math.PI*2;circle.push(new THREE.Vector3(Math.cos(a)*1.8,.09,Math.sin(a)*1.8));}
    var cg=new THREE.BufferGeometry().setFromPoints(circle); g.add(new THREE.Line(cg,lineMat));
    [-1,1].forEach(function(s){
      var x=s*(w/2-1);
      seg(x, -2.5, x-s*4.5, -2.5); seg(x-s*4.5,-2.5,x-s*4.5,2.5); seg(x-s*4.5,2.5,x,2.5);
      var bx=s*(w/2-1.35);
      g.add(box(0.12,3.2,0.12,0x596d72,bx,0.1,0));
      g.add(boxC(1.8,1.05,0.08,0xdde2d8,bx-s*0.45,2.55,0));
      var rim=new THREE.Mesh(new THREE.TorusGeometry(0.23,0.025,6,16),Scene3D.mat(0xc07842));
      rim.rotation.x=Math.PI/2; rim.position.set(bx-s*0.75,2.05,0); g.add(rim);
    });
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),lineMat));
    K.mergeStatic(g); return g;
  }

  function drying(w, h, d) {
    var g = new THREE.Group();
    padBase(g, w, d, 0xa6a596);
    for (var i = 0; i <= 2; i++) {
      var x = -w / 2 + w * i / 2;
      [-1, 1].forEach(function (s) { g.add(box(0.09, h, 0.09, 0x667b78, x, 0, s * d / 2)); });
    }
    g.add(box(w + 0.15, 0.1, d + 0.15, 0x7e9690, 0, h, 0));
    for (var r = 0; r < 4; r++) {
      var z = -d / 2 + (r + 0.5) * d / 4;
      g.add(cyl(0.025, 0.025, w - 0.3, 6, 0xb7c2bc, 0, h - 0.35, z)).rotation.z = Math.PI / 2;
      for (var c = 0; c < 4; c++) {
        var cx = -w * 0.35 + c * w * 0.22;
        var colors = [0x7393a5, 0xc2b28d, 0x9c8d9c, 0x879b78];
        g.add(box(0.48, 0.65 + (c % 2) * 0.18, 0.035, colors[(r + c) % 4], cx, h - 1.15, z));
      }
    }
    K.sign(g, '晾衣区', 1.4, 0.3, 0, h - 0.45, d / 2 + 0.08, { bg: '#58756c' });
    K.mergeStatic(g); return g;
  }

  function parking(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.08, d, 0x858d87, 0, 0, 0));
    var line = new THREE.LineBasicMaterial({ color: 0xe8e7d8 });
    var pts = [new THREE.Vector3(-w/2+0.2,.1,-d/2+0.15), new THREE.Vector3(-w/2+0.2,.1,d/2-0.15),
      new THREE.Vector3(w/2-0.2,.1,-d/2+0.15), new THREE.Vector3(w/2-0.2,.1,d/2-0.15)];
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), line));
    // 一辆紧凑型轿车，按车位方向停放
    var car = new THREE.Group();
    car.add(boxC(1.85, 0.55, 4.15, 0xd6d8d1, 0, 0.55, 0));
    car.add(boxC(1.55, 0.55, 2.2, 0x6f8e9a, 0, 1.02, -0.15, { metalness: 0.25 }));
    car.add(boxC(1.45, 0.12, 1.9, 0xc6ccc8, 0, 1.32, -0.15));
    [-1,1].forEach(function(sx){[-1.35,1.35].forEach(function(z){
      var wheel=new THREE.Mesh(new THREE.CylinderGeometry(.32,.32,.2,12),Scene3D.mat(0x303839));
      wheel.rotation.z=Math.PI/2; wheel.position.set(sx*.96,.35,z); car.add(wheel);
    });});
    car.rotation.y = Math.PI / 2;
    car.position.y = 0.08; g.add(car);
    K.mergeStatic(g); return g;
  }

  function finishYard(w, h, d, p) {
    var g = new THREE.Group();
    padBase(g, w, d, 0xa5a193);
    var use = p && p.pr && p.pr.use || '装修材料';
    var n = Math.max(2, Math.min(4, Math.floor(w / 3)));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + (i + .5) * w / n;
      var z = (i % 2 ? 1 : -1) * d * .16;
      // 货架立柱和横梁
      [-0.9,0.9].forEach(function(sx){[-0.55,0.55].forEach(function(sz){
        g.add(box(.07,1.5,.07,0x617477,x+sx,.1,z+sz));
      });});
      [0.35,1.2].forEach(function(y){g.add(box(2.0,.08,1.25,0x7d8985,x,y,z));});
      for (var j=0;j<4;j++) {
        var col = use === '幕墙材料' ? 0x718e98 : use === '机电安装' ? 0x7c8b72 : 0xb2a184;
        g.add(box(1.75,0.12,0.22,col,x,0.5+j*.19,z-.38+j*.25));
      }
      K.sign(g, use, 1.35, .28, x, 1.72, z+d*.18, { bg:'#e5e1d2', fg:'#4c5550' });
    }
    K.mergeStatic(g); return g;
  }

  function basement(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, .08, d, 0x8f968d, 0, .01, 0));
    g.add(box(w - .5, .035, d - .5, 0x777f79, 0, .09, 0));
    var pts = [];
    function line(x1,z1,x2,z2){pts.push(new THREE.Vector3(x1,.16,z1),new THREE.Vector3(x2,.16,z2));}
    line(-w/2,-d/2,w/2,-d/2); line(w/2,-d/2,w/2,d/2);
    line(w/2,d/2,-w/2,d/2); line(-w/2,d/2,-w/2,-d/2);
    line(-w/2,0,w/2,0);
    for(var x=-w/2+2;x<w/2;x+=3){line(x,-d/2+.4,x,d/2-.4);}
    var geo=new THREE.BufferGeometry().setFromPoints(pts);
    g.add(new THREE.LineSegments(geo,new THREE.LineDashedMaterial({color:0xd8b45c,dashSize:1.1,gapSize:.55})));
    g.children[g.children.length-1].computeLineDistances();
    K.sign(g,'地下室结构边线 / 后浇带',Math.min(5,w*.45),.4,-w*.1,.35,d/2+.12,{bg:'#6d6246'});
    K.mergeStatic(g); return g;
  }

  function scaffold(w, h, d) {
    var g = new THREE.Group();
    var levels=Math.max(1,Math.round(h/1.8)), bays=Math.max(2,Math.round(w/2));
    var points=[];
    function ln(x1,y1,z1,x2,y2,z2){points.push(new THREE.Vector3(x1,y1,z1),new THREE.Vector3(x2,y2,z2));}
    for(var i=0;i<=bays;i++){
      var x=-w/2+w*i/bays;
      [-1,1].forEach(function(s){ln(x,0,s*d/2,x,h,s*d/2);});
      for(var f=0;f<=levels;f++){
        var y=f*h/levels;
        ln(x,y,-d/2,x,y,d/2);
        if(i<bays){
          var x2=-w/2+w*(i+1)/bays;
          [-1,1].forEach(function(s){
            ln(x,y,s*d/2,x2,y,s*d/2);
            if(f<levels) ln(x,y,s*d/2,x2,y+h/levels,s*d/2);
          });
        }
      }
    }
    var lines=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({color:0x8e9b83,transparent:true,opacity:.82}));
    g.add(lines);
    for(var k=1;k<=levels;k++){
      if(k%2===0) g.add(box(w,.08,d,0x8b8065,0,k*h/levels-.08,0));
    }
    K.sign(g,'外脚手架',2.2,.38,0,Math.min(h-1,3),d/2+.1,{bg:'#596b50'});
    return g;
  }

  Scene3D.extend({
    basement: basement,
    scaffold: scaffold,
    drying: drying,
    parking: parking,
    finishYard: finishYard,
    powerRoom: utilityRoom('power'),
    pumpRoom: utilityRoom('pump'),
    hazStore: utilityRoom('haz'),
    shed: shed,
    passage: passage,
    rebar: rebar,
    cage: cage,
    brick: brick,
    aggregate: aggregate,
    precast: precast,
    pit: pit,
    tank: tank,
    sedPool: tank,
    mudPool: tank,
    washout: washout,
    washPlatform: washout,
    weighbridge: weighbridge,
    firepoint: firepoint,
    gate: gate,
    flag: flag,
    green: green,
    sport: sport
  });
})();
