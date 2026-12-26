import { useEffect, useState } from "react"
import { Moon, Sun } from "lucide-react"

/** The script in the head of every page reads the same key, so the choice holds on the whole site. */
export const themeKey = "starkui-theme"

export function useTheme() {
  const [dark, setDark] = useState(false)
  // The page picks its theme before it shows. Read after rendering, so this also works on a server.
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), [])

  const toggle = () => {
    document.documentElement.classList.toggle("dark", !dark)
    setDark(!dark)
    try {
      localStorage.setItem(themeKey, dark ? "light" : "dark")
    } catch {
      // Private windows can refuse this. The choice then lasts until the page closes.
    }
  }
  return { dark, toggle }
}

export function ThemeButton({ className }: { className?: string }) {
  const { dark, toggle } = useTheme()
  return (
    <button type="button" className={className} aria-label={dark ? "Use light mode" : "Use dark mode"} onClick={toggle}>
      {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </button>
  )
}
