/* ============================================================
 * architecture.js — 办公、生活及配套房屋外观
 * 保留构件尺寸/参数；只增强几何与识别细节。
 * ============================================================ */
(function () {
  'use strict';
  var K = VisualKit, C = K.C;
  var box = K.box, boxC = K.boxC, cyl = K.cyl;

  function frontZ(d) { return d / 2 + 0.045; }

  function shell(g, w, d, h, opt) {
    opt = opt || {};
    var floors = Math.max(1, opt.floors || Math.round(h / 3));
    var fh = h / floors;
    var wall = opt.wall || C.wall;
    var struct = opt.struct || 'box';
    g.add(box(w + 0.16, 0.2, d + 0.16, C.plinth, 0, 0, 0));
    g.add(box(w, h - 0.16, d, wall, 0, 0.18, 0));
    // 外墙底部深色踢脚、层间线与立柱
    g.add(box(w + 0.04, 0.28, d + 0.04, 0x9ca39b, 0, 0.18, 0));
    var fz = frontZ(d), bz = -d / 2 - 0.045;
    for (var f = 1; f < floors; f++) {
      g.add(box(w + 0.12, 0.12, d + 0.12, C.blue, 0, f * 3 - 0.05, 0));
    }
    var bays = Math.max(1, Math.round(w / (struct === 'panel' ? 3.6 : 3)));
    for (var i = 0; i <= bays; i++) {
      var x = -w / 2 + w * i / bays;
      g.add(box(0.085, h, 0.1, struct === 'panel' ? C.white : C.blueDark, x, 0.18, fz));
      g.add(box(0.085, h, 0.1, struct === 'panel' ? C.white : C.blueDark, x, 0.18, bz));
    }
    // 箱式房的模块横梁；板房的竖向彩钢板压纹
    if (struct === 'panel') {
      for (var k = 1; k < Math.floor(w / 0.55); k++) {
        var xx = -w / 2 + k * 0.55;
        g.add(box(0.022, h - 0.42, 0.028, 0xcfd3c9, xx, 0.36, d / 2 + 0.018));
      }
      for (var s = -1; s <= 1; s += 2) {
        g.add(box(0.1, h, 0.1, C.white, s * (w / 2 - 0.04), 0.18, 0));
      }
    } else {
      g.add(box(w + 0.08, 0.12, 0.11, C.blue, 0, h - 0.18, fz));
      g.add(box(w + 0.08, 0.12, 0.11, C.blue, 0, 0.32, fz));
      // 箱式房角件
      [-1, 1].forEach(function (sx) {
        [0.3, h - 0.32].forEach(function (yy) {
          g.add(boxC(0.18, 0.18, 0.16, 0xd4d8d1, sx * (w / 2 - 0.06), yy, fz + 0.02));
        });
      });
    }
    if (opt.roof === 'gable') K.gableRoof(g, w, d, h, opt.rise || 1.1, opt.roofColor || C.roof);
    else K.flatRoof(g, w, d, h, opt.roofColor);
    // 落水管
    [-1, 1].forEach(function (sx) {
      g.add(K.cyl(0.045, 0.045, h, 6, C.metal, sx * (w / 2 - 0.18), 0.2, -d / 2 - 0.12));
    });
    return { floors: floors, fh: fh, bays: bays, fz: fz };
  }

  function frontWindows(g, w, d, h, info, opt) {
    opt = opt || {};
    var floors = info.floors, bays = info.bays, fz = info.fz;
    var doorBay = opt.doorBay == null ? Math.floor(bays / 2) : opt.doorBay;
    for (var f = 0; f < floors; f++) {
      var base = f * 3;
      for (var i = 0; i < bays; i++) {
        var x = -w / 2 + w * (i + 0.5) / bays;
        var bayW = w / bays;
        var ww = Math.min(opt.wide ? 2.15 : 1.55, bayW * 0.64);
        if (f === 0 && i === doorBay && opt.door !== false) {
          K.doorOn(g, x, base + 0.2, fz, Math.min(1.18, bayW * 0.58), 2.12,
            { glass: opt.glassDoor !== false, double: true, color: opt.doorColor });
        } else {
          K.windowOn(g, x, base + (opt.high ? 2.15 : 1.65), fz,
            ww, opt.high ? 0.55 : (opt.wide ? 1.75 : 1.35),
            { frosted: opt.frosted, sill: !opt.high });
        }
      }
    }
    // 背面窗（高窗房间只开背面高窗）
    for (var bf = 0; bf < floors; bf++) {
      for (var j = 0; j < bays; j++) {
        var bx = -w / 2 + w * (j + 0.5) / bays;
        K.windowOn(g, bx, bf * 3 + (opt.high ? 2.15 : 1.65), -d / 2 - 0.055,
          Math.min(1.45, w / bays * 0.6), opt.high ? 0.5 : 1.25,
          { rot: Math.PI, frosted: opt.frosted, sill: !opt.high });
      }
    }
    if (d >= 4.5) {
      [-1, 1].forEach(function (side) {
        K.windowOn(g, side * (w / 2 + 0.05), 1.65, 0, Math.min(1.5, d * 0.35), 1.25,
          { rot: side * Math.PI / 2 });
      });
    }
  }

  function entrance(g, w, d, text, opt) {
    opt = opt || {};
    var z = frontZ(d);
    if (text) K.sign(g, text, Math.min(opt.signW || 2.8, w * 0.66), opt.signH || 0.42,
      opt.signX || 0, opt.signY || 2.62, z + 0.035,
      { bg: opt.bg || '#244b61', fg: opt.fg || '#f4f1e6' });
    if (opt.canopy !== false) {
      K.canopy(g, Math.min(3.4, w * 0.55), 1.25, opt.doorX || 0, 2.38, d / 2 + 0.6, opt.canopyColor || C.blue);
      box(0.08, 2.2, 0.08, C.blueDark, (opt.doorX || 0) + Math.min(1.5, w * 0.25), 0.2, d / 2 + 1.12);
    }
    // 门前两步台阶
    box(Math.min(2.4, w * 0.5), 0.12, 0.7, 0xa8aea7, opt.doorX || 0, 0.02, d / 2 + 0.36);
    box(Math.min(2.0, w * 0.44), 0.12, 0.42, 0xb9bdb5, opt.doorX || 0, 0.14, d / 2 + 0.2);
  }

  function roofEquipment(g, w, d, h, count) {
    count = Math.min(count || 1, 3);
    for (var i = 0; i < count; i++) {
      var x = -w * 0.28 + i * Math.min(3.2, w * 0.28);
      g.add(boxC(0.65, 0.45, 0.65, 0x9ca6a5, x, h + 0.45, -d * 0.2));
      K.louverOn(g, x, h + 0.45, -d * 0.2 + 0.34, 0.48, 0.3, 0);
    }
  }

  function office(w, h, d, p) {
    var g = new THREE.Group(), floors = Math.max(1, Math.round(h / 3));
    var info = shell(g, w, d, h, { floors: floors, struct: 'box', wall: 0xdedfd5 });
    frontWindows(g, w, d, h, info, { wide: true, glassDoor: true, doorBay: Math.floor(info.bays / 2) });
    entrance(g, w, d, '项目办公区', { glassDoor: true });
    if (floors > 1) {
      K.externalGallery(g, w, d, floors);
      if (w >= 9) K.stairs(g, w, d, floors);
    }
    var n = Math.min(5, Math.floor(w / 4));
    for (var i = 0; i < n; i++) K.ac(g, -w / 2 + 2 + i * 3.2, 2.85, d / 2 + 0.16);
    roofEquipment(g, w, d, h, 2);
    K.mergeStatic(g);
    return g;
  }

  function meet(w, h, d, p) {
    var g = new THREE.Group();
    var info = shell(g, w, d, h, { wall: 0xe5e2d5 });
    frontWindows(g, w, d, h, info, { wide: true, doorBay: 0 });
    entrance(g, w, d, '会议室', { doorX: -w / 2 + w / info.bays / 2, signX: 0.4, canopy: false });
    K.ac(g, w * 0.28, 2.5, d / 2 + 0.16);
    K.mergeStatic(g); return g;
  }

  function cabinX(w, h, d, p) {
    var use = p.pr.use || '其他';
    if (use === '会议室') return meet(w, h, d, p);
    if (use === '宿舍') return dorm(w, h, d, p);
    if (use === '卫生间') return toilet(w, h, d, p);
    if (use === '淋浴间') return shower(w, h, d, p);
    if (use === '超市') return market(w, h, d, p);
    var g = new THREE.Group(), floors = Math.max(1, Math.round(h / 3));
    var info = shell(g, w, d, h, { floors: floors });
    frontWindows(g, w, d, h, info, { glassDoor: true });
    entrance(g, w, d, use === '其他' ? '箱式用房' : use, { canopy: false });
    K.mergeStatic(g); return g;
  }

  function reception(w, h, d) {
    var g = new THREE.Group();
    var info = shell(g, w, d, h, { wall: 0xe6ddc8, roofColor: 0x596b68 });
    frontWindows(g, w, d, h, info, { wide: true, doorBay: Math.floor(info.bays / 2), doorColor: 0x8b6746 });
    entrance(g, w, d, '接待室', { bg: '#5c4a36', canopyColor: 0x6d5942, doorColor: 0x8b6746 });
    // 入口两侧暖色壁灯
    [-1, 1].forEach(function (s) {
      boxC(0.16, 0.28, 0.12, 0xe6c985, s * 1.05, 1.85, d / 2 + 0.12);
    });
    K.mergeStatic(g); return g;
  }

  function dorm(w, h, d, p) {
    var g = new THREE.Group(), pr = p.pr || {};
    var floors = Math.max(1, Math.round(h / 3));
    var panel = pr.struct === '板房';
    var workers = pr['for'] === '工人';
    var info = shell(g, w, d, h, {
      floors: floors, struct: panel ? 'panel' : 'box',
      wall: panel ? 0xe8e6da : 0xdfe3dc,
      roof: panel ? 'gable' : 'flat', rise: 1.0,
      roofColor: panel ? 0x486a83 : C.roof
    });
    frontWindows(g, w, d, h, info, { doorBay: 0, glassDoor: false });
    entrance(g, w, d, workers ? '工人宿舍' : '管理宿舍', {
      doorX: -w / 2 + w / info.bays / 2, signX: Math.min(1.3, w * 0.2),
      canopy: false, signW: 2.2
    });
    if (floors > 1) {
      K.externalGallery(g, w, d, floors);
      if (w >= 12) K.stairs(g, w, d, floors);
    }
    var n = Math.min(6, Math.max(1, Math.floor(w / 3)));
    for (var f = 0; f < floors; f++) {
      for (var i = 0; i < n; i += 2) {
        K.ac(g, -w / 2 + 1.6 + i * (w - 3) / Math.max(1, n - 1), f * 3 + 2.55, d / 2 + 0.16);
      }
    }
    // 侧端晾衣/鞋架
    var sx = w / 2 + 0.45;
    g.add(box(0.06, 1.6, 2.2, C.metal, sx, 0.2, 0));
    g.add(box(0.06, 1.6, 2.2, C.metal, sx + 0.65, 0.2, 0));
    [0.55, 1.25].forEach(function (y) { g.add(box(0.7, 0.045, 2.2, C.metal, sx + 0.32, y, 0)); });
    K.mergeStatic(g); return g;
  }

  function canteen(w, h, d, p) {
    var g = new THREE.Group(), pr = p.pr || {};
    var info = shell(g, w, d, h, { wall: 0xe7e1d0, roofColor: 0x596f75 });
    // 左侧就餐区大窗，右侧后厨小窗
    var kitchenW = Math.min(6, w * 0.3);
    var diningW = w - kitchenW;
    var n = Math.max(2, Math.floor(diningW / 3));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + diningW * (i + 0.5) / n;
      K.windowOn(g, x, 1.72, info.fz, Math.min(2.0, diningW / n * 0.7), 1.55);
    }
    for (var k = 0; k < 2; k++) {
      K.windowOn(g, w / 2 - kitchenW * (k + 0.5) / 2, 2.15, info.fz, 1.0, 0.65, { frosted: true });
    }
    var doorX = -w / 2 + 1.1;
    K.doorOn(g, doorX, 0.2, info.fz, 1.25, 2.15, { glass: true, double: true });
    K.sign(g, pr['for'] === '工人' ? '工人食堂' : '职工食堂', Math.min(3.4, w * 0.45), 0.48,
      0, 2.72, info.fz + 0.04, { bg: '#8a4d36' });
    K.canopy(g, Math.min(4.2, w * 0.55), 1.35, doorX + 0.6, 2.42, d / 2 + 0.62, 0x9a5c3e);
    // 后厨排烟罩、烟囱和屋顶风机
    var kx = w / 2 - kitchenW / 2;
    g.add(box(kitchenW * 0.72, 0.5, 1.0, 0xb8beb9, kx, 2.55, d / 2 - 0.8));
    g.add(box(kitchenW * 0.6, 0.16, 0.82, 0x68777a, kx, 2.45, d / 2 - 0.75));
    g.add(K.cyl(0.22, 0.22, 2.3, 10, 0xaeb6b3, kx, h - 0.1, d * 0.18, { metalness: 0.45 }));
    g.add(K.cyl(0.34, 0.34, 0.18, 10, 0x758185, kx, h + 2.1, d * 0.18));
    roofEquipment(g, w, d, h, 2);
    // 后厨隔油池
    g.add(boxC(1.2, 0.7, 0.9, 0x77877f, w / 2 - 0.9, 0.35, -d / 2 - 0.65));
    K.mergeStatic(g); return g;
  }

  function toilet(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xdfe4dc });
    var doors = Math.max(2, Math.min(4, Math.round(w / 3)));
    for (var i = 0; i < doors; i++) {
      var x = -w / 2 + w * (i + 0.5) / doors;
      K.doorOn(g, x, 0.2, info.fz, 0.95, 2.05, { color: i % 2 ? 0x47758a : 0x527d70, double: false });
      K.sign(g, i % 2 ? '女' : '男', 0.38, 0.32, x, 2.42, info.fz + 0.06,
        { bg: i % 2 ? '#9b6470' : '#376d88', border: false });
      K.windowOn(g, x, 2.72, info.fz, Math.min(1.1, w / doors * 0.55), 0.36, { frosted: true, sill: false });
    }
    K.sign(g, '卫生间', 2.0, 0.4, 0, h - 0.28, info.fz + 0.05, { bg: '#3f6f68' });
    // 无障碍坡道及扶手
    var rx = w / 2 + 0.85;
    var ramp = box(1.5, 0.12, 2.4, 0xaeb5ad, rx, 0.03, d / 2 + 0.85);
    ramp.rotation.x = -0.06;
    K.railingZ(g, rx - 0.72, d / 2 - 0.1, d / 2 + 1.9, 0.65, 0.8, C.metal);
    K.railingZ(g, rx + 0.72, d / 2 - 0.1, d / 2 + 1.9, 0.65, 0.8, C.metal);
    roofEquipment(g, w, d, h, 1);
    K.mergeStatic(g); return g;
  }

  function shower(w, h, d, p) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xdbe4e1 });
    var n = Math.max(2, Math.round(w / 3));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + w * (i + 0.5) / n;
      if (i < 2) K.doorOn(g, x, 0.2, info.fz, 0.9, 2.05, { glass: false, color: i ? 0x8a6570 : 0x397483, double: false });
      else K.windowOn(g, x, 2.25, info.fz, 1.1, 0.55, { frosted: true, sill: false });
    }
    K.sign(g, '淋浴间', 2.1, 0.42, 0, 2.68, info.fz + 0.05, { bg: '#356d78' });
    K.solarHeater(g, -w * 0.22, h + 0.25, 0);
    K.solarHeater(g, w * 0.22, h + 0.25, 0);
    // 外墙热水管与水表箱
    g.add(K.cyl(0.055, 0.055, h - 0.2, 6, 0xb7c2bf, w / 2 - 0.25, 0.25, info.fz + 0.12));
    g.add(boxC(0.55, 0.7, 0.16, 0xc8cec7, w / 2 - 0.8, 1.2, info.fz + 0.1));
    K.mergeStatic(g); return g;
  }

  function laundry(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xe2e3d8 });
    K.sign(g, '洗衣房', 2.1, 0.42, 0, 2.65, info.fz + 0.05, { bg: '#477183' });
    K.doorOn(g, -w / 2 + 0.85, 0.2, info.fz, 1.0, 2.05, { glass: true, double: false });
    var n = Math.max(2, Math.min(5, Math.floor(w / 1.25)));
    for (var i = 0; i < n; i++) {
      var x = -w * 0.15 + i * 1.15;
      if (x > w / 2 - 0.5) continue;
      g.add(boxC(0.92, 0.92, 0.5, 0xe9ebe4, x, 1.0, info.fz + 0.18));
      var ring = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.055, 20),
        Scene3D.mat(0x607d86, { metalness: 0.35, roughness: 0.25 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(x, 1.0, info.fz + 0.46); g.add(ring);
      var glass = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.06, 18), Scene3D.mat(0x2f4d59));
      glass.rotation.x = Math.PI / 2; glass.position.set(x, 1.0, info.fz + 0.49); g.add(glass);
      g.add(boxC(0.28, 0.08, 0.03, 0x71838a, x + 0.23, 1.36, info.fz + 0.45));
    }
    K.windowOn(g, w * 0.28, 2.2, info.fz, 1.0, 0.5, { frosted: true });
    K.mergeStatic(g); return g;
  }

  function market(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xe5ddc9, roofColor: 0x526d62 });
    // 落地橱窗和玻璃门
    var n = Math.max(2, Math.floor(w / 2.2));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + w * (i + 0.5) / n;
      K.windowOn(g, x, 1.35, info.fz, Math.min(1.85, w / n * 0.78), 2.05, { sill: false });
    }
    K.doorOn(g, 0, 0.2, info.fz + 0.03, 1.25, 2.15, { glass: true, double: true });
    K.sign(g, '生 活 超 市', Math.min(4.2, w * 0.72), 0.52, 0, 2.78, info.fz + 0.09, { bg: '#3d6f55' });
    K.canopy(g, Math.min(4.6, w * 0.72), 1.15, 0, 2.28, d / 2 + 0.55, 0x477b5e);
    // 门前购物车与货箱
    for (var c = 0; c < 2; c++) {
      var cx = w / 2 - 0.8 - c * 0.8, cz = d / 2 + 0.95;
      g.add(box(0.55, 0.35, 0.42, 0x87999a, cx, 0.45, cz));
      g.add(box(0.6, 0.05, 0.05, C.metalDark, cx, 0.85, cz + 0.24));
      [-1, 1].forEach(function (sx) {
        var wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8), Scene3D.mat(0x3f4748));
        wheel.rotation.z = Math.PI / 2; wheel.position.set(cx + sx * 0.23, 0.18, cz + 0.15); g.add(wheel);
      });
    }
    K.mergeStatic(g); return g;
  }

  function clinic(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xe9e9df, roofColor: 0x52766a });
    frontWindows(g, w, d, h, info, { wide: true, doorBay: 0 });
    K.sign(g, '医 务 室', 2.3, 0.44, 0.45, 2.65, info.fz + 0.05, { bg: '#f1f3ec', fg: '#2f755c' });
    // 绿色十字灯箱
    g.add(boxC(0.92, 0.28, 0.12, 0x3f8a65, -w / 2 + 0.8, 2.68, info.fz + 0.1));
    g.add(boxC(0.28, 0.92, 0.12, 0x3f8a65, -w / 2 + 0.8, 2.68, info.fz + 0.11));
    K.mergeStatic(g); return g;
  }

  function nightSchool(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xe4dfcf });
    frontWindows(g, w, d, h, info, { wide: true, doorBay: 0 });
    K.sign(g, '农民工夜校', Math.min(3.2, w * 0.62), 0.46, 0.3, 2.7, info.fz + 0.05, { bg: '#755238' });
    K.sign(g, '建 设 者 之 家', Math.min(2.8, w * 0.52), 0.32, 0.3, 2.25, info.fz + 0.06,
      { bg: '#e6ddc8', fg: '#755238' });
    // 宣传栏
    var bx = w / 2 - 1.0;
    g.add(boxC(1.45, 1.0, 0.12, 0x3f6672, bx, 1.2, info.fz + 0.12));
    g.add(boxC(1.28, 0.82, 0.03, 0xd8d5bd, bx, 1.2, info.fz + 0.2));
    for (var i = 0; i < 4; i++) boxC(1.0, 0.025, 0.02, 0x9b9d8e, bx, 0.94 + i * 0.16, info.fz + 0.22);
    K.mergeStatic(g); return g;
  }

  function charging(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xdfe2d6, roofColor: 0x596b61 });
    K.sign(g, '电动自行车集中充电区', Math.min(4.2, w * 0.75), 0.42, 0, 2.65, info.fz + 0.05, { bg: '#476b52' });
    K.louverOn(g, -w * 0.28, 2.05, info.fz, 1.2, 0.55);
    K.louverOn(g, w * 0.28, 2.05, info.fz, 1.2, 0.55);
    var n = Math.max(3, Math.min(8, Math.floor(w / 0.75)));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + 0.55 + i * 0.72;
      g.add(boxC(0.55, 1.45, 0.34, i % 3 ? 0xb9c3bb : 0xc8b77a, x, 0.95, info.fz + 0.17));
      g.add(boxC(0.38, 0.22, 0.025, 0x334c50, x, 1.35, info.fz + 0.36));
      g.add(boxC(0.08, 0.08, 0.03, 0x62b56e, x + 0.15, 1.08, info.fz + 0.37));
      g.add(boxC(0.22, 0.04, 0.03, 0x58666a, x, 0.55, info.fz + 0.36));
    }
    K.canopy(g, w * 0.9, 1.0, 0, 2.12, d / 2 + 0.45, 0x536f5b);
    // 灭火器
    g.add(K.cyl(0.11, 0.11, 0.55, 8, 0xb94b3f, w / 2 - 0.35, 0.2, d / 2 + 0.6));
    K.mergeStatic(g); return g;
  }

  function refuse(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xd8ddcf, roofColor: 0x58685c });
    K.sign(g, '垃圾分类房', Math.min(2.8, w * 0.7), 0.4, 0, h - 0.3, info.fz + 0.05, { bg: '#4c6854' });
    var colors = [0x39765b, 0x426d91, 0xa25745];
    var labels = ['可回收物', '厨余垃圾', '其他垃圾'];
    var n = Math.max(2, Math.min(3, Math.round(w / 1.4)));
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + w * (i + 0.5) / n;
      g.add(boxC(Math.min(1.05, w / n * 0.7), 0.82, 0.12, 0x46554f, x, 1.05, info.fz + 0.08));
      g.add(boxC(Math.min(0.9, w / n * 0.6), 0.58, 0.05, colors[i % 3], x, 0.98, info.fz + 0.16));
      K.sign(g, labels[i % 3], Math.min(0.9, w / n * 0.58), 0.18, x, 1.08, info.fz + 0.2,
        { bg: '#f0f0e6', fg: '#333b35', border: false });
      // 桶盖和桶身
      g.add(boxC(0.55, 0.62, 0.52, colors[i % 3], x, 0.52, d / 2 + 0.62));
      g.add(boxC(0.62, 0.1, 0.58, 0x39463f, x, 0.88, d / 2 + 0.62));
    }
    K.louverOn(g, 0, 2.15, info.fz, Math.min(1.4, w * 0.4), 0.4);
    K.mergeStatic(g); return g;
  }

  function guard(w, h, d) {
    var g = new THREE.Group();
    // 下半部实体墙，上部环绕玻璃
    g.add(box(w, 0.85, d, 0xd9d8ca, 0, 0.18, 0));
    g.add(boxC(w, 1.65, d, C.glassDark, 0, 1.75, 0, { roughness: 0.22, metalness: 0.25 }));
    var info = shell(g, w, d, h, { wall: 0xd9d8ca });
    // shell 会覆盖玻璃，因此改为在正面叠加更大的玻璃窗
    for (var i = 0; i < 3; i++) {
      var x = -w / 2 + w * (i + 0.5) / 3;
      K.windowOn(g, x, 1.75, info.fz, w / 3 * 0.76, 1.55, { sill: false });
    }
    K.doorOn(g, 0, 0.2, info.fz + 0.04, 0.85, 2.15, { glass: true, double: false });
    K.sign(g, '门 卫 室', Math.min(2.0, w * 0.76), 0.36, 0, h - 0.28, info.fz + 0.08, { bg: '#294b5d' });
    K.flatRoof(g, w + 0.35, d + 0.35, h, C.blueDark);
    K.ac(g, -w * 0.25, 1.0, -d / 2 - 0.18, Math.PI);
    // 道闸杆与机箱
    var bx = w / 2 + 0.65, bz = d / 2 - 0.2;
    g.add(boxC(0.38, 1.05, 0.38, 0xe2e0d2, bx, 0.65, bz));
    var arm = box(4.2, 0.09, 0.12, 0xe4e1d3, bx + 2.1, 1.05, bz);
    arm.rotation.z = 0.03;
    for (var s = 0; s < 5; s++) boxC(0.28, 0.1, 0.13, 0xb84b3f, bx + 0.6 + s * 0.75, 1.05, bz + 0.01);
    K.mergeStatic(g); return g;
  }

  function washroom(w, h, d) {
    var g = new THREE.Group(), info = shell(g, w, d, h, { wall: 0xdde3dc });
    frontWindows(g, w, d, h, info, { high: true, doorBay: 0, glassDoor: false });
    K.sign(g, '洗漱间', 2.0, 0.4, 0.35, 2.62, info.fz + 0.05, { bg: '#3f7074' });
    // 窗外盥洗长槽、成排水嘴、热水器
    var n = Math.max(3, Math.min(8, Math.floor(w / 0.85)));
    var len = Math.min(w * 0.72, n * 0.85);
    g.add(box(len, 0.18, 0.62, 0xc9d0c9, 0.35, 0.82, d / 2 + 0.42));
    g.add(box(len, 0.28, 0.12, 0xb7c2bf, 0.35, 0.62, d / 2 + 0.15));
    for (var i = 0; i < n; i++) {
      var x = 0.35 - len / 2 + (i + 0.5) * len / n;
      g.add(cyl(0.025, 0.025, 0.32, 6, 0x9ba8a6, x, 1.0, d / 2 + 0.28));
      var tap = boxC(0.035, 0.035, 0.22, 0x9ba8a6, x, 1.14, d / 2 + 0.37);
      g.add(tap);
      g.add(boxC(0.48, 0.035, 0.38, 0x879b9b, x, 0.925, d / 2 + 0.45));
    }
    g.add(cyl(0.3, 0.3, 0.85, 12, 0xd6d9d1, -w / 2 + 0.75, 1.85, info.fz + 0.18));
    K.mergeStatic(g); return g;
  }

  Scene3D.extend({
    washroom: washroom,
    office: office,
    meet: meet,
    cabinX: cabinX,
    reception: reception,
    dorm: dorm,
    canteen: canteen,
    toilet: toilet,
    shower: shower,
    laundry: laundry,
    market: market,
    clinic: clinic,
    nightSchool: nightSchool,
    charging: charging,
    refuse: refuse,
    guard: guard
  });
})();
