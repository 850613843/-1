/* ============================================================
 * app.js — 临建布置主程序：3D 场布编辑 + DXF 出图
 * ============================================================ */
(function () {
  'use strict';

  if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

  var SNAP = 0.5;

  var S = {
    project: null,
    layout: null,          // 项目共享层：site / basemap / meta
    stage: null,           // 当前阶段：props / roads / staff / fenceH ...
    sel: null,             // {kind:'prop'|'site'|'road', id}
    multi: [],             // 多选追加的构件 id（不含主选）
    box: null,             // 框选矩形（地面坐标）
    mode: 'select',
    placeType: null,
    roadDraft: null,
    drag: null,
    history: [],
    future: [],
    bmHistory: [],          // 底图独立撤销栈（最多 8 份）
    zoneDraft: null,        // 正在绘制的功能分区顶点
    zoneKind: 'office',
    snapGrid: true,
    ready: false,
    snapRot: true,
    ortho: false
  };

  /* ---------------- Three 基础 ---------------- */
  var canvas = document.getElementById('viewport');
  var renderer, scene, camPersp, camOrtho, camera;
  var ground, siteGroup, zoneGroup, propGroup, handleGroup, ghost, bmGroup, bmLines;
  var ray = new THREE.Raycaster();
  var ndc = new THREE.Vector2();
  var orbit = { target: new THREE.Vector3(0, 0, 0), radius: 150, theta: Math.PI / 4, phi: 0.95 };

  function initThree() {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas, antialias: true, alpha: false, preserveDrawingBuffer: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0e0a);
    scene.fog = new THREE.Fog(0x0c0e0a, 260, 620);

    camPersp = new THREE.PerspectiveCamera(42, 1, 0.5, 3000);
    camOrtho = new THREE.OrthographicCamera(-100, 100, 100, -100, -2000, 4000);
    camera = camPersp;

    scene.add(new THREE.HemisphereLight(0x9fb4c8, 0x232619, 0.5));

    var sun = new THREE.DirectionalLight(0xfff0d2, 1.55);
    sun.position.set(90, 150, 80);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    var d = 190;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 600;
    sun.shadow.bias = -0.0016;
    sun.shadow.normalBias = 0.05;
    scene.add(sun);

    var fill = new THREE.DirectionalLight(0x8fa6c0, 0.28);
    fill.position.set(-120, 80, -100);
    scene.add(fill);

    // 大地
    var gmat = new THREE.MeshStandardMaterial({ color: 0x0f120c, roughness: 1 });
    ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), gmat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.6;
    ground.receiveShadow = true;
    scene.add(ground);

    var grid = new THREE.GridHelper(300, 300, 0x333a2a, 0x1e2218);
    grid.material.transparent = true;
    grid.material.opacity = 0.42;
    grid.position.y = -0.35;
    scene.add(grid);

    siteGroup = new THREE.Group(); scene.add(siteGroup);
    zoneGroup = new THREE.Group(); scene.add(zoneGroup);
    propGroup = new THREE.Group(); scene.add(propGroup);
    handleGroup = new THREE.Group(); scene.add(handleGroup);
    bmGroup = new THREE.Group(); scene.add(bmGroup);

    rebuildGhost();
  }

  /* ---------------- 材质缓存 ---------------- */
  var MAT = {
    site: Scene3D.mat(0xffffff, { roughness: 1, side: THREE.DoubleSide }, Scene3D.pavingTex(), 1 / 2.4, 1 / 2.4),
    siteEdge: new THREE.LineBasicMaterial({ color: 0xe2c178 }),
    fence: Scene3D.mat(0xffffff, { roughness: 0.9 }, Scene3D.fenceTex(), 1, 1),
    fenceRail: Scene3D.mat(0x2b4436, { roughness: 0.8 }),
    fencePost: Scene3D.mat(0x3d5a48, { roughness: 0.85 }),
    fenceLamp: Scene3D.mat(0xe8dc9a, { emissive: 0x554a20, roughness: 0.5 }),
    road: Scene3D.mat(0xffffff, { roughness: 0.98, side: THREE.DoubleSide }, Scene3D.asphaltTex(), 1, 1),
    curb: Scene3D.mat(0xd8bd63, { roughness: 0.9 }),
    handle: new THREE.MeshStandardMaterial({ color: 0xf0a05a, roughness: 0.4 }),
    handleTop: new THREE.MeshStandardMaterial({ color: 0xf08fb0, roughness: 0.4 }),
    vtx: new THREE.MeshStandardMaterial({ color: 0xe2c178, roughness: 0.4 }),
    vtxMid: new THREE.MeshStandardMaterial({ color: 0x62c9c0, roughness: 0.4 }),
    ghost: new THREE.MeshStandardMaterial({ color: 0xe2c178, transparent: true, opacity: 0.35 })
  };

  /* ---------------- 布局数据 ---------------- */
  function uid() {
    // 默认布局会在同一毫秒内连续创建几十个构件，纯随机后缀会撞 id
    uidSeq++;
    return 'p' + Date.now().toString(36) + uidSeq.toString(36) +
      Math.floor(Math.random() * 46656).toString(36);
  }
  var uidSeq = 0;

  function rectSite(w, d) {
    return [[0, 0], [w, 0], [w, d], [0, d]];
  }

  function defaultLayout() {
    var site = { pts: rectSite(96, 72) };
    var mk = function (type, x, z, rot, extra, pr) {
      var dft = Catalog.defaults(type);
      var o = {
        id: uid(), type: type, x: x, z: z,
        w: dft.w, d: dft.d, h: dft.h, rot: rot || 0,
        pr: pr ? Object.assign({}, dft.pr, pr) : dft.pr
      };
      if (dft.radius) o.radius = dft.radius;
      if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
      Catalog.recalc(o);
      return o;
    };
    var props = [
        /* 在建工程 */
        mk('basement', 58, 29, 0, { w: 32, d: 20, h: 4 }),
        mk('building', 58, 29, 0, { w: 26, d: 14, h: 27 }),
        mk('crane', 58, 29, 0, null, { radius: 30 }),
        mk('hoist', 75, 31, 0),
        /* 办公区（西上） */
        mk('office', 12, 8, 0, null, { bays: 5, depth: 6, floors: 2 }),
        mk('meet', 28, 9, 0, null, { bays: 2, depth: 6 }),
        mk('toilet', 28, 19, 0),
        mk('flag', 7, 16.5, 0),
        mk('green', 4, 20, 0, { w: 3, d: 3 }),
        /* 施工现场（北） */
        mk('shed', 45, 6, 0),
        mk('rebar', 45, 11, 0),
        mk('aggregate', 58, 6, 0),
        mk('sedPool', 68, 4, 0),
        mk('washPlatform', 77, 4, 0),
        mk('weighbridge', 84, 11, 0),
        mk('powerRoom', 66, 10, 0),
        mk('pumpRoom', 72, 10, 0),
        /* 管理人员生活区（西下） */
        mk('dorm', 11, 47, 0, null, { 'for': '管理人员', struct: '箱式', persons: 3, rooms: 4, floors: 2 }),
        mk('washroom', 25, 45, 0),
        mk('shower', 25, 53, 0),
        mk('drying', 25, 61, 0),
        mk('canteen', 11, 59, 0, null, { 'for': '管理人员', diners: 20, depth: 9 }),
        /* 生活区（东，工人） */
        mk('dorm', 82, 50, 0, null, { 'for': '工人', struct: '板房', persons: 6, rooms: 6, floors: 2 }),
        mk('dorm', 84, 60, 0, null, { 'for': '工人', struct: '箱式', persons: 6, rooms: 6, floors: 2 }),
        mk('canteen', 48, 63, 0, null, { 'for': '工人', diners: 50, depth: 9 }),
        mk('market', 63, 67, 0),
        mk('nightSchool', 70, 67, 0),
        mk('charging', 77, 67, 0),
        mk('refuse', 85, 67, 0),
        mk('clinic', 59, 60, 0),
        /* 大门与消防 */
        mk('gate', 2, 34, Math.PI / 2),
        mk('guard', 7, 34, 0),
        mk('washout', 14, 34, 0),
        mk('firepoint', 32, 22, 0),
        mk('firepoint', 40, 46, 0)
    ];
    var roads = [
      { pts: [[2, 40], [90, 40]], width: 6 },
      { pts: [[35, 40], [35, 8]], width: 4.5 }
    ];
    var meta = {
      unit: '××工程 施工总承包',
      project: '一期',
      designer: '', drafter: '', checker: '',
      date: new Date().toISOString().slice(0, 10),
      company: ''
    };
    var main = Project.makeStage({
      name: '主体结构', key: 'structure', props: props, roads: roads,
      staff: { m: 20, w: 200 }, fenceH: 2.0, level: '二级', sheetNo: '建施-场布-01'
    });
    var earth = Project.makeStage({
      name: '土方开挖及支护', key: 'earth',
      props: [
        mk('pit', 58, 29, 0, { w: 34, d: 22, h: 6 }),
        mk('excavator', 51, 28, 0),
        mk('truck', 70, 57, 0),
        mk('ramp', 58, 49, 0),
        mk('drain', 58, 16, 0),
        mk('sedPool', 68, 4, 0),
        mk('washPlatform', 77, 4, 0),
        mk('gate', 2, 34, Math.PI / 2),
        mk('guard', 7, 34, 0),
        mk('washout', 14, 34, 0),
        mk('powerRoom', 66, 10, 0)
      ],
      roads: [{ pts: [[12, 34], [18, 62], [90, 62]], width: 6 }],
      staff: { m: 12, w: 60 }, fenceH: 2.0,
      level: '二级', sheetNo: '建施-场布-02'
    });
    var project = {
      version: 2,
      site: site,
      meta: meta,
      stages: [earth, main],
      activeId: main.id
    };
    return Project.normalize(project);
  }

  /* ---------------- 当前阶段 / 历史 ---------------- */
  function bindProject() {
    S.layout = S.project;                 // 共享 site / meta
    S.stage = Project.activeStage(S.project);
    // 底图按阶段独立：项目层只做当前阶段底图的镜像，读写仍落到 stage.basemap
    S.project.basemap = S.stage.basemap || null;
    S.layout.staff = S.stage.staff;       // 兼容既有读取入口；写入仍以 stage 为准
    S.layout.props = S.stage.props;
    S.layout.roads = S.stage.roads;
    S.layout.version = Project.VERSION;
  }

  /** 设置当前阶段底图（null 表示清除），保持镜像与阶段存储一致 */
  function setBasemap(bm) {
    if (!S.stage) return;
    S.stage.basemap = bm || null;
    S.project.basemap = S.stage.basemap;
  }

  function switchStage(id) {
    if (!S.project.stages.some(function (s) { return s.id === id; }) || id === S.project.activeId) return;
    S.project.activeId = id;
    S.sel = null; S.mode = 'select'; S.placeType = null; S.roadDraft = null;
    S.drag = null;
    S.bmHistory.length = 0;   // 底图撤销栈按阶段隔离
    removeGhost();
    bindProject();
    rebuild(); syncUI();
    toast('已切换到「' + S.stage.name + '」');
  }

  /** 序列化整个项目（底图 Float32Array 转普通数组，避免变成 {"0":...}） */
  function serializeLayout(opts) {
    opts = opts || {};
    var o = {
      version: Project.VERSION,
      activeId: S.project.activeId,
      site: S.project.site,
      meta: S.project.meta,
      stages: S.project.stages.map(function (s) {
        var st = {
          id: s.id, name: s.name, key: s.key,
          props: s.props, roads: s.roads, zones: s.zones || [], staff: s.staff,
          fenceH: s.fenceH, level: s.level, sheetNo: s.sheetNo, date: s.date
        };
        if (s.basemap && s.basemap.raw && !opts.skipBasemap) st.basemap = packBasemap(s.basemap);
        return st;
      })
    };
    return o;
  }

  /** Float32Array 精简为普通数组（保留 3 位小数），并只保留必要字段 */
  function packBasemap(bm) {
    var arr = new Array(bm.raw.length);
    for (var i = 0; i < bm.raw.length; i++) arr[i] = Math.round(bm.raw[i] * 1000) / 1000;
    return {
      name: bm.name, raw: arr, bbox: bm.bbox, unit: bm.unit,
      rot: bm.rot, ox: bm.ox, oz: bm.oz,
      visible: bm.visible, inDxf: bm.inDxf
    };
  }

  function deserializeLayout(d) {
    var conv = function (bm) {
      if (bm && bm.raw && !(bm.raw instanceof Float32Array)) bm.raw = new Float32Array(bm.raw);
      return bm;
    };
    if (d && d.basemap) conv(d.basemap);   // 旧版：底图挂在项目层
    if (d && Array.isArray(d.stages)) {
      d.stages.forEach(function (s) { if (s.basemap) conv(s.basemap); });
    }
    return Project.normalize(d);
  }

  function restoreProject(raw) {
    // 普通撤销快照不含底图，恢复时按阶段把当前底图带回去
    var keep = {};
    (S.project.stages || []).forEach(function (s) { keep[s.id] = s.basemap || null; });
    S.project = deserializeLayout(raw);
    S.project.stages.forEach(function (s) {
      if (!s.basemap && keep[s.id]) s.basemap = keep[s.id];
    });
    bindProject();
  }

  function snapshot() {
    // 性能关键：底图可能有十几万段线，若随每一步撤销一起 stringify，
    // 60 步会额外占用数百 MB。底图变更单独走 snapshotBasemap。
    S.history.push(JSON.stringify(serializeLayout({ skipBasemap: true })));
    if (S.history.length > 60) S.history.shift();
    S.future.length = 0;
  }

  /** 底图导入/清除/缩放/旋转前调用：单独保存一份底图快照，避免污染普通撤销 */
  function snapshotBasemap() {
    var bm = S.project.basemap;
    S.bmHistory.push(bm ? JSON.stringify(bm, function (k, v) {
      return (k === 'raw' && v && v.length != null) ? Array.prototype.slice.call(v) : v;
    }) : 'null');
    if (S.bmHistory.length > 8) S.bmHistory.shift();
  }

  function restoreBasemapSnapshot(raw) {
    var bm = raw === 'null' ? null : JSON.parse(raw);
    if (bm && bm.raw) bm.raw = new Float32Array(bm.raw);
    setBasemap(bm);
  }

  function undoBasemap() {
    if (!S.bmHistory.length) return false;
    restoreBasemapSnapshot(S.bmHistory.pop());
    buildBasemap(); syncUI(); markDirty(); scheduleAutosave();
    toast('已撤销上一步底图操作');
    return true;
  }
  function historyJSON() {
    return JSON.stringify(serializeLayout({ skipBasemap: true }));
  }

  function undo() {
    if (!S.history.length) {
      if (undoBasemap()) return;
      return toast('没有可撤销的操作');
    }
    S.future.push(historyJSON());
    restoreProject(JSON.parse(S.history.pop()));
    S.sel = null;
    rebuild(); syncUI(); scheduleAutosave();
  }
  function redo() {
    if (!S.future.length) return toast('没有可重做的操作');
    S.history.push(historyJSON());
    restoreProject(JSON.parse(S.future.pop()));
    S.sel = null;
    rebuild(); syncUI(); scheduleAutosave();
  }

  /* ---------------- 自动保存与恢复 ----------------
   * 方案（不含底图点阵）存 localStorage，体积小、写入快；
   * 底图单独存 IndexedDB（容量大），避免一张大图撑爆 5 MB 配额。
   * ------------------------------------------------ */
  var AUTOSAVE_KEY = 'linjian.autosave.v2';
  var BM_DB = 'linjian-autosave', BM_STORE = 'basemap', BM_KEY = 'current';
  var autosaveTimer = null;
  var lastSaveAt = 0;
  var saveState = 'saved';

  function setSaveState(txt) {
    var elx = document.getElementById('save-state');
    if (elx) elx.textContent = txt;
  }

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') return reject(new Error('no-indexeddb'));
      var req = indexedDB.open(BM_DB, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(BM_STORE)) db.createObjectStore(BM_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('indexeddb error')); };
    });
  }

  function idbPut(value) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(BM_STORE, 'readwrite');
        tx.objectStore(BM_STORE).put(value, BM_KEY);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); reject(tx.error); };
      });
    });
  }

  function idbGet() {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(BM_STORE, 'readonly');
        var req = tx.objectStore(BM_STORE).get(BM_KEY);
        req.onsuccess = function () { db.close(); resolve(req.result || null); };
        req.onerror = function () { db.close(); reject(req.error); };
      });
    });
  }

  function idbDelete() {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(BM_STORE, 'readwrite');
        tx.objectStore(BM_STORE).delete(BM_KEY);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); resolve(); };
      });
    }).catch(function () {});
  }

  function scheduleAutosave() {
    if (!S.ready) return;
    clearTimeout(autosaveTimer);
    setSaveState('保存中…');
    autosaveTimer = setTimeout(function () { saveAutosave(false); }, 900);
  }

  function saveAutosave(silent) {
    try {
      var o = serializeLayout({ skipBasemap: true });
      // 底图按阶段分别存入 IndexedDB（点阵体积大，不放进 localStorage）
      var bmMap = {}, hasBm = false;
      S.project.stages.forEach(function (s) {
        if (s.basemap && s.basemap.raw) { bmMap[s.id] = packBasemap(s.basemap); hasBm = true; }
      });
      o.__savedAt = Date.now();
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(o));
      lastSaveAt = Date.now();
      setSaveState('已自动保存 ' + new Date(lastSaveAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }));
      return hasBm ? idbPut(bmMap).catch(function () {}) : idbDelete();
    } catch (err) {
      // 配额满 / 隐私模式：明确提示，不能假装保存成功
      setSaveState('自动保存失败');
      if (!silent) toast('自动保存失败：' + err.message + '，请用「导出方案」保存文件');
      return Promise.resolve();
    }
  }

  function hasAutosave() {
    try { return !!localStorage.getItem(AUTOSAVE_KEY); } catch (e) { return false; }
  }

  function restoreAutosave() {
    var raw = null;
    try { raw = localStorage.getItem(AUTOSAVE_KEY); } catch (e) { return Promise.resolve(false); }
    if (!raw) return Promise.resolve(false);
    return Promise.resolve().then(function () {
      var d = JSON.parse(raw);
      var at = d.__savedAt || 0;
      delete d.__savedAt;
      return idbGet().catch(function () { return null; }).then(function (map) {
        var project = Project.normalize(d);
        if (map && typeof map === 'object') {
          project.stages.forEach(function (s) {
            var bm = map[s.id];
            if (!bm || !bm.raw) return;
            if (!(bm.raw instanceof Float32Array)) bm.raw = new Float32Array(bm.raw);
            s.basemap = bm;
          });
        }
        S.project = project;
        bindProject();
        S.sel = null; S.mode = 'select';
        rebuild(); syncUI(); fitView();
        S.ready = true;
        setSaveState('已恢复 ' + (at ? new Date(at).toLocaleString('zh-CN') : '上次未保存方案'));
        return true;
      });
    }).catch(function (err) {
      console.warn('自动恢复失败', err);
      return false;
    });
  }

  function clearAutosave() {
    try { localStorage.removeItem(AUTOSAVE_KEY); } catch (e) {}
    idbDelete();
    setSaveState('未保存');
  }

  /* ---------------- 场景重建 ---------------- */
  function shapeFromPlan(pts) {
    var sh = new THREE.Shape();
    sh.moveTo(pts[0][0], -pts[0][1]);
    for (var i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], -pts[i][1]);
    sh.closePath();
    return sh;
  }

  function buildSite(quick) {
    while (siteGroup.children.length) {
      var c = siteGroup.children[0];
      siteGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
    }
    var pts = S.layout.site.pts;
    if (pts.length < 3) return;

    var geo = new THREE.ShapeGeometry(shapeFromPlan(pts));
    geo.rotateX(-Math.PI / 2);
    var floor = new THREE.Mesh(geo, MAT.site);
    floor.position.y = 0.02;
    floor.receiveShadow = true;
    siteGroup.add(floor);

    var linePts = pts.map(function (p) { return new THREE.Vector3(p[0], 0.06, p[1]); });
    linePts.push(linePts[0].clone());
    var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), MAT.siteEdge);
    siteGroup.add(line);

    if (quick) return;   // 拖顶点时只更新地面，围挡/道路松手后再建
    buildFence(pts);
    buildRoads();
  }

  function inwardNormal(a, b, cx, cz) {
    var dx = b[0] - a[0], dz = b[1] - a[1];
    var len = Math.hypot(dx, dz) || 1;
    var nx = -dz / len, nz = dx / len;
    var mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    if ((cx - mx) * nx + (cz - mz) * nz < 0) { nx = -nx; nz = -nz; }
    return [nx, nz];
  }

  var GEO = {
    post: new THREE.BoxGeometry(0.18, 2.4, 0.18),
    rail: new THREE.BoxGeometry(1, 0.14, 0.2),
    lamp: new THREE.SphereGeometry(0.19, 10, 8),
    vtx: new THREE.SphereGeometry(0.75, 14, 12),
    mid: new THREE.SphereGeometry(0.5, 12, 10),
    corner: new THREE.SphereGeometry(0.62, 14, 12),
    top: new THREE.SphereGeometry(0.68, 14, 12)
  };

  function buildFence(pts) {
    var cx = 0, cz = 0;
    pts.forEach(function (p) { cx += p[0]; cz += p[1]; });
    cx /= pts.length; cz /= pts.length;

    var H = (S.stage && S.stage.fenceH != null) ? S.stage.fenceH :
      ((S.layout.site && S.layout.site.fenceH) || 2.0), TH = 0.1, OFF = 0.55;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.01) continue;
      var n = inwardNormal(a, b, cx, cz);
      var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      var count = Math.max(1, Math.round(len / 3.0));
      for (var k = 0; k < count; k++) {
        var t0 = (k + 0.03) / count, t1 = (k + 0.97) / count;
        var segW = len * (t1 - t0);
        var mx = a[0] + (b[0] - a[0]) * (t0 + t1) / 2 + n[0] * OFF;
        var mz = a[1] + (b[1] - a[1]) * (t0 + t1) / 2 + n[1] * OFF;
        var panel = new THREE.Mesh(
          new THREE.BoxGeometry(segW, H, TH),
          Scene3D.mat(0xffffff, { roughness: 0.9 }, Scene3D.fenceTex(), Math.max(1, segW / 3), 1));
        panel.position.set(mx, H / 2, mz);
        panel.rotation.y = -ang;
        panel.castShadow = true; panel.receiveShadow = true;
        siteGroup.add(panel);
        // 顶部压条
        var rail = new THREE.Mesh(GEO.rail, MAT.fenceRail);
        rail.scale.x = segW;
        rail.position.set(mx, H + 0.07, mz);
        rail.rotation.y = -ang;
        siteGroup.add(rail);
        // 警示灯（每 3 段一个）
        if (k % 3 === 0) {
          var lamp = new THREE.Mesh(GEO.lamp, MAT.fenceLamp);
          lamp.position.set(mx - (b[0] - a[0]) / count * 0.5, H + 0.26, mz - (b[1] - a[1]) / count * 0.5);
          siteGroup.add(lamp);
        }
      }
      // 立柱
      var post = new THREE.Mesh(GEO.post, MAT.fencePost);
      post.scale.y = H / 2.4;
      post.position.set(a[0] + n[0] * OFF, H / 2, a[1] + n[1] * OFF);
      post.rotation.y = -ang;
      post.castShadow = true;
      siteGroup.add(post);
    }
  }

  function buildRoads() {
    (S.layout.roads || []).forEach(function (rd) {
      if (!rd.pts || rd.pts.length < 2) return;
      var w = rd.width || 4.5;
      for (var i = 0; i < rd.pts.length - 1; i++) {
        var a = rd.pts[i], b = rd.pts[i + 1];
        var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.01) continue;
        var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        var q = new THREE.Mesh(
          new THREE.PlaneGeometry(len, w),
          Scene3D.mat(0xffffff, { roughness: 0.98, side: THREE.DoubleSide },
            Scene3D.asphaltTex(), Math.max(1, len / 7), 1));
        q.rotation.x = -Math.PI / 2;
        q.rotation.z = -ang;
        q.position.set((a[0] + b[0]) / 2, 0.05, (a[1] + b[1]) / 2);
        q.receiveShadow = true;
        siteGroup.add(q);
        // 路缘石
        var nx = -(b[1] - a[1]) / len * (w / 2 + 0.12), nz = (b[0] - a[0]) / len * (w / 2 + 0.12);
        var curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, 0.24), MAT.curb);
        curb.position.set((a[0] + b[0]) / 2 + nx, 0.09, (a[1] + b[1]) / 2 + nz);
        curb.rotation.y = -ang;
        siteGroup.add(curb);
        var curb2 = curb.clone();
        curb2.position.set((a[0] + b[0]) / 2 - nx, 0.09, (a[1] + b[1]) / 2 - nz);
        siteGroup.add(curb2);
      }
    });
  }

  var propMap = {};

  /* ---------------- 底图 ---------------- */
  var BM_MAT = new THREE.LineBasicMaterial({ color: 0x9fd4f0, transparent: true, opacity: 0.72 });

  function buildBasemap() {
    while (bmGroup.children.length) {
      var c = bmGroup.children[0];
      bmGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
    }
    bmLines = null;
    var bm = S.layout && S.layout.basemap;
    if (!bm || !bm.visible || !bm.raw || !bm.raw.length) return;
    var pts = DxfImport.toPlan(bm.raw, bm);
    var n = pts.length / 2;
    var arr = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      arr[i * 3] = pts[i * 2];
      arr[i * 3 + 1] = 0.06;
      arr[i * 3 + 2] = pts[i * 2 + 1];
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    bmGroup.add(new THREE.LineSegments(g, BM_MAT));
    bmLines = bmGroup.children[0];
  }

  function readDxfText(buf) {
    // 判断 DXF 版本：AC1021(2007) 及以上为 UTF-8，此前为 ANSI_936(GBK)
    var head = new Uint8Array(buf, 0, Math.min(buf.byteLength, 4000));
    var ascii = '';
    for (var i = 0; i < head.length; i++) ascii += String.fromCharCode(head[i]);
    var m = /\$ACADVER[\s\S]{0,30}?(AC1\d{3})/.exec(ascii);
    var enc = 'utf-8';
    if (m) {
      var ver = parseInt(m[1].slice(2), 10);
      if (ver < 1021) enc = 'gbk';
    }
    try {
      return new TextDecoder(enc).decode(buf);
    } catch (e) {
      return new TextDecoder('utf-8').decode(buf);
    }
  }

  /** 把 DXF 文本装载为底图 */
  function loadDxfText(text, name) {
    try {
      var unit = parseFloat(el('bm-unit').value) || 0.001;
      var res = DxfImport.read(text, { unit: unit, maxSeg: 120000 });
      if (!res.segCount) {
        toast('该图纸中未找到可用线条，可能是纯文字或已加密');
        return;
      }
      snapshotBasemap();
      setBasemap({
        name: name, raw: res.raw, bbox: res.bbox,
        unit: unit, rot: 0, ox: 0, oz: 0,
        visible: true, inDxf: false
      });
      DxfImport.centerOn(S.layout.basemap, S.layout.site.pts);
      buildBasemap(); syncUI(); fitView(); markDirty();
      toast('底图已导入当前阶段「' + S.stage.name + '」：' + res.segCount.toLocaleString() + ' 段线' +
        (res.blocks ? ' / ' + res.blocks + ' 个块' : ''));
    } catch (e) {
      console.error(e);
      toast('底图导入失败：' + e.message);
    }
  }

  /** DWG：桌面版交主进程调用本机 CAD 转换，浏览器版给出引导 */
  function importDwg(file) {
    var nb = window.nativeBridge;
    if (!nb || !nb.convertDwg) {
      el('bm-state').textContent = '需先转 DXF';
      toast('浏览器无法直接解析 DWG：请用 AutoCAD 另存为 DXF，或改用桌面版自动转换');
      return;
    }
    el('bm-state').textContent = '转换中…';
    toast('正在调用本机 CAD 转换 DWG，请稍候…');
    file.arrayBuffer().then(function (buf) {
      return nb.convertDwg(file.name, new Uint8Array(buf));
    }).then(function (r) {
      if (!r || !r.ok) {
        el('bm-state').textContent = '未导入';
        if (r && r.reason === 'no-converter') {
          toast('未找到可用的 DWG 转换器：请安装 AutoCAD 或 ODA File Converter');
        } else {
          toast('DWG 转换失败：' + ((r && r.message) || '未知错误'));
        }
        return;
      }
      loadDxfText(r.dxf, file.name.replace(/\.dwg$/i, '.dxf'));
    }).catch(function (e) {
      console.error(e);
      el('bm-state').textContent = '未导入';
      toast('DWG 转换失败：' + e.message);
    });
  }

  function importDxf(file) {
    if (/\.dwg$/i.test(file.name || '')) { importDwg(file); return; }
    var fr = new FileReader();
    fr.onload = function () {
      loadDxfText(readDxfText(fr.result), file.name);
    };
    fr.onerror = function () { toast('文件读取失败'); };
    fr.readAsArrayBuffer(file);
  }

  function setBasemapRot(rot) {
    var bm = S.layout.basemap;
    if (!bm) return;
    snapshotBasemap();
    bm.rot = rot;
    DxfImport.centerOn(bm, S.layout.site.pts);
    buildBasemap(); markDirty(); scheduleAutosave();
  }

  function basemapCenter() {
    var bm = S.layout.basemap;
    if (!bm) return toast('尚未导入底图');
    snapshotBasemap();
    DxfImport.centerOn(bm, S.layout.site.pts);
    buildBasemap(); markDirty(); scheduleAutosave();
    toast('底图已居中对齐场地');
  }

  function basemapClear() {
    if (!S.layout.basemap) return;
    snapshotBasemap();
    setBasemap(null);
    buildBasemap(); syncUI(); markDirty(); scheduleAutosave();
    toast('底图已清除');
  }

  /* ---------------- 功能分区 ---------------- */
  var ZONE_STYLE = {
    site: { color: 0xd8a84e, name: '施工生产区' },
    office: { color: 0x5aa9e6, name: '办公区' },
    living: { color: 0x67c587, name: '生活区' }
  };

  function zoneLinePts(pts, y) {
    var v = pts.map(function (q) { return new THREE.Vector3(q[0], y, q[1]); });
    v.push(v[0].clone());
    return v;
  }

  function buildZones() {
    while (zoneGroup.children.length) {
      var c = zoneGroup.children[0];
      zoneGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
      if (c.material && c.material.dispose) c.material.dispose();
    }
    var zones = S.stage.zones || [];
    zones.forEach(function (z) {
      if (!z.pts || z.pts.length < 3) return;
      var st = ZONE_STYLE[z.kind] || ZONE_STYLE.site;
      // 半透明填充 + 实线边界（不遮挡场地与构件）
      var geo = new THREE.ShapeGeometry(shapeFromPlan(z.pts));
      geo.rotateX(-Math.PI / 2);
      var mat = new THREE.MeshBasicMaterial({
        color: st.color, transparent: true, opacity: 0.08,
        side: THREE.DoubleSide, depthWrite: false
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.045;
      zoneGroup.add(mesh);
      var line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(zoneLinePts(z.pts, 0.09)),
        new THREE.LineDashedMaterial({ color: st.color, dashSize: 1.6, gapSize: 0.9, linewidth: 2 })
      );
      line.computeLineDistances();
      zoneGroup.add(line);
    });

    // 正在绘制的分区草稿
    if (S.zoneDraft && S.zoneDraft.pts.length) {
      var st2 = ZONE_STYLE[S.zoneDraft.kind] || ZONE_STYLE.office;
      var pts = S.zoneDraft.pts.slice();
      if (S.zoneDraft.cursor) pts.push(S.zoneDraft.cursor);
      var lg = new THREE.BufferGeometry().setFromPoints(pts.map(function (q) {
        return new THREE.Vector3(q[0], 0.12, q[1]);
      }));
      zoneGroup.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: st2.color })));
      S.zoneDraft.pts.forEach(function (q) {
        var dot = new THREE.Mesh(GEO.vtx, MAT.vtxMid);
        dot.position.set(q[0], 0.3, q[1]);
        zoneGroup.add(dot);
      });
    }
  }

  function startZone() {
    S.mode = 'zone';
    S.placeType = null;
    removeGhost();
    S.zoneKind = el('zone-kind').value || 'office';
    S.zoneDraft = { kind: S.zoneKind, pts: [], cursor: null };
    syncUI(); markDirty();
    toast('沿分区边界逐点单击，Enter 闭合，Esc 取消');
  }

  function finishZone() {
    if (!S.zoneDraft) return;
    if (S.zoneDraft.pts.length < 3) { toast('至少需要 3 个边界点'); return; }
    snapshot();
    S.stage.zones = S.stage.zones || [];
    S.stage.zones.push({
      id: uid('zn'), kind: S.zoneDraft.kind,
      name: (ZONE_STYLE[S.zoneDraft.kind] || {}).name || '功能分区',
      pts: S.zoneDraft.pts.map(function (q) { return q.slice(); })
    });
    S.zoneDraft = null;
    S.mode = 'select';
    rebuild(); syncUI(); scheduleAutosave();
    toast('功能分区已添加');
  }

  function cancelZone() {
    S.zoneDraft = null;
    S.mode = 'select';
    buildZones(); syncUI(); markDirty();
  }

  function deleteZone(id) {
    var zs = S.stage.zones || [];
    var i = zs.findIndex(function (z) { return z.id === id; });
    if (i < 0) return;
    snapshot();
    zs.splice(i, 1);
    rebuild(); syncUI(); scheduleAutosave();
  }

  function clearZones() {
    if (!(S.stage.zones || []).length) return;
    snapshot();
    S.stage.zones = [];
    rebuild(); syncUI(); scheduleAutosave();
  }

  function renderZoneList() {
    var box = el('zone-list');
    if (!box) return;
    var zones = S.stage.zones || [];
    el('zone-info').textContent = zones.length + ' 个区';
    if (!zones.length) { box.innerHTML = '<p class="tip" style="margin:6px 0 0">尚未划分功能分区</p>'; return; }
    box.innerHTML = zones.map(function (z) {
      var a = 0;
      if (typeof Standards !== 'undefined') a = Standards.polyArea(z.pts);
      return '<div class="zone-row"><i class="zone-dot zk-' + z.kind + '"></i>' +
        '<span>' + z.name + '</span><em>' + a.toFixed(0) + ' ㎡</em>' +
        '<button class="zone-del" data-zone-del="' + z.id + '" title="删除分区">×</button></div>';
    }).join('') + (zones.length ? '<button class="mini wide" id="btn-zone-clear" style="margin-top:6px">清空全部分区</button>' : '');
    box.querySelectorAll('[data-zone-del]').forEach(function (b) {
      b.addEventListener('click', function () { deleteZone(this.dataset.zoneDel); });
    });
    var clr = el('btn-zone-clear');
    if (clr) clr.addEventListener('click', clearZones);
  }

  function buildProps() {
    while (propGroup.children.length) propGroup.remove(propGroup.children[0]);
    propMap = {};
    S.layout.props.forEach(function (p) {
      if (p.hidden) return;                 // 隐藏的构件不构建几何，但保留数据
      var g = Scene3D.build(p);
      if (g) { propGroup.add(g); propMap[p.id] = g; }
    });
  }

  /* ---------------- 多选 / 测量 / 锁定 ---------------- */
  function selIds() {
    var ids = [];
    if (S.sel && S.sel.kind === 'prop') ids.push(S.sel.id);
    S.multi.forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
    return ids;
  }
  function selProps() {
    var ids = selIds();
    return S.layout.props.filter(function (p) { return ids.indexOf(p.id) >= 0; });
  }
  function setSel(id, additive) {
    if (!additive) {
      S.multi = [];
      S.sel = id ? { kind: 'prop', id: id } : null;
      return;
    }
    // Shift 点击：加入/移出多选集合
    if (S.sel && S.sel.kind === 'prop' && S.sel.id !== id) {
      if (S.multi.indexOf(S.sel.id) < 0) S.multi.push(S.sel.id);
    }
    var i = S.multi.indexOf(id);
    if (i >= 0) { S.multi.splice(i, 1); if (S.sel && S.sel.id === id) S.sel = null; }
    else if (S.sel && S.sel.id === id) { S.sel = null; }
    else if (!S.sel) { S.sel = { kind: 'prop', id: id }; }
    else { S.multi.push(id); }
  }
  function clearSel() { S.sel = null; S.multi = []; }

  function toggleLock() {
    var list = selProps();
    if (!list.length) return toast('请先选中构件');
    var lock = !list.every(function (p) { return p.locked; });
    snapshot();
    list.forEach(function (p) { p.locked = lock; });
    rebuild(); syncUI(); scheduleAutosave();
    toast(lock ? '已锁定 ' + list.length + ' 个构件' : '已解锁 ' + list.length + ' 个构件');
  }

  function hideSel() {
    var list = selProps();
    if (!list.length) return toast('请先选中构件');
    snapshot();
    list.forEach(function (p) { p.hidden = true; });
    clearSel();
    rebuild(); syncUI(); scheduleAutosave();
    toast('已隐藏 ' + list.length + ' 个构件（「全部显示」可恢复）');
  }

  function showAll() {
    var n = 0;
    snapshot();
    S.layout.props.forEach(function (p) {
      if (p.hidden || p.locked) n++;
      p.hidden = false; p.locked = false;
    });
    rebuild(); syncUI(); scheduleAutosave();
    toast(n ? '已恢复显示并解锁全部构件' : '没有隐藏或锁定的构件');
  }

  function alignSel(kind) {
    var list = selProps();
    if (list.length < 2) return toast('至少选中 2 个构件才能对齐');
    snapshot();
    var base = getSelProp() || list[0];
    var rb = Standards.rectOf(base);
    list.forEach(function (p) {
      if (p === base) return;
      var r = Standards.rectOf(p);
      if (kind === 'l') p.x += rb.x0 - r.x0;
      else if (kind === 'r') p.x += rb.x1 - r.x1;
      else if (kind === 'cx') p.x += (rb.x0 + rb.x1) / 2 - (r.x0 + r.x1) / 2;
      else if (kind === 't') p.z += rb.z0 - r.z0;
      else if (kind === 'b') p.z += rb.z1 - r.z1;
      else if (kind === 'cy') p.z += (rb.z0 + rb.z1) / 2 - (r.z0 + r.z1) / 2;
    });
    rebuild(); syncUI(); scheduleAutosave();
    toast('已按「' + (Catalog.titleOf ? Catalog.titleOf(base) : base.type) + '」对齐 ' + list.length + ' 个构件');
  }

  /* ---------------- 测量 ---------------- */
  function startMeasure() {
    S.mode = 'measure';
    S.measure = { pts: [], cursor: null };
    S.placeType = null;
    removeGhost();
    syncUI(); markDirty();
    toast('点击两点测量距离 · Esc 退出');
  }
  function finishMeasure(pt) {
    if (!S.measure) return;
    S.measure.pts.push([snap(pt.x), snap(pt.z)]);
    if (S.measure.pts.length >= 2) {
      var a = S.measure.pts[0], b = S.measure.pts[1];
      var d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      S.measure.result = d;
      el('hint').textContent = '测量结果：' + d.toFixed(2) + ' m（' + Math.abs(b[0] - a[0]).toFixed(2) +
        ' × ' + Math.abs(b[1] - a[1]).toFixed(2) + '）· 继续点击重新测量 · Esc 退出';
      buildMeasure();
      toast('距离 ' + d.toFixed(2) + ' m');
    }
  }
  function buildMeasure() {
    var m = S.measure;
    if (!m) return;
    var old = handleGroup.getObjectByName('measureLine');
    if (old) handleGroup.remove(old);
    var pts = m.pts.slice();
    if (pts.length === 1 && m.cursor) pts.push(m.cursor);
    if (pts.length < 2) return;
    var g = new THREE.Group();
    g.name = 'measureLine';
    g.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(pts[0][0], 0.9, pts[0][1]),
        new THREE.Vector3(pts[1][0], 0.9, pts[1][1])
      ]),
      new THREE.LineBasicMaterial({ color: 0xffd166 })
    ));
    pts.forEach(function (q) {
      var dot = new THREE.Mesh(GEO.vtx, MAT.handleTop);
      dot.position.set(q[0], 0.9, q[1]);
      g.add(dot);
    });
    handleGroup.add(g);
    markDirty();
  }
  function stopMeasure() {
    S.measure = null;
    if (S.mode === 'measure') S.mode = 'select';
    var old = handleGroup.getObjectByName('measureLine');
    if (old) handleGroup.remove(old);
    markDirty();
  }

  /* ---------------- 框选 ---------------- */
  function drawSelBox() {
    var old = handleGroup.getObjectByName('selBox');
    if (old) handleGroup.remove(old);
    if (!S.box) return;
    var b = S.box;
    var x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1);
    var z0 = Math.min(b.z0, b.z1), z1 = Math.max(b.z0, b.z1);
    var v = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]
      .map(function (q) { return new THREE.Vector3(q[0], 0.7, q[1]); });
    var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(v),
      new THREE.LineBasicMaterial({ color: 0x7fd4ff }));
    line.name = 'selBox';
    handleGroup.add(line);
    markDirty();
  }

  function finishBox() {
    if (!S.box) return;
    var b = S.box;
    S.box = null;
    var old = handleGroup.getObjectByName('selBox');
    if (old) handleGroup.remove(old);
    if (!b.moved) { markDirty(); return; }
    var x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1);
    var z0 = Math.min(b.z0, b.z1), z1 = Math.max(b.z0, b.z1);
    var picked = S.layout.props.filter(function (p) {
      return !p.hidden && p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1;
    });
    if (!picked.length) { toast('框内没有构件'); rebuild(); syncUI(); return; }
    S.sel = { kind: 'prop', id: picked[picked.length - 1].id };
    S.multi = picked.slice(0, -1).map(function (p) { return p.id; });
    rebuild(); syncUI();
    toast('已选中 ' + picked.length + ' 个构件（Shift+点击可增减，可整体拖动或对齐）');
  }

  /** 只重建单个构件（改尺寸时用） */
  function updateProp(id) {
    var p = S.layout.props.filter(function (q) { return q.id === id; })[0];
    if (!p) return;
    var old = propMap[id];
    if (old) { propGroup.remove(old); delete propMap[id]; }
    var g = Scene3D.build(p);
    if (g) { propGroup.add(g); propMap[id] = g; }
  }

  /** 只改位置/朝向（拖动时用，零重建） */
  function moveProp(p) {
    var g = propMap[p.id];
    if (g) { g.position.set(p.x, 0, p.z); g.rotation.y = -(p.rot || 0); }
  }

  function buildHandles() {
    while (handleGroup.children.length) handleGroup.remove(handleGroup.children[0]);

    // 场地顶点（金球）+ 边中点（青球）
    if (S.layout.site.pts.length >= 3) {
      S.layout.site.pts.forEach(function (p, i) {
        var s = new THREE.Mesh(GEO.vtx, MAT.vtx);
        s.position.set(p[0], 0.55, p[1]);
        s.userData = { kind: 'siteVtx', index: i };
        handleGroup.add(s);
      });
      S.layout.site.pts.forEach(function (p, i) {
        var q = S.layout.site.pts[(i + 1) % S.layout.site.pts.length];
        var m = new THREE.Mesh(GEO.mid, MAT.vtxMid);
        m.position.set((p[0] + q[0]) / 2, 0.45, (p[1] + q[1]) / 2);
        m.userData = { kind: 'siteMid', index: i };
        handleGroup.add(m);
      });
    }

    // 选中构件：四角 + 顶部
    var sel = getSelProp();
    if (sel) {
      var c = Math.cos(sel.rot || 0), sn = Math.sin(sel.rot || 0);
      var hw = sel.w / 2, hd = sel.d / 2;
      [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].forEach(function (q, i) {
        var x = sel.x + q[0] * c - q[1] * sn;
        var z = sel.z + q[0] * sn + q[1] * c;
        var s = new THREE.Mesh(GEO.corner, MAT.handle);
        s.position.set(x, 0.6, z);
        s.userData = { kind: 'corner', index: i };
        handleGroup.add(s);
      });
      var top = new THREE.Mesh(GEO.top, MAT.handleTop);
      top.position.set(sel.x, Math.max(sel.h, 0.6) + 0.6, sel.z);
      top.userData = { kind: 'top' };
      handleGroup.add(top);
    }
  }

  function rebuild() {
    buildSite();
    buildZones();
    buildProps();
    buildHandles();
    buildMeasure();   // buildHandles 会清空手柄组，测量线需重建
    buildBasemap();
    updateMetrics();
    markDirty();
  }

  /* ---------------- 拾取 ---------------- */
  function setNdc(ev) {
    var r = canvas.getBoundingClientRect();
    ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
  }

  function pickGround() {
    ray.setFromCamera(ndc, camera);
    var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    var pt = new THREE.Vector3();
    var hit = ray.ray.intersectPlane(plane, pt);
    return hit ? pt : null;
  }

  /** 竖直拖动：与过构件中心、朝向相机的竖直面求交，取 y */
  function pickHeight(prop) {
    ray.setFromCamera(ndc, camera);
    var center = new THREE.Vector3(prop.x, prop.h / 2, prop.z);
    var n = camera.position.clone().sub(center);
    n.y = 0;
    if (n.lengthSq() < 1e-6) n.set(0, 0, 1);
    n.normalize();
    var plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(prop.x, 0, prop.z));
    var pt = new THREE.Vector3();
    var hit = ray.ray.intersectPlane(plane, pt);
    return hit ? pt : null;
  }

  function pickObjects(list) {
    ray.setFromCamera(ndc, camera);
    var hits = ray.intersectObjects(list, true);
    return hits.length ? hits[0] : null;
  }

  function getSelProp() {
    if (!S.sel || S.sel.kind !== 'prop') return null;
    return S.layout.props.filter(function (p) { return p.id === S.sel.id; })[0] || null;
  }

  function snap(v) { return S.snapGrid ? Math.round(v / SNAP) * SNAP : Math.round(v * 100) / 100; }

  /* ---------------- 脏标记 + 帧内合并 ----------------
   * 拖动时不再整场重建：位置只改变换矩阵，
   * 尺寸/场地变化合并到下一帧最多执行一次，配合按需渲染。
   * ------------------------------------------------ */
  var needsRender = true;
  var pending = { prop: null, site: false, handles: false, bm: false };

  function markDirty() { needsRender = true; }

  /** 所有改变方案的操作统一走这里：重绘界面 + 防抖自动保存 */
  function commitChange() {
    scheduleAutosave();
  }

  function requestMove(kind, id) {
    if (kind === 'prop') pending.prop = id;
    else if (kind === 'site') { pending.site = true; }
    else if (kind === 'bm') { pending.bm = true; }
    else if (kind === 'handles') { pending.handles = true; }
    needsRender = true;
  }

  function flushPending() {
    if (pending.prop) {
      updateProp(pending.prop);
      pending.prop = null;
      pending.handles = true;
    }
    if (pending.site) {
      buildSite(true);
      pending.site = false;
      pending.handles = true;
    }
    if (pending.bm) {
      buildBasemap();
      pending.bm = false;
    }
    if (pending.handles) {
      buildHandles();
      pending.handles = false;
    }
  }

  /* ---------------- 交互 ---------------- */
  var down = null;
  var orbitState = null;
  var panState = null;

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  canvas.addEventListener('pointerdown', function (e) {
    setNdc(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件无 pointer */ }
    down = { x: e.clientX, y: e.clientY, moved: 0, button: e.button };

    if (e.button === 0 && S.mode === 'measure') {
      var gm = pickGround();
      if (gm) {
        if (!S.measure || S.measure.pts.length >= 2) S.measure = { pts: [], cursor: null };
        finishMeasure(gm);
      }
      return;
    }

    // Shift + 点击构件 = 加选/减选；Shift + 地面拖拽 = 框选
    // 注意：pickGround 对无限平面总会返回交点，必须先判构件，否则永远走框选
    if (e.button === 0 && e.shiftKey) {
      var hb = pickObjects(propGroup.children);
      var hbId = hb && hb.object.userData.propId;
      if (hbId) {
        setSel(hbId, true);
        rebuild(); syncUI();
        return;
      }
      var gsb = pickGround();
      if (gsb) S.box = { x0: gsb.x, z0: gsb.z, x1: gsb.x, z1: gsb.z, moved: false };
      return;
    }

    if (e.button === 0 && S.mode === 'place' && S.placeType) {
      var gp = pickGround();
      if (gp) {
        snapshot();
        var dft = Catalog.defaults(S.placeType);
        var p = {
          id: uid(), type: S.placeType,
          x: snap(gp.x), z: snap(gp.z),
          w: dft.w, d: dft.d, h: dft.h, rot: 0,
          pr: dft.pr
        };
        if (dft.radius) p.radius = dft.radius;
        S.layout.props.push(p);
        S.sel = { kind: 'prop', id: p.id };
        S.mode = 'select'; S.placeType = null;
        removeGhost();
        rebuild(); syncUI();
      }
      return;
    }

    if (e.button === 0 && S.mode === 'road') {
      var g2 = pickGround();
      if (g2) {
        if (!S.roadDraft) { S.roadDraft = { pts: [], width: parseFloat(document.getElementById('road-w').value) }; }
        S.roadDraft.pts.push([snap(g2.x), snap(g2.z)]);
        drawRoadDraft();
        syncUI();
      }
      return;
    }

    if (e.button === 0 && S.mode === 'zone' && S.zoneDraft) {
      var gz = pickGround();
      if (gz) {
        S.zoneDraft.pts.push([snap(gz.x), snap(gz.z)]);
        buildZones(); markDirty(); syncUI();
      }
      return;
    }

    if (e.button === 0 && S.mode === 'bm' && S.layout.basemap) {
      var gb = pickGround();
      if (gb) {
        snapshot();
        S.drag = {
          kind: 'bm', x0: gb.x, z0: gb.z,
          ox: S.layout.basemap.ox || 0, oz: S.layout.basemap.oz || 0
        };
      }
      return;
    }

    if (e.button === 2) { panState = { x: e.clientX, y: e.clientY }; return; }

    // 手柄优先
    var h = pickObjects(handleGroup.children);
    if (h) {
      var ud = h.object.userData;
      if (ud && ud.kind === 'siteVtx') {
        if (e.button === 0) { snapshot(); S.drag = { kind: 'siteVtx', index: ud.index }; }
        return;
      }
      if (ud && ud.kind === 'siteMid') {
        snapshot();
        S.layout.site.pts.splice(ud.index + 1, 0, S.layout.site.pts[ud.index].slice());
        rebuild();
        S.drag = { kind: 'siteVtx', index: ud.index + 1 };
        return;
      }
      if (ud && (ud.kind === 'corner' || ud.kind === 'top')) {
        snapshot();
        S.drag = { kind: ud.kind };
        return;
      }
    }

    var hit = pickObjects(propGroup.children);
    if (hit) {
      var pid = hit.object.userData.propId;
      var target = S.layout.props.filter(function (q) { return q.id === pid; })[0];
      var inSet = selIds().indexOf(pid) >= 0;
      if (!inSet) { S.multi = []; S.sel = { kind: 'prop', id: pid }; }
      var gp2 = pickGround();
      if (!target || target.locked) { rebuild(); syncUI(); return; }  // 锁定件只选中，不拖动
      snapshot();
      S.drag = {
        kind: 'move', id: pid,
        dx: gp2 ? target.x - gp2.x : 0,
        dz: gp2 ? target.z - gp2.z : 0,
        origin: gp2 ? { x: gp2.x, z: gp2.z } : null,
        group: selProps().map(function (q) { return { id: q.id, x: q.x, z: q.z }; })
      };
      rebuild(); syncUI();
      return;
    }

    // 空白：旋转视角
    orbitState = { x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('pointermove', function (e) {
    setNdc(e);
    markDirty();
    if (down) down.moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y);

    if (S.mode === 'place' && S.placeType && !S.drag) {
      var gp = pickGround();
      if (gp && ghost) {
        ghost.position.set(snap(gp.x), 0, snap(gp.z));
        ghost.visible = true;
      }
      return;
    }

    if (S.mode === 'road' && S.roadDraft && S.roadDraft.pts.length) {
      var g3 = pickGround();
      if (g3) {
        S.roadDraft.cursor = [snap(g3.x), snap(g3.z)];
        drawRoadDraft();
      }
      return;
    }

    if (S.mode === 'zone' && S.zoneDraft) {
      var gz2 = pickGround();
      if (gz2) {
        S.zoneDraft.cursor = [snap(gz2.x), snap(gz2.z)];
        buildZones();
      }
      return;
    }

    if (S.box) {
      var gbx = pickGround();
      if (gbx) {
        S.box.x1 = gbx.x; S.box.z1 = gbx.z;
        S.box.moved = Math.abs(S.box.x1 - S.box.x0) + Math.abs(S.box.z1 - S.box.z0) > 1;
        drawSelBox();
      }
      return;
    }

    if (S.mode === 'measure' && S.measure && S.measure.pts.length === 1) {
      var gmm = pickGround();
      if (gmm) { S.measure.cursor = [snap(gmm.x), snap(gmm.z)]; buildMeasure(); }
      return;
    }

    if (S.drag) {
      var gp4 = pickGround();
      if (!gp4) return;
      if (S.drag.kind === 'move') {
        if (S.drag.group && S.drag.group.length > 1 && S.drag.origin) {
          // 多选整体平移：所有构件按同一矢量移动
          var vx = snap(gp4.x) - snap(S.drag.origin.x);
          var vz = snap(gp4.z) - snap(S.drag.origin.z);
          S.drag.group.forEach(function (q) {
            var pp = S.layout.props.filter(function (w) { return w.id === q.id; })[0];
            if (!pp) return;
            pp.x = q.x + vx;
            pp.z = q.z + vz;
            moveProp(pp);
          });
        } else {
          var p = S.layout.props.filter(function (q) { return q.id === S.drag.id; })[0];
          if (p) {
            p.x = snap(gp4.x + S.drag.dx);
            p.z = snap(gp4.z + S.drag.dz);
            moveProp(p);                    // 只改变换，不重建几何
          }
        }
        requestMove('handles'); updateMetrics(); syncSelInputs();
      } else if (S.drag.kind === 'bm') {
        var bm = S.layout.basemap;
        if (bm) {
          bm.ox = S.drag.ox + (gp4.x - S.drag.x0);
          bm.oz = S.drag.oz + (gp4.z - S.drag.z0);
          requestMove('bm');
        }
      } else if (S.drag.kind === 'siteVtx') {
        S.layout.site.pts[S.drag.index] = [snap(gp4.x), snap(gp4.z)];
        requestMove('site'); updateMetrics();               // 只重建地面，围挡松手再建
      } else if (S.drag.kind === 'corner') {
        var pr = getSelProp();
        if (pr) {
          var c = Math.cos(pr.rot || 0), s2 = Math.sin(pr.rot || 0);
          var dx = gp4.x - pr.x, dz = gp4.z - pr.z;
          var lx = dx * c + dz * s2;
          var lz = -dx * s2 + dz * c;
          pr.w = Math.max(0.5, snap(Math.abs(lx) * 2));
          pr.d = Math.max(0.5, snap(Math.abs(lz) * 2));
          requestMove('prop', pr.id); updateMetrics(); syncSelInputs();
        }
      } else if (S.drag.kind === 'top') {
        var pr2 = getSelProp();
        if (pr2) {
          var hp = pickHeight(pr2);
          if (hp) {
            pr2.h = Math.min(120, Math.max(0.4, snap(hp.y < 0.4 ? 0.4 : hp.y)));
            requestMove('prop', pr2.id); updateMetrics(); syncSelInputs();
          }
        }
      }
      return;
    }

    if (orbitState) {
      var dth = (e.clientX - orbitState.x) * 0.006;
      var dph = (e.clientY - orbitState.y) * 0.005;
      orbit.theta -= dth;
      orbit.phi = Math.max(0.12, Math.min(1.45, orbit.phi - dph));
      orbitState = { x: e.clientX, y: e.clientY };
      return;
    }

    if (panState) {
      var dist = orbit.radius * 0.0016;
      var right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      var up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      orbit.target.addScaledVector(right, -(e.clientX - panState.x) * dist);
      orbit.target.addScaledVector(up, (e.clientY - panState.y) * dist);
      panState = { x: e.clientX, y: e.clientY };
    }
  });

  canvas.addEventListener('pointerup', function (e) {
    if (S.box) { finishBox(); down = null; return; }
    if (S.drag) {
      S.drag = null;
      rebuild(); syncUI();
      scheduleAutosave();   // 拖拽结束后落盘（syncUI 已防抖，这里确保生效）
    }
    if (orbitState && down && down.moved < 4 && e.button === 0) {
      S.sel = null;
      rebuild(); syncUI();
    }
    orbitState = null;
    panState = null;
    down = null;
  });

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    var f = e.deltaY > 0 ? 1.12 : 0.89;
    orbit.radius = Math.max(12, Math.min(700, orbit.radius * f));
    markDirty();
  }, { passive: false });

  /* ---------------- 幽灵预览 ---------------- */
  function rebuildGhost() {
    if (ghost) { scene.remove(ghost); ghost = null; }
  }
  function makeGhost(type) {
    rebuildGhost();
    var dft = Catalog.defaults(type);
    var g = Scene3D.build({ id: 'ghost', type: type, x: 0, z: 0, w: dft.w, d: dft.d, h: dft.h, rot: 0, radius: dft.radius });
    if (!g) return;
    g.traverse(function (o) {
      if (o.isMesh) {
        var paint = function (m) {
          var c = m.clone();
          c.transparent = true; c.opacity = 0.45; c.depthWrite = false;
          return c;
        };
        o.material = Array.isArray(o.material) ? o.material.map(paint) : paint(o.material);
      } else if (o.isLineSegments) { o.visible = false; }
    });
    ghost = g;
    ghost.visible = true;
    if (S.layout && S.layout.site && S.layout.site.pts.length) {
      var b = { x0: 1e20, z0: 1e20, x1: -1e20, z1: -1e20 };
      S.layout.site.pts.forEach(function (p) {
        b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]);
        b.z0 = Math.min(b.z0, p[1]); b.z1 = Math.max(b.z1, p[1]);
      });
      ghost.position.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
    }
    scene.add(ghost);
  }
  function removeGhost() {
    if (ghost) { scene.remove(ghost); ghost = null; }
  }

  /* ---------------- 道路草稿 ---------------- */
  var draftLine = null;
  function drawRoadDraft() {
    if (draftLine) { siteGroup.remove(draftLine); draftLine = null; }
    if (!S.roadDraft) return;
    var pts = S.roadDraft.pts.slice();
    if (S.roadDraft.cursor) pts.push(S.roadDraft.cursor);
    if (pts.length < 2) return;
    var v = pts.map(function (p) { return new THREE.Vector3(p[0], 0.08, p[1]); });
    draftLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(v),
      new THREE.LineBasicMaterial({ color: 0xe2c178 }));
    siteGroup.add(draftLine);
  }

  function finishRoad() {
    if (!S.roadDraft || S.roadDraft.pts.length < 2) { cancelRoad(); return; }
    snapshot();
    S.layout.roads.push({ pts: S.roadDraft.pts, width: S.roadDraft.width });
    S.roadDraft = null;
    if (draftLine) { siteGroup.remove(draftLine); draftLine = null; }
    S.mode = 'select';
    rebuild(); syncUI();
    toast('道路已添加');
  }
  function cancelRoad() {
    S.roadDraft = null;
    if (draftLine) { siteGroup.remove(draftLine); draftLine = null; }
    S.mode = 'select';
    syncUI();
  }

  /* ---------------- 指标 ---------------- */
  function siteArea() {
    var p = S.layout.site.pts, a = 0;
    for (var i = 0; i < p.length; i++) {
      var j = (i + 1) % p.length;
      a += p[i][0] * p[j][1] - p[j][0] * p[i][1];
    }
    return Math.abs(a) / 2;
  }

  function updateMetrics() {
    var area = siteArea();
    var foot = 0, count = S.layout.props.length;
    var b = { x0: 1e20, z0: 1e20, x1: -1e20, z1: -1e20 };
    S.layout.site.pts.forEach(function (p) {
      b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]);
      b.z0 = Math.min(b.z0, p[1]); b.z1 = Math.max(b.z1, p[1]);
    });
    var cranes = [];
    S.layout.props.forEach(function (p) {
      if (p.type === 'building' || p.type === 'basement') foot += p.w * p.d;
      if (p.type === 'crane') cranes.push(p);
    });
    document.getElementById('m-area').textContent = area.toFixed(1) + ' m²';
    document.getElementById('m-foot').textContent = foot.toFixed(1) + ' m²';
    document.getElementById('m-rate').textContent = area ? (foot / area * 100).toFixed(1) + ' %' : '—';
    document.getElementById('m-count').textContent = count + ' 件';
    document.getElementById('m-crane').textContent =
      cranes.length ? (cranes.length + ' 台 / R' + (cranes[0].radius || 0) + 'm') : '未布置';

    // 面积指标（按手册分类统计）
    var sum = Standards.summary(S.layout.props);
    document.getElementById('m-office').textContent = sum.office + ' m²';
    document.getElementById('m-dorm').textContent = (sum.dormStaff + sum.dormWorker) + ' m²';
    document.getElementById('m-canteen').textContent = sum.canteen + ' m²';

    // 合规检查使用“共享项目 + 当前阶段”的扁平快照
    var view = Project.flatten(S.project, S.stage);
    var checks = Standards.check(view, S.stage.staff);
    var box = document.getElementById('m-checks');
    box.innerHTML = checks.map(function (c) {
      var tag = c.kind ? '<em class="ck-src ' + (c.kind === '国标' ? 'gb' : (c.kind === '企标' ? 'qy' : 'db')) +
        '">' + c.kind + '</em>' : '';
      return '<div class="ck ' + c.level + '" title="' + (c.ref || '') + '"><span>•</span><span>' +
        c.text + tag + '</span></div>';
    }).join('');
    var nBad = checks.filter(function (c) { return c.level === 'bad'; }).length;
    var nWarn = checks.filter(function (c) { return c.level === 'warn'; }).length;
    document.getElementById('staff-info').textContent = S.stage.staff
      ? (S.stage.staff.m + ' 人 / ' + S.stage.staff.w + ' 人 · ' +
        (nBad ? nBad + ' 项不合规' : (nWarn ? nWarn + ' 项提示' : '校验通过')))
      : '—';

    document.getElementById('site-info').textContent =
      (b.x1 - b.x0).toFixed(0) + ' × ' + (b.z1 - b.z0).toFixed(0) + ' m';
    document.getElementById('road-info').textContent = '共 ' + (S.layout.roads || []).length + ' 段';

    // 功能分区面积（施工 / 办公 / 生活）
    var zArea = { site: 0, office: 0, living: 0 };
    (S.stage.zones || []).forEach(function (z) {
      if (zArea[z.kind] != null && typeof Standards !== 'undefined') zArea[z.kind] += Standards.polyArea(z.pts);
    });
    var zel = document.getElementById('m-zones');
    if (zel) {
      zel.textContent = (S.stage.zones || []).length
        ? zArea.site.toFixed(0) + ' / ' + zArea.office.toFixed(0) + ' / ' + zArea.living.toFixed(0) + ' ㎡'
        : '未分区';
    }
    renderZoneList();
  }

  /* ---------------- UI ---------------- */
  function el(id) { return document.getElementById(id); }

  function buildLibrary() {
    var wrap = el('lib');
    wrap.innerHTML = '';
    var kw = (el('lib-search').value || '').trim().toLowerCase();
    var shown = 0;
    Catalog.groups.forEach(function (gname) {
      var list = Catalog.types.filter(function (t) {
        if (t.group !== gname) return false;
        if (!kw) return true;
        return (t.name + ' ' + t.id + ' ' + gname).toLowerCase().indexOf(kw) >= 0;
      });
      if (!list.length) return;
      var h = document.createElement('div');
      h.className = 'lib-group';
      h.textContent = gname + '（' + list.length + '）';
      wrap.appendChild(h);
      list.forEach(function (t) {
        shown++;
        var b = document.createElement('button');
        b.innerHTML = Catalog.iconSVG(t) + '<span>' + t.name + '</span>';
        b.dataset.type = t.id;
        if (S.placeType === t.id) b.classList.add('active');
        b.title = t.name + ' · 默认 ' + t.dw + '×' + t.dd + '×' + t.dh + ' m' +
          (t.params ? ' · ' + t.params.length + ' 项参数可调' : '');
        b.addEventListener('click', function () {
          if (S.placeType === t.id) { S.placeType = null; S.mode = 'select'; removeGhost(); }
          else {
            S.placeType = t.id; S.mode = 'place';
            makeGhost(t.id);
            toast('点击场地放置「' + t.name + '」，Esc 取消');
          }
          syncUI();
        });
        wrap.appendChild(b);
      });
    });
    if (!shown) {
      var e = document.createElement('div');
      e.className = 'lib-empty';
      e.textContent = '没有匹配「' + kw + '」的构件';
      wrap.appendChild(e);
    }
    var cnt = el('lib-count');
    if (cnt) cnt.textContent = kw ? shown + ' / ' + Catalog.types.length + ' 种' : Catalog.types.length + ' 种';
  }

  /** 面板三页签：构件 / 布置 / 图纸 */
  function initPanelTabs() {
    var tabs = el('panel-tabs');
    if (!tabs) return;
    var saved = null;
    try { saved = localStorage.getItem('lj.pane'); } catch (e) {}
    function show(name) {
      Array.prototype.forEach.call(tabs.children, function (b) {
        b.classList.toggle('active', b.dataset.pane === name);
      });
      Array.prototype.forEach.call(document.querySelectorAll('#panel-body .pane'), function (p) {
        p.classList.toggle('active', p.dataset.pane === name);
      });
      el('panel-body').scrollTop = 0;
      try { localStorage.setItem('lj.pane', name); } catch (e) {}
    }
    Array.prototype.forEach.call(tabs.children, function (b) {
      b.addEventListener('click', function () { show(b.dataset.pane); });
    });
    show(saved && document.querySelector('#panel-body .pane[data-pane="' + saved + '"]') ? saved : 'lib');
  }

  /* ---------------- 阶段 UI ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderStageBar() {
    var wrap = el('stage-tabs');
    wrap.innerHTML = '';
    S.project.stages.forEach(function (st) {
      var b = document.createElement('button');
      b.className = 'stage-tab' + (st.id === S.project.activeId ? ' active' : '');
      b.textContent = st.name;
      b.title = '切换到「' + st.name + '」';
      b.addEventListener('click', function () { switchStage(st.id); });
      wrap.appendChild(b);
    });
    var active = wrap.querySelector('.stage-tab.active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    el('stage-name').value = S.stage.name;
    el('stage-sheet').value = S.stage.sheetNo || '';
    el('stage-date').value = S.stage.date || '';
    var meta = S.project.meta || {};
    el('meta-unit').value = meta.unit || '';
    el('meta-project').value = meta.project || '';
    el('meta-company').value = meta.company || '';
    el('meta-designer').value = meta.designer || '';
    el('meta-drafter').value = meta.drafter || '';
    el('meta-checker').value = meta.checker || '';
    el('btn-dxf').textContent = '导出当前阶段 DXF';
  }

  function startPlace(type) {
    if (!Catalog.byId[type]) return;
    S.placeType = type; S.mode = 'place';
    makeGhost(type);
    syncUI();
    toast('点击场地放置「' + Catalog.byId[type].name + '」，Esc 取消');
  }

  function renderStageGuide() {
    var tpl = Project.template(S.stage.key);
    var idx = Project.activeIndex(S.project) + 1;
    el('stage-index').textContent = idx + ' / ' + S.project.stages.length;
    el('stage-work').textContent = tpl ? tpl.work : '本阶段为自定义布置，可从上一阶段复制后按实际施工安排调整。';
    var sg = el('stage-suggest');
    sg.innerHTML = '';
    var suggest = tpl ? tpl.suggest : [];
    if (!suggest.length) {
      var span = document.createElement('span');
      span.className = 'tip'; span.textContent = '可直接从上方构件库添加。';
      sg.appendChild(span);
    }
    suggest.forEach(function (type) {
      var ct = Catalog.byId[type];
      if (!ct) return;
      var b = document.createElement('button');
      b.textContent = '＋ ' + ct.name;
      b.title = '点击后在场地中放置';
      b.addEventListener('click', function () { startPlace(type); });
      sg.appendChild(b);
    });
    el('stage-focus').innerHTML = tpl
      ? tpl.focus.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')
      : '<li>按本阶段施工组织设计核对机械路线、堆场、消防和临时设施。</li>';
  }

  function openStageModal() {
    renderStageModal();
    el('stage-modal').hidden = false;
  }
  function closeStageModal() { el('stage-modal').hidden = true; }

  function createStage(key, copy) {
    snapshot();
    var st = Project.addStage(S.project, { key: key, copyFrom: !!copy });
    S.sel = null; S.mode = 'select'; S.placeType = null; removeGhost();
    bindProject();
    rebuild(); syncUI(); renderStageModal(); closeStageModal();
    toast(copy ? '已复制当前阶段，构件和道路可独立修改' : '已新建「' + st.name + '」空白阶段');
  }

  function deleteStageById(id) {
    if (S.project.stages.length <= 1) return toast('至少保留一个阶段');
    var st = S.project.stages.filter(function (s) { return s.id === id; })[0];
    if (!st) return;
    // 第一次点击进入确认态，第二次点击才删除；不使用 Electron 支持不一致的 confirm。
    var btn = document.querySelector('#stage-manage-list [data-act=del][data-id="' + id + '"]');
    if (btn && btn.dataset.confirm !== '1') {
      btn.dataset.confirm = '1'; btn.textContent = '确认删除';
      btn.style.color = 'var(--danger)'; btn.style.borderColor = 'var(--danger)';
      setTimeout(function () {
        if (btn.isConnected) { btn.dataset.confirm = '0'; btn.textContent = '删除'; btn.removeAttribute('style'); }
      }, 3500);
      return;
    }
    snapshot();
    var wasActive = S.project.activeId === id;
    Project.deleteStage(S.project, id);
    if (wasActive) { S.sel = null; bindProject(); rebuild(); syncUI(); }
    else renderStageBar();
    renderStageModal();
    toast('阶段「' + st.name + '」已删除，可撤销恢复');
  }

  var renamingStageId = null;
  function renameStageById(id) {
    var st = S.project.stages.filter(function (s) { return s.id === id; })[0];
    if (!st) return;
    renamingStageId = id;
    el('rename-input').value = st.name;
    el('rename-modal').hidden = false;
    setTimeout(function () { el('rename-input').focus(); el('rename-input').select(); }, 30);
  }
  function applyRename() {
    if (!renamingStageId) return;
    var st = S.project.stages.filter(function (s) { return s.id === renamingStageId; })[0];
    var name = el('rename-input').value.trim();
    if (!name) return toast('阶段名称不能为空');
    if (st && name !== st.name) {
      snapshot();
      st.name = name.slice(0, 40);
      if (renamingStageId === S.project.activeId) el('stage-name').value = st.name;
      renderStageBar(); renderStageModal(); markDirty();
    }
    renamingStageId = null;
    el('rename-modal').hidden = true;
  }

  function renderStageModal() {
    var grid = el('stage-new-grid');
    grid.innerHTML = '';
    Project.STAGE_TEMPLATES.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'stage-new';
      b.innerHTML = '<b>' + esc(t.name) + '</b><span>' + esc(t.work) + '</span>';
      b.addEventListener('click', function () { createStage(t.key, false); });
      grid.appendChild(b);
    });
    var list = el('stage-manage-list');
    list.innerHTML = '';
    S.project.stages.forEach(function (st, i) {
      var row = document.createElement('div');
      row.className = 'stage-manage-row' + (st.id === S.project.activeId ? ' current' : '');
      row.innerHTML = '<span class="idx">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<div><span class="nm">' + esc(st.name) + '</span><span class="meta">' +
        st.props.length + ' 个构件 · ' + st.roads.length + ' 段道路 · ' + esc(st.sheetNo || '无图号') +
        '</span></div><div class="stage-row-actions">' +
        '<button data-act="switch">切换</button><button data-act="rename">改名</button>' +
        '<button data-act="up">上移</button><button data-act="down">下移</button>' +
        '<button data-act="del" class="del" data-id="' + esc(st.id) + '">删除</button></div>';
      row.querySelector('[data-act=switch]').addEventListener('click', function () {
        closeStageModal(); switchStage(st.id);
      });
      row.querySelector('[data-act=rename]').addEventListener('click', function () { renameStageById(st.id); });
      row.querySelector('[data-act=up]').addEventListener('click', function () {
        snapshot(); Project.moveStage(S.project, st.id, -1); renderStageBar(); renderStageModal();
      });
      row.querySelector('[data-act=down]').addEventListener('click', function () {
        snapshot(); Project.moveStage(S.project, st.id, 1); renderStageBar(); renderStageModal();
      });
      row.querySelector('[data-act=del]').addEventListener('click', function () { deleteStageById(st.id); });
      list.appendChild(row);
    });
  }

  /* ---------------- F-04 布置模板 ---------------- */
  var PROP_TEMPLATES = {
    office: {
      name: '标准办公区院落',
      items: [
        { type: 'office', dx: 0, dz: 0, pr: { bays: 6, depth: 6, floors: 2 } },
        { type: 'meet', dx: 15, dz: 0, pr: { bays: 3, depth: 6 } },
        { type: 'toilet', dx: 24, dz: 0 },
        { type: 'reception', dx: 0, dz: -8 },
        { type: 'flag', dx: 9, dz: -14 },
        { type: 'boardFive', dx: -9, dz: 0, rot: Math.PI / 2 },
        { type: 'parking', dx: 21, dz: -8 },
        { type: 'accessRamp', dx: 16, dz: 4 },
        { type: 'green', dx: -14, dz: -6 }
      ]
    },
    living: {
      name: '标准生活区院落',
      items: [
        { type: 'dorm', dx: 0, dz: 0, pr: { for: '工人', struct: '箱式', persons: 6, rooms: 6, floors: 2 } },
        { type: 'dorm', dx: 0, dz: 9, pr: { for: '工人', struct: '箱式', persons: 6, rooms: 6, floors: 2 } },
        { type: 'dorm', dx: 0, dz: 18, pr: { for: '工人', struct: '箱式', persons: 6, rooms: 6, floors: 2 } },
        { type: 'canteen', dx: 22, dz: 0, pr: { for: '工人', diners: 300, depth: 9 } },
        { type: 'washroom', dx: 22, dz: 12 },
        { type: 'shower', dx: 22, dz: 19 },
        { type: 'laundry', dx: 30, dz: 12 },
        { type: 'visitRoom', dx: 30, dz: 19 },
        { type: 'refuse', dx: 36, dz: 0 },
        { type: 'septicTank', dx: 22, dz: 26 },
        { type: 'greaseTank', dx: 30, dz: 26 }
      ]
    },
    site: {
      name: '生产区配套',
      items: [
        { type: 'gate', dx: 0, dz: 0 },
        { type: 'guard', dx: 6, dz: 2.5 },
        { type: 'boardFive', dx: 6, dz: -2.5 },
        { type: 'autoWash', dx: 0, dz: -8 },
        { type: 'sedPool', dx: 0, dz: -14, pr: { stages: 3 } },
        { type: 'powerRoom', dx: -10, dz: 0 },
        { type: 'powerBox', dx: -10, dz: 5 },
        { type: 'firepoint', dx: -6, dz: -4 },
        { type: 'fogCannon', dx: 4, dz: -14 }
      ]
    }
  };

  function templateBBox(items) {
    var x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    items.forEach(function (it) {
      var dft = Catalog.defaults(it.type);
      var c = Math.cos(it.rot || 0), s = Math.sin(it.rot || 0);
      [[-dft.w / 2, -dft.d / 2], [dft.w / 2, -dft.d / 2], [dft.w / 2, dft.d / 2], [-dft.w / 2, dft.d / 2]]
        .forEach(function (q) {
          var x = it.dx + q[0] * c - q[1] * s;
          var z = it.dz + q[0] * s + q[1] * c;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x);
          z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        });
    });
    return { x0: x0, x1: x1, z0: z0, z1: z1 };
  }

  function insertTemplate(kind) {
    var tpl = PROP_TEMPLATES[kind];
    if (!tpl) return;
    var tb = templateBBox(tpl.items);
    var pts = (S.layout.site && S.layout.site.pts) || [];
    var sb = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    pts.forEach(function (q) {
      sb.x0 = Math.min(sb.x0, q[0]); sb.x1 = Math.max(sb.x1, q[0]);
      sb.z0 = Math.min(sb.z0, q[1]); sb.z1 = Math.max(sb.z1, q[1]);
    });
    if (!(sb.x1 > sb.x0)) return toast('请先设置场地红线');
    var baseX = (sb.x0 + sb.x1) / 2 - (tb.x0 + tb.x1) / 2;
    var baseZ = (sb.z0 + sb.z1) / 2 - (tb.z0 + tb.z1) / 2;
    var offs = [[0, 0], [tb.x1 - tb.x0 + 12, 0], [-(tb.x1 - tb.x0 + 12), 0],
      [0, tb.z1 - tb.z0 + 12], [0, -(tb.z1 - tb.z0 + 12)],
      [24, 24], [-24, 24], [24, -24], [-24, -24], [48, 0], [-48, 0], [0, 48], [0, -48]];
    var best = [baseX, baseZ], bestScore = 1e9;
    offs.forEach(function (o) {
      var ax = baseX + o[0], az = baseZ + o[1];
      var score = 0;
      var gr = { x0: ax + tb.x0, x1: ax + tb.x1, z0: az + tb.z0, z1: az + tb.z1 };
      if (pts.length >= 3) {
        [[gr.x0, gr.z0], [gr.x1, gr.z0], [gr.x1, gr.z1], [gr.x0, gr.z1]].forEach(function (q) {
          if (!Standards.pointInPoly(q[0], q[1], pts)) score += 60;
        });
      }
      S.layout.props.forEach(function (p) {
        if (Standards.gap(gr, Standards.rectOf(p)) < 1.5) score += 10;
      });
      if (score < bestScore) { bestScore = score; best = [ax, az]; }
    });
    snapshot();
    var ids = [];
    tpl.items.forEach(function (it) {
      var dft = Catalog.defaults(it.type);
      var p = {
        id: uid(), type: it.type,
        x: snap(best[0] + it.dx), z: snap(best[1] + it.dz),
        w: dft.w, d: dft.d, h: dft.h, rot: it.rot || 0,
        pr: Object.assign({}, dft.pr || {}, it.pr || {})
      };
      if (dft.radius) p.radius = dft.radius;
      if (p.pr && Object.keys(p.pr).length) Catalog.recalc(p);
      S.layout.props.push(p);
      ids.push(p.id);
    });
    S.sel = { kind: 'prop', id: ids[0] };
    S.multi = ids.slice(1);
    S.mode = 'select'; S.placeType = null; removeGhost();
    rebuild(); syncUI();
    toast('已插入' + tpl.name + '（' + ids.length + ' 件），可框选整体移动');
  }

  /* ---------------- F-04 方案对比 ---------------- */
  function countByType(props) {
    var o = {};
    (props || []).forEach(function (p) { o[p.type] = (o[p.type] || 0) + 1; });
    return o;
  }
  function openCompare() {
    var sel = el('cmp-stage');
    sel.innerHTML = '';
    S.project.stages.forEach(function (st) {
      if (st.id === S.project.activeId) return;
      var op = document.createElement('option');
      op.value = st.id; op.textContent = st.name;
      sel.appendChild(op);
    });
    if (!sel.options.length) return toast('至少需要两个阶段才能对比');
    el('cmp-body').innerHTML = '<p class="tip">选择另一个阶段后点击「开始对比」。</p>';
    el('cmp-modal').hidden = false;
  }
  function runCompare() {
    var otherId = el('cmp-stage').value;
    var other = S.project.stages.filter(function (s) { return s.id === otherId; })[0];
    if (!other) return;
    var cur = S.stage;
    var ca = countByType(cur.props), cb = countByType(other.props);
    var keys = {};
    Object.keys(ca).forEach(function (k) { keys[k] = 1; });
    Object.keys(cb).forEach(function (k) { keys[k] = 1; });
    var rows = Object.keys(keys).sort().map(function (k) {
      var ct = Catalog.byId[k] || { name: k };
      var d = (ca[k] || 0) - (cb[k] || 0);
      return { name: ct.name, a: ca[k] || 0, b: cb[k] || 0, d: d };
    }).filter(function (r) { return r.d !== 0; });
    function areaOf(list) {
      var a = 0;
      (list || []).forEach(function (p) {
        if (p.type === 'building' || p.type === 'basement') a += p.w * p.d;
      });
      return a;
    }
    var fa = areaOf(cur.props), fb = areaOf(other.props);
    var sa = Standards.summary(cur.props), sb2 = Standards.summary(other.props);
    var h = '<table><thead><tr><th>项目</th><th class="num">' + esc(cur.name) +
      '</th><th class="num">' + esc(other.name) + '</th><th class="num">差值</th></tr></thead><tbody>';
    h += '<tr><td>构件总数</td><td class="num">' + cur.props.length + '</td><td class="num">' +
      other.props.length + '</td><td class="num">' + (cur.props.length - other.props.length) + '</td></tr>';
    h += '<tr><td>道路段数</td><td class="num">' + (cur.roads || []).length + '</td><td class="num">' +
      (other.roads || []).length + '</td><td class="num">' +
      ((cur.roads || []).length - (other.roads || []).length) + '</td></tr>';
    h += '<tr><td>建筑占地</td><td class="num">' + fa.toFixed(1) + '</td><td class="num">' +
      fb.toFixed(1) + '</td><td class="num">' + (fa - fb).toFixed(1) + '</td></tr>';
    h += '<tr><td>临建总面积</td><td class="num">' + sa.temp + '</td><td class="num">' +
      sb2.temp + '</td><td class="num">' + (sa.temp - sb2.temp).toFixed(1) + '</td></tr>';
    h += '</tbody></table>';
    if (rows.length) {
      h += '<table style="margin-top:8px"><thead><tr><th>构件差异</th><th class="num">本阶段</th>' +
        '<th class="num">对比阶段</th><th class="num">差值</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        h += '<tr><td>' + esc(r.name) + '</td><td class="num">' + r.a + '</td><td class="num">' +
          r.b + '</td><td class="num ' + (r.d > 0 ? 'up' : 'down') + '">' +
          (r.d > 0 ? '+' : '') + r.d + '</td></tr>';
      });
      h += '</tbody></table>';
    } else {
      h += '<p class="tip" style="margin-top:8px">两个阶段的构件类型与数量完全一致。</p>';
    }
    el('cmp-body').innerHTML = h;
  }

  function buildShapes() {
    var list = [
      { id: 'rect', name: '矩形' },
      { id: 'notch', name: '折角' },
      { id: 'trap', name: '梯形' },
      { id: 'L', name: 'L 形' },
      { id: 'Lr', name: 'L 形（反）' },
      { id: 'wedge', name: '楔形' }
    ];
    var wrap = el('shapes');
    wrap.innerHTML = '';
    list.forEach(function (s) {
      var b = document.createElement('button');
      b.textContent = s.name;
      b.addEventListener('click', function () { applyShape(s.id); });
      wrap.appendChild(b);
    });
  }

  function applyShape(kind) {
    snapshot();
    var W = parseFloat(el('site-w').value) || 80;
    var D = parseFloat(el('site-d').value) || 60;
    var p;
    if (kind === 'rect') p = [[0, 0], [W, 0], [W, D], [0, D]];
    else if (kind === 'notch') p = [[0, 0], [W, 0], [W, D * 0.62], [W * 0.7, D * 0.62], [W * 0.7, D], [0, D]];
    else if (kind === 'trap') p = [[W * 0.14, 0], [W * 0.86, 0], [W, D], [0, D]];
    else if (kind === 'L') p = [[0, 0], [W, 0], [W, D * 0.55], [W * 0.55, D * 0.55], [W * 0.55, D], [0, D]];
    else if (kind === 'Lr') p = [[0, 0], [W, 0], [W, D], [W * 0.45, D], [W * 0.45, D * 0.45], [0, D * 0.45]];
    else p = [[0, 0], [W, 0], [W, D * 0.8], [W * 0.5, D], [0, D]];
    S.layout.site.pts = p;
    S.sel = null;
    rebuild(); syncUI(); fitView();
  }

  function syncUI() {
    document.querySelectorAll('#lib button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.type === S.placeType);
    });
    var prop = getSelProp();
    el('sel-empty').hidden = !!prop;
    el('sel-body').hidden = !prop;
    el('sel-name').textContent = prop ? (Catalog.byId[prop.type] ? Catalog.byId[prop.type].name : prop.type) : '未选中';
    if (prop) syncSelInputs();
    else el('param-rows').hidden = true;
    el('tb-undo').classList.toggle('active', false);
    var selN = selIds().length;
    el('hint').textContent = S.mode === 'road'
      ? '逐点单击画线 · Enter 完成 · Esc 取消 · 已落 ' + (S.roadDraft ? S.roadDraft.pts.length : 0) + ' 点'
      : (S.mode === 'zone'
        ? '逐点单击画分区边界 · Enter 闭合 · Esc 取消 · 已落 ' + (S.zoneDraft ? S.zoneDraft.pts.length : 0) + ' 点'
        : (S.mode === 'bm'
          ? '按住左键拖动底图对齐红线 · Esc 退出'
          : (S.mode === 'measure'
            ? '点击两点测量距离 · Esc 退出' + (S.measure && S.measure.pts.length ? ' · 已落 ' + S.measure.pts.length + ' 点' : '')
            : (S.mode === 'place'
              ? '点击场地放置构件 · Esc 取消'
              : (selN > 1
                ? '已选 ' + selN + ' 个构件 · 拖动整体移动 · Shift+点击增减 · Delete 删除'
                : '滚轮缩放 · 左键拖空白旋转 · 右键平移 · Shift+拖拽框选')))));

    // 多选时显示对齐按钮
    var showAlign = selN >= 2;
    ['tb-align-l', 'tb-align-cx', 'tb-align-r', 'tb-align-t', 'tb-align-cy', 'tb-align-b', 'align-sep'].forEach(function (id) {
      var b = el(id);
      if (b) b.hidden = !showAlign;
    });

    var bm = S.layout.basemap;
    el('bm-state').textContent = bm
      ? (Math.round((bm.raw.length / 2) / 2).toLocaleString() + ' 段')
      : '未导入';    if (bm) {
      el('bm-show').checked = !!bm.visible;
      el('bm-export').checked = !!bm.inDxf;
      el('bm-unit').value = String(bm.unit || 0.001);
      el('bm-rot').value = String(Math.round((bm.rot || 0) * 10000) / 10000);
    }
    if (S.stage.staff) {
      el('in-managers').value = S.stage.staff.m;
      el('in-workers').value = S.stage.staff.w;
    }
    el('fence-h').value = String(S.stage.fenceH != null ? S.stage.fenceH : 2.0);
    el('site-level').value = S.stage.level || '二级';
    renderStageBar();
    renderStageGuide();

    document.querySelectorAll('.tool[data-tool]').forEach(function (t) {
      t.classList.toggle('active', t.dataset.tool === 'select' && S.mode === 'select');
    });

    // 方案有变更时自动保存（防抖）；启动恢复前 S.ready=false，不会覆盖存档
    if (S.ready) scheduleAutosave();
  }

  function syncSelInputs() {
    var p = getSelProp();
    if (!p) { el('param-rows').hidden = true; return; }
    el('in-w').value = p.w.toFixed(2);
    el('in-d').value = p.d.toFixed(2);
    el('in-h').value = p.h.toFixed(2);
    el('in-x').value = p.x.toFixed(2);
    el('in-z').value = p.z.toFixed(2);
    el('in-rot').value = Math.round((p.rot || 0) * 180 / Math.PI);
    renderParams(p);
  }

  /** 参数面板：按构件类型动态生成（尺寸可由参数推导，不必为每种规格建类型） */
  function renderParams(p) {
    var ct = Catalog.byId[p.type];
    var box = el('param-rows');
    var list = (ct && ct.params) || [];
    if (!list.length) { box.hidden = true; box.innerHTML = ''; return; }
    p.pr = p.pr || Catalog.defaultParams(p.type);
    var html = '<div class="param-title">参数（改后自动换算尺寸）</div>';
    list.forEach(function (d) {
      var v = p.pr[d.key] != null ? p.pr[d.key] : d.def;
      if (d.options) {
        html += '<label class="param"><span>' + d.label + '</span><select data-pk="' + d.key + '">' +
          d.options.map(function (o) {
            return '<option value="' + o + '"' + (o === v ? ' selected' : '') + '>' + o + '</option>';
          }).join('') + '</select></label>';
      } else {
        html += '<label class="param"><span>' + d.label + '</span><input type="number" data-pk="' + d.key +
          '" value="' + v + '" min="' + d.min + '" max="' + d.max + '" step="' + d.step + '">' +
          '<em>' + (d.unit || '') + '</em></label>';
      }
    });
    html += '<div class="param-hint">当前 ' + p.w.toFixed(1) + ' × ' + p.d.toFixed(1) + ' × ' + p.h.toFixed(1) +
      ' m ／ 占地 ' + (p.w * p.d).toFixed(1) + ' ㎡</div>';
    box.innerHTML = html;
    box.hidden = false;

    box.querySelectorAll('[data-pk]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var q = getSelProp();
        if (!q) return;
        var d2 = (Catalog.byId[q.type].params || []).filter(function (x) { return x.key === this.dataset.pk; }, this)[0];
        var raw = this.value;
        var val = (d2 && d2.options) ? raw : parseFloat(raw);
        if (d2 && !d2.options && isNaN(val)) return;
        snapshot();
        q.pr = q.pr || Catalog.defaultParams(q.type);
        q.pr[this.dataset.pk] = val;
        Catalog.recalc(q);
        updateProp(q.id); buildHandles(); markDirty();
        syncSelInputs(); updateMetrics();
      });
    });
  }

  function bindNumInput(id, fn) {
    el(id).addEventListener('change', function () {
      var p = getSelProp();
      if (!p) return;
      snapshot();
      fn(p, parseFloat(this.value));
      rebuild(); syncUI();
    });
  }

  function bindUI() {
    el('lib-search').addEventListener('input', buildLibrary);
    bindNumInput('in-w', function (p, v) { p.w = Math.max(0.5, v || 0.5); });
    bindNumInput('in-d', function (p, v) { p.d = Math.max(0.5, v || 0.5); });
    bindNumInput('in-h', function (p, v) { p.h = Math.max(0.2, v || 0.2); });
    bindNumInput('in-x', function (p, v) { p.x = v; });
    bindNumInput('in-z', function (p, v) { p.z = v; });
    bindNumInput('in-rot', function (p, v) { p.rot = (v || 0) * Math.PI / 180; });

    el('snap-grid').addEventListener('change', function () { S.snapGrid = this.checked; });
    el('snap-rot').addEventListener('change', function () { S.snapRot = this.checked; });

    document.querySelectorAll('.sel-actions .mini').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.dataset.act;
        if (act === 'rot') rotateSel();
        if (act === 'dup') dupSel();
        if (act === 'del') delSel();
      });
    });

    el('btn-road').addEventListener('click', function () {
      if (S.mode === 'road') { finishRoad(); }
      else {
        S.mode = 'road'; S.placeType = null; removeGhost();
        S.roadDraft = { pts: [], width: parseFloat(el('road-w').value) };
        syncUI();
        toast('逐点单击画线，Enter 完成，Esc 取消');
      }
    });
    el('road-w').addEventListener('input', function () {
      el('road-w-val').textContent = this.value;
      if (S.roadDraft) S.roadDraft.width = parseFloat(this.value);
    });

    /* ---- 人数与指标 ---- */
    function syncStaff() {
      snapshot();
      S.stage.staff = {
        m: Math.max(0, parseInt(el('in-managers').value, 10) || 0),
        w: Math.max(0, parseInt(el('in-workers').value, 10) || 0)
      };
      updateMetrics();
      if (!el('needs-box').hidden) renderNeeds();
    }
    el('in-managers').addEventListener('change', syncStaff);
    el('in-workers').addEventListener('change', syncStaff);

    el('fence-h').addEventListener('change', function () {
      snapshot();
      S.stage.fenceH = parseFloat(this.value) || 2.0;
      buildSite();
      markDirty(); updateMetrics();
      toast('本阶段围挡高度改为 ' + S.stage.fenceH.toFixed(1) + ' m');
    });

    el('site-level').addEventListener('change', function () {
      snapshot();
      S.stage.level = this.value;
    });

    function renderNeeds() {
      var rows = Standards.needs(S.stage.staff || { m: 20, w: 200 });
      var groups = {};
      rows.forEach(function (r) { (groups[r.g] = groups[r.g] || []).push(r); });
      var html = '<table class="needs"><thead><tr><th>项目</th><th>需求</th><th>依据</th></tr></thead><tbody>';
      Object.keys(groups).forEach(function (g) {
        html += '<tr class="needs-g"><td colspan="3">' + g + '</td></tr>';
        groups[g].forEach(function (r) {
          var tag = r.kind ? ' <em class="ck-src ' + (r.kind === '国标' ? 'gb' : (r.kind === '企标' ? 'qy' : 'db')) +
            '">' + r.kind + '</em>' : '';
          html += '<tr><td>' + r.name + '</td><td>' + r.need + '</td><td class="dim">' + r.rule + tag + '</td></tr>';
        });
      });
      html += '</tbody></table>';
      el('needs-box').innerHTML = html;
    }
    el('btn-needs').addEventListener('click', function () {
      var box = el('needs-box');
      if (box.hidden) { renderNeeds(); box.hidden = false; }
      else box.hidden = true;
    });

    /* ---- 布置模板 / 方案对比（F-04） ---- */
    document.querySelectorAll('[data-tpl]').forEach(function (b) {
      b.addEventListener('click', function () { insertTemplate(b.dataset.tpl); });
    });
    el('btn-compare').addEventListener('click', openCompare);
    el('cmp-close').addEventListener('click', function () { el('cmp-modal').hidden = true; });
    el('cmp-done').addEventListener('click', function () { el('cmp-modal').hidden = true; });
    el('btn-cmp-run').addEventListener('click', runCompare);
    el('cmp-modal').addEventListener('click', function (e) {
      if (e.target === this) el('cmp-modal').hidden = true;
    });

    /* ---- 阶段管理 ---- */
    el('btn-stage-add').addEventListener('click', openStageModal);
    el('btn-stage-manage').addEventListener('click', openStageModal);
    el('stage-modal-close').addEventListener('click', closeStageModal);
    el('stage-modal-done').addEventListener('click', closeStageModal);
    el('stage-modal').addEventListener('click', function (e) {
      if (e.target === this) closeStageModal();
    });
    el('btn-stage-copy').addEventListener('click', function () { createStage(S.stage.key, true); });
    el('stage-name').addEventListener('change', function () {
      var name = this.value.trim();
      if (!name) { this.value = S.stage.name; return; }
      snapshot();
      S.stage.name = name.slice(0, 40);
      renderStageBar();
    });
    el('stage-sheet').addEventListener('change', function () {
      snapshot(); S.stage.sheetNo = this.value.trim();
    });
    el('stage-date').addEventListener('change', function () {
      snapshot(); S.stage.date = this.value;
    });
    el('rename-ok').addEventListener('click', applyRename);
    el('rename-cancel').addEventListener('click', function () {
      renamingStageId = null; el('rename-modal').hidden = true;
    });
    el('rename-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); applyRename(); }
      if (e.key === 'Escape') { renamingStageId = null; el('rename-modal').hidden = true; }
    });
    [['meta-unit', 'unit'], ['meta-project', 'project'], ['meta-company', 'company'],
      ['meta-designer', 'designer'], ['meta-drafter', 'drafter'], ['meta-checker', 'checker']
    ].forEach(function (pair) {
      el(pair[0]).addEventListener('change', function () {
        snapshot();
        S.project.meta[pair[1]] = this.value.trim();
      });
    });

    /* ---- 底图 ---- */
    el('btn-bm').addEventListener('click', function () { el('file-dxf').click(); });
    el('file-dxf').addEventListener('change', function (e) {
      var f = e.target.files[0];
      if (f) importDxf(f);
      e.target.value = '';
    });
    el('bm-unit').addEventListener('change', function () {
      var bm = S.layout.basemap;
      if (!bm) return;
      snapshotBasemap();
      var nu = parseFloat(this.value) || 0.001;
      var k = nu / (bm.unit || 0.001);
      for (var i = 0; i < bm.raw.length; i++) bm.raw[i] *= k;
      bm.unit = nu;
      DxfImport.centerOn(bm, S.layout.site.pts);
      buildBasemap(); markDirty(); scheduleAutosave();
    });
    el('bm-rot').addEventListener('change', function () {
      setBasemapRot(parseFloat(this.value) || 0);
    });
    el('bm-center').addEventListener('click', basemapCenter);
    el('bm-clear').addEventListener('click', basemapClear);
    el('bm-show').addEventListener('change', function () {
      var bm = S.layout.basemap;
      if (!bm) return;
      bm.visible = this.checked;
      buildBasemap(); markDirty(); scheduleAutosave();
    });
    el('bm-export').addEventListener('change', function () {
      var bm = S.layout.basemap;
      if (!bm) { this.checked = false; return; }
      bm.inDxf = this.checked;
      scheduleAutosave();
    });
    el('bm-move').addEventListener('click', function () {
      if (!S.layout.basemap) return toast('请先导入 DXF 底图');
      S.mode = 'bm'; S.placeType = null; removeGhost(); syncUI();
      toast('在场景中按住左键拖动底图，对齐红线');
    });

    el('btn-collapse').addEventListener('click', function () {
      el('panel').classList.add('collapsed');
      var b = document.createElement('button');
      b.className = 'btn ghost';
      b.id = 'btn-expand';
      b.textContent = '构件面板';
      b.style.cssText = 'position:absolute;top:62px;left:18px;z-index:16';
      b.onclick = function () { el('panel').classList.remove('collapsed'); b.remove(); };
      document.getElementById('app').appendChild(b);
    });

    el('btn-fit').addEventListener('click', fitView);
    el('btn-view').addEventListener('click', toggleOrtho);
    el('btn-zone').addEventListener('click', startZone);
    el('zone-kind').addEventListener('change', function () {
      S.zoneKind = this.value;
      if (S.zoneDraft) S.zoneDraft.kind = this.value;
      buildZones();
    });
    el('btn-dxf').addEventListener('click', exportDXF);
    el('tb-dxf').addEventListener('click', exportDXF);
    el('tb-png').addEventListener('click', shotPNG);
    el('tb-json-out').addEventListener('click', function () { exportJSON(false); });
    el('tb-json-out').addEventListener('contextmenu', function (e) {
      e.preventDefault(); exportJSON(true);
      toast('已导出含底图的完整项目包');
    });
    el('tb-json-in').addEventListener('click', function () { el('file-json').click(); });
    el('file-json').addEventListener('change', importJSON);
    el('tb-undo').addEventListener('click', undo);
    el('tb-redo').addEventListener('click', redo);
    el('tb-del').addEventListener('click', delSel);
    el('tb-dup').addEventListener('click', dupSel);
    el('tb-rot').addEventListener('click', rotateSel);
    el('tb-measure').addEventListener('click', startMeasure);
    el('tb-lock').addEventListener('click', toggleLock);
    el('tb-hide').addEventListener('click', hideSel);
    el('tb-show').addEventListener('click', showAll);
    [['tb-align-l', 'l'], ['tb-align-cx', 'cx'], ['tb-align-r', 'r'],
     ['tb-align-t', 't'], ['tb-align-cy', 'cy'], ['tb-align-b', 'b']].forEach(function (pair) {
      var b = el(pair[0]);
      if (b) b.addEventListener('click', function () { alignSel(pair[1]); });
    });
    document.querySelectorAll('.tool[data-tool]').forEach(function (t) {
      t.addEventListener('click', function () {
        S.mode = 'select'; S.placeType = null; removeGhost(); syncUI();
      });
    });

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    // 关闭/刷新前尽量把最新方案落盘（同步写 localStorage，不含底图点阵）
    window.addEventListener('beforeunload', function () {
      try {
        var o = serializeLayout({ skipBasemap: true });
        o.__savedAt = Date.now();
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(o));
      } catch (e) { /* 忽略卸载阶段异常 */ }
    });
    // 切到后台时立即保存，避免移动端/异常终止丢数据
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') saveAutosave(true);
    });
  }

  function rotateSel() {
    var p = getSelProp();
    if (!p) return toast('请先选中构件');
    snapshot();
    var step = S.snapRot ? Math.PI / 12 : Math.PI / 36;
    p.rot = (p.rot || 0) + step;
    rebuild(); syncUI();
  }
  function dupSel() {
    var p = getSelProp();
    if (!p) return toast('请先选中构件');
    snapshot();
    var q = JSON.parse(JSON.stringify(p));
    q.id = uid();
    q.x = snap(p.x + 2); q.z = snap(p.z + 2);
    S.layout.props.push(q);
    S.sel = { kind: 'prop', id: q.id };
    rebuild(); syncUI();
  }
  function delSel() {
    var ids = selIds();
    if (!ids.length) return toast('请先选中构件');
    var locked = selProps().filter(function (p) { return p.locked; });
    if (locked.length === ids.length) return toast('选中的构件已锁定，解锁后才能删除');
    snapshot();
    var del = ids.filter(function (id) {
      var q = S.layout.props.filter(function (w) { return w.id === id; })[0];
      return q && !q.locked;
    });
    for (var i = S.layout.props.length - 1; i >= 0; i--) {
      if (del.indexOf(S.layout.props[i].id) >= 0) S.layout.props.splice(i, 1); // 保持 stage.props 引用同步
    }
    clearSel();
    rebuild(); syncUI(); scheduleAutosave();
    toast('已删除 ' + del.length + ' 个构件');
  }

  function toggleOrtho() {
    S.ortho = !S.ortho;
    camera = S.ortho ? camOrtho : camPersp;
    onResize();
    markDirty();
    toast(S.ortho ? '正交视图（类图纸平面）' : '透视视图');
  }

  function fitView() {
    var b = { x0: 1e20, z0: 1e20, x1: -1e20, z1: -1e20 };
    S.layout.site.pts.forEach(function (p) {
      b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]);
      b.z0 = Math.min(b.z0, p[1]); b.z1 = Math.max(b.z1, p[1]);
    });
    orbit.target.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
    var diag = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) || 60;
    orbit.radius = diag * 1.75 + 30;
    orbit.theta = Math.PI / 4;
    orbit.phi = 0.92;
    markDirty();
  }

  function onKey(e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;

    if (e.key === 'Enter' && S.mode === 'road') { e.preventDefault(); finishRoad(); return; }
    if (e.key === 'Enter' && S.mode === 'zone') { e.preventDefault(); finishZone(); return; }
    if (e.key === 'Escape') {
      if (S.mode === 'zone') { cancelZone(); return; }
      if (S.roadDraft || S.mode === 'road') { cancelRoad(); return; }
      if (S.mode === 'measure') { stopMeasure(); syncUI(); return; }
      if (S.box) { S.box = null; drawSelBox(); rebuild(); syncUI(); return; }
      if (S.mode === 'place') {
        S.mode = 'select'; S.placeType = null; removeGhost(); syncUI(); return;
      }
      if (S.mode === 'bm') { S.mode = 'select'; syncUI(); return; }
      clearSel(); rebuild(); syncUI(); return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey) { startMeasure(); return; }
    if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey) { toggleLock(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' ||
      (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); dupSel(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delSel(); return; }
    if (e.key.toLowerCase() === 'r') { rotateSel(); return; }
    if (e.key.toLowerCase() === 'f') { fitView(); return; }
    if (e.key.toLowerCase() === 'd') { dupSel(); return; }
  }

  /* ---------------- 导出 ---------------- */
  function download(name, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/octet-stream' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  function exportDXF() {
    try {
      S.project.meta = S.project.meta || {};
      var view = Project.flatten(S.project, S.stage);
      var res = Drawing.build(view, { labels: true });
      var projectName = (S.project.meta.unit || '工程').replace(/[\\/:*?"<>|]/g, '');
      var stageName = (S.stage.name || '施工阶段').replace(/[\\/:*?"<>|]/g, '');
      download(projectName + '_' + stageName + '_1-' + res.scale + '.dxf', res.text, 'application/dxf');
      toast('已导出「' + stageName + '」：1:' + res.scale + '  A3 图幅');
    } catch (err) {
      console.error(err);
      toast('出图失败：' + err.message);
    }
  }

  function shotPNG() {
    renderer.render(scene, camera);
    canvas.toBlob(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '场布效果图.png';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 800);
      toast('效果图已保存');
    });
  }

  function exportJSON(withBasemap) {
    var name = (S.project.meta && S.project.meta.unit ? S.project.meta.unit : '场布方案')
      .replace(/[\\/:*?"<>|]/g, '');
    var data;
    if (withBasemap) {
      data = JSON.stringify(serializeLayout());
    } else {
      // 默认只导出方案：不含底图点阵，通常几十~几百 KB，便于传输
      data = JSON.stringify(serializeLayout({ skipBasemap: true }));
    }
    download(name + (withBasemap ? '_含底图项目包.json' : '_多阶段方案.json'), data, 'application/json');
    toast(withBasemap
      ? '已导出含底图的完整项目包（' + S.project.stages.length + ' 个阶段）'
      : '已导出方案文件（不含底图；如需带走底图请右键「导出方案」）');
  }

  function importJSON(e) {
    var f = e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var parsed = JSON.parse(r.result);
        var hadBasemap = !!(parsed && ((parsed.basemap && parsed.basemap.raw) ||
          (Array.isArray(parsed.stages) && parsed.stages.some(function (s) { return s.basemap && s.basemap.raw; }))));
        var keep = {};
        if (S.project) S.project.stages.forEach(function (s) { keep[s.id] = s.basemap || null; });
        var d = deserializeLayout(parsed);
        if (!d.site || !d.site.pts || d.site.pts.length < 3) throw new Error('文件不是有效的场布方案');
        // 导入不含底图的方案时，按阶段 id 保留当前底图，避免丢图
        if (!hadBasemap) {
          d.stages.forEach(function (s) { if (!s.basemap && keep[s.id]) s.basemap = keep[s.id]; });
        }
        snapshot();
        S.project = d;
        bindProject();
        S.sel = null;
        rebuild(); syncUI(); fitView(); scheduleAutosave();
        toast('方案已导入：' + d.stages.length + ' 个阶段' + (hadBasemap ? '（含底图）' : '（保留当前底图）'));
      } catch (err) { toast('导入失败：' + err.message); }
    };
    r.readAsText(f);
    e.target.value = '';
  }

  var toastTimer = null;
  function toast(msg) {
    var t = el('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  /* ---------------- 渲染循环 ---------------- */
  function applyCamera() {
    var s = Math.sin(orbit.phi), c = Math.cos(orbit.phi);
    var pos = new THREE.Vector3(
      orbit.target.x + orbit.radius * s * Math.sin(orbit.theta),
      orbit.target.y + orbit.radius * c,
      orbit.target.z + orbit.radius * s * Math.cos(orbit.theta)
    );
    if (S.ortho) {
      var aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
      var hh = orbit.radius * 0.55;
      camOrtho.left = -hh * aspect; camOrtho.right = hh * aspect;
      camOrtho.top = hh; camOrtho.bottom = -hh;
      camOrtho.position.copy(pos);
      camOrtho.lookAt(orbit.target);
      camOrtho.updateProjectionMatrix();
    } else {
      camPersp.position.copy(pos);
      camPersp.lookAt(orbit.target);
    }
  }

  function onResize() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camPersp.aspect = w / Math.max(h, 1);
    camPersp.updateProjectionMatrix();
    applyCamera();
    markDirty();
  }

  function animate() {
    requestAnimationFrame(animate);
    flushPending();
    if (!needsRender) return;
    needsRender = false;
    applyCamera();
    renderer.render(scene, camera);
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    initThree();
    buildLibrary();
    buildShapes();
    bindUI();
    initPanelTabs();
    S.project = defaultLayout();
    bindProject();
    el('site-w').value = 96;
    el('site-d').value = 72;
    rebuild();
    syncUI();
    onResize();
    fitView();
    animate();

    // 启动时恢复上次自动保存；没有存档则保留默认示例
    restoreAutosave().then(function (restored) {
      if (!restored) {
        S.ready = true;
        setSaveState('未自动保存');
        setTimeout(function () {
          toast('点构件按钮 → 点击场地落下；选中后拖橙球改尺寸');
        }, 600);
      } else {
        setTimeout(function () { toast('已恢复上次编辑的方案'); }, 300);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();




