'use client'

import {
  Radio as RadioPrimitive,
  RadioGroup as RadioGroupPrimitive,
  RadioIndicator,
} from '@ui-sdk/react/radio'
import { cva } from 'class-variance-authority'
import { useLayoutEffect, useState, type ComponentProps, type Ref } from 'react'
import { cn } from '@/lib/cn'
import { useSettled } from '@/components/ui/use-settled'

// Tailwind trial (21/11). The `c-radio…` names carry no style: they stay as hooks the blocks target.

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

type RadioGroupProps<T extends string = string> = WithClassName<
  ComponentProps<typeof RadioGroupPrimitive<T>>
> & {
  orientation?: 'vertical' | 'horizontal'
  /** Options drawn as cards: one ring glides to the card whose radio is chosen. */
  cards?: boolean
  /**
   * `list`: the options are rows (Label `row`) inside one quiet edge, with dividers between them. `bleed`: the rows run
   * to a small card's edges (its 20px sides), with dividers between them and the chosen one tinted (boards R2c, R3n).
   */
  variant?: 'default' | 'list' | 'bleed'
}

/**
 * The ring of a `cards` group follows the chosen card: the card's box is written on the group as custom properties
 * (a live binding writes only those), so the ring's top, left, width and height change as plain lengths and glide in
 * every direction. Gliding anchor() insets left Chrome guessing which ones changed (it slid one axis, or jumped).
 */
function useCardRing(cards: boolean) {
  const [group, setGroup] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!cards || !group) return
    const place = () => {
      const card = [...group.children].find((child): child is HTMLElement => child instanceof HTMLElement && Boolean(child.querySelector('[data-slot=radio][data-checked]')))
      if (!card) return group.removeAttribute('data-ring')
      group.style.setProperty('--card-ring-top', `${card.offsetTop}px`)
      group.style.setProperty('--card-ring-left', `${card.offsetLeft}px`)
      group.style.setProperty('--card-ring-width', `${card.offsetWidth}px`)
      group.style.setProperty('--card-ring-height', `${card.offsetHeight}px`)
      group.setAttribute('data-ring', '')
    }
    place()
    const checked = new MutationObserver(place)
    checked.observe(group, { subtree: true, attributes: true, attributeFilter: ['data-checked'], childList: true })
    const sized = new ResizeObserver(place)
    sized.observe(group)
    for (const child of group.children) sized.observe(child)
    return () => {
      checked.disconnect()
      sized.disconnect()
    }
  }, [cards, group])
  return setGroup
}

function RadioGroup<T extends string = string>({
  className,
  orientation = 'vertical',
  cards = false,
  variant = 'default',
  ref,
  ...props
}: RadioGroupProps<T>) {
  const track = useCardRing(cards)
  // The ring takes its first place without moving: its glide starts once the page has settled.
  const settled = useSettled()
  const groupRef = (node: HTMLDivElement | null) => {
    track(node)
    if (typeof ref === 'function') ref(node)
    else if (ref) (ref as { current: HTMLDivElement | null }).current = node
  }
  return (
    <RadioGroupPrimitive<T>
      ref={groupRef as Ref<HTMLDivElement>}
      className={cn(
        // --dot: the group's checked colour, read by an `outline` item (whose own --checked is repainted).
        '[--dot:var(--checked)] flex flex-col gap-3 data-[orientation=horizontal]:flex-row data-[orientation=horizontal]:flex-wrap data-[orientation=horizontal]:gap-x-6',
        // After Keyframery's, as cards: one ring glides to the chosen card (460ms on the glide curve), placed from the
        // card's box (useCardRing). Until it is placed, each card draws its own edge (the page's style).
        "data-cards:relative data-cards:isolate data-cards:before:pointer-events-none data-cards:before:absolute data-cards:before:z-1 data-cards:before:opacity-0 data-cards:before:content-['']",
        'data-cards:before:top-(--card-ring-top) data-cards:before:left-(--card-ring-left) data-cards:before:w-(--card-ring-width) data-cards:before:h-(--card-ring-height)',
        'data-cards:before:rounded-(--radius-surface) data-cards:before:shadow-[0_0_0_1.5px_var(--checked),0_2px_8px_-2px_color-mix(in_oklab,var(--foreground)_14%,transparent)]',
        'data-cards:data-settled:before:[transition:top_calc(460ms*var(--motion-speed))_var(--ease-glide),left_calc(460ms*var(--motion-speed))_var(--ease-glide),width_calc(460ms*var(--motion-speed))_var(--ease-glide),height_calc(460ms*var(--motion-speed))_var(--ease-glide),opacity_calc(150ms*var(--motion-speed))_var(--ease-out)]',
        'data-cards:data-ring:before:opacity-100 motion-reduce:before:transition-none!',
        'data-[variant=list]:gap-0 data-[variant=list]:rounded-surface data-[variant=list]:border data-[variant=list]:border-border-muted',
        'data-[variant=bleed]:gap-0 data-[variant=bleed]:-mx-5 data-[variant=bleed]:[&>label]:px-5 data-[variant=bleed]:[&>label:has([data-checked])]:bg-accent data-[variant=bleed]:[&_.c-field-content]:gap-0.5 data-[variant=bleed]:[&_.c-field-description]:text-caption',
        className,
      )}
      data-variant={variant}
      data-orientation={orientation}
      data-cards={cards ? '' : undefined}
      data-settled={cards && settled ? '' : undefined}
      {...props}
    />
  )
}

// Size: the circle's width (default 18px). Tone: the colour of the edge and the fill.
// `hidden`: the circle is invisible but still takes focus and the agent's steps (a chip or card shows the choice).
const radioVariants = cva('', {
  variants: {
    size: { default: '', sm: 'size-3.5', md: 'size-5', lg: 'size-5.5' },
    tone: {
      default: '',
      danger: '[--border:var(--destructive)] [--checked:var(--destructive)] [--checked-foreground:var(--destructive-foreground)]',
      success: '[--border:var(--success)] [--checked:var(--success)] [--checked-foreground:var(--success-foreground)]',
      info: '[--border:var(--info)] [--checked:var(--info)] [--checked-foreground:var(--info-foreground)]',
      warning: '[--border:var(--warning)] [--checked:var(--warning)] [--checked-foreground:var(--warning-foreground)]',
    },
    variant: { default: '', dashed: 'border-dashed [--border:var(--brand)]', outline: '[--checked:var(--background)] [--checked-foreground:var(--dot)] data-checked:border-border', hidden: 'absolute size-px opacity-0' },
  },
  defaultVariants: { size: 'default', tone: 'default', variant: 'default' },
})

type RadioGroupItemProps = WithClassName<ComponentProps<typeof RadioPrimitive>> & {
  size?: 'default' | 'sm' | 'md' | 'lg'
  tone?: 'default' | 'danger' | 'success' | 'info' | 'warning'
  variant?: 'default' | 'dashed' | 'outline' | 'hidden'
}

function RadioGroupItem({ className, children, size, tone, variant, ...props }: RadioGroupItemProps) {
  return (
    <RadioPrimitive
      className={cn(
        'c-radio relative m-0 inline-grid size-[18px] flex-none cursor-pointer place-items-center rounded-full border border-border bg-transparent p-0',
        // Keyframery's radio: a press gives to 0.86 and springs back, 200ms each way on the bounce curve.
        '[transition:background-color_0s,border-color_calc(150ms*var(--motion-speed))_var(--ease-out),scale_calc(200ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:transition-none',
        // The circle's own fill comes once the indicator has grown over it (so at rest edge and fill are one,
        // as before), and goes at once when another is chosen.
        'data-checked:[transition:background-color_0s_linear_calc(480ms*var(--motion-speed)),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),scale_calc(200ms*var(--motion-speed))_var(--ease-bounce)]',
        'not-data-disabled:not-data-readonly:active:scale-[0.86]',
        'not-data-disabled:not-data-readonly:hover:border-muted-foreground data-checked:border-checked data-checked:bg-checked',
        'data-readonly:cursor-default data-disabled:cursor-not-allowed data-disabled:opacity-40',
        'data-invalid:border-(--destructive) data-invalid:outline-(--destructive) aria-invalid:border-(--destructive) aria-invalid:outline-(--destructive)',
        radioVariants({ size, tone, variant }),
        className,
      )}
      {...props}
    >
      {children ?? (
        <RadioIndicator
          className={cn(
            // After Keyframery's: the whole filled circle, dot and all, springs in from a third of its size,
            // and shrinks away quickly when another is chosen.
            'pointer-events-none absolute inset-0 grid place-items-center rounded-full bg-checked',
            // The dot is a third of the circle, whatever size the circle is given.
            // (100% + 2px): the indicator sits inside the 1px edge, and the dot is a third of the whole circle.
            "after:aspect-square after:w-[calc((100%+2px)/3)] after:rounded-full after:bg-(--checked-foreground) after:content-['']",
            'transition-[scale,opacity] duration-[calc(480ms*var(--motion-speed))] ease-bounce motion-reduce:transition-none',
            'data-starting-style:scale-[0.3] data-starting-style:opacity-0 data-ending-style:scale-[0.4] data-ending-style:opacity-0 data-ending-style:duration-[calc(150ms*var(--motion-speed))] data-ending-style:ease-out',
          )}
        />
      )}
    </RadioPrimitive>
  )
}

export { RadioGroup, RadioGroupItem }
export type { RadioGroupItemProps, RadioGroupProps }
