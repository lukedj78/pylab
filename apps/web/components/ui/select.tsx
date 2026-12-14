'use client'

// After shadcn's ui-sdk base (registry/bases/ui-sdk/ui/select.tsx): its parts, props and defaults, with the kit's
// classes where shadcn has its cn-* placeholders. As in shadcn, SelectLabel is a group's label (SelectGroupLabel
// stays as its other name); the label of the select itself, which shadcn leaves to Field, is SelectFieldLabel.
// Kit additions: the lg size, SelectEmpty, SelectFieldLabel. SelectItem keeps its text in a plain span rather than
// shadcn's SelectItemText, which shows the value instead of children that aren't a string (shadcn-ui/ui#12976).
import {
  Select,
  SelectContent as SelectContentPrimitive,
  SelectEmpty as SelectEmptyPrimitive,
  SelectGroup as SelectGroupPrimitive,
  SelectGroupLabel as SelectGroupLabelPrimitive,
  SelectItem as SelectItemPrimitive,
  SelectItemIndicator,
  SelectLabel as SelectLabelPrimitive,
  SelectSeparator as SelectSeparatorPrimitive,
  SelectTrigger as SelectTriggerPrimitive,
  SelectValue as SelectValuePrimitive,
} from '@ui-sdk/react/select'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from '@/components/ui/icon'
import { useSettled } from '@/components/ui/use-settled'
import { popupHighlight, popupMotion, popupRowAnchor, popupSurface } from '@/components/ui/popup'

// Names like c-select-trigger and c-select-value carry no style: they are hooks other parts target (button-group,
// data-table, the site).
const labelText = 'text-sm font-label leading-label [letter-spacing:var(--tracking-label)] [text-transform:var(--label-transform)]'

type Styled<P> = P extends unknown
  ? Omit<P, 'className'> & { className?: string }
  : never

/** `sm` 32px, `default` the design's `--control-height`, `lg` 8px taller. */
type SelectSize = 'sm' | 'default' | 'lg'

/** The select's own label (ui-sdk's SelectLabel), which names the trigger. */
function SelectFieldLabel({
  className,
  ...props
}: Styled<ComponentProps<typeof SelectLabelPrimitive>>) {
  return (
    <SelectLabelPrimitive className={cn('text-foreground', labelText, className)} {...props} />
  )
}

function SelectTrigger({
  className,
  size = 'default',
  borderless = false,
  appearance = 'default',
  children,
  ...props
}: Styled<Omit<ComponentProps<typeof SelectTriggerPrimitive>, 'children'>> & {
  size?: SelectSize
  /** `tinted` takes the accent for its edge, fill and words; `ghost` has no edge or fill until the pointer is over it. */
  appearance?: 'default' | 'tinted' | 'ghost'
  /** No edge of its own, for a trigger inside a frame that draws it. */
  borderless?: boolean
  children?: ReactNode
}) {
  return (
    <SelectTriggerPrimitive
      className={cn(
        'group/trigger c-select-trigger inline-flex min-h-(--control-height) min-w-60 cursor-pointer items-center justify-between gap-4 py-2 ps-5 pe-4',
        'rounded-(--radius-input) border border-border bg-transparent text-start text-foreground [font-family:inherit] [font-style:inherit] [font-weight:inherit] text-body leading-label',
        // Keyframery's select trigger: colours 150ms on the out curve; a press gives to 0.98 and springs back,
        // 200ms on the bounce curve.
        '[transition:background-color_calc(150ms*var(--motion-speed))_var(--ease-out),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),scale_calc(200ms*var(--motion-speed))_var(--ease-bounce)] motion-reduce:transition-none',
        'not-data-disabled:active:scale-[0.98]',
        'data-[size=sm]:min-h-8 data-[size=sm]:min-w-0 data-[size=sm]:py-1 data-[size=sm]:ps-3.5 data-[size=sm]:pe-2 data-[size=sm]:text-sm',
        'data-[size=lg]:min-h-[calc(var(--control-height)+8px)] data-[size=lg]:ps-6',
        'not-data-disabled:hover:border-muted-foreground not-data-disabled:data-open:border-(--brand) not-data-disabled:focus-visible:border-(--brand)',
        'data-disabled:cursor-not-allowed data-disabled:opacity-40',
        // Invalid wins over hover and open, as it always has.
        'aria-invalid:border-(--destructive)! in-[[data-slot=field][data-invalid]]:border-(--destructive)!',
        borderless && 'border-transparent not-data-disabled:hover:border-transparent not-data-disabled:data-open:border-transparent not-data-disabled:focus-visible:border-transparent',
        appearance === 'tinted' && 'border-(--brand) bg-(--brand-soft) text-(--brand) [--muted-foreground:var(--brand)]',
        appearance === 'ghost' && 'border-transparent not-data-disabled:hover:border-transparent not-data-disabled:hover:bg-accent',
        className,
      )}
      data-size={size}
      {...props}
    >
      {children}
      <Icon
        name="chevron-down"
        className={cn(
          // It turns on the motion style's move curve as the list opens.
          'c-select-chevron size-4! flex-none text-muted-foreground transition-[rotate,color] ease-glide',
          'duration-[calc(260ms*var(--motion-speed))] motion-reduce:transition-none',
          'group-data-open/trigger:rotate-180 group-data-open/trigger:text-(--icon)',
        )}
      />
    </SelectTriggerPrimitive>
  )
}

function SelectValue({
  className,
  ...props
}: Styled<ComponentProps<typeof SelectValuePrimitive>>) {
  // After Keyframery's: a new choice rises into the field from 0.75em below, out of a 3px blur (460ms on the glide
  // curve). Keyed by the label, the value is drawn afresh on each change; not on load, once settled.
  const settled = useSettled()
  // With maxLabels ui-sdk joins the labels in the page's language, which the server can't read:
  // an Italian page renders "Berlin and Seoul" there and "Berlin e Seoul" in the browser.
  return (
    <SelectValuePrimitive
      className={cn(
        'c-select-value truncate data-placeholder:text-muted-foreground',
        // Until settled it lasts 0s; the name stays, so lengthening it doesn't replay it.
        settled ? 'animate-[kit-value-up_calc(460ms*var(--motion-speed))_var(--ease-glide)]' : 'animate-[kit-value-up_0s]',
        'motion-reduce:animate-none',
        className,
      )}
      suppressHydrationWarning={props.maxLabels !== undefined}
      render={(value, state) => <span {...value} key={state.label} />}
      {...props}
    />
  )
}

function SelectContent({
  className,
  side = 'bottom',
  sideOffset = 6,
  align = 'center',
  alignOffset = 0,
  alignItemWithTrigger = true,
  ...props
}: Styled<ComponentProps<typeof SelectContentPrimitive>>) {
  return (
    <SelectContentPrimitive
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      alignItemWithTrigger={alignItemWithTrigger}
      data-align-trigger={alignItemWithTrigger}
      className={cn(
        'c-select-content m-0 max-h-[min(var(--available-height),380px)] min-w-(--anchor-width) overflow-y-auto p-2',
        // The kit's popup: its surface, growing out of the trigger, and a highlight that glides.
        popupSurface,
        popupMotion,
        popupHighlight,
        // After Keyframery's select: the options come in 32ms apart, the first at once.
        '[&>*:not([data-slot$=-close],[data-slot$=-arrow])]:[animation-delay:calc(32ms*var(--motion-speed)*(min(sibling-index(),10)-1))]',
        className,
      )}
      {...props}
    />
  )
}

function SelectItem<T = string>({
  className,
  children,
  ...props
}: Styled<Omit<ComponentProps<typeof SelectItemPrimitive<T>>, 'children'>> & {
  children?: ReactNode
}) {
  return (
    <SelectItemPrimitive<T>
      className={cn(
        'group/item flex min-h-(--item-height,34px) cursor-pointer items-center justify-between gap-2 p-[var(--item-padding,6px_10px)]',
        'rounded-[var(--radius-sm)] leading-label outline-none select-none',
        popupRowAnchor,
        'data-selected:not-data-highlighted:text-foreground data-disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <span className="c-select-item-text">{children}</span>
      <SelectItemIndicator
        className={cn(
          // Keyframery's select: the check draws its stroke, 260ms on the out curve, 100ms after it appears
          // (when it is chosen, and as the list opens).
          'inline-flex text-(--icon) group-data-highlighted/item:text-current [&_svg]:size-4!',
          '[&_:is(path,polyline)]:[stroke-dasharray:24] [&_:is(path,polyline)]:[stroke-dashoffset:0] [&_:is(path,polyline)]:starting:[stroke-dashoffset:24]',
          '[&_:is(path,polyline)]:[transition:stroke-dashoffset_calc(260ms*var(--motion-speed))_var(--ease-out)_calc(100ms*var(--motion-speed))] motion-reduce:[&_:is(path,polyline)]:transition-none',
        )}
      >
        <Icon name="check" />
      </SelectItemIndicator>
    </SelectItemPrimitive>
  )
}

function SelectGroup({
  className,
  ...props
}: Styled<ComponentProps<typeof SelectGroupPrimitive>>) {
  return (
    <SelectGroupPrimitive className={cn('[&+&]:mt-1', className)} {...props} />
  )
}

function SelectLabel({
  className,
  ...props
}: Styled<ComponentProps<typeof SelectGroupLabelPrimitive>>) {
  return (
    <SelectGroupLabelPrimitive
      className={cn('px-2.5 pt-2 pb-1 text-muted-foreground text-caption font-label leading-label [letter-spacing:var(--tracking-label)] [text-transform:var(--label-transform)]', className)}
      {...props}
    />
  )
}

function SelectSeparator({
  className,
  ...props
}: Styled<ComponentProps<typeof SelectSeparatorPrimitive>>) {
  return (
    <SelectSeparatorPrimitive
      className={cn('-mx-2 my-1.5 h-px bg-border-muted', className)}
      {...props}
    />
  )
}

function SelectEmpty({
  className,
  ...props
}: Styled<ComponentProps<typeof SelectEmptyPrimitive>>) {
  return (
    <SelectEmptyPrimitive className={cn('px-2.5 py-2 text-muted-foreground', className)} {...props} />
  )
}

/** SelectLabel's other name, as ui-sdk calls the part. */
const SelectGroupLabel = SelectLabel

export {
  Select,
  SelectContent,
  SelectEmpty,
  SelectFieldLabel,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
export type { SelectSize }
