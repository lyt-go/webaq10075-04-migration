<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>现场复核</h2>
        <p>按已核验的公告办理现场复核，并保存处理结果。</p>
      </div>
      <RouterLink to="/notice_board">返回公告核验</RouterLink>
    </header>
    <p v-if="!followups.length">暂无待复核公告</p>
    <ul v-else>
      <li v-for="item in followups" :key="item.inspection.notice.id + ':' + item.inspection.notice.revision">
        <h3>{{ item.inspection.notice.title }} · {{ item.inspection.notice.revision }}</h3>
        <p>{{ item.inspection.notice.district }} · {{ item.inspection.checkedBy }}</p>
        <p v-if="item.completedBy">已复核 · {{ item.completedBy }} · {{ item.outcome }}</p>
        <p v-else-if="item.inspection.decision === '退回补录'">等待补录</p>
        <button v-else type="button" class="btn" @click="active = item">办理复核</button>
      </li>
    </ul>
    <form v-if="active" class="filter-item" @submit.prevent="submit">
      <p>{{ active.inspection.notice.title }} · {{ active.inspection.notice.revision }}</p>
      <label>复核人 <input v-model="operator" required /></label>
      <label>现场结果 <input v-model="outcome" required /></label>
      <button type="submit" class="btn primary">完成复核</button>
    </form>
    <p role="status">{{ status }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { finishFollowup, listFollowups, type Followup } from '@/field/followup-ledger'

const followups = shallowRef(listFollowups())
const active = shallowRef<Followup>()
const operator = ref('')
const outcome = ref('')
const status = ref('')

function submit() {
  if (!active.value) return
  const { id, revision } = active.value.inspection.notice
  if (!finishFollowup(id, revision, operator.value, outcome.value)) {
    status.value = '未完成复核，请核对公告和办理状态'
    return
  }
  followups.value = listFollowups()
  status.value = '现场复核已完成'
  active.value = undefined
  outcome.value = ''
}
</script>
