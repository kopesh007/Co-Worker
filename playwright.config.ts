import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'tests',
 globalSetup:process.env.E2E_URL?undefined:'./tests/setup.ts',
 use:{baseURL:process.env.E2E_URL||'http://127.0.0.1:4278',viewport:{width:1440,height:960},locale:'en-IN',timezoneId:'Asia/Kolkata',screenshot:'only-on-failure'},
 workers:1,timeout:60000,reporter:'list'
})
