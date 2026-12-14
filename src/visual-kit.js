/* ============================================================
 * visual-kit.js — 程序化建筑细节与静态网格合并
 * 依赖 Three.js r149 + Scene3D；全部离线生成。
 * ============================================================ */
var VisualKit = (function () {
  'use strict';

  var C = {
    wall: 0xe6e2d4,
    wallWarm: 0xe4dcc6,
    blue: 0x2f6684,
    blueDark: 0x244b61,
    blueLight: 0x7fa8b8,
    frame: 0xe9eee9,
    metal: 0x879397,
    metalDark: 0x4d5b60,
    glass: 0x486b78,
    glassDark: 0x304b57,
    door: 0x376d88,
    roof: 0x526f7d,
    roofLight: 0x6e8790,
    plinth: 0x8d9188,
    white: 0xf2f1e8,
    red: 0xb94b3f,
    green: 0x3d8064,
    yellow: 0xd6b552,
    wood: 0x9a7650
  };

  function box(w, h, d, color, x, y0, z, opt) {
    return Scene3D.box(w, h, d, color, x, y0, z, opt);
  }
  function boxC(w, h, d, color, x, yc, z, opt) {
    return Scene3D.box(w, h, d, color, x, yc - h / 2, z, opt);
  }
  function cyl(rt, rb, h, seg, color, x, y0, z, opt) {
    return Scene3D.cyl(rt, rb, h, seg, color, x, y0, z, opt);
  }

  function groupAt(x, y, z, rotY) {
    var g = new THREE.Group();
    g.position.set(x || 0, y || 0, z || 0);
    g.rotation.y = rotY || 0;
    return g;
  }

  /** 在立面局部坐标中放置窗；局部 +z 为室外，窗中心 y。 */
  function windowOn(parent, x, y, z, w, h, opt) {
    opt = opt || {};
    var g = groupAt(x, 0, z, opt.rot || 0);
    var frame = opt.frame || C.white;
    var glass = opt.frosted ? 0xaec1c2 : C.glass;
    var glassOpt = { roughness: opt.frosted ? 0.75 : 0.28, metalness: opt.frosted ? 0.02 : 0.25 };
    g.add(boxC(w, h, 0.045, glass, 0, y, 0.015, glassOpt));
    var t = 0.065;
    g.add(boxC(w + t * 2, t, 0.09, frame, 0, y + h / 2 + t / 2, 0.035));
    g.add(boxC(w + t * 2, t, 0.09, frame, 0, y - h / 2 - t / 2, 0.035));
    g.add(boxC(t, h, 0.09, frame, -w / 2 - t / 2, y, 0.035));
    g.add(boxC(t, h, 0.09, frame, w / 2 + t / 2, y, 0.035));
    if (w > 1.0) g.add(boxC(0.045, h, 0.075, frame, 0, y, 0.055));
    if (h > 1.05 && !opt.frosted) g.add(boxC(w, 0.04, 0.075, frame, 0, y + h * 0.08, 0.055));
    if (opt.sill !== false) g.add(boxC(w + 0.18, 0.07, 0.18, C.plinth, 0, y - h / 2 - 0.09, 0.07));
    parent.add(g);
    return g;
  }

  function doorOn(parent, x, yBase, z, w, h, opt) {
    opt = opt || {};
    var g = groupAt(x, 0, z, opt.rot || 0);
    var color = opt.color || C.door;
    if (opt.glass) {
      g.add(boxC(w, h, 0.055, C.glassDark, 0, yBase + h / 2, 0.02,
        { roughness: 0.25, metalness: 0.3 }));
      g.add(boxC(w * 0.82, h * 0.72, 0.035, C.glass, 0, yBase + h * 0.56, 0.055,
        { roughness: 0.22, metalness: 0.25 }));
    } else {
      g.add(boxC(w, h, 0.07, color, 0, yBase + h / 2, 0.025));
      if (opt.panel !== false) {
        g.add(boxC(w * 0.72, h * 0.34, 0.025, 0x477b91, 0, yBase + h * 0.68, 0.07));
        g.add(boxC(w * 0.72, h * 0.28, 0.025, 0x2e6078, 0, yBase + h * 0.27, 0.07));
      }
    }
    var t = 0.075;
    g.add(boxC(w + t * 2, t, 0.11, C.white, 0, yBase + h + t / 2, 0.045));
    g.add(boxC(t, h + t, 0.11, C.white, -w / 2 - t / 2, yBase + h / 2, 0.045));
    g.add(boxC(t, h + t, 0.11, C.white, w / 2 + t / 2, yBase + h / 2, 0.045));
    g.add(boxC(0.045, 0.18, 0.06, 0xd8c486, w * 0.32, yBase + 1.02, 0.09,
      { metalness: 0.65, roughness: 0.3 }));
    if (opt.double) g.add(boxC(0.045, h, 0.08, C.white, 0, yBase + h / 2, 0.075));
    parent.add(g);
    return g;
  }

  function louverOn(parent, x, y, z, w, h, rot) {
    var g = groupAt(x, 0, z, rot || 0);
    g.add(boxC(w, h, 0.06, C.metalDark, 0, y, 0.02));
    var n = Math.max(3, Math.floor(h / 0.14));
    for (var i = 0; i < n; i++) {
      g.add(boxC(w * 0.9, 0.035, 0.1, C.metal, 0, y - h / 2 + 0.1 + i * h / n, 0.075));
    }
    parent.add(g);
    return g;
  }

  function railingX(parent, x1, x2, yBase, z, height, color) {
    height = height || 1.05;
    color = color || C.metal;
    var len = x2 - x1, cx = (x1 + x2) / 2;
    parent.add(boxC(len, 0.055, 0.055, color, cx, yBase + height, z));
    parent.add(boxC(len, 0.04, 0.04, color, cx, yBase + 0.52, z));
    var n = Math.max(2, Math.ceil(len / 1.25));
    for (var i = 0; i <= n; i++) {
      parent.add(boxC(0.05, height, 0.05, color, x1 + len * i / n, yBase + height / 2, z));
    }
  }

  function railingZ(parent, x, z1, z2, yBase, height, color) {
    var len = z2 - z1, cz = (z1 + z2) / 2;
    parent.add(boxC(0.055, 0.055, len, color || C.metal, x, yBase + (height || 1.05), cz));
    parent.add(boxC(0.04, 0.04, len, color || C.metal, x, yBase + 0.52, cz));
    var n = Math.max(2, Math.ceil(Math.abs(len) / 1.25));
    for (var i = 0; i <= n; i++) {
      parent.add(boxC(0.05, height || 1.05, 0.05, color || C.metal, x, yBase + (height || 1.05) / 2, z1 + len * i / n));
    }
  }

  function canopy(parent, w, d, x, y, z, color) {
    parent.add(box(w, 0.12, d, color || C.blue, x || 0, y, z || 0));
    parent.add(box(w + 0.08, 0.16, 0.1, C.blueDark, x || 0, y - 0.08, (z || 0) + d / 2));
  }

  function flatRoof(parent, w, d, y, color) {
    parent.add(box(w + 0.18, 0.16, d + 0.18, color || C.roof, 0, y, 0));
    parent.add(box(w + 0.08, 0.18, 0.1, C.white, 0, y + 0.14, d / 2 - 0.02));
    parent.add(box(w + 0.08, 0.18, 0.1, C.white, 0, y + 0.14, -d / 2 + 0.02));
  }

  function gableRoof(parent, w, d, y, rise, color) {
    var half = d / 2 + 0.24;
    var ang = Math.atan2(rise, d / 2);
    var slopeLen = Math.sqrt(half * half + rise * rise) + 0.12;
    [-1, 1].forEach(function (s) {
      var roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.1, slopeLen),
        Scene3D.mat(color || C.roof, { roughness: 0.72, metalness: 0.12 }));
      roof.position.set(0, y + rise / 2 + 0.08, s * d / 4);
      roof.rotation.x = -s * ang;
      parent.add(roof);
    });
    parent.add(boxC(w + 0.5, 0.12, 0.16, C.blueDark, 0, y + rise + 0.08, 0));
    [-1, 1].forEach(function (s) {
      parent.add(box(w + 0.4, 0.16, 0.09, C.white, 0, y - 0.02, s * (d / 2 + 0.18)));
    });
  }

  function ac(parent, x, y, z, rot) {
    var g = groupAt(x, 0, z, rot || 0);
    g.add(boxC(0.82, 0.56, 0.34, 0xd8d9d0, 0, y, 0));
    g.add(boxC(0.66, 0.42, 0.025, 0x87969a, 0, y, 0.18));
    for (var i = 0; i < 6; i++) {
      g.add(boxC(0.62, 0.022, 0.035, 0x596a70, 0, y - 0.16 + i * 0.062, 0.2));
    }
    parent.add(g);
  }

  function solarHeater(parent, x, y, z) {
    var g = groupAt(x, 0, z, 0);
    var panel = box(1.8, 0.08, 1.05, 0x31576a, 0, y, 0.15,
      { metalness: 0.25, roughness: 0.35 });
    panel.rotation.x = -0.42;
    g.add(panel);
    for (var i = 0; i < 6; i++) {
      g.add(boxC(0.025, 0.035, 0.96, 0x8eb3bf, -0.72 + i * 0.29, y + 0.22, 0.15));
    }
    g.add(cyl(0.22, 0.22, 1.9, 12, 0xd7d9d1, 0, y + 0.65, -0.48, { metalness: 0.35 }));
    parent.add(g);
  }

  function externalGallery(parent, w, d, floors) {
    for (var f = 1; f < floors; f++) {
      var y = f * 3;
      parent.add(box(w + 0.12, 0.14, 1.15, 0xb8bdb7, 0, y - 0.14, d / 2 + 0.55));
      railingX(parent, -w / 2, w / 2, y, d / 2 + 1.1, 1.05, C.metalDark);
      var n = Math.max(3, Math.round(w / 3));
      for (var i = 0; i <= n; i++) {
        parent.add(box(0.09, 3, 0.09, C.blueDark, -w / 2 + w * i / n, y, d / 2 + 1.04));
      }
    }
  }

  function stairs(parent, w, d, floors) {
    for (var f = 1; f < floors; f++) {
      var y0 = (f - 1) * 3, y1 = f * 3;
      var x = (f % 2 ? -1 : 1) * (w / 2 + 0.72);
      var z0 = d / 2 + 0.75, z1 = -d / 2 + 0.35;
      var n = 15;
      for (var i = 0; i < n; i++) {
        var t = (i + 1) / n;
        var z = z0 + (z1 - z0) * (i + 0.5) / n;
        parent.add(box(1.05, 0.11, Math.abs(z1 - z0) / n + 0.035, 0x929c9b, x, y0 + (y1 - y0) * i / n, z));
      }
      // 两道斜梁用旋转箱表达
      var run = z1 - z0, rise = y1 - y0;
      var len = Math.sqrt(run * run + rise * rise);
      [-0.46, 0.46].forEach(function (sx) {
        var beam = box(0.08, 0.16, len, C.metalDark, x + sx, y0 + rise / 2 - 0.08, (z0 + z1) / 2);
        beam.rotation.x = Math.atan2(rise, Math.abs(run)) * (run > 0 ? 1 : -1);
        parent.add(beam);
      });
      railingZ(parent, x - 0.52, z0, z1, y0 + 0.75, 0.95, C.metal);
      railingZ(parent, x + 0.52, z0, z1, y0 + 0.75, 0.95, C.metal);
      parent.add(box(1.25, 0.14, 1.25, 0xaab2ae, x, y1 - 0.14, z1));
    }
  }

  var signCache = {};
  function signTexture(text, bg, fg, border) {
    var key = text + '|' + bg + '|' + fg + '|' + border;
    if (signCache[key]) return signCache[key];
    var c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = bg || '#244b61'; g.fillRect(0, 0, 512, 128);
    if (border !== false) {
      g.strokeStyle = 'rgba(255,255,255,.72)'; g.lineWidth = 6;
      g.strokeRect(8, 8, 496, 112);
    }
    var size = text.length > 9 ? 50 : text.length > 7 ? 58 : text.length > 5 ? 68 : 78;
    g.font = '600 ' + size + 'px "Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = fg || '#f5f3e9';
    g.fillText(text, 256, 68, 470);
    var t = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    signCache[key] = t;
    return t;
  }

  function sign(parent, text, w, h, x, y, z, opt) {
    opt = opt || {};
    var mat = new THREE.MeshStandardMaterial({
      map: signTexture(text, opt.bg, opt.fg, opt.border),
      roughness: 0.65, metalness: 0.02, side: THREE.DoubleSide
    });
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x || 0, y, z);
    m.rotation.y = opt.rot || 0;
    parent.add(m);
    return m;
  }

  function warningStrip(parent, w, x, y, z, rot) {
    var g = groupAt(x, 0, z, rot || 0);
    g.add(boxC(w, 0.18, 0.035, C.yellow, 0, y, 0));
    var n = Math.max(2, Math.floor(w / 0.32));
    for (var i = 0; i < n; i += 2) {
      var stripe = boxC(w / n * 0.72, 0.18, 0.04, C.metalDark, -w / 2 + w * (i + 0.5) / n, y, 0.025);
      stripe.rotation.z = -0.35;
      g.add(stripe);
    }
    parent.add(g);
  }

  /** 将无贴图、同材质的网格合并，显著降低门窗栏杆的 draw call。 */
  function mergeStatic(root) {
    root.updateMatrixWorld(true);
    var inv = root.matrixWorld.clone().invert();
    var buckets = new Map();
    var removable = [];
    root.traverse(function (o) {
      if (!o.isMesh || Array.isArray(o.material) || !o.geometry || o.geometry.type === 'PlaneGeometry' && o.material.map) return;
      if (o.userData.noMerge || o.material.transparent && o.material.map) return;
      var key = o.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { material: o.material, geometries: [] });
      var geo = o.geometry.clone();
      if (geo.index) geo = geo.toNonIndexed();
      var m4 = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      geo.applyMatrix4(m4);
      buckets.get(key).geometries.push(geo);
      removable.push(o);
    });
    removable.forEach(function (o) { if (o.parent) o.parent.remove(o); });
    buckets.forEach(function (bucket) {
      var positions = [], normals = [], uvs = [];
      bucket.geometries.forEach(function (geo) {
        var p = geo.getAttribute('position'), n = geo.getAttribute('normal'), uv = geo.getAttribute('uv');
        for (var i = 0; i < p.array.length; i++) positions.push(p.array[i]);
        if (n) for (var j = 0; j < n.array.length; j++) normals.push(n.array[j]);
        if (uv) for (var k = 0; k < uv.array.length; k++) uvs.push(uv.array[k]);
        geo.dispose();
      });
      var out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      if (normals.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      if (uvs.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      out.computeBoundingSphere();
      var mesh = new THREE.Mesh(out, bucket.material);
      root.add(mesh);
    });
  }

  return {
    C: C, box: box, boxC: boxC, cyl: cyl, groupAt: groupAt,
    windowOn: windowOn, doorOn: doorOn, louverOn: louverOn,
    railingX: railingX, railingZ: railingZ, canopy: canopy,
    flatRoof: flatRoof, gableRoof: gableRoof, ac: ac,
    solarHeater: solarHeater, externalGallery: externalGallery,
    stairs: stairs, sign: sign, warningStrip: warningStrip,
    mergeStatic: mergeStatic
  };
})();
