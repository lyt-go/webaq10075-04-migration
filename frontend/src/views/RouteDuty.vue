<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>领队接收</h2>
        <p class="page-desc">接收图册送来的实测路线，接收回执会保留当时的测绘版次和距离。</p>
      </div>
      <a href="./desk.html">现场路线图册</a>
    </header>
    <p v-if="!briefings.length">暂无待接收安排。可先在图册发送一条路线。</p>
    <label v-else class="filter-item">
      <span>接收领队</span>
      <input v-model="lead" maxlength="32" />
    </label>
    <table v-if="briefings.length" class="data-table">
      <thead>
        <tr><th>路线</th><th>测绘版次</th><th>距离</th><th>路面</th><th>接收回执</th></tr>
      </thead>
      <tbody>
        <tr v-for="briefing in briefings" :key="briefing.id" :data-route="briefing.routeId">
          <td>{{ briefing.route }}</td>
          <td>{{ briefing.revision }}</td>
          <td>{{ briefing.totalMeters }} 米</td>
          <td>{{ briefing.surfaces.join('、') }}</td>
          <td>
            <button v-if="briefing.phase === '待接收'" class="btn" :disabled="!lead.trim()"
              type="button" @click="accept(briefing.id)">接收入队</button>
            <span v-else>已接收 · {{ briefing.lead }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { acceptRouteBriefing, listRouteBriefings } from '../../route-briefings.js'

const lead = ref('')
const briefings = ref(listRouteBriefings())

function accept(id: string) {
  if (acceptRouteBriefing(id, lead.value)) briefings.value = listRouteBriefings()
}
</script>
