# 野外巡护记录系统

记录野外巡护的路段、点位与异常事件，按路线追踪各区域的巡护频次与覆盖情况。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 巡护点位 | `patrol_point` | 巡护点位 | 点位编号、所属区域、路线名称 |
| 巡护路线 | `patrol_route` | 巡护路线 | 起点位置、终点位置、路线长度 |
| 动物踪迹 | `wildlife_log` | 动物踪迹 | 物种名称、发现时刻、活动类型 |
| 气象记录 | `weather_log` | 气象记录 | 记录时刻、温度、湿度 |
| 地形测绘 | `terrain_survey` | 地形测绘 | 高程数据、坡度、坡向 |
| 样方采集 | `sample_collect` | 样方采集 | 样方编号、采集方法、样本类型 |
| 隐患预警 | `hazard_alert` | 隐患预警 | 危险类型、发现位置、紧急等级 |
| 影像索引 | `photo_index` | 影像索引 | 拍摄对象、拍摄时刻、设备编号 |
| 装备核验 | `equip_check` | 装备核验 | 装备名称、核验时刻、电量状态 |
| 穿越记录 | `crossing_log` | 穿越记录 | 出发位置、抵达位置、穿越时刻 |
| 边界巡护 | `border_patrol` | 边界巡护 | 区段编号、巡护日期、覆盖范围 |
| 事件报告 | `incident_report` | 事件报告 | 事件类型、发生地点、牵涉人员 |
| 换班交接 | `shift_handover` | 换班交接 | 交班人员、接班人员、交接时刻 |
| 水源记录 | `water_source` | 水源记录 | 水源编号、水质等级、检测日期 |
| 火险评估 | `fire_risk` | 火险评估 | 评估区域、火险等级、评估日期 |
| 物资补给 | `supply_log` | 物资补给 | 物资类型、数量、补给站点 |
| 日报汇总 | `daily_report` | 日报汇总 | 报告日期、覆盖区域、异常条数 |
| 季节调度 | `season_plan` | 季节调度 | 季度、重点区域、调度说明 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `patrol-recorder-webaq10075:entries` 这一项，或调用 `resetModule(模块)`。
