import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    allowedHosts: ['egov.mycses.ca'],
    proxy: {
      '/api': {
        target: 'https://egov.mycses.ca',
        changeOrigin: true,
        secure: true,
      },
    },
  },
  preview: {
    allowedHosts: ['egov.mycses.ca', 'localhost'],
  }
})