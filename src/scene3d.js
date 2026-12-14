/* ============================================================
 * scene3d.js — 构件 3D 几何（Three.js，程序化建模 + 程序化贴图）
 * 约定：局部 x∈[-w/2,w/2]、z∈[-d/2,d/2]、y∈[0,h]
 * 细节策略：桁架用单条 LineSegments（1 draw call）表达，
 *          面层质感用 Canvas 程序化贴图，避免堆几何。
 * ============================================================ */
var Scene3D = (function () {
  'use strict';

  /* ---------------- 贴图工厂 ---------------- */
  var TEX = {};
  function tex(key, w, h, draw, rx, ry) {
    if (TEX[key]) return TEX[key];
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx == null ? 1 : rx, ry == null ? 1 : ry);
    t.anisotropy = 4;
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    TEX[key] = t;
    return t;
  }
  function noise(g, w, h, alpha, scale) {
    for (var i = 0; i < w * h * 0.35; i++) {
      var x = Math.random() * w, y = Math.random() * h;
      var v = Math.random() * 60 * scale;
      g.fillStyle = 'rgba(' + (v | 0) + ',' + (v | 0) + ',' + ((v * 0.9) | 0) + ',' + alpha + ')';
      g.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
  }

  function pavingTex() {
    return tex('paving', 256, 256, function (g, w, h) {
      g.fillStyle = '#a49d8e'; g.fillRect(0, 0, w, h);
      noise(g, w, h, 0.18, 1);
      g.strokeStyle = 'rgba(90,86,76,0.55)'; g.lineWidth = 1.6;
      for (var i = 0; i <= 4; i++) {
        g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke();
        g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 3;
      for (var j = 0; j <= 4; j++) {
        g.beginPath(); g.moveTo(j * 64 + 2, 0); g.lineTo(j * 64 + 2, h); g.stroke();
      }
    }, 1, 1);
  }

  function asphaltTex() {
    return tex('asphalt', 128, 128, function (g, w, h) {
      g.fillStyle = '#585b57'; g.fillRect(0, 0, w, h);
      noise(g, w, h, 0.22, 1.4);
      // 边缘白线（沿 u 方向连续）
      g.strokeStyle = 'rgba(245,245,238,0.85)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 9); g.lineTo(w, 9); g.stroke();
      g.beginPath(); g.moveTo(0, h - 9); g.lineTo(w, h - 9); g.stroke();
      // 中心虚线
      g.setLineDash([26, 22]); g.lineWidth = 4;
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.setLineDash([]);
    }, 1, 1);
  }

  function facadeTex() {
    return tex('facade', 128, 128, function (g, w, h) {
      g.fillStyle = '#dcd8c8'; g.fillRect(0, 0, w, h);
      noise(g, w, h, 0.1, 1);
      // 楼层横带
      g.fillStyle = '#b3ae9c'; g.fillRect(0, h - 10, w, 10);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, h - 12, w, 2);
      // 窗
      var cols = 4, cw = w / cols;
      for (var i = 0; i < cols; i++) {
        var x = i * cw + cw * 0.22, ww = cw * 0.56;
        g.fillStyle = '#5c6a6e'; g.fillRect(x, h * 0.18, ww, h * 0.52);
        g.fillStyle = 'rgba(160,190,200,0.5)'; g.fillRect(x, h * 0.18, ww * 0.45, h * 0.52);
        g.strokeStyle = 'rgba(240,238,228,0.7)'; g.lineWidth = 1.4;
        g.strokeRect(x, h * 0.18, ww, h * 0.52);
      }
    }, 1, 1);
  }

  function panelTex() {
    return tex('panel', 128, 128, function (g, w, h) {
      g.fillStyle = '#d9d5c0'; g.fillRect(0, 0, w, h);
      // 波纹板
      for (var x = 0; x < w; x += 8) {
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, 0, 2, h);
        g.fillStyle = 'rgba(120,116,100,0.16)'; g.fillRect(x + 4, 0, 2, h);
      }
      // 窗
      g.fillStyle = '#5f7076'; g.fillRect(22, 30, 34, 40);
      g.fillStyle = 'rgba(180,205,215,0.55)'; g.fillRect(22, 30, 16, 40);
      g.strokeStyle = '#9b9784'; g.lineWidth = 1.5; g.strokeRect(22, 30, 34, 40);
      g.fillStyle = '#5f7076'; g.fillRect(74, 30, 34, 40);
      g.fillStyle = 'rgba(180,205,215,0.55)'; g.fillRect(74, 30, 16, 40);
      g.strokeStyle = '#9b9784'; g.strokeRect(74, 30, 34, 40);
      // 底部勒脚
      g.fillStyle = '#8f8b78'; g.fillRect(0, h - 12, w, 12);
    }, 1, 1);
  }

  function fenceTex() {
    return tex('fence', 64, 64, function (g, w, h) {
      g.fillStyle = '#2f4a3a'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.06)';
      for (var x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h);
      // 箭头标识
      g.strokeStyle = 'rgba(226,193,120,0.55)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(18, 36); g.lineTo(30, 24); g.lineTo(42, 36); g.stroke();
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 8, w, 8);
    }, 1, 1);
  }

  function corrTex() {
    return tex('corr', 64, 64, function (g, w, h) {
      g.fillStyle = '#8ea89a'; g.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 6) {
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x, 0, 2, h);
        g.fillStyle = 'rgba(40,60,50,0.22)'; g.fillRect(x + 3, 0, 2, h);
      }
    }, 1, 1);
  }

  function rubbleTex() {
    return tex('rubble', 128, 128, function (g, w, h) {
      g.fillStyle = '#8d8880'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 420; i++) {
        var x = Math.random() * w, y = Math.random() * h, r = 2 + Math.random() * 7;
        var v = 120 + Math.random() * 60;
        g.fillStyle = 'rgba(' + (v | 0) + ',' + ((v - 6) | 0) + ',' + ((v - 16) | 0) + ',0.9)';
        g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
      }
    }, 1, 1);
  }

  function meshTexTex() {
    return tex('meshtex', 64, 64, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(60,110,80,0.85)'; g.lineWidth = 1.4;
      for (var i = 0; i < w; i += 6) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
      }
    }, 1, 1);
  }

  /* ---------------- 材质 ---------------- */
  var MAT = {};
  function mat(color, opt, texKey, trx, try2) {
    var key = color + '|' + (texKey || '') + '|' + (trx || '') + '|' + (try2 || '') + '|' + JSON.stringify(opt || {});
    if (MAT[key]) return MAT[key];
    var o = Object.assign({ color: color, roughness: 0.85, metalness: 0.05 }, opt || {});
    if (texKey) {
      var t = texKey.clone();
      t.needsUpdate = true;
      if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(trx || 1, try2 || 1);
      o.map = t;
    }
    MAT[key] = new THREE.MeshStandardMaterial(o);
    return MAT[key];
  }

  function box(w, h, d, color, x, y, z, opt, texKey, rx, ry) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opt, texKey, rx, ry));
    m.position.set(x || 0, (y || 0) + h / 2, z || 0);
    return m;
  }
  function cyl(rt, rb, h, seg, color, x, y, z, opt) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opt));
    m.position.set(x || 0, (y || 0) + h / 2, z || 0);
    return m;
  }
  function plane(w, h, color, opt, texKey, rx, ry) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(color, opt, texKey, rx, ry));
    return m;
  }

  /** 桁架：4 根弦杆 + 交叉腹杆，合并成一个 LineSegments */
  function lattice(w, hgt, d, color, bays, axis) {
    var pts = [];
    var hw = w / 2, hd = d / 2;
    var corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    var i, j;
    // 弦杆
    for (i = 0; i < 4; i++) {
      pts.push(corners[i][0], 0, corners[i][1], corners[i][0], hgt, corners[i][1]);
    }
    // 水平横撑 + 斜撑
    var n = Math.max(2, bays || Math.round(hgt / 1.6));
    for (j = 0; j < n; j++) {
      var y0 = hgt * j / n, y1 = hgt * (j + 1) / n;
      for (i = 0; i < 4; i++) {
        var a = corners[i], b = corners[(i + 1) % 4];
        pts.push(a[0], y1, a[1], b[0], y1, b[1]);      // 水平撑
        pts.push(a[0], y0, a[1], b[0], y1, b[1]);      // 斜撑
        pts.push(b[0], y0, b[1], a[0], y1, a[1]);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({
      color: color, transparent: false
    }));
  }

  /** 水平桁架（用于塔吊大臂） */
  function truss(len, wdt, hgt, color) {
    var pts = [];
    var hw = wdt / 2, n = Math.max(3, Math.round(len / 1.2));
    var y0 = 0, y1 = hgt;
    // 上下弦
    for (var s = -1; s <= 1; s += 2) {
      pts.push(-len / 2, y0, s * hw, len / 2, y0, s * hw);
      pts.push(-len / 2, y1, 0, len / 2, y1, 0);
    }
    for (var j = 0; j < n; j++) {
      var x0 = -len / 2 + len * j / n, x1 = -len / 2 + len * (j + 1) / n;
      pts.push(x1, y0, -hw, x1, y0, hw);
      pts.push(x0, y0, -hw, x1, y1, 0);
      pts.push(x0, y0, hw, x1, y1, 0);
      pts.push(x1, y0, -hw, x1, y1, 0);
      pts.push(x1, y0, hw, x1, y1, 0);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: color }));
  }

  /* ---------------- 通用构件（按手册标准化的箱式房 / 棚架 / 场地 / 水池） ---------------- */
  function cabin(w, h, d, prop) {
    var g = new THREE.Group();
    var ct = Catalog.byId[prop.type] || {};
    var color = ct.color || 0xd2ccb4;
    var floors = Math.max(1, Math.round(h / 3));
    var body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
      mat(color, { roughness: 0.82 }, panelTex(), Math.max(1, Math.round(w / 3.6)), floors),
      mat(color, { roughness: 0.82 }, panelTex(), Math.max(1, Math.round(w / 3.6)), floors),
      mat(color, { roughness: 0.9 }), mat(0x8a8474),
      mat(color, { roughness: 0.82 }, panelTex(), Math.max(1, Math.round(d / 3.6)), floors),
      mat(color, { roughness: 0.82 }, panelTex(), Math.max(1, Math.round(d / 3.6)), floors)
    ]);
    body.position.y = h / 2;
    g.add(body);

    // 勒脚
    g.add(box(w + 0.06, 0.26, d + 0.06, 0x7d7a6c, 0, 0, 0));
    // 檐口压顶
    g.add(box(w + 0.12, 0.14, d + 0.12, 0xd8d3bf, 0, h - 0.14, 0));
    // 四角立柱
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) {
      g.add(cyl(0.07, 0.07, h, 8, 0xbfbaa6, s[0] * (w / 2 - 0.05), 0, s[1] * (d / 2 - 0.05)));
    });
    // 门（朝 +z）
    g.add(box(1.0, 2.1, 0.07, 0x5d6668, 0, 0, d / 2 + 0.02));
    // 二层外走廊 + 栏杆
    if (floors > 1) {
      g.add(box(w, 0.12, 0.9, 0xc9c4ae, 0, 2.85, d / 2 + 0.45));
      g.add(box(w, 0.06, 0.06, 0x8e8a78, 0, 3.9, d / 2 + 0.86));
      for (var i = 1; i < Math.round(w / 1.2); i++) {
        g.add(box(0.05, 1.0, 0.05, 0x8e8a78, -w / 2 + i * 1.2, 3.0, d / 2 + 0.86));
      }
      // 楼梯（山墙外侧）
      var st = box(0.9, 0.18, d * 0.55, 0x9a9784, -w / 2 - 0.5, 1.4, 0);
      st.rotation.x = -0.52;
      g.add(st);
    }
    // 屋面空调外机
    var nAC = Math.max(1, Math.round(w / 6));
    for (var k = 0; k < nAC; k++) {
      g.add(box(0.8, 0.6, 0.4, 0xb9b6a4, -w / 2 + w * (k + 0.5) / nAC, h + 0.02, -d / 4));
    }
    return g;
  }

  function canopy(w, h, d, prop) {
    var g = new THREE.Group();
    var ct = Catalog.byId[prop.type] || {};
    var color = ct.color || 0xa8a48c;
    var postH = Math.max(1.5, h - 0.35);
    var nx = Math.max(2, Math.round(w / 4) + 1);
    var nz = Math.max(2, Math.round(d / 4) + 1);
    for (var i = 0; i < nx; i++) {
      for (var j = 0; j < nz; j++) {
        g.add(box(0.16, postH, 0.16, 0x8d8a78,
          -w / 2 + 0.1 + (w - 0.2) * i / (nx - 1), 0,
          -d / 2 + 0.1 + (d - 0.2) * j / (nz - 1)));
      }
    }
    // 顶桁架
    var lat = lattice(w, 0.45, d, 0xd9d4bf, Math.max(3, Math.round(w / 3)));
    lat.position.y = postH;
    g.add(lat);
    // 顶板（双层防护：上层硬质 + 下层防砸）
    var top = box(w + 0.3, 0.1, d + 0.3, color, 0, postH + 0.45, 0);
    g.add(top);
    var under = box(w + 0.1, 0.06, d + 0.1, 0xbfb9a4, 0, postH + 0.18, 0);
    g.add(under);
    // 侧边防护网（仅长边）
    var netMat = new THREE.MeshStandardMaterial({
      color: 0x37503f, transparent: true, opacity: 0.55, roughness: 0.9, side: THREE.DoubleSide
    });
    [-1, 1].forEach(function (s) {
      var p = new THREE.Mesh(new THREE.PlaneGeometry(w, postH * 0.85), netMat);
      p.position.set(0, postH * 0.45, s * d / 2);
      g.add(p);
    });
    return g;
  }

  function pad(w, h, d, prop) {
    var g = new THREE.Group();
    var ct = Catalog.byId[prop.type] || {};
    var hh = Math.max(0.08, h);
    g.add(box(w, hh, d, ct.color || 0x9aa2a6, 0, 0, 0));
    // 内圈
    g.add(box(w * 0.9, 0.03, d * 0.82, 0x8b9296, 0, hh, 0));
    // 划线（长边方向两条）
    g.add(box(w * 0.86, 0.02, 0.08, 0xd9d5c0, 0, hh + 0.03, -d * 0.28));
    g.add(box(w * 0.86, 0.02, 0.08, 0xd9d5c0, 0, hh + 0.03, d * 0.28));
    return g;
  }

  function tank(w, h, d) {
    var g = new THREE.Group();
    var wall = 0.18, hh = Math.max(0.5, h);
    g.add(box(w, 0.1, d, 0x6f7570, 0, 0, 0));
    g.add(box(w, hh, wall, 0xa9b2ae, 0, 0, -d / 2 + wall / 2));
    g.add(box(w, hh, wall, 0xa9b2ae, 0, 0, d / 2 - wall / 2));
    g.add(box(wall, hh, d, 0xa9b2ae, -w / 2 + wall / 2, 0, 0));
    g.add(box(wall, hh, d, 0xa9b2ae, w / 2 - wall / 2, 0, 0));
    for (var i = 1; i <= 2; i++) {
      g.add(box(wall * 0.8, hh * 0.9, d - wall * 2, 0x9aa3a0, -w / 2 + w * i / 3, 0, 0));
    }
    // 水面
    var water = new THREE.Mesh(new THREE.PlaneGeometry(w - wall * 2, d - wall * 2),
      new THREE.MeshStandardMaterial({ color: 0x4d6f7a, transparent: true, opacity: 0.6, roughness: 0.25 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = hh * 0.62;
    g.add(water);
    return g;
  }

  function ramp(w, h, d) {
    var g = new THREE.Group();
    var slope = Math.min(0.35, 4 / Math.max(w, 1));
    var geo = new THREE.BufferGeometry();
    var verts = new Float32Array([
      -w/2, 0, -d/2,  -w/2, 0, d/2,   w/2, 0, d/2,   w/2, 0, -d/2,
      -w/2, 0.08, -d/2, -w/2, 0.08, d/2, w/2, w*slope, d/2, w/2, w*slope, -d/2
    ]);
    var idx = [0,2,1, 0,3,2, 4,5,6, 4,6,7, 0,1,5, 0,5,4, 3,7,6, 3,6,2, 0,4,7, 0,7,3, 1,2,6, 1,6,5];
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, mat(0x9b8768, { roughness: 1, side: THREE.DoubleSide })));
    [-1, 1].forEach(function (s) {
      var edge = box(w, 0.18, 0.16, 0xd0b36c, 0, 0.12, s * (d/2 - 0.12));
      edge.rotation.z = Math.atan(slope);
      g.add(edge);
    });
    return g;
  }

  function drain(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.12, d, 0x65747a, 0, 0, 0));
    g.add(box(w * 0.98, 0.04, d * 0.72, 0x354a53, 0, 0.1, 0));
    for (var i = 0; i <= Math.floor(w / 1.2); i++) {
      g.add(box(0.06, 0.08, d * 0.82, 0x9aa5a4, -w/2 + i * 1.2, 0.13, 0));
    }
    return g;
  }

  function nursery(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.08, d, 0x807660, 0, 0, 0));
    var nx = Math.max(2, Math.floor(w / 2.2)), nz = Math.max(1, Math.floor(d / 2.2));
    for (var i = 0; i < nx; i++) for (var k = 0; k < nz; k++) {
      var x = -w/2 + w * (i + .5) / nx, z = -d/2 + d * (k + .5) / nz;
      g.add(cyl(.07, .1, 1.1, 6, 0x6a5438, x, .08, z));
      var crown = new THREE.Mesh(new THREE.IcosahedronGeometry(Math.min(.75, w/nx*.34), 0), mat(0x6f8b55));
      crown.position.set(x, 1.45, z); g.add(crown);
    }
    return g;
  }

  function sport(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w, 0.08, d, 0x5f7a52, 0, 0, 0));
    g.add(box(w * 0.94, 0.02, d * 0.86, 0x6b8759, 0, 0.08, 0));
    // 篮架
    [-1, 1].forEach(function (s) {
      g.add(box(0.16, 3.2, 0.16, 0x6a6f68, s * (w / 2 - 0.6), 0.08, 0));
      g.add(box(0.12, 0.9, 1.5, 0xd8d5c8, s * (w / 2 - 0.9), 2.9, 0));
      g.add(box(0.2, 0.2, 0.2, 0xb08a4a, s * (w / 2 - 0.75), 2.5, 0));
    });
    return g;
  }

  /* ---------------- 构件 ---------------- */
  var BUILDERS = {

    cabin: cabin,
    canopy: canopy,
    pad: pad,
    tank: tank,
    sport: sport,
    ramp: ramp,
    drain: drain,
    nursery: nursery,

    pileRig: function (w, h, d, p) {
      var g = new THREE.Group();
      g.add(box(w * 0.72, 0.45, d * 0.86, 0x4c4c43, -w * 0.08, 0, 0));
      g.add(box(w * 0.5, 0.8, d * 0.72, 0xc7a64b, -w * 0.12, 0.42, 0));
      g.add(box(w * 0.24, 1.5, d * 0.34, 0x8fa6ad, w * 0.12, 0.8, -d * 0.12));
      var mastH = Math.max(8, h);
      g.add(box(0.42, mastH, 0.42, 0xd4b354, w * 0.28, 0.8, 0));
      g.add(box(0.28, mastH * 0.82, 0.28, 0x8c7a3d, w * 0.36, 0.8, 0));
      for (var i = 0; i < 7; i++) {
        g.add(box(0.9, 0.12, 0.18, 0x9b853f, w * 0.32, 1.4 + i * mastH / 8, 0));
      }
      if (!p || p.pr.rig !== '静压桩机') {
        g.add(cyl(0.16, 0.16, Math.min(5, mastH * 0.35), 8, 0x555b5c, w * 0.42, 1, 0));
      } else {
        g.add(box(w * 0.2, 1.0, d * 0.9, 0x777b70, w * 0.34, 0.5, 0));
      }
      return g;
    },

    /* 框架楼：立面贴图 + 女儿墙 + 屋面设备 + 雨篷 */
    building: function (w, h, d) {
      var g = new THREE.Group();
      var floors = Math.max(2, Math.round(h / 3));
      var body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        [mat(0xe8e4d4, null, facadeTex(), Math.max(1, Math.round(w / 3.2)), floors),
          mat(0xe8e4d4, null, facadeTex(), Math.max(1, Math.round(w / 3.2)), floors),
          mat(0xdedac9), mat(0x8a8474),
          mat(0xe8e4d4, null, facadeTex(), Math.max(1, Math.round(d / 3.2)), floors),
          mat(0xe8e4d4, null, facadeTex(), Math.max(1, Math.round(d / 3.2)), floors)]
      );
      body.position.y = h / 2;
      g.add(body);
      // 女儿墙
      var pw = 0.35, ph = 1.0;
      g.add(box(w, ph, pw, 0xcfcaba, 0, h, -d / 2 + pw / 2));
      g.add(box(w, ph, pw, 0xcfcaba, 0, h, d / 2 - pw / 2));
      g.add(box(pw, ph, d, 0xcfcaba, -w / 2 + pw / 2, h, 0));
      g.add(box(pw, ph, d, 0xcfcaba, w / 2 - pw / 2, h, 0));
      // 屋面设备房 + 楼梯间
      g.add(box(w * 0.22, 3.0, d * 0.2, 0xbfb9a8, -w * 0.2, h, 0));
      g.add(box(w * 0.1, 1.2, d * 0.1, 0xa9a493, w * 0.24, h, d * 0.18));
      // 雨篷 + 台阶
      g.add(box(w * 0.16, 0.25, 1.6, 0x9a9584, 0, h * 0.055, d / 2 + 0.8));
      g.add(box(w * 0.14, 0.22, 1.2, 0xb0aa99, 0, 0, d / 2 + 0.6));
      return g;
    },

    /* 地下室 / 开挖边线 */
    basement: function (w, h, d) {
      var g = new THREE.Group();
      var m = plane(w, d, 0x9a8f7c, { roughness: 1, side: THREE.DoubleSide }, pavingTex(),
        w / 2.4, d / 2.4);
      m.rotation.x = -Math.PI / 2; m.position.y = 0.05;
      g.add(m);
      var eg = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.08, d));
      var l = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0xe8845a }));
      l.position.y = 0.06; g.add(l);
      return g;
    },

    /* 板房：波纹墙面 + 屋面挑檐 + 室外楼梯 + 空调外机 */
    prefab: function (w, h, d) {
      var g = new THREE.Group();
      var half = h / 2;
      var b1 = new THREE.Mesh(new THREE.BoxGeometry(w, half - 0.08, d),
        mat(0xdcd7c2, null, panelTex(), Math.max(1, Math.round(w / 3)), 1));
      b1.position.y = (half - 0.08) / 2; g.add(b1);
      var b2 = b1.clone(); b2.position.y = half + 0.06; g.add(b2);
      // 层间腰线
      g.add(box(w * 1.03, 0.14, d * 1.03, 0x8f8b78, 0, half - 0.07, 0));
      // 屋面
      g.add(box(w * 1.07, 0.16, d * 1.09, 0x6c7f6a, 0, h, 0));
      g.add(box(w * 1.02, 0.08, d * 1.03, 0x55684f, 0, h + 0.16, 0));
      // 室外楼梯
      var sx = -w / 2 - 0.5;
      g.add(box(1.0, 0.12, 3.2, 0x9a9683, sx, half, 0));
      g.add(box(1.0, 0.12, 3.2, 0x9a9683, sx, h, 0));
      // 空调外机
      for (var i = 0; i < Math.min(3, Math.floor(w / 3)); i++) {
        g.add(box(0.8, 0.55, 0.35, 0xc9c5b3, -w / 2 + 1.6 + i * 3, half * 1.45, d / 2 + 0.16));
      }
      // 落水管
      g.add(box(0.1, h, 0.1, 0x8a8674, w / 2 + 0.06, 0, -d / 2 + 0.1));
      return g;
    },

    /* 集装箱：波纹 + 门锁杆 + 角件 */
    container: function (w, h, d) {
      var g = new THREE.Group();
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
        mat(0xc0a97c, null, corrTex(), Math.max(2, Math.round(w / 1.2)), 1));
      m.position.y = h / 2; g.add(m);
      // 上下边框
      g.add(box(w * 1.01, 0.12, d * 1.02, 0x8f7d55, 0, 0, 0));
      g.add(box(w * 1.01, 0.12, d * 1.02, 0x8f7d55, 0, h - 0.12, 0));
      // 角件
      [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].forEach(function (p) {
        g.add(box(0.22, h, 0.22, 0x6f6248, p[0], 0, p[1]));
      });
      // 门锁杆
      for (var i = 0; i < 4; i++) {
        g.add(box(0.06, h * 0.8, 0.06, 0x7a6c4e, w / 2 - 0.3 + (i % 2) * 0.45, h * 0.1, d / 2 + 0.02));
      }
      return g;
    },

    /* 加工棚：钢管柱 + 双坡彩钢屋面 + 工作台 + 防护栏杆 */
    shed: function (w, h, d) {
      var g = new THREE.Group();
      var pw = 0.14, legH = h - 0.4;
      [[-w / 2 + 0.5, -d / 2 + 0.5], [w / 2 - 0.5, -d / 2 + 0.5],
        [-w / 2 + 0.5, d / 2 - 0.5], [w / 2 - 0.5, d / 2 - 0.5]].forEach(function (p) {
        g.add(cyl(pw, pw, legH, 8, 0x3d5245, p[0], 0, p[1]));
      });
      // 双坡屋面
      var rw = w * 1.06, rd = d * 0.56, ang = 0.13;
      [-1, 1].forEach(function (s) {
        var roof = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.12, rd),
          mat(0x7f9e8e, null, corrTex(), rw / 1.2, rd / 1.2));
        roof.position.set(0, legH, s * d * 0.25);
        roof.rotation.x = -s * ang;
        g.add(roof);
      });
      // 檩条
      for (var i = 0; i < 3; i++) {
        g.add(box(rw * 0.98, 0.08, 0.08, 0x4e6355, 0, legH - 0.1, -d * 0.4 + d * 0.4 * i));
      }
      // 工作台
      g.add(box(w * 0.5, 0.9, 1.2, 0x6f7e72, -w * 0.18, 0, 0));
      g.add(box(w * 0.3, 0.6, 1.0, 0x59685c, w * 0.22, 0, d * 0.1));
      return g;
    },

    /* 办公区：双体块 + 连廊 + 旗杆 */
    office: function (w, h, d) {
      var g = new THREE.Group();
      var b1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, h, d * 0.88),
        mat(0xdcd7c2, null, panelTex(), Math.max(1, Math.round(w * 0.6 / 3)), 1));
      b1.position.set(-w * 0.19, h / 2, 0); g.add(b1);
      g.add(box(w * 0.62, 0.14, d * 0.9, 0x6c7f6a, -w * 0.19, h, 0));
      var b2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, h * 1.08, d * 0.6),
        mat(0xd3cdb8, null, panelTex(), 2, 1));
      b2.position.set(w * 0.33, h * 0.54, -d * 0.14); g.add(b2);
      g.add(box(w * 0.34, 0.14, d * 0.62, 0x6c7f6a, w * 0.33, h * 1.08, -d * 0.14));
      // 连廊
      g.add(box(w * 0.14, 0.18, 1.6, 0xa9a493, w * 0.04, h * 0.42, -d * 0.05));
      // 旗杆
      for (var i = 0; i < 3; i++) {
        g.add(cyl(0.05, 0.05, 6, 6, 0x9aa0a6, -w * 0.4 + i * 1.2, 0, d * 0.42));
      }
      return g;
    },

    /* 大门：门柱 + 门头 + 电动门扇 + 门卫室 */
    gate: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(0.9, h * 0.92, 0.9, 0xc9a95c, -w / 2 + 0.45, 0, 0));
      g.add(box(0.9, h * 0.92, 0.9, 0xc9a95c, w / 2 - 0.45, 0, 0));
      g.add(box(w, 0.85, 0.55, 0xd8b96a, 0, h * 0.8, 0));
      g.add(box(w * 1.02, 0.14, 0.7, 0x8a7c4e, 0, h * 0.8 + 0.85, 0));
      // 门扇
      g.add(box(w * 0.42, h * 0.7, 0.1, 0xdfe3da, -w * 0.24, 0.15, 0.05, { metalness: 0.4, roughness: 0.5 }));
      // 门卫室
      g.add(box(2.4, 2.5, 2.0, 0xd8d3be, w * 0.5 + 1.6, 0, d * 0.6));
      g.add(box(2.6, 0.14, 2.2, 0x6c7f6a, w * 0.5 + 1.6, 2.5, d * 0.6));
      return g;
    },

    /* 施工电梯：桁架导轨 + 吊笼 + 附墙 */
    hoist: function (w, h, d) {
      var g = new THREE.Group();
      var mast = lattice(w * 0.42, h, w * 0.42, 0xb9a24e, Math.max(3, Math.round(h / 2)));
      g.add(mast);
      var cage = box(w * 0.8, 2.4, d * 0.85, 0xd8d3be, w * 0.3, h * 0.45, 0);
      g.add(cage);
      g.add(box(w * 0.82, 0.1, d * 0.87, 0x8f8b78, w * 0.3, h * 0.45 + 2.4, 0));
      g.add(box(w * 0.5, 0.2, 0.2, 0x6d6a58, -w * 0.2, h * 0.5, 0));
      return g;
    },

    /* 塔吊：混凝土基础 + 桁架塔身 + 回转 + 桁架大臂 + 平衡臂 + 小车吊钩 + 司机室 */
    crane: function (w, h, d, p) {
      var g = new THREE.Group();
      var tw = Math.max(1.1, w * 0.4);
      // 基础
      g.add(box(tw * 2.6, 0.7, tw * 2.6, 0x9a9788, 0, -0.02, 0));
      // 塔身桁架
      var mast = lattice(tw, h, tw, 0xd8b84e, Math.max(4, Math.round(h / 2.2)));
      g.add(mast);
      // 回转平台
      g.add(box(tw * 2.0, 0.55, tw * 2.0, 0xc9a94a, 0, h, 0));
      g.add(cyl(tw * 0.62, tw * 0.62, 0.5, 12, 0xa89038, 0, h + 0.55, 0));
      // 塔帽
      var head = new THREE.Mesh(new THREE.ConeGeometry(tw * 0.55, 3.2, 4), mat(0xd8b84e));
      head.position.set(0, h + 3.6, 0); head.rotation.y = Math.PI / 4;
      g.add(head);
      // 大臂（沿 -z）
      var jib = Math.max(12, Math.min(p && p.radius ? p.radius * 0.62 : w * 8, 40));
      var jibTruss = truss(jib, 1.0, 1.1, 0xd8b84e);
      jibTruss.position.set(0, h + 1.3, -jib / 2);
      jibTruss.rotation.y = Math.PI / 2;
      g.add(jibTruss);
      g.add(box(1.1, 0.12, jib, 0xc9a94a, 0, h + 1.28, -jib / 2));
      // 平衡臂
      var cj = jib * 0.34;
      var cjTruss = truss(cj, 1.4, 0.6, 0xd8b84e);
      cjTruss.position.set(0, h + 1.3, cj / 2);
      cjTruss.rotation.y = Math.PI / 2;
      g.add(cjTruss);
      g.add(box(tw * 2.4, 1.7, 1.6, 0x8d8670, 0, h + 1.2, cj * 0.82));
      g.add(box(tw * 2.0, 0.9, 1.2, 0x7d7760, 0, h + 2.9, cj * 0.82));
      // 司机室
      g.add(box(1.6, 1.5, 1.4, 0xd2ccb8, tw * 0.9, h + 0.5, 0.4));
      g.add(box(1.5, 0.7, 0.12, 0x4a5f66, tw * 0.9, h + 0.85, 1.08));
      // 小车 + 吊钩
      var tx = 0, tz = -jib * 0.66;
      g.add(box(1.0, 0.4, 1.2, 0x9c8a3a, tx, h + 1.0, tz));
      var hookY = h * 0.42;
      g.add(box(0.06, h + 1.0 - hookY, 0.06, 0x4a4a42, tx, hookY, tz));
      g.add(box(0.5, 0.5, 0.35, 0xd0a03a, tx, hookY - 0.5, tz));
      // 附着
      g.add(box(tw * 1.8, 0.16, 0.16, 0x8a8470, 0, h * 0.55, tw * 0.5));
      return g;
    },

    /* 挖掘机 */
    excavator: function (w, h, d) {
      var g = new THREE.Group();
      // 履带
      [-1, 1].forEach(function (s) {
        g.add(box(w * 0.68, h * 0.3, d * 0.24, 0x3a3a33, -w * 0.12, 0, s * d * 0.33));
        g.add(box(w * 0.7, h * 0.1, d * 0.26, 0x55554a, -w * 0.12, h * 0.3, s * d * 0.33));
      });
      // 回转平台
      g.add(cyl(w * 0.3, w * 0.3, 0.18, 12, 0x6b6656, -w * 0.1, h * 0.3, 0));
      // 车身
      g.add(box(w * 0.4, h * 0.42, d * 0.62, 0xcfae4e, -w * 0.1, h * 0.34, 0));
      // 驾驶室（玻璃）
      g.add(box(w * 0.22, h * 0.34, d * 0.3, 0x8fa6ad, w * 0.1, h * 0.44, -d * 0.14,
        { metalness: 0.3, roughness: 0.35 }));
      // 大臂 + 小臂 + 铲斗
      var b1 = box(w * 0.42, 0.22, 0.22, 0xcfae4e, w * 0.3, h * 0.62, 0);
      b1.rotation.z = -0.62; g.add(b1);
      var b2 = box(w * 0.3, 0.18, 0.18, 0xb99a42, w * 0.5, h * 0.42, 0);
      b2.rotation.z = 0.5; g.add(b2);
      g.add(box(w * 0.14, 0.3, 0.34, 0x7a7460, w * 0.6, h * 0.28, 0));
      // 液压缸
      g.add(cyl(0.07, 0.07, w * 0.24, 6, 0x9a9a9a, w * 0.26, h * 0.55, 0.16));
      return g;
    },

    /* 自卸车 */
    truck: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w * 0.3, h * 0.56, d * 0.92, 0xb9c6cf, -w * 0.35, 0.9, 0,
        { metalness: 0.25, roughness: 0.5 }));
      g.add(box(w * 0.2, h * 0.3, d * 0.8, 0x7d94a0, -w * 0.4, 1.3, 0));   // 驾驶室玻璃带
      g.add(box(w * 0.62, h * 0.44, d * 0.94, 0x9aa6ae, w * 0.16, 1.0, 0));  // 车斗
      g.add(box(w * 0.64, 0.12, d * 0.96, 0x7d8892, w * 0.16, 1.0 + h * 0.44, 0));
      // 车轮
      [[-w * 0.32, -d * 0.35], [-w * 0.32, d * 0.35], [w * 0.06, -d * 0.35],
        [w * 0.06, d * 0.35], [w * 0.32, -d * 0.35], [w * 0.32, d * 0.35]].forEach(function (p) {
        var t = cyl(0.45, 0.45, 0.28, 12, 0x2b2b26, p[0], 0.45, p[1]);
        t.rotation.z = Math.PI / 2; g.add(t);
        var rim = cyl(0.24, 0.24, 0.3, 10, 0x8f8f86, p[0], 0.45, p[1]);
        rim.rotation.z = Math.PI / 2; g.add(rim);
      });
      return g;
    },

    /* 搅拌车 */
    mixer: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w * 0.26, h * 0.5, d * 0.9, 0xb4c0b0, -w * 0.36, 0.9, 0,
        { metalness: 0.2, roughness: 0.55 }));
      g.add(box(w * 0.18, h * 0.26, d * 0.78, 0x80a08a, -w * 0.4, 1.3, 0));
      // 罐体
      var drum = cyl(1.05, 0.62, w * 0.5, 14, 0xd2d8c8, w * 0.06, h * 0.34, 0);
      drum.rotation.z = Math.PI / 2 + 0.12; g.add(drum);
      g.add(cyl(0.7, 0.7, 0.14, 14, 0x9aa895, w * 0.3, h * 0.34, 0));
      // 出料槽
      g.add(box(w * 0.18, 0.16, 0.5, 0x9aa895, w * 0.42, h * 0.2, 0.3));
      // 车轮
      [[-w * 0.36, -d * 0.34], [-w * 0.36, d * 0.34], [w * 0.12, -d * 0.34],
        [w * 0.12, d * 0.34], [w * 0.36, -d * 0.34], [w * 0.36, d * 0.34]].forEach(function (p) {
        var t = cyl(0.42, 0.42, 0.26, 12, 0x2b2b26, p[0], 0.42, p[1]);
        t.rotation.z = Math.PI / 2; g.add(t);
      });
      return g;
    },

    /* 泵车 */
    pump: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w * 0.9, h * 0.42, d * 0.86, 0xc7b78e, 0, 0.8, 0));
      g.add(box(w * 0.26, h * 0.4, d * 0.84, 0xb8c4cc, -w * 0.34, 0.9, 0));
      // 折叠臂
      var a1 = box(w * 0.42, 0.2, 0.2, 0xb0a078, w * 0.1, h * 0.8, 0);
      a1.rotation.z = 0.42; g.add(a1);
      var a2 = box(w * 0.36, 0.18, 0.18, 0xa89a72, w * 0.36, h * 0.98, 0);
      a2.rotation.z = -0.2; g.add(a2);
      var a3 = box(w * 0.3, 0.16, 0.16, 0xa09368, w * 0.62, h * 0.92, 0);
      a3.rotation.z = 0.5; g.add(a3);
      // 支腿
      [[-w * 0.4, -d * 0.42], [-w * 0.4, d * 0.42], [w * 0.4, -d * 0.42], [w * 0.4, d * 0.42]]
        .forEach(function (p) {
          g.add(box(0.5, 0.16, 0.5, 0x8d8a76, p[0], 0, p[1]));
          g.add(cyl(0.1, 0.1, 0.9, 6, 0x9a9788, p[0], 0, p[1]));
        });
      return g;
    },

    /* 脚手架：立杆 + 横杆 + 剪刀撑 + 绿色密目网 */
    scaffold: function (w, h, d) {
      var g = new THREE.Group();
      var col = 0x9aa38b;
      var n = Math.max(2, Math.round(w / 1.5));
      var lv = Math.max(2, Math.round(h / 1.8));
      var pts = [];
      for (var i = 0; i <= n; i++) {
        var x = -w / 2 + w * i / n;
        pts.push(x, 0, -d / 2, x, h, -d / 2);
        pts.push(x, 0, d / 2, x, h, d / 2);
        pts.push(x, 0, -d / 2, x, 0, d / 2);
      }
      for (var j = 1; j <= lv; j++) {
        var y = h * j / lv;
        pts.push(-w / 2, y, -d / 2, w / 2, y, -d / 2);
        pts.push(-w / 2, y, d / 2, w / 2, y, d / 2);
        pts.push(-w / 2, y, -d / 2, -w / 2, y, d / 2);
        pts.push(w / 2, y, -d / 2, w / 2, y, d / 2);
      }
      // 剪刀撑
      for (var k = 0; k < n; k++) {
        var xa = -w / 2 + w * k / n, xb = -w / 2 + w * (k + 1) / n;
        pts.push(xa, 0, d / 2, xb, h, d / 2);
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col })));
      // 密目网
      var net = plane(w, h, 0x6b8c6a, {
        transparent: true, opacity: 0.42, side: THREE.DoubleSide, roughness: 1
      }, meshTexTex(), w / 2, h / 2);
      net.position.set(0, h / 2, d / 2);
      g.add(net);
      // 作业层
      for (var m = 1; m <= lv; m++) {
        g.add(box(w, 0.06, d, 0x8b9479, 0, h * m / lv - 0.06, 0));
      }
      return g;
    },

    /* 钢筋堆：多捆圆钢 + 垫木 */
    rebar: function (w, h, d) {
      var g = new THREE.Group();
      var bundles = Math.max(2, Math.round(h / 0.55));
      for (var i = 0; i < bundles; i++) {
        var y = i * 0.52;
        for (var k = 0; k < 3; k++) {
          var m = cyl(0.16, 0.16, w * 0.96, 8, 0x7f7364, 0, y + 0.16, -d / 2 + d * (k + 0.5) / 3);
          m.rotation.z = Math.PI / 2;
          g.add(m);
        }
      }
      // 垫木
      for (var t = 0; t < 3; t++) {
        g.add(box(0.3, 0.12, d * 0.96, 0x8a6f4a, -w * 0.35 + t * w * 0.35, 0, 0));
      }
      return g;
    },

    /* 砖垛：分层错缝 */
    brick: function (w, h, d) {
      var g = new THREE.Group();
      var ny = Math.max(3, Math.round(h / 0.25));
      var nx = 3, nz = 2;
      for (var y = 0; y < ny; y++) {
        var off = (y % 2) * 0.5;
        for (var x = 0; x < nx; x++) {
          for (var z = 0; z < nz; z++) {
            g.add(box(w / nx * 0.9, h / ny * 0.82, d / nz * 0.9,
              0xa87a5c, -w / 2 + w * (x + 0.5) / nx + off * 0.1, y * h / ny,
              -d / 2 + d * (z + 0.5) / nz));
          }
        }
      }
      return g;
    },

    /* 砂石堆：碎石贴图锥体 */
    aggregate: function (w, h, d) {
      var g = new THREE.Group();
      var r = Math.min(w, d) * 0.5;
      var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14, 1),
        mat(0x9c9482, { roughness: 1 }, rubbleTex(), 2, 1));
      m.position.y = h / 2; g.add(m);
      // 挡墙
      g.add(box(w * 1.02, 0.9, 0.25, 0x8f8b78, 0, 0, -d / 2));
      g.add(box(w * 1.02, 0.9, 0.25, 0x8f8b78, 0, 0, d / 2));
      g.add(box(0.25, 0.9, d, 0x8f8b78, -w / 2, 0, 0));
      return g;
    },

    /* 预制梁：叠放 + 支垫 */
    precast: function (w, h, d) {
      var g = new THREE.Group();
      var rows = Math.max(2, Math.round(h / 0.28));
      for (var i = 0; i < rows; i++) {
        g.add(box(w, h / rows * 0.78, d * 0.9, 0xaaa696, 0, i * h / rows, 0,
          { roughness: 0.95 }));
      }
      for (var t = 0; t < 3; t++) {
        g.add(box(0.2, 0.1, d, 0x6d6a58, -w * 0.35 + t * w * 0.35, 0, 0));
      }
      return g;
    },

    /* 基坑：放坡 + 坑底 + 支护桩 */
    pit: function (w, h, d) {
      var g = new THREE.Group();
      var fd = h * 0.55;
      var floor = plane(w - fd * 2, d - fd * 2, 0x8a7b64, {
        roughness: 1, side: THREE.DoubleSide
      }, pavingTex(), (w - fd * 2) / 2.4, (d - fd * 2) / 2.4);
      floor.rotation.x = -Math.PI / 2; floor.position.y = -h; g.add(floor);
      // 四面放坡
      var slopeMat = mat(0x9a8a70, { roughness: 1, side: THREE.DoubleSide });
      function slope(w0, w1, hh, rotY, tx, tz) {
        var geo = new THREE.BufferGeometry();
        var v = new Float32Array([
          -w0 / 2, 0, 0, w0 / 2, 0, 0, w1 / 2, -hh, 0,
          -w0 / 2, 0, 0, w1 / 2, -hh, 0, -w1 / 2, -hh, 0
        ]);
        geo.setAttribute('position', new THREE.BufferAttribute(v, 3));
        geo.computeVertexNormals();
        var m = new THREE.Mesh(geo, slopeMat);
        m.rotation.y = rotY; m.position.set(tx, 0, tz);
        return m;
      }
      g.add(slope(w, w - fd * 2, h, 0, 0, d / 2));
      g.add(slope(w, w - fd * 2, h, Math.PI, 0, -d / 2));
      g.add(slope(d, d - fd * 2, h, Math.PI / 2, -w / 2, 0));
      g.add(slope(d, d - fd * 2, h, -Math.PI / 2, w / 2, 0));
      // 坑边护栏
      var rail = [];
      rail.push(-w / 2, 0.9, -d / 2, w / 2, 0.9, -d / 2);
      rail.push(w / 2, 0.9, -d / 2, w / 2, 0.9, d / 2);
      rail.push(w / 2, 0.9, d / 2, -w / 2, 0.9, d / 2);
      rail.push(-w / 2, 0.9, d / 2, -w / 2, 0.9, -d / 2);
      var rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(rail, 3));
      g.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xe0d24a })));
      return g;
    },

    /* 绿化：乔灌木 */
    green: function (w, h, d) {
      var g = new THREE.Group();
      var n = Math.max(1, Math.round(w / 1.6));
      for (var i = 0; i < n; i++) {
        for (var k = 0; k < n; k++) {
          var x = -w / 2 + w * (i + 0.5) / n;
          var z = -d / 2 + d * (k + 0.5) / n;
          g.add(cyl(0.07, 0.11, h * 0.5, 6, 0x6b5a3e, x, 0, z));
          var fo = new THREE.Mesh(new THREE.IcosahedronGeometry(w / n * 0.36, 0),
            mat(0x6d8f52, { flatShading: true }));
          fo.position.set(x, h * 0.5 + w / n * 0.18, z);
          g.add(fo);
        }
      }
      return g;
    },

    /* 洗车槽：池体 + 沉淀池 + 坡道 + 水管 */
    washout: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w, h, d, 0x93a7b2, 0, 0, 0));
      g.add(box(w * 0.86, h * 0.55, d * 0.66, 0x3f5560, 0, h * 0.35, 0));
      // 三级沉淀
      for (var i = 0; i < 3; i++) {
        g.add(box(w * 0.22, h * 0.2, d * 0.5, 0x5d7380, -w * 0.3 + i * w * 0.3, h * 0.55, 0));
      }
      g.add(box(w * 0.12, h * 0.5, d * 0.9, 0x7d939e, w * 0.46, h * 0.2, 0));
      return g;
    },

    /* 消防箱 */
    firepoint: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w, h * 0.9, d, 0xc2543f, 0, 0, 0));
      g.add(box(w * 1.12, 0.1, d * 1.12, 0xd9694f, 0, h * 0.9, 0));
      g.add(box(w * 0.5, 0.16, 0.06, 0xf2e6d0, 0, h * 0.55, d / 2 + 0.02));
      return g;
    },

    /* 配电箱：支架 + 箱体 + 箱门 + 标识 */
    powerBox: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w * 0.12, h * 0.35, d * 0.8, 0x5c5c52, 0, 0, 0));
      g.add(box(w, h * 0.6, d, 0xd8c477, 0, h * 0.35, 0));
      g.add(box(w * 0.86, h * 0.5, 0.05, 0xb8a45e, 0, h * 0.4, d / 2 + 0.02));
      g.add(box(w * 0.5, h * 0.1, 0.03, 0x3d3d36, 0, h * 0.72, d / 2 + 0.03));
      return g;
    },

    /* 室外消火栓：本体 + 出水口 + 顶盖 */
    hydrant: function (w, h, d) {
      var g = new THREE.Group();
      var r = Math.min(w, d) * 0.22;
      g.add(cyl(r, r * 1.15, h * 0.85, 10, 0xc2543f, 0, 0, 0));
      g.add(cyl(r * 1.2, r * 1.2, h * 0.1, 10, 0xd9694f, 0, h * 0.85, 0));
      [-1, 1].forEach(function (s) {
        var n = cyl(r * 0.32, r * 0.32, r * 1.2, 8, 0xa8483a, s * r * 0.9, h * 0.55, 0);
        n.rotation.z = Math.PI / 2; g.add(n);
      });
      g.add(cyl(r * 0.42, r * 0.42, r * 0.9, 8, 0xa8483a, 0, h * 0.55, r * 0.9));
      return g;
    },

    /* 雾炮机：轮式底盘 + 支架 + 炮筒 + 喷雾口 */
    fogCannon: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w * 0.8, h * 0.16, d * 0.7, 0x55605f, 0, 0, 0));
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (q) {
        var t = cyl(h * 0.1, h * 0.1, 0.14, 10, 0x2f2f2b, q[0] * w * 0.3, h * 0.05, q[1] * d * 0.3);
        t.rotation.z = Math.PI / 2; g.add(t);
      });
      g.add(cyl(h * 0.07, h * 0.07, h * 0.3, 8, 0x8a8f88, 0, h * 0.16, 0));
      var barrel = cyl(h * 0.14, h * 0.2, w * 0.62, 14, 0x8fb0bb, 0, h * 0.55, 0);
      barrel.rotation.z = Math.PI / 2 - 0.32; g.add(barrel);
      g.add(cyl(h * 0.11, h * 0.11, 0.12, 12, 0x5f7883, w * 0.32, h * 0.63, 0));
      return g;
    },

    /* 五牌一图：立柱 + 排板 + 分格 */
    boards: function (w, h, d) {
      var g = new THREE.Group();
      var n = 5;
      g.add(box(w, h * 0.72, Math.max(0.08, d * 0.6), 0xd8d2bd, 0, h * 0.2, 0));
      for (var i = 0; i < n; i++) {
        var x = -w / 2 + w * (i + 0.5) / n;
        g.add(box(w / n * 0.88, h * 0.58, 0.03, 0xe7e2cd, x, h * 0.26, d * 0.3 + 0.03));
        g.add(cyl(0.05, 0.05, h * 0.25, 6, 0x7d7a6c, x, 0, 0));
      }
      g.add(box(w * 1.02, 0.1, Math.max(0.1, d * 0.7), 0x8f8b78, 0, h * 0.92, 0));
      return g;
    },

    /* 临时水电线路：电杆 + 导线 */
    utility: function (w, h, d, p) {
      var g = new THREE.Group();
      var kind = (p && p.pr && p.pr.kind) || '临时用电';
      var col = kind === '临时给水' ? 0x6f8fa0 : (kind === '临时排水' ? 0x7a8a72 : 0x8a9aa0);
      var n = Math.max(2, Math.round(w / 6));
      var pts = [];
      for (var i = 0; i <= n; i++) {
        var x = -w / 2 + w * i / n;
        if (kind === '临时用电') {
          g.add(cyl(0.1, 0.12, h, 6, col, x, 0, 0));
          g.add(box(1.4, 0.08, 0.08, 0x6d6a58, x, h - 0.3, 0));
        } else {
          g.add(box(w / n * 0.9, 0.18, 0.18, col, x + w / n / 2, 0, 0));
        }
        pts.push(x, h * 0.92, 0);
      }
      if (kind === '临时用电') {
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col })));
      }
      return g;
    },

    /* 卸料平台：悬挑梁 + 平台板 + 护栏 */
    unloadPlat: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w, 0.12, d, 0xb9a24e, 0, h * 0.6, 0));
      for (var i = -1; i <= 1; i++) {
        g.add(box(w * 1.1, 0.14, 0.16, 0x8f7d3d, 0, h * 0.58, i * d * 0.34));
      }
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (q) {
        g.add(box(0.07, 1.0, 0.07, 0xd0b36c, q[0] * w * 0.47, h * 0.6 + 0.1, q[1] * d * 0.45));
      });
      g.add(box(w * 0.95, 0.05, 0.05, 0xd0b36c, 0, h * 1.45, -d * 0.45));
      g.add(box(w * 0.95, 0.05, 0.05, 0xd0b36c, 0, h * 1.45, d * 0.45));
      g.add(box(0.05, 0.05, d * 0.9, 0xd0b36c, -w * 0.47, h * 1.45, 0));
      g.add(box(w * 0.2, 0.3, 0.04, 0xc2543f, 0, h * 0.75, d * 0.45));
      return g;
    },

    /* 道闸：机箱 + 抬杆 + 识别相机 */
    barrier: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w * 0.16, h, d, 0xc8a24a, -w * 0.42, 0, 0));
      g.add(box(w * 0.18, 0.12, d * 1.1, 0x8f7d3d, -w * 0.42, h, 0));
      var arm = box(w * 0.82, 0.09, 0.09, 0xe8e4d4, 0.03, h * 0.8, 0);
      arm.rotation.y = 0.06; g.add(arm);
      g.add(cyl(0.05, 0.05, h * 1.1, 6, 0x6d6a58, w * 0.44, 0, d * 0.35));
      g.add(box(0.26, 0.34, 0.18, 0x55605f, w * 0.44, h * 1.0, d * 0.35));
      return g;
    },

    /* 路缘石：长条石 */
    curb: function (w, h, d) {
      var g = new THREE.Group();
      g.add(box(w, Math.max(0.15, h), Math.max(0.2, d), 0xa9aeb2, 0, 0, 0));
      for (var i = 0; i < Math.floor(w / 1.0); i++) {
        g.add(box(0.04, Math.max(0.16, h) * 1.02, Math.max(0.21, d) * 1.02, 0x8f9498,
          -w / 2 + 0.5 + i, 0, 0));
      }
      return g;
    }
  };

  function applyShadows(g, type) {
    var heavy = { building: 1, prefab: 1, office: 1, container: 1, shed: 1, gate: 1,
      scaffold: 1, crane: 1, pit: 1, aggregate: 1, hoist: 1 };
    var cast = !!heavy[type];
    g.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = cast;
        o.receiveShadow = true;
      }
    });
  }

  function build(prop) {
    var ct = Catalog.byId[prop.type];
    if (!ct) return null;
    var fn = BUILDERS[prop.type] || (ct.builder ? BUILDERS[ct.builder] : null);
    var g = fn ? fn(prop.w, prop.h, prop.d, prop) : null;
    if (!g) {
      g = new THREE.Group();
      g.add(box(prop.w, prop.h, prop.d, ct.color, 0, 0, 0));
    }
    g.userData.propId = prop.id;
    g.userData.type = prop.type;
    g.position.set(prop.x, 0, prop.z);
    g.rotation.y = -(prop.rot || 0);
    g.traverse(function (o) { o.userData.propId = prop.id; });
    applyShadows(g, prop.type);
    return g;
  }

  /** 选中框 */
  function outline(prop) {
    var b = new THREE.BoxGeometry(prop.w, Math.max(prop.h, 0.2), prop.d);
    var e = new THREE.LineSegments(
      new THREE.EdgesGeometry(b),
      new THREE.LineBasicMaterial({ color: 0xffd27a })
    );
    e.position.set(prop.x, Math.max(prop.h, 0.2) / 2, prop.z);
    e.rotation.y = -(prop.rot || 0);
    return e;
  }

  return {
    build: build,
    outline: outline,
    BUILDERS: BUILDERS,
    extend: function (extra) {
      if (extra) Object.keys(extra).forEach(function (k) { BUILDERS[k] = extra[k]; });
    },
    pavingTex: pavingTex,
    asphaltTex: asphaltTex,
    fenceTex: fenceTex,
    mat: mat,
    box: box,
    cyl: cyl,
    MAT: MAT
  };
})();
