<template>
  <div class="app-shell">
    <aside class="app-side">
      <h1 class="app-title">野外巡护记录系统</h1>
      <nav class="nav-list">
        <a href="./desk.html" class="nav-item">现场路线图册</a>
        <RouterLink to="/route_duty" class="nav-item">领队接收</RouterLink>
        <RouterLink to="/sample_intake" class="nav-item">样方交验</RouterLink>
        <RouterLink to="/pickup_request" class="nav-item">登记补给领取</RouterLink>
        <RouterLink to="/notice_board" class="nav-item">现场公告核验</RouterLink>
        <RouterLink v-for="item in navItems" :key="item.path" :to="item.path" class="nav-item">
          {{ item.label }}
        </RouterLink>
      </nav>
    </aside>
    <main class="app-main">
      <header class="app-head">
        <span class="head-desc">记录野外巡护的路段、点位与异常事件，按路线追踪各区域的巡护频次与覆盖情况。</span>
      </header>
      <RouterView :key="$route.path" />
    </main>
  </div>
</template>

<script setup lang="ts">
const navItems = [{ label: "运营概览", path: "/" }, { label: "巡护点位", path: "/patrol_point" }, { label: "巡护路线", path: "/patrol_route" }, { label: "动物踪迹", path: "/wildlife_log" }, { label: "气象记录", path: "/weather_log" }, { label: "地形测绘", path: "/terrain_survey" }, { label: "样方采集", path: "/sample_collect" }, { label: "隐患预警", path: "/hazard_alert" }, { label: "影像索引", path: "/photo_index" }, { label: "装备核验", path: "/equip_check" }, { label: "穿越记录", path: "/crossing_log" }, { label: "边界巡护", path: "/border_patrol" }, { label: "事件报告", path: "/incident_report" }, { label: "换班交接", path: "/shift_handover" }, { label: "水源记录", path: "/water_source" }, { label: "火险评估", path: "/fire_risk" }, { label: "物资补给", path: "/supply_log" }, { label: "日报汇总", path: "/daily_report" }, { label: "季节调度", path: "/season_plan" }]
</script>
