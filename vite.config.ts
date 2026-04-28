import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from "vite-tsconfig-paths";
import apiApp from './api/app'

/* eslint-disable @typescript-eslint/no-explicit-any */
const apiMiddlewarePlugin = () => {
  return {
    name: 'local-express-api-middleware',
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        const url = req?.url || ''
        if (typeof url === 'string' && url.startsWith('/api')) {
          return (apiApp as any)(req, res, next)
        }
        return next()
      })
    },
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [
          'react-dev-locator',
        ],
      },
    }),
    tsconfigPaths(),
    apiMiddlewarePlugin(),
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  }
})
