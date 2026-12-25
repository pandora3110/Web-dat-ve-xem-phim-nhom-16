import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Allow the temporary ngrok frontend URL while keeping normal Vite host checks.
    allowedHosts: ['.ngrok-free.dev'],
    // VNPay can use the same public tunnel for the website and its server callback.
    proxy: {
      '/payment/vnpay/ipn': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
})
