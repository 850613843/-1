/* ============================================================
 * machines.js — 施工机械与车辆的程序化细节
 * 黄色工程机械、深色玻璃、履带/车轮、臂架与液压件。
 * ============================================================ */
(function () {
  'use strict';
  var K = VisualKit, box = K.box, boxC = K.boxC, cyl = K.cyl;
  var Y = 0xc4a13d, YD = 0x92752d, DARK = 0x3f4948, MET = 0x879391, GLASS = 0x314f5c;

  function wheel(g, x, z, r, width) {
    var tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width || .28, 14), Scene3D.mat(0x292f30));
    tire.rotation.z = Math.PI / 2; tire.position.set(x, r + .08, z); g.add(tire);
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .48, r * .48, (width || .28) + .025, 10),
      Scene3D.mat(0xa8afaa, { metalness: .45, roughness: .35 }));
    hub.rotation.z = Math.PI / 2; hub.position.copy(tire.position); g.add(hub);
  }

  function wheels(g, w, d, count) {
    var zs = count === 3 ? [-d * .31, d * .18, d * .34] : [-d * .3, d * .3];
    zs.forEach(function (z) { [-1, 1].forEach(function (s) { wheel(g, s * w * .37, z, .43, .3); }); });
  }

  function cab(g, x, y, z, w, h, d) {
    g.add(boxC(w, h, d, Y, x, y + h / 2, z));
    g.add(boxC(w * .82, h * .48, .04, GLASS, x, y + h * .62, z - d / 2 - .025));
    g.add(boxC(.04, h * .46, d * .7, GLASS, x + w / 2 + .025, y + h * .62, z));
    g.add(boxC(w * .84, .07, d * .84, 0xd8d6c7, x, y + h + .04, z));
  }

  function excavator(w, h, d) {
    var g = new THREE.Group();
    // 双履带与驱动轮
    [-1, 1].forEach(function (s) {
      var x = s * w * .2;
      g.add(box(w * .34, .55, d * .9, DARK, x, .08, 0));
      for (var i = 0; i < 7; i++) {
        var z = -d * .38 + i * d * .76 / 6;
        var wh = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, w * .12, 10), Scene3D.mat(0x737d79));
        wh.rotation.z = Math.PI / 2; wh.position.set(x, .35, z); g.add(wh);
      }
      for (var p = 0; p < 9; p++) g.add(box(w * .36, .08, .16, 0x68736e, x, .65, -d * .42 + p * d * .84 / 8));
    });
    g.add(cyl(w * .2, w * .22, .28, 16, 0x7d8580, 0, .65, 0));
    g.add(box(w * .56, .75, d * .65, Y, -w * .06, .85, 0));
    g.add(box(w * .25, .85, d * .68, YD, -w * .28, 1.15, 0));
    cab(g, w * .12, 1.35, -d * .12, w * .24, 1.25, d * .48);
    // 动臂、斗杆和铲斗朝向 +x
    var boomLen = w * .52;
    var boom = box(.48, .55, boomLen, Y, w * .28, 2.0, 0);
    boom.rotation.z = -.58; g.add(boom);
    var stick = box(.36, .42, w * .42, Y, w * .58, 2.35, 0);
    stick.rotation.z = .85; g.add(stick);
    var bucket = box(.85, .55, .9, 0x6f7772, w * .75, .85, 0);
    bucket.rotation.z = -.28; g.add(bucket);
    var hyd1 = cyl(.07, .07, w * .38, 8, 0xc6cfcb, w * .33, 2.1, 0);
    hyd1.rotation.z = -.58; g.add(hyd1);
    var hyd2 = cyl(.055, .055, w * .3, 8, 0xc6cfcb, w * .55, 2.2, 0);
    hyd2.rotation.z = .85; g.add(hyd2);
    K.mergeStatic(g); return g;
  }

  function truck(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w * .94, .28, d * .72, DARK, 0, .55, 0));
    wheels(g, w, d, 3);
    cab(g, -w * .34, .8, 0, w * .24, 1.45, d * .82);
    // 货斗在 +x，栏板和加强筋
    var bx = w * .1, bw = w * .65;
    g.add(box(bw, .18, d * .86, 0x7d8987, bx, .85, 0));
    [-1, 1].forEach(function (s) { g.add(box(bw, 1.05, .12, 0x9aa9a6, bx, 1.0, s * d * .43)); });
    g.add(box(.12, 1.05, d * .86, 0x879693, bx + bw / 2, 1.0, 0));
    g.add(box(.12, 1.15, d * .86, 0x788783, bx - bw / 2, 1.0, 0));
    for (var i = 0; i < 6; i++) [-1, 1].forEach(function (s) {
      g.add(box(.08, 1.08, .16, 0x657672, bx - bw / 2 + i * bw / 5, 1.0, s * d * .45));
    });
    var hoist = cyl(.12, .12, 1.5, 10, 0x65716e, bx - bw * .32, .65, 0);
    hoist.rotation.z = -.25; g.add(hoist);
    K.mergeStatic(g); return g;
  }

  function mixer(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w * .94, .28, d * .72, DARK, 0, .55, 0));
    wheels(g, w, d, 3);
    cab(g, -w * .36, .8, 0, w * .22, 1.45, d * .82);
    var drum = new THREE.Mesh(new THREE.CylinderGeometry(d * .34, d * .46, w * .48, 18),
      Scene3D.mat(0xd4d7ce, { roughness: .55, metalness: .12 }));
    drum.rotation.z = Math.PI / 2; drum.position.set(w * .08, 1.85, 0); g.add(drum);
    for (var i = 0; i < 3; i++) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(d * (.35 + i * .025), .045, 6, 20),
        Scene3D.mat(0x6f8b83));
      ring.rotation.y = Math.PI / 2; ring.position.set(-w * .08 + i * w * .15, 1.85, 0); g.add(ring);
    }
    var hopper = boxC(.9, .65, d * .55, 0x718780, w * .38, 2.0, 0);
    hopper.rotation.z = -.25; g.add(hopper);
    var chute = box(.35, .12, d * .3, 0x87918c, w * .43, 1.1, d * .32);
    chute.rotation.z = .35; g.add(chute);
    g.add(cyl(.18, .18, .65, 10, 0x8c9994, -w * .18, .85, -d * .36));
    K.mergeStatic(g); return g;
  }

  function pump(w, h, d) {
    var g = new THREE.Group();
    g.add(box(w * .94, .3, d * .74, DARK, 0, .55, 0));
    wheels(g, w, d, 3);
    cab(g, -w * .37, .8, 0, w * .2, 1.4, d * .8);
    g.add(box(w * .48, .85, d * .72, 0xd0c6a5, w * .02, .85, 0));
    g.add(boxC(w * .22, .55, d * .55, 0x657a7c, w * .25, 1.5, 0));
    // 四只支腿与垫板
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) {
      var x = sx * w * .32, z = sz * d * .58;
      g.add(box(.18, .18, d * .35, MET, x, .62, sz * d * .43));
      g.add(boxC(.16, .65, .16, MET, x, .35, z));
      g.add(box(.65, .1, .65, 0x6e7773, x, .02, z));
    }); });
    // 折叠臂架
    var segs = [[w * .18, 1.8, 0, w * .38, 4.3], [w * .38, 4.3, 0, w * .1, 7.2], [w * .1, 7.2, 0, -w * .18, 9.0]];
    segs.forEach(function (s, i) {
      var dx = s[2] - s[0], dy = s[4] - s[1], len = Math.sqrt(dx * dx + dy * dy);
      var b = box(.28, .34, len, YD, (s[0] + s[2]) / 2, (s[1] + s[4]) / 2, 0);
      b.rotation.x = Math.atan2(dx, dy); g.add(b);
      g.add(cyl(.045, .045, len, 6, 0xbec7c3, b.position.x, b.position.y, .2)).rotation.x = b.rotation.x;
    });
    K.mergeStatic(g); return g;
  }

  function pileRig(w, h, d, p) {
    var g = new THREE.Group(), rig = p.pr.rig || '旋挖钻机';
    [-1, 1].forEach(function (s) {
      var x = s * w * .28;
      g.add(box(w * .25, .55, d * .9, DARK, x, .08, 0));
      for (var i = 0; i < 5; i++) {
        var wh = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, w * .14, 10), Scene3D.mat(0x7b8580));
        wh.rotation.z = Math.PI / 2; wh.position.set(x, .35, -d * .32 + i * d * .16); g.add(wh);
      }
    });
    g.add(box(w * .62, .65, d * .75, Y, 0, .72, 0));
    cab(g, -w * .16, 1.25, -d * .1, w * .25, 1.25, d * .5);
    if (rig === '静压桩机') {
      g.add(box(w * .34, 1.1, d * .92, 0x7b8177, w * .22, 1.2, 0));
      for (var j = 0; j < 4; j++) g.add(box(.35, .55, .55, 0x555f5c, w * .12, 1.1, -d * .3 + j * d * .2));
      g.add(box(.5, h * .55, .5, YD, w * .3, 1.6, 0));
    } else {
      var mastH = Math.max(8, h);
      g.add(box(.48, mastH, .48, YD, w * .24, 1.1, 0));
      g.add(box(.28, mastH * .92, .28, 0x725f2f, w * .34, 1.3, 0));
      for (var k = 0; k < Math.floor(mastH / 1.4); k++) {
        g.add(box(.85, .09, .16, Y, w * .29, 1.7 + k * 1.35, 0));
      }
      g.add(cyl(.09, .09, mastH * .72, 8, 0x4d5857, w * .39, 2.0, 0));
      if (rig === '旋挖钻机') {
        g.add(cyl(.18, .18, 1.0, 10, MET, w * .39, 1.1, 0));
        var auger = cyl(.12, .28, 1.1, 10, 0x6f7772, w * .39, .15, 0); g.add(auger);
      } else {
        g.add(box(.65, .8, .65, 0x596966, w * .39, 1.0, 0));
      }
      var brace = box(.16, mastH * .6, .16, MET, w * .05, 2.2, 0);
      brace.rotation.z = -.32; g.add(brace);
    }
    K.mergeStatic(g); return g;
  }

  function crane(w, h, d, p) {
    var g = new THREE.Group();
    var H = Math.max(12, h), jib = p.radius || 30;
    var base = w || 3.2;
    g.add(box(base * 1.5, .5, base * 1.5, 0x8c928a, 0, 0, 0));
    g.add(box(base, .35, base, YD, 0, .5, 0));
    // 塔身四角主弦 + 水平/斜腹杆（线框控制面数）
    var pts = [], half = base * .28, step = 2.4;
    function ln(x1,y1,z1,x2,y2,z2){pts.push(new THREE.Vector3(x1,y1,z1),new THREE.Vector3(x2,y2,z2));}
    [-1,1].forEach(function(sx){[-1,1].forEach(function(sz){ln(sx*half,.7,sz*half,sx*half,H,sz*half);});});
    for (var y = .8; y < H; y += step) {
      var y2 = Math.min(H, y + step);
      [-1,1].forEach(function(s){
        ln(-half,y,s*half,half,y,s*half); ln(s*half,y,-half,s*half,y,half);
        ln(-half,y,s*half,half,y2,s*half);
        ln(s*half,y,-half,s*half,y2,half);
      });
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({color:0xb5943e})));
    var jibLineStart = pts.length;
    g.add(cyl(base * .34, base * .34, .35, 12, MET, 0, H, 0));
    cab(g, base * .45, H + .25, 0, 1.35, 1.25, 1.25);
    // 回转平台、配重、大臂与平衡臂
    g.add(box(2.2, .35, 1.6, YD, 0, H + .15, 0));
    g.add(box(jib, .28, .42, Y, jib / 2, H + 1.25, 0));
    g.add(box(jib, .12, .12, YD, jib / 2, H + 2.0, 0));
    for (var j = 0; j < Math.floor(jib / 2.5); j++) {
      var x = j * 2.5;
      ln(x,H+1.45,0,x+2.5,H+1.45,0);
      ln(x,H+1.45,0,x+2.5,H+2.0,0);
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.slice(jibLineStart)),
      new THREE.LineBasicMaterial({ color: 0xc2a14b })));
    g.add(box(jib * .28, .3, .5, Y, -jib * .14, H + 1.25, 0));
    g.add(box(1.4, 1.2, 1.3, 0x77766a, -jib * .27, H + .75, 0));
    var tx = jib * .68;
    g.add(box(.8, .35, .8, YD, tx, H + .95, 0));
    g.add(cyl(.025,.025,8,5,DARK,tx,H-3.1,0));
    g.add(box(.45,.55,.35,0x59635f,tx,H-7.2,0));
    // 吊钩
    var hook = new THREE.Mesh(new THREE.TorusGeometry(.18,.045,6,10,Math.PI*1.4),Scene3D.mat(DARK));
    hook.position.set(tx,H-7.55,0); g.add(hook);
    return g;
  }

  function hoist(w, h, d) {
    var g = new THREE.Group();
    var H = Math.max(6, h), mx = w * .28;
    var pts=[];
    function ln(x1,y1,z1,x2,y2,z2){pts.push(new THREE.Vector3(x1,y1,z1),new THREE.Vector3(x2,y2,z2));}
    [-.45,.45].forEach(function(sx){[-.35,.35].forEach(function(sz){ln(mx+sx,0,sz,mx+sx,H,sz);});});
    for(var y=0;y<H;y+=1.8){
      [-.45,.45].forEach(function(sx){ln(mx+sx,y,-.35,mx+sx,y,.35);});
      ln(mx-.45,y,-.35,mx+.45,y+1.8,-.35);
      ln(mx+.45,y,.35,mx-.45,y+1.8,.35);
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xb29445})));
    // 吊笼：框架、底板、铁丝网感的横竖杆
    var cw = Math.max(1.8, w * .55), cd = Math.max(1.5, d * .7), cy = Math.min(1.0, H * .25);
    g.add(box(cw,.12,cd,0x77817c,-w*.18,cy,0));
    [-1,1].forEach(function(sx){[-1,1].forEach(function(sz){
      g.add(box(.07,2.2,.07,YD,-w*.18+sx*cw/2,cy+.1,sz*cd/2));
    });});
    for(var r=0;r<4;r++) g.add(box(cw,.035,.035,0x9ca7a2,-w*.18,cy+.45+r*.45,cd/2));
    g.add(boxC(cw*.8,1.7,.05,0x789098,-w*.18,cy+1.15,-cd/2,{transparent:true,opacity:.55}));
    g.add(box(cw+.3,.12,cd+.25,Y,-w*.18,cy+2.35,0));
    // 附墙架
    var tieStart=pts.length;
    for(var a=4;a<H;a+=6){ln(mx,a,0,w/2,a,0);}
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.slice(tieStart)),
      new THREE.LineBasicMaterial({color:0x87938f})));
    K.mergeStatic(g); return g;
  }

  Scene3D.extend({excavator:excavator,truck:truck,mixer:mixer,pump:pump,pileRig:pileRig,crane:crane,hoist:hoist});
})();
