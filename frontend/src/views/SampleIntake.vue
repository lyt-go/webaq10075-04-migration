<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>样方交验</h2>
        <p>从采集登记清单选一个样方，核对签号后封样送检。同一样方需有三份有效样本。</p>
      </div>
      <RouterLink to="/sample_lab">前往样方收件</RouterLink>
    </header>
    <label class="filter-item">
      <span>采集清单（TSV）</span>
      <input type="file" accept=".tsv,text/tab-separated-values" @change="reviewFile" />
    </label>
    <p role="status">{{ status }}</p>
    <template v-if="manifest">
      <h3>{{ manifest.sourceName }}</h3>
      <ul v-if="manifest.issues.length">
        <li v-for="issue in manifest.issues" :key="issue">{{ issue }}</li>
      </ul>
      <label v-if="plots.length" class="filter-item">
        <span>核对样方</span>
        <select v-model="selectedPlot">
          <option v-for="plot in plots" :key="plot">{{ plot }}</option>
        </select>
      </label>
      <table v-if="sampleRows.length" class="data-table">
        <thead><tr><th>样本签号</th><th>采集方法</th><th>采集日期</th></tr></thead>
        <tbody>
          <tr v-for="line in sampleRows" :key="line.label">
            <td>{{ line.label }}</td><td>{{ line.method }}</td><td>{{ line.collectedAt }}</td>
          </tr>
        </tbody>
      </table>
      <button class="btn primary" type="button" :disabled="manifest.issues.length > 0 || sampleRows.length < 3"
        @click="seal">封样送检</button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { sealPlot, type SampleManifest } from '@/field/sample-manifest'

const worker = new Worker(new URL('../field/sample-manifest-worker.ts', import.meta.url), { type: 'module' })
const manifest = shallowRef<SampleManifest>()
const selectedPlot = ref('')
const status = ref('')
const plots = computed(() => [...new Set(manifest.value?.lines.map(line => line.plot) ?? [])])
const sampleRows = computed(() => manifest.value?.lines.filter(line => line.plot === selectedPlot.value) ?? [])

worker.onmessage = (event: MessageEvent<SampleManifest>) => {
  manifest.value = event.data
  selectedPlot.value = plots.value[0] ?? ''
  status.value = event.data.issues.length ? '清单存在需复核的行' : '清单已读取'
}
worker.onerror = () => { status.value = '采集清单读取器未就绪' }
onUnmounted(() => worker.terminate())

function reviewFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  status.value = '正在读取采集清单…'
  manifest.value = undefined
  selectedPlot.value = ''
  worker.postMessage(file)
}

function seal() {
  if (!manifest.value) return
  const delivery = sealPlot(manifest.value, selectedPlot.value)
  if (delivery) status.value = `已送检 ${delivery.plot}，${delivery.labels.length} 份样本`
}
</script>
