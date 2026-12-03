interface ImportMetaEnv {
  /** `mock` (default) runs the in-browser demo API; `live` calls Django at /api. */
  readonly VITE_API_MODE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
