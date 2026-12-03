const fingerprint = typeof navigator === 'undefined' ? '' : `${navigator.platform} ${navigator.userAgent}`

/** True on macOS, iPhone and iPad. */
export const IS_MAC = /Mac|iPhone|iPad|iPod/i.test(fingerprint)

/** Shortcut modifier label: ⌘ on Apple devices, Ctrl on Windows and Linux. */
export const MOD_KEY = IS_MAC ? '⌘' : 'Ctrl'
