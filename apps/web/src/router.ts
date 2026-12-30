import { createRouter, createWebHistory } from 'vue-router';
import { auth } from './api';

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, from, saved) => saved ?? (to.path === from.path ? undefined : { top: 0 }),
  routes: [
    {
      path: '/',
      component: () => import('./public/PublicLayout.vue'),
      children: [
        { path: '', component: () => import('./public/HomeView.vue') },
        { path: 'circuits', component: () => import('./public/CatalogView.vue'), props: { kind: 'circuits' } },
        { path: 'circuits/:slug', component: () => import('./public/CircuitView.vue'), props: true },
        { path: 'hebergements', component: () => import('./public/CatalogView.vue'), props: { kind: 'accommodations' } },
        { path: 'hebergements/:slug', component: () => import('./public/AccommodationView.vue'), props: true },
        { path: 'transports', component: () => import('./public/CatalogView.vue'), props: { kind: 'vehicles' } },
        { path: 'transports/:slug', component: () => import('./public/VehicleView.vue'), props: true },
        { path: 'carte', component: () => import('./public/MapPage.vue') },
        { path: 'suivi', component: () => import('./public/TrackView.vue') },
        { path: 'devis', component: () => import('./public/PlanView.vue') },
        { path: 'conditions', component: () => import('./public/TermsView.vue') },
      ],
    },
    { path: '/admin/login', component: () => import('./admin/LoginView.vue') },
    {
      path: '/admin',
      component: () => import('./admin/AdminLayout.vue'),
      meta: { admin: true },
      children: [
        { path: '', component: () => import('./admin/DashboardView.vue') },
        { path: 'reservations', component: () => import('./admin/ReservationsView.vue') },
        { path: 'calendar', component: () => import('./admin/CalendarView.vue') },
        { path: 'reviews', component: () => import('./admin/ReviewsView.vue') },
        { path: 'settings', component: () => import('./admin/SettingsView.vue') },
        { path: ':resource', component: () => import('./admin/CrudPage.vue'), props: true },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach((to) => {
  if (to.meta.admin && !auth.token) return { path: '/admin/login', query: { redirect: to.fullPath } };
});
