<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>登记补给领取</h2>
        <p>选补给站和巡护班次，再把领用单送给补给员核发。</p>
      </div>
      <RouterLink to="/pickup_issue">前往补给核发</RouterLink>
    </header>
    <form class="pickup-form" @submit.prevent="request">
      <label class="filter-item">
        <span>补给站</span>
        <select v-model="station" @change="loadCatalogue">
          <option value="north-gate">北坡补给点</option>
          <option value="valley-station">东谷补给站</option>
        </select>
      </label>
      <label class="filter-item">
        <span>巡护班次</span>
        <input v-model="patrol" required />
      </label>
      <fieldset v-if="catalogue">
        <legend>{{ catalogue.station }}当前可登记物资</legend>
        <label v-for="item in catalogue.items" :key="item.code" class="filter-item">
          <span>{{ item.name }}（单次限领 {{ item.maximum }}）</span>
          <input v-model.number="selections[item.code]" :aria-label="item.name" type="number" min="0" :max="item.maximum" />
        </label>
      </fieldset>
      <button class="btn primary" type="submit" :disabled="!catalogue">提交领用单</button>
      <p role="status">{{ status }}</p>
    </form>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import { requestPickup, type Catalogue, type Station } from '@/field/supply-pickup'

const station = ref<Station>('north-gate')
const patrol = ref('')
const catalogue = shallowRef<Catalogue>()
const selections = ref<Record<string, number>>({})
const status = ref('')

async function loadCatalogue() {
  const target = station.value
  status.value = '正在读取物资…'
  catalogue.value = undefined
  selections.value = {}
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}supply/${target}.json`)
    if (!response.ok) throw new Error('补给站物资暂时无法读取')
    const result: Catalogue = await response.json()
    if (target !== station.value) return
    catalogue.value = result
    status.value = ''
  } catch (error) {
    if (target === station.value) status.value = error instanceof Error ? error.message : '读取物资失败'
  }
}

function request() {
  if (!catalogue.value) return
  const result = requestPickup(station.value, catalogue.value, patrol.value, selections.value)
  status.value = result.error ?? '领用单已交补给员核发'
  if (result.record) selections.value = {}
}

onMounted(loadCatalogue)
</script>

<style scoped>
.pickup-form {
  display: grid;
  gap: 12px;
  justify-items: start;
}
.pickup-form fieldset {
  border: 1px solid #d1d9df;
  display: grid;
  gap: 8px;
}
.pickup-form input[type=number] {
  width: 100px;
}
</style>
