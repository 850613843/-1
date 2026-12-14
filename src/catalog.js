/* ============================================================
 * catalog.js — 临建构件库（按手册校准 + 参数化）
 *
 * 分类（按使用场景）：
 *   主体        拟建建筑、地下室边线
 *   施工现场    基坑、塔吊、施工电梯、加工棚、安全通道、泵房、配电、
 *               沉淀池、洗车平台、地磅、材料堆场、工程机械
 *   办公区      办公楼、会议室、箱式房、接待室、卫生间、旗台
 *   生活区      宿舍、食堂、洗漱、淋浴、洗衣、晾衣、超市、医务、
 *               夜校、充电、垃圾房、门卫、停车、运动场
 *   通用        大门、洗车槽、消防器材、绿化
 *
 * 参数化：同一构件通过参数生成不同规格，无需为 6×6 / 6×9 / 6×12
 * 之类的组合各建一个类型。参数定义在 params 中，Catalog.recalc(p)
 * 负责把参数换算成实际尺寸 w/d/h（米）。
 *
 * 尺寸依据：《中建八局西南公司临建标准化手册（2021 版）》、
 * SJG 46-2023、北京/淮北/惠州/东营/重庆标准化图集。
 * ============================================================ */
var Catalog = (function () {
  'use strict';

  function box(pad) {
    pad = pad || 0;
    return [['r', -0.5 + pad, -0.5 + pad, 1 - pad * 2, 1 - pad * 2]];
  }
  function vanes(n) {   // 竖向分隔（开间）
    var out = [];
    for (var i = 1; i < n; i++) out.push(['l', -0.5 + i / n, -0.5, -0.5 + i / n, 0.5]);
    return out;
  }
  function door(x, y, len) {
    return ['o', x - len / 2, y, x, y - len, x + len / 2, y];
  }

  /* ---------- 参数定义 ---------- */
  var P_BAYS = { key: 'bays', label: '开间数', def: 3, min: 1, max: 10, step: 1, unit: '间' };
  var P_FLOOR = { key: 'floors', label: '层数', def: 1, min: 1, max: 3, step: 1, unit: '层' };
  var P_DEPTH = { key: 'depth', label: '进深', def: 6, min: 3, max: 15, step: 0.5, unit: 'm' };
  var P_STRUCT = { key: 'struct', label: '结构', def: '箱式', options: ['箱式', '板房'] };
  var P_FOR = { key: 'for', label: '服务对象', def: '管理人员', options: ['管理人员', '工人'] };

  var TYPES = [
    /* ================= 主体 ================= */
    {
      id: 'building', name: '拟建建筑', group: '主体', code: 'JZ', fn: 'permanent',
      layer: 'A4-拟建建筑', aci: 7, color: 0xd9d5c4,
      dw: 30, dd: 18, dh: 24, builder: 'building', spec: '按设计图',
      plan: [['r', -0.5, -0.5, 1, 1], ['r', -0.43, -0.43, 0.86, 0.86], ['r', -0.13, -0.13, 0.26, 0.26],
      ['l', -0.43, -0.43, -0.13, -0.13], ['l', 0.43, 0.43, 0.13, 0.13]]
    },
    {
      id: 'basement', name: '地下室边线', group: '主体', code: 'DX', fn: 'permanent',
      layer: 'A8-基坑范围', aci: 5, color: 0x5a6b78,
      dw: 46, dd: 30, dh: 0.4, builder: 'basement', spec: '开挖边线',
      plan: [['r', -0.5, -0.5, 1, 1], ['r', -0.47, -0.47, 0.94, 0.94], ['h', -0.47, -0.47, 0.94, 0.94, 0.14, 1]]
    },

    /* ================= 施工现场 ================= */
    {
      id: 'pit', name: '基坑', group: '施工现场', code: 'JK', fn: 'permanent',
      layer: 'A8-基坑范围', aci: 5, color: 0x6a5a44,
      dw: 24, dd: 18, dh: 5, builder: 'pit', spec: '开挖范围 · 2 倍深度内禁设宿舍',
      plan: [['r', -0.5, -0.5, 1, 1], ['h', -0.5, -0.5, 1, 1, 0.18, 1], ['h', -0.5, -0.5, 1, 1, 0.18, 2]]
    },
    {
      id: 'crane', name: '塔吊', group: '施工现场', code: 'TD', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0xdec057,
      dw: 3.2, dd: 3.2, dh: 42, builder: 'crane', spec: 'QTZ80',
      params: [{ key: 'radius', label: '回转半径', def: 50, min: 20, max: 80, step: 5, unit: 'm' }],
      plan: [['r', -0.34, -0.34, 0.68, 0.68], ['r', -0.5, -0.5, 0.14, 0.14], ['r', 0.36, -0.5, 0.14, 0.14],
      ['r', 0.36, 0.36, 0.14, 0.14], ['r', -0.5, 0.36, 0.14, 0.14]]
    },
    {
      id: 'hoist', name: '施工电梯', group: '施工现场', code: 'DT', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0xb9a24e,
      dw: 3.2, dd: 2.4, dh: 3, builder: 'hoist', spec: 'SC200/200',
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.5, -0.5, 0.5, 0.5], ['l', 0.5, -0.5, -0.5, 0.5]]
    },
    {
      id: 'shed', name: '加工棚', group: '施工现场', code: 'JGP', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0xa8a48c,
      dw: 13.5, dd: 6, dh: 4.2, builder: 'canopy', spec: '工具式拼装',
      params: [{ key: 'bays', label: '柱距数', def: 3, min: 2, max: 8, step: 1, unit: '跨' },
      { key: 'span', label: '跨度', def: 6, min: 3, max: 12, step: 1.5, unit: 'm' }],
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.5, -0.5, 0.5, 0.5], ['l', 0.5, -0.5, -0.5, 0.5],
      ['r', -0.56, -0.56, 0.12, 0.12], ['r', 0.44, -0.56, 0.12, 0.12],
      ['r', 0.44, 0.44, 0.12, 0.12], ['r', -0.56, 0.44, 0.12, 0.12]]
    },
    {
      id: 'passage', name: '安全通道', group: '施工现场', code: 'AQT', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x9fa8a0,
      dw: 6, dd: 4, dh: 3.6, builder: 'canopy', spec: '双层硬质防护 · 定型化',
      plan: box(0.02).concat([['l', -0.5, -0.3, 0.5, -0.3], ['l', -0.5, 0.3, 0.5, 0.3],
      ['l', -0.34, -0.5, -0.34, 0.5], ['l', 0.34, -0.5, 0.34, 0.5]])
    },
    {
      id: 'pumpRoom', name: '消防泵房', group: '施工现场', code: 'XFB', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0xb9b0a0,
      dw: 6, dd: 4, dh: 3.2, builder: 'cabin', spec: '临时消防水箱 + 泵组',
      plan: box().concat([['r', -0.4, -0.3, 0.3, 0.5], ['r', 0, -0.3, 0.3, 0.5], ['r', 0.34, -0.3, 0.1, 0.5]])
    },
    {
      id: 'powerRoom', name: '配电室', group: '施工现场', code: 'PDS', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0xb8b5a0,
      dw: 4, dd: 3, dh: 3.0, builder: 'cabin', spec: '总配电室 · 定型化防护',
      plan: box().concat([['r', -0.4, -0.3, 0.24, 0.5], ['r', -0.1, -0.3, 0.24, 0.5], ['r', 0.2, -0.3, 0.2, 0.5]])
    },
    {
      id: 'sedPool', name: '三级沉淀池', group: '施工现场', code: 'CDC', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x8ea3aa,
      dw: 6, dd: 2.5, dh: 1.2, builder: 'tank', spec: '三级沉淀',
      params: [{ key: 'stages', label: '分级数', def: 3, min: 2, max: 5, step: 1, unit: '级' }],
      plan: box().concat([['l', -0.17, -0.5, -0.17, 0.5], ['l', 0.17, -0.5, 0.17, 0.5],
      ['r', -0.44, -0.4, 0.24, 0.3], ['r', -0.1, -0.4, 0.24, 0.3], ['r', 0.24, -0.4, 0.2, 0.3]])
    },
    {
      id: 'washPlatform', name: '洗车平台', group: '施工现场', code: 'XCP', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x93a6ae,
      dw: 9, dd: 4, dh: 0.5, builder: 'pad', spec: '含洗轮机基础',
      plan: box().concat([['r', -0.4, -0.4, 0.8, 0.8], ['l', -0.4, -0.2, 0.4, -0.2],
      ['l', -0.4, 0, 0.4, 0], ['l', -0.4, 0.2, 0.4, 0.2]])
    },
    {
      id: 'weighbridge', name: '地磅', group: '施工现场', code: 'DB', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x9aa2a6,
      dw: 18, dd: 3.5, dh: 0.3, builder: 'pad', spec: '3×18 m · 100 t',
      plan: box().concat([['r', -0.46, -0.3, 0.92, 0.6], ['l', -0.46, -0.3, 0.46, 0.3], ['l', 0.46, -0.3, -0.46, 0.3]])
    },
    {
      id: 'rebar', name: '钢筋堆场', group: '施工现场', code: 'GJD', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0x8d7f6d,
      dw: 12, dd: 4, dh: 1.2, builder: 'rebar', spec: '定型化围栏 · 分规格',
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.5, -0.24, 0.5, -0.24], ['l', -0.5, 0, 0.5, 0],
      ['l', -0.5, 0.24, 0.5, 0.24], ['l', -0.5, -0.5, -0.5, 0.5]]
    },
    {
      id: 'brick', name: '砖垛', group: '施工现场', code: 'ZD', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0xa5785c,
      dw: 6, dd: 3, dh: 1.6, builder: 'brick', spec: '垛高 ≤1.5 m · 垛距 ≥2 m',
      plan: [['r', -0.5, -0.5, 1, 1], ['h', -0.5, -0.5, 1, 1, 0.25, 1], ['h', -0.5, -0.5, 1, 1, 0.5, 2]]
    },
    {
      id: 'aggregate', name: '砂石堆场', group: '施工现场', code: 'SSD', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0x9c9482,
      dw: 9, dd: 7, dh: 2, builder: 'aggregate', spec: '分仓 · 隔墙',
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.5, 0, 0.5, 0],
      ['h', -0.5, -0.5, 1, 0.5, 0.2, 1], ['h', -0.5, 0, 1, 0.5, 0.2, 2]]
    },
    {
      id: 'precast', name: '预制构件堆场', group: '施工现场', code: 'YZL', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0xa9a597,
      dw: 14, dd: 2.2, dh: 1, builder: 'precast', spec: '叠合梁 / 楼梯',
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.34, -0.5, -0.34, 0.5], ['l', 0.34, -0.5, 0.34, 0.5], ['l', 0, -0.5, 0, 0.5]]
    },
    {
      id: 'excavator', name: '挖掘机', group: '施工现场', code: 'WJJ', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0xc8a24a,
      dw: 8.5, dd: 3.2, dh: 3.4, builder: 'excavator', spec: 'PC200',
      plan: [['r', -0.5, -0.34, 0.62, 0.68], ['r', 0.12, -0.3, 0.3, 0.6],
      ['o', 0.42, -0.1, 0.72, -0.28, 0.98, 0.12], ['l', -0.5, -0.5, 0.1, -0.5], ['l', -0.5, 0.5, 0.1, 0.5]]
    },
    {
      id: 'truck', name: '自卸车', group: '施工现场', code: 'ZXC', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0x9fb0bd,
      dw: 8, dd: 2.6, dh: 3.2, builder: 'truck', spec: '载重 20 t',
      plan: [['r', -0.5, -0.5, 0.3, 1], ['r', -0.16, -0.46, 0.66, 0.92],
      ['c', -0.34, -0.52, 0.11], ['c', -0.34, 0.52, 0.11], ['c', 0.3, -0.52, 0.11], ['c', 0.3, 0.52, 0.11]]
    },
    {
      id: 'mixer', name: '搅拌车', group: '施工现场', code: 'JBC', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0xa9b6a0,
      dw: 9.5, dd: 2.6, dh: 3.8, builder: 'mixer', spec: '8 m³',
      plan: [['r', -0.5, -0.5, 0.26, 1], ['r', -0.2, -0.36, 0.56, 0.72], ['l', 0.36, 0.4, 0.5, 0.5],
      ['c', -0.34, -0.52, 0.1], ['c', 0.16, -0.52, 0.1], ['c', 0.16, 0.52, 0.1], ['c', -0.34, 0.52, 0.1]]
    },
    {
      id: 'pump', name: '泵车', group: '施工现场', code: 'BC', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0xbfae86,
      dw: 11, dd: 2.6, dh: 3.8, builder: 'pump', spec: '车载泵 47 m',
      plan: [['r', -0.5, -0.4, 0.86, 0.8], ['l', -0.34, -0.4, -0.62, -0.5], ['l', -0.34, 0.4, -0.62, 0.5],
      ['l', 0.3, -0.4, 0.56, -0.5], ['l', 0.3, 0.4, 0.56, 0.5], ['l', 0.36, 0, 0.9, 0]]
    },
    {
      id: 'scaffold', name: '外脚手架', group: '施工现场', code: 'JSJ', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0x9aa38b,
      dw: 24, dd: 1.8, dh: 18, builder: 'scaffold', spec: '落地式 / 爬架',
      plan: [['r', -0.5, -0.5, 1, 1], ['h', -0.5, -0.5, 1, 1, 0.16, 3], ['l', -0.5, 0, 0.5, 0]]
    },
    {
      id: 'pileRig', name: '桩基施工机械', group: '施工现场', code: 'ZJJ', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0xd0ad55,
      dw: 10, dd: 4, dh: 18, builder: 'pileRig', spec: '旋挖 / 冲孔 / 静压桩',
      params: [{ key: 'rig', label: '桩机类型', def: '旋挖钻机', options: ['旋挖钻机', '冲孔桩机', '静压桩机'] },
      { key: 'mast', label: '机架高度', def: 18, min: 8, max: 36, step: 1, unit: 'm' }],
      plan: [['r', -0.5, -0.42, 0.62, 0.84], ['r', 0.12, -0.3, 0.3, 0.6],
      ['l', 0.38, 0, 0.48, 0], ['c', 0.38, 0, 0.08], ['l', -0.46, -0.5, 0.08, -0.5],
      ['l', -0.46, 0.5, 0.08, 0.5]]
    },
    {
      id: 'cage', name: '钢筋笼堆场', group: '施工现场', code: 'LJG', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0x8f806b,
      dw: 12, dd: 4, dh: 1.6, builder: 'rebar', spec: '分规格垫木堆放',
      params: [{ key: 'length', label: '笼长 / 场地长', def: 12, min: 3, max: 30, step: 0.5, unit: 'm' },
      { key: 'width', label: '堆场宽', def: 4, min: 2, max: 12, step: 0.5, unit: 'm' }],
      plan: box().concat([['c', -0.28, -0.22, 0.13], ['c', 0, -0.22, 0.13], ['c', 0.28, -0.22, 0.13],
      ['c', -0.28, 0.22, 0.13], ['c', 0, 0.22, 0.13], ['c', 0.28, 0.22, 0.13]])
    },
    {
      id: 'mudPool', name: '泥浆池 / 分离器', group: '施工现场', code: 'NJC', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x718b91,
      dw: 9, dd: 6, dh: 1.5, builder: 'tank', spec: '泥浆护壁桩适用 · 防渗',
      params: [{ key: 'stages', label: '池格数', def: 3, min: 2, max: 5, step: 1, unit: '格' }],
      plan: box().concat([['l', -0.17, -0.5, -0.17, 0.5], ['l', 0.17, -0.5, 0.17, 0.5],
      ['r', -0.44, -0.34, 0.24, 0.68], ['r', -0.1, -0.34, 0.24, 0.68],
      ['r', 0.24, -0.34, 0.2, 0.68]])
    },
    {
      id: 'ramp', name: '基坑坡道 / 马道', group: '施工现场', code: 'PD', fn: 'production',
      layer: 'A8-基坑范围', aci: 5, color: 0xa18a68,
      dw: 18, dd: 6, dh: 0.4, builder: 'ramp', spec: '宽度、坡度及承载力按专项方案',
      params: [{ key: 'length', label: '坡道长度', def: 18, min: 6, max: 60, step: 1, unit: 'm' },
      { key: 'width', label: '坡道宽度', def: 6, min: 3, max: 12, step: 0.5, unit: 'm' }],
      plan: box().concat([['l', -0.46, -0.36, 0.46, -0.36], ['l', -0.46, 0.36, 0.46, 0.36],
      ['l', -0.3, -0.22, -0.12, 0], ['l', -0.12, 0, -0.3, 0.22],
      ['l', 0.08, -0.22, 0.26, 0], ['l', 0.26, 0, 0.08, 0.22]])
    },
    {
      id: 'drain', name: '排水沟 / 集水井', group: '施工现场', code: 'PSG', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x718b96,
      dw: 12, dd: 1.2, dh: 0.25, builder: 'drain', spec: '坑顶 / 坑内 · 接入沉淀设施',
      params: [{ key: 'length', label: '沟长', def: 12, min: 2, max: 80, step: 0.5, unit: 'm' },
      { key: 'width', label: '沟宽', def: 1.2, min: 0.4, max: 3, step: 0.2, unit: 'm' }],
      plan: box().concat([['l', -0.5, -0.28, 0.5, -0.28], ['l', -0.5, 0.28, 0.5, 0.28],
      ['l', -0.34, -0.28, -0.34, 0.28], ['l', 0.34, -0.28, 0.34, 0.28]])
    },
    {
      id: 'finishYard', name: '装修 / 安装堆场', group: '施工现场', code: 'ZXD', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0xa99c83,
      dw: 12, dd: 6, dh: 1.4, builder: 'pad', spec: '装修、幕墙、机电材料分区',
      params: [{ key: 'use', label: '主要材料', def: '装修材料', options: ['装修材料', '幕墙材料', '机电安装', '其他'] },
      { key: 'length', label: '场地长', def: 12, min: 3, max: 40, step: 0.5, unit: 'm' },
      { key: 'width', label: '场地宽', def: 6, min: 2, max: 20, step: 0.5, unit: 'm' }],
      plan: box().concat([['l', -0.5, 0, 0.5, 0], ['l', 0, -0.5, 0, 0.5],
      ['r', -0.44, -0.4, 0.36, 0.28], ['r', 0.08, 0.12, 0.36, 0.28]])
    },
    {
      id: 'hazStore', name: '危化品 / 易燃品库', group: '施工现场', code: 'WXP', fn: 'production',
      layer: 'A5-临建设施', aci: 1, color: 0xbd6554,
      dw: 6, dd: 3, dh: 3, builder: 'cabin', spec: '独立设置 · 通风防爆 · 专人管理',
      params: [{ key: 'bays', label: '间数', def: 2, min: 1, max: 6, step: 1, unit: '间' }],
      plan: box().concat([['l', 0, -0.5, 0, 0.5], ['l', -0.36, -0.32, -0.14, -0.32],
      ['l', 0.14, -0.32, 0.36, -0.32], ['l', -0.36, 0.32, 0.36, 0.32]])
    },
    {
      id: 'nursery', name: '苗木 / 景观材料堆场', group: '施工现场', code: 'MMD', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0x7f9269,
      dw: 12, dd: 8, dh: 1.6, builder: 'nursery', spec: '苗木假植 / 石材 / 景观构件',
      params: [{ key: 'length', label: '场地长', def: 12, min: 3, max: 40, step: 0.5, unit: 'm' },
      { key: 'width', label: '场地宽', def: 8, min: 2, max: 25, step: 0.5, unit: 'm' }],
      plan: box().concat([['c', -0.28, -0.25, 0.12], ['c', 0, -0.25, 0.12], ['c', 0.28, -0.25, 0.12],
      ['c', -0.28, 0.22, 0.12], ['c', 0, 0.22, 0.12], ['c', 0.28, 0.22, 0.12]])
    },

    /* ================= 办公区 ================= */
    {
      id: 'office', name: '办公楼（箱式房）', group: '办公区', code: 'BG', fn: 'office',
      layer: 'A5-临建设施', aci: 3, color: 0xd2ccb4,
      dw: 18, dd: 6, dh: 6.0, builder: 'cabin', spec: '人均 ≤4.5 ㎡',
      params: [{ key: 'bays', label: '开间数', def: 6, min: 2, max: 12, step: 1, unit: '间' },
        P_DEPTH, { key: 'floors', label: '层数', def: 2, min: 1, max: 3, step: 1, unit: '层' }],
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.5, -0.25, 0.5, -0.25], ['l', -0.5, 0.25, 0.5, 0.25],
      ['l', -0.33, -0.5, -0.33, 0.5], ['l', 0.33, -0.5, 0.33, 0.5], door(0, 0.5, 0.1)]
    },
    {
      id: 'meet', name: '会议室', group: '办公区', code: 'HYS', fn: 'meet',
      layer: 'A5-临建设施', aci: 3, color: 0xd5cfb8,
      dw: 9, dd: 6, dh: 3.0, builder: 'cabin', spec: '36 / 54 / 72 ㎡',
      params: [{ key: 'bays', label: '箱数', def: 3, min: 1, max: 6, step: 1, unit: '箱' },
        { key: 'depth', label: '进深', def: 6, min: 6, max: 12, step: 3, unit: 'm' }],
      plan: box().concat([['r', -0.44, -0.4, 0.88, 0.8], ['r', -0.3, -0.14, 0.5, 0.28], door(0.1, 0.5, 0.1)])
    },
    {
      id: 'cabinX', name: '箱式房（通用）', group: '办公区', code: 'XSF', fn: 'office',
      layer: 'A5-临建设施', aci: 3, color: 0xc8c3ad,
      dw: 6, dd: 3, dh: 3.0, builder: 'cabin', spec: '3×6 标准箱 · 可自定义',
      params: [{ key: 'use', label: '用途', def: '办公室', options: ['办公室', '会议室', '宿舍', '其他'] },
        { key: 'unit', label: '箱宽', def: 3, min: 3, max: 4, step: 0.5, unit: 'm' },
        P_BAYS, P_DEPTH, P_FLOOR],
      plan: box().concat([['l', -0.5, -0.34, 0.5, -0.34], ['l', -0.5, 0.34, 0.5, 0.34], door(0.16, 0.34, 0.12)])
    },
    {
      id: 'reception', name: '接待室', group: '办公区', code: 'JDS', fn: 'office',
      layer: 'A5-临建设施', aci: 3, color: 0xd8cfae,
      dw: 6, dd: 6, dh: 3.0, builder: 'cabin', spec: '2 箱 · 36 ㎡',
      plan: box().concat([['r', -0.34, -0.34, 0.38, 0.26], ['r', 0.06, -0.36, 0.3, 0.3], door(-0.2, 0.5, 0.1)])
    },
    {
      id: 'toilet', name: '卫生间', group: '办公区', code: 'WSC', fn: 'toilet',
      layer: 'A5-临建设施', aci: 3, color: 0xbfc6c2,
      dw: 6, dd: 6, dh: 3.0, builder: 'cabin', spec: '每层 1 间',
      params: [{ key: 'layers', label: '服务层数', def: 1, min: 1, max: 3, step: 1, unit: '层' }],
      plan: box().concat([['l', 0, -0.5, 0, -0.14], ['r', -0.44, -0.4, 0.16, 0.12],
      ['r', -0.44, -0.2, 0.16, 0.12], ['r', 0.1, -0.44, 0.12, 0.3], door(0, 0.5, 0.1)])
    },
    {
      id: 'flag', name: '旗台', group: '办公区', code: 'QT', fn: 'office',
      layer: 'A5-临建设施', aci: 3, color: 0xc8b07a,
      dw: 3, dd: 1.2, dh: 0.6, builder: 'pad', spec: '办公区广场',
      plan: [['r', -0.5, -0.5, 1, 1], ['c', -0.2, 0, 0.12], ['c', 0.1, 0, 0.12], ['c', 0.4, 0, 0.12]]
    },

    /* ================= 生活区 ================= */
    {
      id: 'dorm', name: '宿舍', group: '生活区', code: 'SS', fn: 'dorm',
      layer: 'A5-临建设施', aci: 3, color: 0xcdc6ae,
      dw: 18, dd: 6, dh: 6.0, builder: 'cabin', spec: '6 人间 · 双层',
      params: [P_FOR, P_STRUCT,
      { key: 'persons', label: '每间人数', def: 6, min: 2, max: 8, step: 1, unit: '人' },
      { key: 'rooms', label: '间数', def: 6, min: 1, max: 20, step: 1, unit: '间' },
      { key: 'floors', label: '层数', def: 2, min: 1, max: 2, step: 1, unit: '层' }],
      plan: box().concat([['l', -0.5, -0.06, 0.5, -0.06], ['l', -0.5, 0.06, 0.5, 0.06],
      ['l', -0.33, -0.5, -0.33, 0.5], ['l', 0, -0.5, 0, 0.5], ['l', 0.33, -0.5, 0.33, 0.5]])
    },
    {
      id: 'canteen', name: '食堂', group: '生活区', code: 'ST', fn: 'canteen',
      layer: 'A5-临建设施', aci: 3, color: 0xd6c9a4,
      dw: 12, dd: 9, dh: 3.4, builder: 'cabin', spec: '就餐 0.8 ㎡/人',
      params: [P_FOR,
      { key: 'diners', label: '就餐人数', def: 100, min: 10, max: 2000, step: 10, unit: '人' },
      { key: 'depth', label: '进深', def: 9, min: 6, max: 15, step: 1.5, unit: 'm' }],
      plan: box().concat([['l', -0.5, -0.2, 0.5, -0.2], ['l', -0.25, -0.5, -0.25, -0.2],
      ['l', 0.05, -0.5, 0.05, -0.2], ['l', 0.3, -0.5, 0.3, -0.2],
      ['r', -0.4, 0.02, 0.26, 0.16], ['r', 0, 0.02, 0.26, 0.16]])
    },
    {
      id: 'washroom', name: '洗漱间', group: '生活区', code: 'XSJ', fn: 'bath',
      layer: 'A5-临建设施', aci: 3, color: 0xbecac6,
      dw: 6, dd: 3, dh: 3.0, builder: 'cabin', spec: '每 15 人 1 点位',
      plan: box().concat([['r', -0.44, -0.3, 0.88, 0.16], ['r', -0.44, 0.14, 0.88, 0.16]])
    },
    {
      id: 'shower', name: '淋浴间', group: '生活区', code: 'LYJ', fn: 'bath',
      layer: 'A5-临建设施', aci: 3, color: 0xb7c4c8,
      dw: 6, dd: 6, dh: 3.0, builder: 'cabin', spec: '每 30 人 1 花洒',
      params: [{ key: 'heads', label: '花洒数', def: 6, min: 1, max: 20, step: 1, unit: '个' }],
      plan: box().concat([['l', -0.5, 0, 0.5, 0], ['r', -0.4, -0.4, 0.2, 0.24],
      ['r', -0.1, -0.4, 0.2, 0.24], ['r', 0.2, -0.4, 0.2, 0.24]])
    },
    {
      id: 'laundry', name: '洗衣房', group: '生活区', code: 'XYF', fn: 'bath',
      layer: 'A5-临建设施', aci: 3, color: 0xc2c8bc,
      dw: 6, dd: 3, dh: 3.0, builder: 'cabin', spec: '每 80 人 1 台',
      plan: box().concat([['r', -0.42, -0.3, 0.24, 0.24], ['r', -0.1, -0.3, 0.24, 0.24], ['r', 0.22, -0.3, 0.2, 0.24]])
    },
    {
      id: 'drying', name: '晾衣棚', group: '生活区', code: 'LYP', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xb9bdaa,
      dw: 6, dd: 3, dh: 2.6, builder: 'canopy', spec: '0.1 ㎡/人',
      plan: box().concat([['l', -0.5, -0.3, 0.5, -0.3], ['l', -0.5, 0.3, 0.5, 0.3], ['l', -0.5, 0, 0.5, 0]])
    },
    {
      id: 'market', name: '超市', group: '生活区', code: 'CS', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xc7c1a6,
      dw: 6, dd: 6, dh: 3.0, builder: 'cabin', spec: '36 / 54 / 72 ㎡',
      plan: box().concat([['l', -0.5, -0.2, 0.5, -0.2], ['r', -0.44, 0.0, 0.2, 0.3],
      ['r', -0.18, 0.0, 0.2, 0.3], ['r', 0.08, 0.0, 0.2, 0.3]])
    },
    {
      id: 'clinic', name: '医务室', group: '生活区', code: 'YWS', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xc9ccc0,
      dw: 6, dd: 3, dh: 3.0, builder: 'cabin', spec: '1 箱 · 可与物业合并',
      plan: box().concat([['r', -0.4, -0.34, 0.34, 0.2], ['r', 0.1, -0.1, 0.26, 0.42]])
    },
    {
      id: 'nightSchool', name: '农民工夜校', group: '生活区', code: 'YX', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xcbc3a5,
      dw: 6, dd: 6, dh: 3.0, builder: 'cabin', spec: '36 / 54 / 72 ㎡',
      plan: box().concat([['r', -0.4, 0.06, 0.3, 0.16], ['r', -0.05, 0.06, 0.3, 0.16], ['r', -0.4, -0.3, 0.8, 0.12]])
    },
    {
      id: 'charging', name: '充电间', group: '生活区', code: 'CDJ', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xc0bfa6,
      dw: 6, dd: 3, dh: 3.0, builder: 'cabin', spec: '每 5 人 1 充电格',
      plan: box().concat([['r', -0.42, -0.36, 0.6, 0.1], ['r', -0.42, -0.2, 0.6, 0.1],
      ['r', -0.42, -0.04, 0.6, 0.1], ['r', -0.42, 0.12, 0.6, 0.1]])
    },
    {
      id: 'refuse', name: '垃圾分类房', group: '生活区', code: 'LJF', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xb3b8a4,
      dw: 4, dd: 3, dh: 2.8, builder: 'cabin', spec: '10 / 15 / 20 ㎡',
      plan: box().concat([['r', -0.44, -0.3, 0.26, 0.6], ['r', -0.1, -0.3, 0.26, 0.6], ['r', 0.24, -0.3, 0.24, 0.6]])
    },
    {
      id: 'guard', name: '门卫室 / 岗亭', group: '生活区', code: 'MWS', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xc2b489,
      dw: 3, dd: 3, dh: 2.8, builder: 'cabin', spec: '实名制闸机一体化',
      plan: box().concat([['r', -0.36, -0.36, 0.72, 0.3], ['l', -0.5, 0.34, 0.5, 0.34]])
    },
    {
      id: 'parking', name: '停车位', group: '生活区', code: 'TCW', fn: 'service',
      layer: 'A3-场内道路', aci: 8, color: 0x8f9585,
      dw: 5.3, dd: 2.5, dh: 0.1, builder: 'pad', spec: '2.5×5.3 小型车',
      plan: box().concat([['l', -0.5, 0.35, 0.5, 0.35], ['l', 0, -0.5, 0, 0.35]])
    },
    {
      id: 'sport', name: '运动场地', group: '生活区', code: 'YDC', fn: 'service',
      layer: 'A9-绿化', aci: 92, color: 0x7d8f66,
      dw: 28, dd: 15, dh: 0.2, builder: 'sport', spec: '篮球场 28×15',
      plan: box().concat([['r', -0.46, -0.44, 0.92, 0.88], ['c', 0, 0, 0.13],
      ['l', -0.46, -0.44, 0.46, 0.44], ['l', 0.46, -0.44, -0.46, 0.44]])
    },

    /* ================= 通用 ================= */
    {
      id: 'gate', name: '施工大门', group: '通用', code: 'DM', fn: 'site',
      layer: 'A5-临建设施', aci: 3, color: 0xc8a24a,
      dw: 8, dd: 1, dh: 3.2, builder: 'gate', spec: '门楼 + 七牌一图 + 闸机',
      plan: [['r', -0.56, -0.5, 0.12, 1], ['r', 0.44, -0.5, 0.12, 1], ['l', -0.44, 0.5, 0.0, 0.06],
      ['l', 0.44, 0.5, 0.0, 0.06], ['l', -0.44, -0.5, 0.44, -0.5]]
    },
    {
      id: 'washout', name: '洗车槽', group: '通用', code: 'XCC', fn: 'site',
      layer: 'A5-临建设施', aci: 3, color: 0x8fa3ae,
      dw: 9, dd: 3.5, dh: 0.6, builder: 'washout', spec: '过水式 · 三级沉淀',
      plan: [['r', -0.5, -0.5, 1, 1], ['r', -0.36, -0.3, 0.72, 0.6],
      ['o', 0.36, 0, 0.12, -0.16, 0.12, 0.16, 0.36, 0]]
    },
    {
      id: 'firepoint', name: '消防器材点', group: '通用', code: 'XFH', fn: 'site',
      layer: 'A5-临建设施', aci: 3, color: 0xd06a5a,
      dw: 1.2, dd: 0.8, dh: 1.5, builder: 'firepoint', spec: '灭火器 / 消火栓箱',
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.5, -0.5, 0.5, 0.5], ['l', 0.5, -0.5, -0.5, 0.5]]
    },
    {
      id: 'green', name: '绿化', group: '通用', code: 'LH', fn: 'site',
      layer: 'A9-绿化', aci: 92, color: 0x6f8f55,
      dw: 3, dd: 3, dh: 1.8, builder: 'green', spec: '临时绿化 / 苗木',
      plan: [['c', 0, 0, 0.5], ['c', 0, 0, 0.22], ['l', 0, -0.5, 0, -0.22],
      ['l', 0, 0.22, 0, 0.5], ['l', -0.5, 0, -0.22, 0], ['l', 0.22, 0, 0.5, 0]]
    },

    /* ================= 补充常用构件（M-01） ================= */
    {
      id: 'powerBox', name: '配电箱', group: '施工现场', code: 'PDX', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0xc9b46a,
      dw: 1.2, dd: 0.8, dh: 1.6, builder: 'powerBox', spec: '三级配电 · 一机一闸一漏保',
      plan: [['r', -0.5, -0.5, 1, 1], ['r', -0.3, -0.3, 0.6, 0.6], ['c', 0, 0, 0.1]]
    },
    {
      id: 'hydrant', name: '室外消火栓', group: '通用', code: 'XHS', fn: 'site',
      layer: 'A5-临建设施', aci: 1, color: 0xc2553f,
      dw: 1, dd: 1, dh: 1.2, builder: 'hydrant', spec: '间距 ≤120 m · 距路边 ≤2 m',
      plan: [['c', 0, 0, 0.42], ['l', -0.42, 0, 0.42, 0], ['l', 0, -0.42, 0, 0.42]]
    },
    {
      id: 'fireTank', name: '消防水池', group: '施工现场', code: 'XFC', fn: 'production',
      layer: 'A5-临建设施', aci: 1, color: 0x9aa9b4,
      dw: 9, dd: 6, dh: 2.5, builder: 'tank', spec: '有效容积按消防用水量计算',
      params: [{ key: 'volume', label: '有效容积', def: 100, min: 20, max: 500, step: 10, unit: 'm³' }],
      plan: box().concat([['l', -0.5, 0, 0.5, 0], ['l', 0, -0.5, 0, 0.5],
      ['c', -0.24, -0.24, 0.11], ['c', 0.24, 0.24, 0.11]])
    },
    {
      id: 'extBox', name: '灭火器箱', group: '通用', code: 'MHQ', fn: 'site',
      layer: 'A5-临建设施', aci: 1, color: 0xd06a5a,
      dw: 0.8, dd: 0.4, dh: 0.9, builder: 'firepoint', spec: '2 具 4 kg 干粉 · 单点保护 ≤25 m',
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.5, -0.5, 0.5, 0.5]]
    },
    {
      id: 'gasStore', name: '氧气乙炔瓶库', group: '施工现场', code: 'YQD', fn: 'production',
      layer: 'A5-临建设施', aci: 1, color: 0xc2705a,
      dw: 3, dd: 2.5, dh: 2.5, builder: 'cabin', spec: '氧、乙炔分库存放 · 距明火 ≥10 m',
      plan: box().concat([['l', 0, -0.5, 0, 0.5], ['c', -0.24, -0.1, 0.1],
      ['c', -0.24, 0.18, 0.1], ['c', 0.24, -0.1, 0.1], ['c', 0.24, 0.18, 0.1]])
    },
    {
      id: 'autoWash', name: '自动冲洗平台', group: '施工现场', code: 'ZDCX', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x8fa3ae,
      dw: 12, dd: 4, dh: 1.3, builder: 'washout', spec: '自动感应冲洗 · 配三级沉淀',
      plan: box().concat([['r', -0.42, -0.34, 0.84, 0.68], ['l', -0.42, -0.2, 0.42, -0.2],
      ['l', -0.42, 0, 0.42, 0], ['l', -0.42, 0.2, 0.42, 0.2]])
    },
    {
      id: 'fogCannon', name: '雾炮机', group: '施工现场', code: 'WP', fn: 'machine',
      layer: 'A6-施工机械', aci: 6, color: 0x8fb0bb,
      dw: 3, dd: 2, dh: 3, builder: 'fogCannon', spec: '射程 30~60 m · 降尘',
      plan: [['c', 0, 0, 0.3], ['r', -0.5, -0.16, 0.5, 0.32]]
    },
    {
      id: 'accessGate', name: '实名制通道', group: '通用', code: 'SMZ', fn: 'site',
      layer: 'A5-临建设施', aci: 3, color: 0xc8a24a,
      dw: 6, dd: 1.2, dh: 2.6, builder: 'gate', spec: '人脸识别闸机 · 通道净宽 ≥1.2 m',
      plan: [['r', -0.56, -0.5, 0.12, 1], ['r', 0.44, -0.5, 0.12, 1], ['l', -0.44, 0, 0.44, 0]]
    },
    {
      id: 'safetyExp', name: '安全体验区', group: '施工现场', code: 'TYQ', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0xa8a48c,
      dw: 20, dd: 12, dh: 4, builder: 'pad', spec: '安全帽撞击 / 洞口坠落 / 综合用电等体验项',
      plan: box().concat([['c', -0.3, -0.24, 0.1], ['c', 0, -0.24, 0.1], ['c', 0.3, -0.24, 0.1],
      ['c', -0.3, 0.18, 0.1], ['c', 0, 0.18, 0.1], ['c', 0.3, 0.18, 0.1]])
    },
    {
      id: 'boardFive', name: '五牌一图', group: '通用', code: 'WPYT', fn: 'site',
      layer: 'A5-临建设施', aci: 3, color: 0xbfb48a,
      dw: 6, dd: 0.4, dh: 2.2, builder: 'boards', spec: '工程概况 / 管理人员 / 安全等五牌 + 平面图',
      plan: [['r', -0.5, -0.5, 1, 1], ['l', -0.34, -0.5, -0.34, 0.5], ['l', -0.1, -0.5, -0.1, 0.5],
      ['l', 0.14, -0.5, 0.14, 0.5], ['l', 0.36, -0.5, 0.36, 0.5]]
    },
    {
      id: 'utility', name: '临时水电线路', group: '施工现场', code: 'LSSD', fn: 'production',
      layer: 'C1-辅助线', aci: 4, color: 0x8a9aa0,
      dw: 24, dd: 1, dh: 5, builder: 'utility', spec: '临电架空 / 埋地 · 临水管线',
      params: [{ key: 'length', label: '线路长度', def: 24, min: 4, max: 100, step: 1, unit: 'm' },
        { key: 'kind', label: '管线种类', def: '临时用电', options: ['临时用电', '临时给水', '临时排水'] }],
      plan: [['l', -0.5, 0, 0.5, 0], ['c', -0.5, 0, 0.07], ['c', 0.5, 0, 0.07]]
    },
    {
      id: 'septicTank', name: '化粪池', group: '生活区', code: 'HFC', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x8ea3aa,
      dw: 6, dd: 3, dh: 2, builder: 'tank', spec: '三格化粪池 · 按人数选型',
      params: [{ key: 'volume', label: '有效容积', def: 6, min: 2, max: 50, step: 1, unit: 'm³' }],
      plan: box().concat([['l', -0.17, -0.5, -0.17, 0.5], ['l', 0.17, -0.5, 0.17, 0.5]])
    },
    {
      id: 'greaseTank', name: '隔油池', group: '生活区', code: 'GYC', fn: 'production',
      layer: 'A5-临建设施', aci: 3, color: 0x94a7ae,
      dw: 3, dd: 2, dh: 1.5, builder: 'tank', spec: '食堂排水隔油',
      params: [{ key: 'volume', label: '有效容积', def: 2, min: 0.5, max: 10, step: 0.5, unit: 'm³' }],
      plan: box().concat([['l', -0.5, 0, 0.5, 0], ['c', -0.2, -0.2, 0.11]])
    },
    {
      id: 'unloadPlat', name: '卸料平台', group: '施工现场', code: 'XLP', fn: 'production',
      layer: 'A6-施工机械', aci: 6, color: 0xb9a24e,
      dw: 6, dd: 3, dh: 1.2, builder: 'unloadPlat', spec: '悬挑式 · 限载标识 · 定型化',
      plan: box().concat([['l', -0.34, -0.5, -0.34, 0.5], ['l', 0.34, -0.5, 0.34, 0.5],
      ['l', -0.5, 0, 0.5, 0]])
    },
    {
      id: 'formYard', name: '模板 / PC 堆场', group: '施工现场', code: 'MBD', fn: 'material',
      layer: 'A7-材料堆场', aci: 30, color: 0xa9a597,
      dw: 12, dd: 6, dh: 1.6, builder: 'precast', spec: '模板、叠合板、楼梯分区堆放',
      params: [{ key: 'length', label: '场地长', def: 12, min: 3, max: 40, step: 0.5, unit: 'm' },
        { key: 'width', label: '场地宽', def: 6, min: 2, max: 20, step: 0.5, unit: 'm' }],
      plan: box().concat([['l', -0.5, 0, 0.5, 0], ['l', -0.34, -0.5, -0.34, 0.5], ['l', 0.34, -0.5, 0.34, 0.5]])
    },
    {
      id: 'barrier', name: '道闸', group: '通用', code: 'DZ', fn: 'site',
      layer: 'A5-临建设施', aci: 3, color: 0xc8a24a,
      dw: 4, dd: 0.6, dh: 1.2, builder: 'barrier', spec: '自动抬杆 · 配套车牌识别',
      plan: [['r', -0.5, -0.5, 0.16, 1], ['l', -0.34, 0, 0.5, 0], ['c', 0.44, 0, 0.07]]
    },
    {
      id: 'curb', name: '路缘石', group: '通用', code: 'LYS', fn: 'site',
      layer: 'A3-场内道路', aci: 8, color: 0x9aa0a6,
      dw: 6, dd: 0.3, dh: 0.2, builder: 'curb', spec: '混凝土路缘石 · 道路两侧',
      params: [{ key: 'length', label: '长度', def: 6, min: 1, max: 60, step: 1, unit: 'm' }],
      plan: [['l', -0.5, 0, 0.5, 0], ['l', -0.5, -0.3, 0.5, -0.3]]
    },
    {
      id: 'accessRamp', name: '无障碍坡道', group: '办公区', code: 'WZP', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xb9b0a0,
      dw: 4, dd: 1.5, dh: 0.45, builder: 'ramp', spec: '坡度 ≤1:12 · 两侧设扶手',
      plan: box().concat([['l', -0.5, -0.34, 0.5, -0.34], ['l', -0.5, 0.34, 0.5, 0.34],
      ['l', -0.2, -0.34, -0.2, 0.34], ['l', 0.2, -0.34, 0.2, 0.34]])
    },
    {
      id: 'visitRoom', name: '探亲房', group: '生活区', code: 'TQF', fn: 'service',
      layer: 'A5-临建设施', aci: 3, color: 0xc9c2ab,
      dw: 6, dd: 3, dh: 3, builder: 'cabin', spec: '独立出入口 · 2 箱 36 ㎡',
      params: [{ key: 'rooms', label: '间数', def: 2, min: 1, max: 10, step: 1, unit: '间' }],
      plan: box().concat([['l', 0, -0.5, 0, 0.5], ['r', -0.4, -0.36, 0.3, 0.3], ['r', 0.1, -0.36, 0.3, 0.3]])
    }
  ];

  var byId = {};
  TYPES.forEach(function (t) { byId[t.id] = t; });

  /* ---------- 参数 ---------- */
  function defaultParams(id) {
    var t = byId[id] || {};
    var o = {};
    (t.params || []).forEach(function (p) { o[p.key] = p.def; });
    return o;
  }

  /** 新增实例时的默认尺寸与参数 */
  function defaults(id) {
    var t = byId[id];
    var o = { w: t.dw, d: t.dd, h: t.dh, pr: defaultParams(id) };
    if (t.params) {
      t.params.forEach(function (p) {
        if (!('radius' in o) && p.key === 'radius') o.radius = p.def;
      });
    }
    var tmp = { type: id, w: o.w, d: o.d, h: o.h, pr: o.pr, radius: o.radius };
    recalc(tmp);
    return { w: tmp.w, d: tmp.d, h: tmp.h, pr: tmp.pr, radius: tmp.radius };
  }

  /**
   * 由参数换算实际尺寸（就地修改 p 并返回 p）
   * 手册口径：箱式房 3×6、板房开间 3.6、层高 3.0
   */
  function recalc(p) {
    var ct = byId[p.type];
    if (!ct || !ct.params) return p;
    p.pr = p.pr || defaultParams(p.type);
    var pr = p.pr;
    var F = 3.0;

    if (p.type === 'crane') { p.radius = pr.radius; return p; }

    if (p.type === 'shed') {
      p.w = (pr.bays || 3) * 4.5; p.d = pr.span || 6; p.h = 4.2;
      return p;
    }
    if (p.type === 'sedPool') {
      p.w = (pr.stages || 3) * 2; p.d = 2.5; p.h = 1.2;
      return p;
    }
    if (p.type === 'canteen') {
      var diners = pr.diners || 100;
      var seats = Math.max(diners, 10) * 0.8;             // 就餐区面积
      var cook = diners <= 100 ? 40 : 30 + Math.ceil((diners - 100) / 100) * 30;
      var area = seats + cook;
      p.d = pr.depth || 9;
      p.w = Math.max(6, Math.ceil(area / p.d / 1.5) * 1.5);
      p.h = 3.4;
      return p;
    }
    if (p.type === 'dorm') {
      var unit = pr.struct === '板房' ? 3.6 : 3.0;
      p.w = unit * (pr.rooms || 6);
      p.d = pr.struct === '板房' ? 6.0 : 3.0;
      p.h = 3.0 * (pr.floors || 1);
      if (pr.struct === '箱式') { p.d = 6.0; p.w = Math.min(p.w, unit * 10); }
      return p;
    }
    if (p.type === 'office') {
      p.w = 3.0 * (pr.bays || 6);
      p.d = pr.depth || 6;
      p.h = F * (pr.floors || 2);
      return p;
    }
    if (p.type === 'meet') {
      p.w = 3.0 * (pr.bays || 3);
      p.d = pr.depth || 6;
      p.h = 3.0;
      return p;
    }
    if (p.type === 'cabinX') {
      p.w = (pr.unit || 3) * (pr.bays || 2);
      p.d = pr.depth || 6;
      p.h = F * (pr.floors || 1);
      return p;
    }
    if (p.type === 'shower') {
      var heads = pr.heads || 6;
      p.w = Math.max(3, Math.ceil(heads / 3) * 3); p.d = 6; p.h = 3.0;
      return p;
    }
    if (p.type === 'toilet') { p.h = 3.0; return p; }
    if (p.type === 'pileRig') { p.h = pr.mast || 18; return p; }
    if (p.type === 'cage' || p.type === 'finishYard' || p.type === 'nursery') {
      p.w = pr.length || p.w; p.d = pr.width || p.d;
      return p;
    }
    if (p.type === 'mudPool') {
      p.w = (pr.stages || 3) * 3; p.d = 6; p.h = 1.5;
      return p;
    }
    if (p.type === 'ramp') {
      p.w = pr.length || 18; p.d = pr.width || 6; p.h = 0.4;
      return p;
    }
    if (p.type === 'drain') {
      p.w = pr.length || 12; p.d = pr.width || 1.2; p.h = 0.25;
      return p;
    }
    if (p.type === 'hazStore') {
      p.w = 3 * (pr.bays || 2); p.d = 3; p.h = 3;
      return p;
    }
    if (p.type === 'fireTank') {
      var vf = pr.volume || 100;
      p.h = 2.5; p.d = 6; p.w = Math.max(6, Math.ceil(vf / 2.5 / 6));
      return p;
    }
    if (p.type === 'septicTank') {
      var vs = pr.volume || 6;
      p.h = 2; p.d = 3; p.w = Math.max(3, Math.ceil(vs / 2 / 3));
      return p;
    }
    if (p.type === 'greaseTank') {
      var vg = pr.volume || 2;
      p.h = 1.5; p.d = 2; p.w = Math.max(2, Math.ceil(vg / 1.5 / 2 * 2) / 2);
      return p;
    }
    if (p.type === 'utility') { p.w = pr.length || 24; p.d = 1; return p; }
    if (p.type === 'curb') { p.w = pr.length || 6; p.d = 0.3; p.h = 0.2; return p; }
    if (p.type === 'formYard') { p.w = pr.length || 12; p.d = pr.width || 6; return p; }
    if (p.type === 'visitRoom') { p.w = 3 * (pr.rooms || 2); p.d = 3; p.h = 3; return p; }
    return p;
  }

  /** 统计口径（standards 用） */
  function fnOf(p) {
    var ct = byId[p.type] || {};
    if (p.type === 'dorm') return (p.pr && p.pr['for'] === '工人') ? 'dormWorker' : 'dormStaff';
    if (p.type === 'canteen') return (p.pr && p.pr['for'] === '工人') ? 'canteenWorker' : 'canteenStaff';
    if (p.type === 'cabinX') {
      var u = p.pr && p.pr.use;
      if (u === '会议室') return 'meet';
      if (u === '宿舍') return 'dormStaff';
      return 'office';
    }
    return ct.fn || 'other';
  }

  /** 名称（含参数摘要，图例/属性栏用） */
  function titleOf(p) {
    var ct = byId[p.type];
    if (!ct) return p.type;
    var pr = p.pr || {};
    if (p.type === 'dorm') return ct.name + '（' + pr['for'] + '·' + pr.persons + '人间）';
    if (p.type === 'canteen') return ct.name + '（' + pr['for'] + '·' + pr.diners + '人）';
    if (p.type === 'cabinX') return (pr.use || '箱式房') + '（' + (pr.bays || 2) + '箱）';
    if (p.type === 'meet') return ct.name + '（' + (pr.bays * 3) + '×' + pr.depth + '）';
    if (p.type === 'pileRig') return pr.rig || ct.name;
    if (p.type === 'finishYard') return (pr.use || ct.name) + '堆场';
    if (p.type === 'utility') return ct.name + '（' + (pr.kind || '临时用电') + '）';
    return ct.name;
  }

  /* ---- 由图元自动生成按钮图标（24×24 SVG path）---- */
  function px(x) { return (12 + x * 21).toFixed(1); }
  function py(y) { return (12 + y * 21).toFixed(1); }
  function iconSVG(t) {
    var d = [];
    t.plan.forEach(function (p) {
      var k = p[0];
      if (k === 'l') d.push('M' + px(p[1]) + ' ' + py(p[2]) + 'L' + px(p[3]) + ' ' + py(p[4]));
      else if (k === 'r') {
        d.push('M' + px(p[1]) + ' ' + py(p[2]) + 'h' + (p[3] * 24).toFixed(1) + 'v' + (p[4] * 24).toFixed(1) +
          'h' + (-p[3] * 24).toFixed(1) + 'z');
      } else if (k === 'c') {
        d.push('M' + (px(p[1]) - p[3] * 24).toFixed(1) + ' ' + py(p[2]) + 'a' + (p[3] * 24).toFixed(1) + ' ' +
          (p[3] * 24).toFixed(1) + ' 0 1 0 ' + (p[3] * 48).toFixed(1) + ' 0a' + (p[3] * 24).toFixed(1) + ' ' +
          (p[3] * 24).toFixed(1) + ' 0 1 0 ' + (-p[3] * 48).toFixed(1) + ' 0');
      } else if (k === 'o' || k === 'p') {
        var s = 'M';
        for (var i = 1; i < p.length; i += 2) { s += px(p[i]) + ' ' + py(p[i + 1]); if (i + 2 < p.length) s += 'L'; }
        if (k === 'p') s += 'Z';
        d.push(s);
      }
    });
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.15" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="' + d.join('') + '"/></svg>';
  }

  var GROUPS = ['主体', '施工现场', '办公区', '生活区', '通用'];

  return {
    types: TYPES,
    byId: byId,
    groups: GROUPS,
    iconSVG: iconSVG,
    defaults: defaults,
    defaultParams: defaultParams,
    recalc: recalc,
    fnOf: fnOf,
    titleOf: titleOf
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Catalog;
