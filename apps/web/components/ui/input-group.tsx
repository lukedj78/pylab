'use client'

// Input Group with shadcn's parts: addons on any side, buttons inside the
// field, and a textarea variant. The group itself is the kit's InputGroup
// (ui-sdk's), so InputClear and the existing demos keep working.
import type { ComponentProps, MouseEvent } from 'react'
import { cn } from '@/lib/cn'
import { Button, type ButtonVariant } from '@/components/ui/button'
import { Input, InputGroup as InputGroupBase, InputGroupText } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NumberRoll } from '@/components/ui/number-roll'

type AddonAlign = 'inline-start' | 'inline-end' | 'block-start' | 'block-end'

// What a group needs on top of Input's InputGroup for a textarea and for addons above or below.
const groupClass = [
  // A textarea's focus and error mark the group, with the ring that closes in, as an input's do. Their edge
  // takes ! to beat the group's hover, as the old unlayered rule did.
  'has-[textarea:focus-visible:not([data-invalid],[aria-invalid=true])]:border-(--brand)! has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2',
  'has-[textarea:focus-visible]:[transition:outline-offset_calc(900ms*var(--motion-speed))_var(--ease-glide),outline-width_calc(900ms*var(--motion-speed))_var(--ease-glide),outline-color_calc(700ms*var(--motion-speed))_var(--ease-out),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),background-color_calc(150ms*var(--motion-speed))_var(--ease-out)]',
  'has-[textarea:is([data-invalid],[aria-invalid=true])]:border-(--destructive)! has-[textarea:is([data-invalid],[aria-invalid=true])]:outline-(--destructive)',
  // Addons above or below, and every textarea, stack the group into rows, and the field fills its row.
  'has-[>[data-align^=block],>.c-textarea]:flex-wrap has-[>[data-align^=block],>.c-textarea]:items-stretch has-[>[data-align^=block],>.c-textarea]:gap-0 has-[>[data-align^=block],>.c-textarea]:p-0 has-[>[data-align^=block],>.c-textarea]:rounded-[min(var(--radius-input),var(--radius-surface))]',
  'has-[>[data-align^=block],>.c-textarea]:[&>:is(.c-input,.c-textarea)]:w-full has-[>[data-align^=block],>.c-textarea]:[&>:is(.c-input,.c-textarea)]:px-(--space-16)',
  // The textarea gives its edge and ring to the group; ! as the textarea's own states would win otherwise.
  '[&>.c-textarea]:min-h-20 [&>.c-textarea]:py-3 [&>.c-textarea]:border-0 [&>.c-textarea]:rounded-none [&>.c-textarea]:bg-transparent! [&>.c-textarea]:outline-none! [&>.c-textarea]:resize-none',
].join(' ')

/** The kit's InputGroup (Input's), able to hold a textarea and addons above or below. */
function InputGroup({ className, ...props }: ComponentProps<typeof InputGroupBase>) {
  return <InputGroupBase className={cn(groupClass, className)} {...props} />
}

/**
 * Icons, text or buttons beside the field. Put it after the control in the
 * markup, so Tab reaches the field first, and place it with `align`.
 * Pressing the addon (not a button in it) focuses the field.
 */
function InputGroupAddon({
  align = 'inline-start',
  className,
  onClick,
  ...props
}: ComponentProps<'div'> & { align?: AddonAlign }) {
  const focusField = (event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || (event.target as HTMLElement).closest('button, a')) return
    event.currentTarget.parentElement
      // The class, not data-slot: ui-sdk's Textarea keeps its own data-slot.
      ?.querySelector<HTMLElement>('.c-input-group-control')
      ?.focus()
  }
  return (
    <div
      role="group"
      data-slot="input-group-addon"
      data-align={align}
      className={cn(
        'flex flex-none cursor-text select-none items-center gap-(--space-8) text-muted-foreground text-sm [&>svg]:size-4 [&>svg]:[--icon-size:16px]',
        'data-[align=inline-start]:-order-1 data-[align=inline-end]:order-1 data-[align=block-start]:-order-1 data-[align=block-end]:order-1',
        'data-[align^=block]:w-full data-[align^=block]:ps-(--space-16) data-[align=block-start]:pe-(--space-16) data-[align=block-start]:pt-2.5 data-[align=block-start]:pb-0 data-[align=block-end]:pt-0 data-[align=block-end]:pb-2.5',
        // A button at the edge sits close to it, like the clear button does.
        'data-[align=inline-start]:has-[>.c-button:first-child]:-ms-3 data-[align=inline-end]:has-[>.c-button:last-child]:-me-3',
        'data-[align=block-end]:not-has-[>.c-button:last-child]:pe-(--space-16) data-[align=block-end]:has-[>.c-button:last-child]:pe-(--space-8)',
        className,
      )}
      onClick={focusField}
      {...props}
    />
  )
}

/**
 * How much of a limit is used, like 163/280: its digits roll to each new count (after Keyframery's), the limit stays
 * put, and it turns to the danger colour once the limit is reached. Screen readers read "163 of 280".
 */
function InputGroupCount({ value, max, className, ...props }: ComponentProps<'span'> & { value: number; max?: number }) {
  return (
    <span
      data-slot="input-group-count"
      data-full={max !== undefined && value >= max ? '' : undefined}
      className={cn(
        'inline-flex items-baseline text-muted-foreground text-sm tabular-nums data-full:text-(--destructive)',
        'transition-colors duration-[calc(150ms*var(--motion-speed))] ease-out motion-reduce:transition-none',
        className,
      )}
      {...props}
    >
      <NumberRoll value={value} />
      {max !== undefined && (
        <>
          <span aria-hidden="true">/{max}</span>
          <span className="sr-only"> of {max}</span>
        </>
      )}
    </span>
  )
}

type InputGroupButtonSize = 'xs' | 'icon-xs' | 'sm' | 'icon-sm'

const buttonSizes: Record<InputGroupButtonSize, string> = {
  // Inside the field, following its height (Paper's 36px gives 26 and 32).
  xs: 'h-[calc(var(--control-height)-10px)] px-2.5 py-0',
  sm: 'h-(--control-height-sm) px-3 py-0 text-sm leading-label',
  'icon-xs': 'size-[calc(var(--control-height)-10px)] p-0',
  'icon-sm': 'size-(--control-height-sm) p-0',
}
type InputGroupButtonVariant = ButtonVariant

/** A button inside the field, sized to sit in it. Icon-only buttons need aria-label. */
function InputGroupButton({
  size = 'xs',
  variant = 'ghost',
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, 'size' | 'variant'> & {
  size?: InputGroupButtonSize
  variant?: InputGroupButtonVariant
}) {
  return (
    <Button
      variant={variant}
      className={cn(
        'gap-1.5 min-h-0 text-caption leading-label [&_svg]:size-3.5 [&_svg]:[--icon-size:14px]',
        buttonSizes[size],
        className,
      )}
      data-size={size}
      {...props}
    />
  )
}

/** The field; use it in place of Input inside a group. */
function InputGroupInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="input-group-control"
      className={cn('c-input-group-control', className)}
      {...props}
    />
  )
}

/** A textarea field; pair it with block-start or block-end addons. */
function InputGroupTextarea({ className, ...props }: ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      data-slot="input-group-control"
      className={cn('c-input-group-control', className)}
      {...props}
    />
  )
}

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupCount,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
}
export type { AddonAlign, InputGroupButtonSize, InputGroupButtonVariant }
