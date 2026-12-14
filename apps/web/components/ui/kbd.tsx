'use client'

import { useEffect, useRef, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type KbdSize = 'default' | 'square' | 'square-lg'

/**
 * A key. `match` is the key it stands for, as KeyboardEvent.key names it ("Meta", "Shift", "k"): inside a live
 * KbdGroup it presses down while that key is held. `size="square"` (28px) and `"square-lg"` (32px) draw a square
 * keycap with no padding, for an icon or a short label such as F1.
 */
function Kbd({ className, match, size = 'default', ...props }: ComponentProps<'kbd'> & { match?: string; size?: KbdSize }) {
  return (
    <kbd
      data-slot="kbd"
      data-size={size === 'default' ? undefined : size}
      data-match={match?.toLowerCase()}
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center gap-0.5 px-1.5 border border-border-muted rounded-(--radius-sm) bg-popover text-foreground',
        'font-[family-name:var(--font-sans)] text-caption font-label leading-none tracking-[0.02em] tabular-nums whitespace-nowrap align-baseline',
        '[&_svg]:size-3 [&_svg]:[--icon-size:12px]',
        'data-[size=square]:size-7 data-[size=square]:p-0 data-[size=square-lg]:size-8 data-[size=square-lg]:p-0',
        // After Keyframery's: held, the key sinks 1px to 0.93 into a darker, inset face (90ms on the out curve); let go,
        // it springs back (320ms on the bounce curve).
        '[transition:translate_calc(320ms*var(--motion-speed))_var(--ease-bounce),scale_calc(320ms*var(--motion-speed))_var(--ease-bounce),background-color_calc(320ms*var(--motion-speed))_var(--ease-bounce),box-shadow_calc(320ms*var(--motion-speed))_var(--ease-bounce)]',
        'data-pressed:[translate:0_1px] data-pressed:scale-[0.93] data-pressed:bg-accent data-pressed:shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]',
        'data-pressed:[transition:translate_calc(90ms*var(--motion-speed))_var(--ease-out),scale_calc(90ms*var(--motion-speed))_var(--ease-out),background-color_calc(90ms*var(--motion-speed))_var(--ease-out),box-shadow_calc(90ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none!',
        className,
      )}
      {...props}
    />
  )
}

/**
 * Keys pressed together. With `aria-keyshortcuts` the group is live: each Kbd with a `match` presses down while the
 * person holds that key, so the shortcut answers as it's tried. Letting go, or leaving the window, lifts them all.
 */
function KbdGroup({ className, ...props }: ComponentProps<'kbd'>) {
  const group = useRef<HTMLElement>(null)
  const live = Boolean(props['aria-keyshortcuts'])
  useEffect(() => {
    if (!live) return
    const keys = () => [...(group.current?.querySelectorAll<HTMLElement>('[data-slot=kbd][data-match]') ?? [])]
    const press = (event: KeyboardEvent, down: boolean) => {
      const key = event.key.toLowerCase()
      for (const kbd of keys()) if (kbd.dataset.match === key) kbd.toggleAttribute('data-pressed', down)
    }
    const lift = () => keys().forEach((kbd) => kbd.removeAttribute('data-pressed'))
    const down = (event: KeyboardEvent) => press(event, true)
    // macOS sends no keyup for a key let go while Command is held: letting go of Command lifts them all.
    const up = (event: KeyboardEvent) => (event.key === 'Meta' ? lift() : press(event, false))
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    window.addEventListener('blur', lift)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
      window.removeEventListener('blur', lift)
    }
  }, [live])
  return (
    <kbd
      ref={group}
      data-slot="kbd-group"
      className={cn('inline-flex items-center gap-1 [font:inherit] text-(--subtle-foreground)', className)}
      {...props}
    />
  )
}

export { Kbd, KbdGroup }
export type { KbdSize }
