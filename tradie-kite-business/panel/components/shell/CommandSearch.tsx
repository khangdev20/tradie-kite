'use client'

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Plus, Search, Zap } from 'lucide-react'
import { cn } from '../../lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'

export type CommandSearchItem = {
  id: string
  label: string
  group: string
  keywords?: string
  href?: string
  actionId?: string
}

type CommandSearchProps = {
  items: readonly CommandSearchItem[]
  onAction?: (actionId: string) => void
  variant?: 'topbar' | 'sidebar'
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || !!target.closest('input, textarea, select, [contenteditable]')
}

export function CommandSearch({ items, onAction, variant = 'sidebar' }: CommandSearchProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (isTypingTarget(event.target)) return
        event.preventDefault()
        setOpen(prev => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter(item =>
      `${item.label} ${item.group} ${item.keywords ?? ''}`.toLowerCase().includes(needle),
    )
  }, [items, query])

  const boundedIndex = filtered.length ? Math.min(activeIndex, filtered.length - 1) : -1

  function closeAndReset() {
    setOpen(false)
    setQuery('')
    setActiveIndex(0)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  function selectItem(item: CommandSearchItem) {
    setOpen(false)
    setQuery('')
    setActiveIndex(0)
    if (item.actionId) {
      onAction?.(item.actionId)
      return
    }
    if (item.href) {
      router.push(item.href)
    }
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (filtered.length) setActiveIndex(i => (i + 1) % filtered.length)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (filtered.length) setActiveIndex(i => (i - 1 + filtered.length) % filtered.length)
      return
    }
    if (event.key === 'Enter' && boundedIndex >= 0) {
      event.preventDefault()
      const chosen = filtered[boundedIndex]
      if (chosen) selectItem(chosen)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      closeAndReset()
    }
  }

  const activeOptionId = boundedIndex >= 0 ? `${listboxId}-opt-${filtered[boundedIndex]!.id}` : undefined

  return (
    <>
      {variant === 'sidebar' ? (
        <div className="flex items-center gap-1.5 group-data-[collapsible=icon]:justify-center">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => {
              setQuery('')
              setActiveIndex(0)
              setOpen(true)
            }}
            aria-label="Search pages and actions"
            aria-haspopup="dialog"
            aria-expanded={open}
            className={cn(
              'inline-flex min-h-11 flex-1 items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 text-[13px] font-medium text-muted-foreground transition-colors duration-150 outline-none',
              'hover:bg-surface-container/60 hover:text-foreground',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25',
              'group-data-[collapsible=icon]:size-10 group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0',
            )}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <Zap className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate group-data-[collapsible=icon]:hidden">Quick actions</span>
            </span>
            <kbd
              aria-hidden="true"
              className="shrink-0 rounded-sm border border-border bg-surface-container px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground group-data-[collapsible=icon]:hidden"
            >
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setActiveIndex(0)
              setOpen(true)
            }}
            aria-label="Open quick search"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors duration-150 outline-none hover:bg-surface-container/60 hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 group-data-[collapsible=icon]:hidden"
          >
            <Search className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => {
            setQuery('')
            setActiveIndex(0)
            setOpen(true)
          }}
          aria-label="Search pages and actions"
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            'inline-flex min-h-11 items-center gap-2 rounded-lg border border-transparent bg-surface-container/85 px-3 text-sm text-muted-foreground transition-colors duration-150 outline-none',
            'hover:border-border hover:bg-surface-container hover:text-foreground',
            'focus-visible:border-ring focus-visible:bg-background focus-visible:ring-[3px] focus-visible:ring-ring/25',
            'w-11 justify-center px-0 sm:w-60 sm:justify-between sm:px-3 lg:w-72',
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate sm:inline">Search</span>
          </span>
          <kbd
            aria-hidden="true"
            className="hidden shrink-0 rounded border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-block"
          >
            ⌘K
          </kbd>
        </button>
      )}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) closeAndReset()
          else setOpen(true)
        }}
      >
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="sr-only">
            <DialogTitle>Search pages and actions</DialogTitle>
            <DialogDescription>
              Jump to pages or open permitted actions for your current business profile.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2 border-b border-border bg-card px-3.5">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              ref={inputRef}
              autoFocus
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={handleInputKeyDown}
              role="combobox"
              aria-label="Search pages and actions"
              aria-expanded={open}
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-activedescendant={activeOptionId}
              placeholder="Search pages and actions…"
              className="min-h-12 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>

          <div className="sr-only" role="status" aria-live="polite">
            {filtered.length === 1 ? '1 result available' : `${filtered.length} results available`}
          </div>

          <ul
            id={listboxId}
            role="listbox"
            aria-label="Matching pages and actions"
            className="max-h-80 overflow-y-auto bg-card p-2"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                No matching pages or actions for this account.
              </li>
            ) : (
              filtered.map((item, idx) => {
                const isActive = idx === boundedIndex
                return (
                  <li
                    key={item.id}
                    id={`${listboxId}-opt-${item.id}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectItem(item)}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm transition-colors duration-150',
                      isActive
                        ? 'bg-primary-container text-primary-container-foreground'
                        : 'text-foreground hover:bg-surface-container',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {item.actionId ? (
                        <Plus className="size-4 shrink-0 text-primary" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{item.group}</span>
                  </li>
                )
              })
            )}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
