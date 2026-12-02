/// <reference types="vite/client" />
import type { ApiIgnis } from '../../shared/tipos'

declare global {
  interface Window {
    ignis: ApiIgnis
  }
}
