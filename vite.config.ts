import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    allowedHosts: ['egov.mycses.ca'],
    proxy: {
      '/api': 'http://127.0.0.1:3000',
    }
  },
  preview: {
    allowedHosts: ['egov.mycses.ca', 'localhost'],
  }
})