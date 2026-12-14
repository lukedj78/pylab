'use client'

import { useFieldControl } from '@ui-sdk/react/field'
import { createParts } from '@ui-sdk/react/primitive'
import { useCallback, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactElement } from 'react'
import { cn } from '@/lib/cn'
import { fieldFocus } from '@/components/ui/control'
import { Icon, type IconName } from '@/components/ui/icon'
import { nativeSelect } from '@/components/ui/native-select-primitive'

const parts = createParts(nativeSelect, { root: 'select' })
// It takes no options of its own, so it takes exactly the <select>'s props.
const Select = parts.Root as unknown as (props: ComponentProps<'select'>) => ReactElement

const controlClass = [
  'm-0 w-full min-h-(--control-height) appearance-none cursor-pointer py-0 pr-[calc(var(--space-16)+24px)] pl-(--space-16)',
  'rounded-[var(--radius-input)] border border-border bg-transparent text-foreground',
  '[font-family:inherit] [font-style:inherit] [font-weight:inherit] [font-stretch:inherit] [font-variant:inherit] text-sm leading-[inherit]',
  // The pointer's edge beats focus and the error's, and the error's beats focus, as they did in CSS.
  'not-disabled:hover:border-muted-foreground focus-visible:not-hover:not-aria-invalid:border-(--brand) not-hover:aria-invalid:border-(--destructive) disabled:aria-invalid:border-(--destructive)',
  fieldFocus,
  'aria-invalid:outline-(--destructive) disabled:cursor-not-allowed disabled:opacity-40',
  // The open list is the platform's; give it the design's colors where it allows.
  '[&_:is(option,optgroup)]:bg-popover [&_:is(option,optgroup)]:text-foreground',
  // The chosen option is drawn by the value above it, which can move; the select's own text stays, unseen.
  'text-transparent',
].join(' ')

// After Keyframery's: a new choice rises in from 0.75em below out of a 3px blur (480ms on the glide curve) as the old
// one leaves upward (220ms), and the chevron dips 3px (420ms on the bounce curve).
const valueClass = [
  'pointer-events-none absolute inset-0 grid items-center overflow-hidden text-foreground [&>span]:col-start-1 [&>span]:row-start-1 [&>span]:truncate',
  // A select draws its text 1px in from its padding.
  '[&>span]:ms-px',
  '[[data-slot=native-select]:disabled~&]:opacity-40',
  '[&>[data-leaving]]:animate-[kit-native-select-out_calc(220ms*var(--motion-speed))_var(--ease-out)_forwards]',
  'data-changed:[&>:not([data-leaving])]:animate-[kit-native-select-in_calc(480ms*var(--motion-speed))_var(--ease-glide)_backwards]',
  'motion-reduce:[&>*]:animate-none! motion-reduce:[&>[data-leaving]]:hidden',
].join(' ')

/**
 * The browser's own <select>, styled like the kit: the phone's picker on touch
 * screens, no popup of ours. An agent picks an option by its value or label.
 * Mark errors with aria-invalid. Inside a Field it takes the field's label, description and errors.
 */
const selectedText = (select: HTMLSelectElement) => select.selectedOptions[0]?.text ?? ''

type Shown = { now: string; before?: string; turn: number; of: HTMLSelectElement | null }

/** The chosen option's words, and the ones it replaced while they leave. */
function useShownValue(select: HTMLSelectElement | null) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      select?.addEventListener('change', onChange)
      return () => select?.removeEventListener('change', onChange)
    },
    [select],
  )
  // The snapshot is a new function every render, so React reads it again after each commit: a value set from outside
  // (a controlled value, a reset) shows too, not only a person's pick.
  const now = useSyncExternalStore(subscribe, () => (select ? selectedText(select) : null), () => null)
  const [shown, setShown] = useState<Shown>({ now: '', turn: 0, of: null })
  // The first words read from a select show as they are; a change after that moves in.
  if (now !== null && shown.of !== select) setShown({ now, turn: 0, of: select })
  else if (now !== null && now !== shown.now) setShown({ now, before: shown.now || undefined, turn: shown.turn + 1, of: select })
  return shown
}

// As shadcn's: `sm` is the small control, as Input's and Button's `sm`.
const sizeClass = { sm: 'min-h-8 pl-3.5 pr-9', default: '' } as const

function NativeSelect({
  className,
  borderless = false,
  leadingIcon,
  size = 'default',
  ref: forwarded,
  ...props
}: Omit<ComponentProps<'select'>, 'size'> & {
  /** As shadcn's: `sm` or `default`, the height of Input and Button of the same size. */
  size?: 'sm' | 'default'
  /** An icon at the start of the field; the text makes room for it. */
  leadingIcon?: IconName,
  /** No edge of its own, for a select inside a frame that draws it. */
  borderless?: boolean
}) {
  const field = useFieldControl()
  const [element, setElement] = useState<HTMLSelectElement | null>(null)
  const shown = useShownValue(element)
  const value = useRef<HTMLSpanElement>(null)
  // The value sits where the select draws its text: its padding and type, whatever a page sets on it.
  useEffect(() => {
    const from = element
    const to = value.current
    if (!from || !to) return
    const copy = () => {
      const style = getComputedStyle(from)
      to.style.padding = style.padding
      to.style.font = style.font
      to.style.letterSpacing = style.letterSpacing
    }
    copy()
    const observer = new ResizeObserver(copy)
    observer.observe(from)
    return () => observer.disconnect()
  }, [element])
  // The caller's ref gets the select too.
  useImperativeHandle(forwarded, () => element as HTMLSelectElement, [element])
  const select = {
    name: field?.name,
    ...props,
    ref: setElement,
    'data-slot': 'native-select',
    'data-size': size,
    className: cn(controlClass, sizeClass[size], leadingIcon && 'pl-10', borderless && 'border-transparent! not-disabled:hover:border-transparent! focus-visible:border-transparent!'),
  }
  const selectProps: ComponentProps<'select'> = field ? field.props(select) : select
  return (
    <span
      data-slot="native-select-wrapper"
      data-size={size}
      className={cn(
        // As shadcn's: as wide as its longest option, no minimum.
        'c-native-select relative inline-flex w-fit',
        // After Keyframery's: a press gives to 0.985 in 100ms and springs back in 260ms on the bounce curve.
        '[transition:scale_calc(260ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:transition-none!',
        'has-[>select:not(:disabled):active]:scale-[0.985] has-[>select:not(:disabled):active]:[transition-duration:calc(100ms*var(--motion-speed))]',
        className,
      )}
    >
      {leadingIcon && (
        <Icon name={leadingIcon} className="pointer-events-none absolute start-3.5 top-1/2 z-1 -translate-y-1/2 text-muted-foreground" />
      )}
      <Select {...selectProps} />
      {/* The choice's words drawn over the select; a disabled select's are dimmed with it (WCAG 1.4.3 exempts them). */}
      <span ref={value} aria-hidden="true" data-changed={shown.turn > 0 ? '' : undefined} className={valueClass}>
        {shown.before !== undefined && (
          <span key={`before-${shown.turn}`} data-leaving="">
            {shown.before}
          </span>
        )}
        <span key={`now-${shown.turn}`} data-disabled={selectProps.disabled || element?.disabled ? '' : undefined}>
          {shown.now}
        </span>
      </span>
      <span
        key={`icon-${shown.turn}`}
        data-slot="native-select-icon"
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1/2 end-3 flex size-4 -translate-y-1/2 text-muted-foreground',
          shown.turn > 0 && 'animate-[kit-native-select-dip_calc(420ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:animate-none!',
        )}
      >
        <Icon name="chevron-down" className="size-4" />
      </span>
    </span>
  )
}

function NativeSelectOption(props: ComponentProps<'option'>) {
  return <option data-slot="native-select-option" {...props} />
}

function NativeSelectOptGroup(props: ComponentProps<'optgroup'>) {
  return <optgroup data-slot="native-select-optgroup" {...props} />
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption }
