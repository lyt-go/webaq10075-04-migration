<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>样方收件</h2>
        <p>逐个样方核对封存签号，接收后留下检验收件人。</p>
      </div>
      <RouterLink to="/sample_intake">前往样方交验</RouterLink>
    </header>
    <p v-if="!deliveries.length">暂无送检样方</p>
    <label v-else class="filter-item">
      <span>检验员</span>
      <input v-model="receiver" />
    </label>
    <table v-if="deliveries.length" class="data-table">
      <thead><tr><th>样方</th><th>清单来源</th><th>封存签号</th><th>收件</th></tr></thead>
      <tbody>
        <tr v-for="delivery in deliveries" :key="delivery.id">
          <td>{{ delivery.plot }}</td>
          <td>{{ delivery.sourceName }}</td>
          <td>{{ delivery.labels.join('、') }}</td>
          <td>
            <button v-if="!delivery.receivedBy" :disabled="!receiver.trim()" type="button" class="btn"
              @click="receive(delivery.id)">接收样方</button>
            <span v-else>已接收 · {{ delivery.receivedBy }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { listDeliveries, receivePlot } from '@/field/sample-manifest'

const receiver = ref('')
const deliveries = ref(listDeliveries())

function receive(id: string) {
  if (receivePlot(id, receiver.value)) deliveries.value = listDeliveries()
}
</script>
