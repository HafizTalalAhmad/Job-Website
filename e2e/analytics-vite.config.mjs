import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
export default defineConfig({
 plugins: [react()],
 base: '/',
 build: {outDir:'dist-analytics-qa',rollupOptions:{input:resolve(process.cwd(),'e2e/analytics-harness.html')}}
})
