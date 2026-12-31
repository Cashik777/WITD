import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CloseIcon, SearchIcon } from './icons'
import { useLocale } from '@/hooks/useLocale'

// Results follow the typing; Enter only skips the short wait. The address is
// replaced, not added to, so "back" leaves the search in one step.
const WAIT_MS = 250

export function SearchBar({ query, autoFocus = false }: { query: string; autoFocus?: boolean }) {
  const [value, setValue] = useState(query)
  const navigate = useNavigate()
  const { t, path } = useLocale()
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef<number>()
  // What this field last put into the address, to tell it apart from a
  // suggestion or the back button changing it.
  const sent = useRef(query)

  const send = (next: string) => {
    window.clearTimeout(timer.current)
    const q = next.trim()
    if (q === sent.current) return
    sent.current = q
    navigate(path(q ? `/search?q=${encodeURIComponent(q)}` : '/search'), { replace: true, state: { keepScroll: true } })
  }

  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (query === sent.current) return
    sent.current = query
    setValue(query)
  }, [query])

  const change = (next: string) => {
    setValue(next)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      // Somebody who has just tapped a piece must not be pulled back here while
      // its page is still loading.
      if (/\/search\/?$/.test(window.location.pathname)) send(next)
    }, WAIT_MS)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    send(value)
    // Puts the phone's keyboard away, so the results can be seen.
    if (value.trim()) input.current?.blur()
  }

  return (
    <form onSubmit={submit} role="search" className="relative">
      <SearchIcon className="absolute left-0 top-1/2 -translate-y-1/2 w-5 h-5 text-mist" />
      <input
        ref={input}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => change(e.target.value)}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={t('nav.search')}
        placeholder={t('search.placeholder')}
        className="w-full bg-transparent border-b border-mist/60 focus:border-paper pl-8 pr-12 py-3 text-lg md:text-2xl text-paper placeholder:text-mist outline-none transition-colors font-display [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            setValue('')
            send('')
            input.current?.focus()
          }}
          aria-label={t('search.clear')}
          className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-mist hover:text-paper"
        >
          <CloseIcon className="w-5 h-5" />
        </button>
      )}
    </form>
  )
}
