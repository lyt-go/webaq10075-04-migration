<template>
  <section class="page">
    <header class="page-head">
      <div><h2>补给核发</h2><p>补给员照领用单的站点、班次与物资发放，并留下签领人。</p></div>
      <RouterLink to="/pickup_request">登记补给领取</RouterLink>
    </header>
    <p v-if="!pickups.length">暂无领用单</p>
    <label v-else class="filter-item"><span>签领人</span><input v-model="handler" /></label>
    <ul v-if="pickups.length">
      <li v-for="pickup in pickups" :key="pickup.id">
        <strong>{{ pickup.stationName }} · {{ pickup.patrol }}</strong>
        <ul><li v-for="item in pickup.items" :key="item.code">{{ item.name }} × {{ item.count }}</li></ul>
        <button v-if="!pickup.issuedTo" class="btn" type="button" :disabled="!handler.trim()"
          @click="issue(pickup.id)">确认发放</button>
        <span v-else>已发放 · {{ pickup.issuedTo }}</span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { issuePickup, listPickups } from '@/field/supply-pickup'

const handler = ref('')
const pickups = ref(listPickups())

function issue(id: string) {
  if (issuePickup(id, handler.value)) pickups.value = listPickups()
}
</script>
