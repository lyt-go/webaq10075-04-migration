<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>现场公告核验</h2>
        <p>核对公告的现场依据，再交给值班人员复核。</p>
      </div>
      <RouterLink to="/notice_followup">前往现场复核</RouterLink>
    </header>
    <p role="status">{{ status }}</p>
    <ul>
      <li v-for="notice in notices" :key="notice.id">
        <strong>{{ notice.title }}</strong> · {{ notice.district }} · {{ notice.revision }}
        <button type="button" class="btn" :aria-pressed="active?.id === notice.id" @click="openNotice(notice)">
          查看现场依据
        </button>
      </li>
    </ul>
    <article v-if="active && detail" aria-label="现场依据">
      <h3>{{ active.title }}</h3>
      <p>{{ detail.location }} · {{ detail.observedAt }}</p>
      <p>{{ detail.observation }}</p>
      <form class="filter-item" @submit.prevent="submit">
        <label>核验员 <input v-model="operator" required /></label>
        <label>核验决定
          <select v-model="decision">
            <option>安排复核</option>
            <option>退回补录</option>
          </select>
        </label>
        <button type="submit" class="btn primary">提交核验</button>
      </form>
    </article>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import { saveInspection, type Inspection, type Notice } from '@/field/followup-ledger'

type Details = { location: string; observedAt: string; observation: string }

const notices = shallowRef<Notice[]>([])
const active = shallowRef<Notice>()
const detail = shallowRef<Details>()
const operator = ref('')
const status = ref('')
const decision = ref<Inspection['decision']>('安排复核')

async function list() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}notice-board/current.json`)
    if (!response.ok) throw new Error('公告列表暂时无法读取')
    notices.value = await response.json()
  } catch (error) {
    status.value = error instanceof Error ? error.message : '读取公告失败'
  }
}

async function openNotice(notice: Notice) {
  active.value = notice
  detail.value = undefined
  status.value = '正在读取现场依据'
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${notice.detailPath}`)
    if (!response.ok) throw new Error('现场依据暂时无法读取')
    const result = await response.json() as Details
    if (active.value !== notice) return
    detail.value = result
    status.value = ''
  } catch (error) {
    if (active.value === notice) status.value = error instanceof Error ? error.message : '读取现场依据失败'
  }
}

function submit() {
  const notice = active.value
  const checkedBy = operator.value.trim()
  if (!notice || !detail.value || !checkedBy) return
  const saved = saveInspection({ notice, checkedBy, decision: decision.value })
  status.value = saved ? '公告核验已登记' : '这版公告已经核验'
}

onMounted(list)
</script>
