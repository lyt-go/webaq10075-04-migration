import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/route_duty', name: 'route-duty', component: () => import('@/views/RouteDuty.vue') },
    { path: '/sample_intake', name: 'sample-intake', component: () => import('@/views/SampleIntake.vue') },
    { path: '/sample_lab', name: 'sample-lab', component: () => import('@/views/SampleLab.vue') },
    { path: '/pickup_request', name: 'pickup-request', component: () => import('@/views/PickupRequest.vue') },
    { path: '/pickup_issue', name: 'pickup-issue', component: () => import('@/views/PickupIssue.vue') },
    { path: '/notice_board', name: 'notice-board', component: () => import('@/views/NoticeBoard.vue') },
    { path: '/notice_followup', name: 'notice-followup', component: () => import('@/views/NoticeFollowup.vue') },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
