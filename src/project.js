/* ============================================================
 * project.js — 项目 / 多阶段数据模型与旧方案迁移
 *
 * version 2：
 *   project.site / basemap / meta 为所有阶段共享；
 *   stage.props / roads / staff / fenceH / level / sheetNo 独立。
 * 本文件不依赖 DOM，可在浏览器 classic script 与 Node 中使用。
 * ============================================================ */
var Project = (function () {
  'use strict';

  var VERSION = 2;
  var seq = 0;

  function uid(prefix) {
    seq++;
    return (prefix || 'st') + Date.now().toString(36) + seq.toString(36) +
      Math.floor(Math.random() * 1296).toString(36);
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var STAGE_TEMPLATES = [
    {
      key: 'preparation', name: '施工准备及临建', short: '准备',
      work: '场地移交、场平、围挡大门、临水临电、办公生活设施及临时道路先行施工。',
      suggest: ['gate', 'guard', 'washout', 'sedPool', 'powerRoom', 'pumpRoom', 'office', 'dorm', 'toilet'],
      focus: ['围挡、大门、洗车与沉淀设施先形成闭环', '办公区、生活区与施工区分隔，人员与车辆出入口尽量分开', '临时道路永临结合，消防通道 ≥4 m']
    },
    {
      key: 'support', name: '支护桩施工', short: '支护',
      work: '支护桩、止水帷幕、冠梁及降水施工，常与土方开挖交叉进行。',
      suggest: ['pileRig', 'cage', 'rebar', 'mudPool', 'excavator', 'truck', 'drain', 'sedPool', 'washout'],
      focus: ['桩机行走和作业平台应平整、坚实，必要时铺设钢板或路基箱', '钢筋笼加工与堆场靠近吊装位置，远离孔口及起重危险区', '泥浆、渣土和废水经沉淀/分离后合规外运', '坑顶设置截排水，控制坑边堆载与车辆荷载']
    },
    {
      key: 'earth', name: '土方开挖及支护', short: '土方',
      work: '分层分段开挖、放坡或支护、降水、土方外运及基坑监测。',
      suggest: ['pit', 'excavator', 'truck', 'ramp', 'drain', 'sedPool', 'washPlatform', 'washout', 'weighbridge'],
      focus: ['画出基坑边线、坡道/马道、坑顶坑内排水沟和集水井', '出土路线与人员通道分离，门口设洗车及沉淀设施', '坑边堆土、材料和车辆荷载不得超过专项方案限值', '开挖与支护不得超工况、超深度，坡道满足重载车辆通行']
    },
    {
      key: 'pile', name: '桩基施工', short: '桩基',
      work: '工程桩施工，可能包括旋挖/冲孔灌注桩、静压管桩、钢筋笼制作及桩检。',
      suggest: ['pileRig', 'cage', 'rebar', 'mudPool', 'precast', 'truck', 'crane', 'drain', 'sedPool'],
      focus: ['按桩型安排桩机路线、管桩或钢筋笼堆场及混凝土供应动线', '泥浆护壁桩重点配置泥浆池/分离器，废浆不得直接排入市政管网', '场地承载、排水和地下障碍物处理满足桩机行走要求', '桩孔、泥浆池设置防护和警示；桩检作业区与施工区分开']
    },
    {
      key: 'basement', name: '基础及地下室', short: '基础',
      work: '承台、底板、地下室结构、防水、后浇带及基坑回填，塔吊逐步投入使用。',
      suggest: ['basement', 'crane', 'pump', 'rebar', 'shed', 'brick', 'passage', 'drain', 'powerRoom'],
      focus: ['标明基坑、地下室结构外边线、后浇带及塔吊位置', '钢筋、模板和防水堆场靠近塔吊覆盖范围，不占消防通道', '坑边荷载、上下通道、排水和临边防护符合专项方案', '回填及顶板堆载须经结构复核，不得超载']
    },
    {
      key: 'structure', name: '主体结构', short: '主体',
      work: '主体结构、模板脚手架、砌体及二次结构、机电预留预埋穿插施工。',
      suggest: ['crane', 'hoist', 'shed', 'rebar', 'scaffold', 'brick', 'precast', 'pump', 'passage', 'firepoint'],
      focus: ['先校核塔吊覆盖、群塔关系及后期拆除条件，再预留施工电梯位置', '施工电梯靠近运输路线和楼层作业面，避免影响后期幕墙/装修', '钢筋、木工、脚手架、砌体及安装堆场分区，减少二次搬运', '消防通道、楼层临时消防和办公生活区防火间距持续有效']
    },
    {
      key: 'finish', name: '装饰装修及机电', short: '装饰',
      work: '抹灰、精装、幕墙、机电安装、电梯及设备安装，结构材料堆场逐步退场。',
      suggest: ['hoist', 'finishYard', 'hazStore', 'refuse', 'firepoint', 'toilet', 'charging', 'parking'],
      focus: ['撤换钢筋、模板和脚手架堆场，重新划分装修、幕墙及机电安装场地', '幕墙和大型设备材料单独组织运输、卸货及汽车吊/叉车作业区', '易燃品、危化品专库存放，装修垃圾分类、定时清运', '施工电梯、物料提升机与永久电梯使用计划衔接']
    },
    {
      key: 'landscape', name: '室外工程及园林', short: '园林',
      work: '室外管网、永久道路、景观构筑物、绿化及收尾验收，临时设施陆续迁改。',
      suggest: ['nursery', 'finishYard', 'excavator', 'truck', 'crane', 'parking', 'green'],
      focus: ['结合永久道路、管网和景观顺序安排材料堆场及机械路线', '影响室外施工的办公、宿舍、加工场和围挡按计划搬迁或拆除', '保留必要消防通道、临时厕所、垃圾收集和门卫，直至竣工', '苗木、石材和大型构件卸货区不得占压已完成管网或景观']
    }
  ];

  var TEMPLATE_BY_KEY = {};
  STAGE_TEMPLATES.forEach(function (t) { TEMPLATE_BY_KEY[t.key] = t; });

  function defaultMeta() {
    return {
      unit: '××工程 施工总承包',
      project: '',
      designer: '', drafter: '', checker: '',
      date: new Date().toISOString().slice(0, 10),
      sheetNo: '建施-场布-01',
      company: ''
    };
  }

  function defaultStaff() { return { m: 20, w: 200 }; }

  function makeStage(opt) {
    opt = opt || {};
    var tpl = TEMPLATE_BY_KEY[opt.key] || null;
    return {
      id: opt.id || uid('st'),
      name: opt.name || (tpl ? tpl.name : '新阶段'),
      key: opt.key || 'general',
      props: Array.isArray(opt.props) ? opt.props : [],
      roads: Array.isArray(opt.roads) ? opt.roads : [],
      // 功能分区：[{id, kind:'site'|'office'|'living', name, pts:[[x,z]...]}]，按阶段独立
      zones: Array.isArray(opt.zones) ? opt.zones.filter(function (z) {
        return z && Array.isArray(z.pts) && z.pts.length >= 3;
      }).map(function (z) {
        return {
          id: z.id || uid('zn'),
          kind: ['site', 'office', 'living'].indexOf(z.kind) >= 0 ? z.kind : 'site',
          name: z.name || ({ site: '施工生产区', office: '办公区', living: '生活区' })[z.kind || 'site'],
          pts: z.pts.map(function (q) { return [Number(q[0]) || 0, Number(q[1]) || 0]; })
        };
      }) : [],
      staff: opt.staff || defaultStaff(),
      // 底图按阶段独立：各阶段可套各自的甲方总平面图
      basemap: opt.basemap || null,
      fenceH: opt.fenceH == null ? 2.0 : opt.fenceH,
      level: opt.level || '二级',
      sheetNo: opt.sheetNo || '建施-场布-01',
      date: opt.date || new Date().toISOString().slice(0, 10)
    };
  }

  /* 旧构件 id → 新参数化构件；尺寸尽量保留，避免历史方案丢对象。 */
  var TYPE_MAP = {
    meetS: 'meet', meetM: 'meet', meetL: 'meet',
    container: 'cabinX', toiletOffice: 'toilet',
    dormStaff: 'dorm', dormWorker: 'dorm', prefab: 'dorm',
    canteenStaff: 'canteen', canteenWorker: 'canteen'
  };

  function migrateProp(p, index) {
    if (!p || typeof p !== 'object') return null;
    var oldType = p.type;
    var oldW = p.w, oldD = p.d, oldH = p.h;
    var mapped = TYPE_MAP[oldType] || oldType;
    var q = JSON.parse(JSON.stringify(p));
    q.type = mapped;
    q.id = q.id || ('old-' + index + '-' + Math.random().toString(36).slice(2, 7));
    q.pr = q.pr || {};

    if (oldType === 'meetS' || oldType === 'meetM' || oldType === 'meetL') {
      q.pr.bays = Math.max(1, Math.round((oldW || 6) / 3));
      q.pr.depth = oldD || 6;
    } else if (oldType === 'container') {
      q.pr.use = q.pr.use || '其他';
      q.pr.unit = 3;
      q.pr.bays = Math.max(1, Math.round((oldW || 6) / 3));
      q.pr.depth = oldD || 6;
      q.pr.floors = Math.max(1, Math.round((oldH || 3) / 3));
    } else if (oldType === 'dormStaff' || oldType === 'dormWorker' || oldType === 'prefab') {
      q.pr['for'] = q.pr['for'] || (oldType === 'dormWorker' ? '工人' : '管理人员');
      if (oldType === 'prefab') q.pr.struct = q.pr.struct || '板房';
      q.pr.persons = q.pr.persons || 6;
      q.pr.rooms = q.pr.rooms || Math.max(1, Math.round((oldW || 18) / (q.pr.struct === '板房' ? 3.6 : 3)));
      q.pr.floors = q.pr.floors || Math.max(1, Math.round((oldH || 6) / 3));
    } else if (oldType === 'canteenStaff' || oldType === 'canteenWorker') {
      q.pr['for'] = q.pr['for'] || (oldType === 'canteenWorker' ? '工人' : '管理人员');
      q.pr.diners = q.pr.diners || (q.pr['for'] === '工人' ? 200 : 50);
      q.pr.depth = oldD || 9;
    }

    if (typeof Catalog !== 'undefined') {
      var dft = Catalog.defaults(mapped);
      if (dft) {
        q.pr = Object.assign({}, dft.pr, q.pr);
        if (!(q.w > 0) || !(q.d > 0) || !(q.h > 0)) Catalog.recalc(q);
      }
    }
    // 旧类型迁移保留原外廓；用户下一次修改参数时再按参数重算。
    if (TYPE_MAP[oldType]) {
      if (oldW > 0) q.w = oldW;
      if (oldD > 0) q.d = oldD;
      if (oldH > 0) q.h = oldH;
    }
    if (!(q.w > 0) && Catalog.byId[q.type]) q.w = Catalog.byId[q.type].dw;
    if (!(q.d > 0) && Catalog.byId[q.type]) q.d = Catalog.byId[q.type].dd;
    if (!(q.h > 0) && Catalog.byId[q.type]) q.h = Catalog.byId[q.type].dh;
    return q;
  }

  function normalizeProps(props) {
    var out = [];
    var used = {};
    (props || []).forEach(function (p, i) {
      var q = migrateProp(p, i);
      if (!q || (Catalog && !Catalog.byId[q.type])) return;
      // 旧方案里可能出现重复 id（早期随机后缀会撞号）：选中/锁定/隐藏都按 id 走，必须唯一
      if (used[q.id]) {
        var base = q.id;
        var n = 2;
        while (used[base + '#' + n]) n++;
        q.id = base + '#' + n;
      }
      used[q.id] = 1;
      out.push(q);
    });
    return out;
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('方案文件为空或格式不正确');
    var project;
    if (raw.version >= 2 && Array.isArray(raw.stages) && raw.stages.length) {
      project = {
        version: VERSION,
        site: raw.site,
        basemap: raw.basemap,
        meta: Object.assign(defaultMeta(), raw.meta || {}),
        stages: raw.stages.map(function (s) {
          var st = makeStage(Object.assign({}, s, {
            props: normalizeProps(s.props),
            roads: s.roads || [],
            staff: s.staff || defaultStaff()
          }));
          return st;
        }),
        activeId: raw.activeId
      };
    } else {
      var oldSite = raw.site || {};
      var oldMeta = Object.assign(defaultMeta(), raw.meta || {});
      var stage = makeStage({
        id: raw.activeStageId || uid('st'),
        name: raw.stageName || '总平面布置',
        key: raw.stageKey || 'general',
        props: normalizeProps(raw.props),
        roads: raw.roads || [],
        staff: raw.staff || defaultStaff(),
        fenceH: oldSite.fenceH == null ? 2.0 : oldSite.fenceH,
        level: raw.level || oldMeta.level || '二级',
        sheetNo: raw.sheetNo || oldMeta.sheetNo || '建施-场布-01',
        date: raw.date || oldMeta.date
      });
      project = {
        version: VERSION,
        site: { pts: oldSite.pts || [] },
        basemap: raw.basemap,
        meta: oldMeta,
        stages: [stage],
        activeId: stage.id
      };
    }
    if (!project.site || !Array.isArray(project.site.pts)) project.site = { pts: [] };
    if (!project.stages.length) throw new Error('方案中没有施工阶段');
    if (!project.stages.some(function (s) { return s.id === project.activeId; })) {
      project.activeId = project.stages[0].id;
    }
    // 旧版方案底图挂在项目层：迁移到当前阶段，之后各阶段各自持有
    if (project.basemap && project.basemap.raw) {
      var act = activeStage(project);
      if (act && !act.basemap) act.basemap = project.basemap;
      delete project.basemap;
    }
    return project;
  }

  function activeIndex(project, id) {
    for (var i = 0; i < project.stages.length; i++) {
      if (project.stages[i].id === (id || project.activeId)) return i;
    }
    return 0;
  }

  function activeStage(project) {
    return project.stages[activeIndex(project)];
  }

  /** 供 Drawing.build 使用的扁平快照；共享对象仍为引用，不修改原数据。 */
  function flatten(project, stage) {
    stage = stage || activeStage(project);
    var i = activeIndex(project, stage.id);
    return {
      version: VERSION,
      site: project.site,
      basemap: stage.basemap || project.basemap || null,
      meta: project.meta,
      staff: stage.staff,
      props: stage.props,
      roads: stage.roads,
      zones: stage.zones || [],
      stageId: stage.id,
      stageName: stage.name,
      stageKey: stage.key,
      stageIndex: i + 1,
      stageCount: project.stages.length,
      fenceH: stage.fenceH,
      level: stage.level,
      sheetNo: stage.sheetNo,
      date: stage.date
    };
  }

  function addStage(project, opt) {
    opt = opt || {};
    var base = opt.copyFrom ? activeStage(project) : null;
    var data = {};
    if (base) {
      // 逐项深拷贝；底图按引用共享（同一张甲方底图，避免复制几十万个坐标点）
      data = {
        name: opt.name || (base.name + ' 副本'),
        key: opt.key || base.key,
        props: clone(base.props),
        roads: clone(base.roads || []),
        zones: clone(base.zones || []),
        staff: clone(base.staff),
        fenceH: base.fenceH,
        level: base.level,
        sheetNo: base.sheetNo,
        date: base.date,
        basemap: base.basemap || null
      };
    } else {
      data = {
        name: opt.name || (TEMPLATE_BY_KEY[opt.key] || {}).name || '新阶段',
        key: opt.key || 'general',
        props: [], roads: [], zones: [],
        staff: opt.staff || clone(activeStage(project).staff),
        fenceH: opt.fenceH == null ? activeStage(project).fenceH : opt.fenceH,
        level: opt.level || activeStage(project).level,
        sheetNo: opt.sheetNo || activeStage(project).sheetNo,
        date: opt.date || activeStage(project).date
      };
    }
    var st = makeStage(data);
    if (opt.index == null) project.stages.push(st);
    else project.stages.splice(opt.index, 0, st);
    project.activeId = st.id;
    return st;
  }

  function deleteStage(project, id) {
    if (project.stages.length <= 1) throw new Error('至少保留一个阶段');
    var i = -1;
    for (var k = 0; k < project.stages.length; k++) {
      if (project.stages[k].id === id) { i = k; break; }
    }
    if (i < 0) throw new Error('要删除的阶段不存在');
    project.stages.splice(i, 1);
    if (project.activeId === id) project.activeId = project.stages[Math.max(0, i - 1)].id;
  }

  function moveStage(project, id, delta) {
    var i = -1;
    for (var k = 0; k < project.stages.length; k++) {
      if (project.stages[k].id === id) { i = k; break; }
    }
    if (i < 0) return;
    var j = i + delta;
    if (j < 0 || j >= project.stages.length) return;
    var t = project.stages[i];
    project.stages[i] = project.stages[j];
    project.stages[j] = t;
  }

  function template(key) { return TEMPLATE_BY_KEY[key] || null; }

  return {
    VERSION: VERSION,
    STAGE_TEMPLATES: STAGE_TEMPLATES,
    normalize: normalize,
    makeStage: makeStage,
    activeStage: activeStage,
    activeIndex: activeIndex,
    flatten: flatten,
    addStage: addStage,
    deleteStage: deleteStage,
    moveStage: moveStage,
    template: template,
    migrateProp: migrateProp,
    uid: uid,
    clone: clone
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Project;
