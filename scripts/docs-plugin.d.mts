import type { Plugin } from "vite"

export type SitePage = { path: string; title: string; description: string }
export function docs(): Plugin
export function readPages(root?: string): SitePage[]
export function headOf(page: { path?: string; title: string; description: string }, homepage: string): string
