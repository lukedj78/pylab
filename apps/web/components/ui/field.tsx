import {
  Field as FieldPrimitive,
  FieldDescription as FieldDescriptionPrimitive,
  FieldError as FieldErrorPrimitive,
  FieldGroup as FieldGroupPrimitive,
  FieldLabel as FieldLabelPrimitive,
  FieldLegend as FieldLegendPrimitive,
  FieldSet as FieldSetPrimitive,
} from '@ui-sdk/react/field'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

// After Keyframery's field parts: a disabled part fades in 150ms.
const fade = 'transition-opacity duration-[calc(150ms*var(--motion-speed))] ease-out motion-reduce:transition-none! data-disabled:opacity-40'

// `responsive`, as shadcn's: stacked, and in a row once its FieldGroup is 28rem wide (`@md`).
type FieldOrientation = 'vertical' | 'horizontal' | 'responsive'

type FieldProps = WithClassName<ComponentProps<typeof FieldPrimitive>> & {
  orientation?: FieldOrientation
}

function Field({ className, orientation = 'vertical', ...props }: FieldProps) {
  return (
    <FieldPrimitive
      className={cn(
        'c-field flex min-w-0 flex-col gap-(--space-8) data-[orientation=horizontal]:flex-row data-[orientation=horizontal]:items-start data-[orientation=horizontal]:gap-3 data-[orientation=horizontal]:[&>[role=switch]]:-mt-0.5',
        'data-[orientation=responsive]:@md/field-group:flex-row data-[orientation=responsive]:@md/field-group:items-start data-[orientation=responsive]:@md/field-group:gap-3 data-[orientation=responsive]:@md/field-group:[&>[data-slot=field-label]]:flex-auto',
        className,
      )}
      data-orientation={orientation}
      {...props}
    />
  )
}

function FieldContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="field-content" className={cn('c-field-content flex min-w-0 flex-col gap-1', className)} {...props} />
}

const fieldLabelVariants = cva(
  [
    'font-label leading-label tracking-(--tracking-label) [text-transform:var(--label-transform)] text-foreground cursor-default select-none',
    'in-[.c-field[data-orientation=horizontal]]:not-data-disabled:cursor-pointer in-[.c-field[data-orientation=horizontal]]:data-disabled:cursor-not-allowed',
    fade,
  ],
  {
    variants: {
      // `caption` is the small label, for a label that sits inside the field's frame.
      size: { default: '', caption: 'text-caption' },
      // Where the label sits. `edge`: on the field's top edge, on the page's background (put it in a relative Field).
      // `floating`: on the edge like `edge`, but in the field like a placeholder while it is empty and unfocused,
      // rising to the edge on focus or once filled (260ms on the glide curve). CSS only: it follows the control before
      // it, which must be marked `peer` and carry a placeholder (a single space will do).
      placement: {
        default: '',
        edge: 'absolute start-3.5 top-0 z-1 -translate-y-1/2 bg-background px-1.5 text-caption',
        floating: [
          'pointer-events-none absolute start-3.5 top-0 z-1 -translate-y-1/2 bg-background px-1.5 text-caption',
          '[transition:top_calc(260ms*var(--motion-speed))_var(--ease-glide),font-size_calc(260ms*var(--motion-speed))_var(--ease-glide),color_calc(150ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none',
          'peer-placeholder-shown:not-peer-focus:top-5.5 peer-placeholder-shown:not-peer-focus:text-body peer-placeholder-shown:not-peer-focus:text-(--subtle-foreground)',
        ],
      },
    },
    compoundVariants: [{ size: 'default', placement: 'default', class: 'text-sm' }],
    defaultVariants: { size: 'default', placement: 'default' },
  },
)

type FieldLabelProps = WithClassName<ComponentProps<typeof FieldLabelPrimitive>> &
  VariantProps<typeof fieldLabelVariants>

function FieldLabel({ className, size, placement, ...props }: FieldLabelProps) {
  return <FieldLabelPrimitive className={cn(fieldLabelVariants({ size, placement }), className)} {...props} />
}

function FieldDescription({
  className,
  tone = 'default',
  ...props
}: WithClassName<ComponentProps<typeof FieldDescriptionPrimitive>> & {
  /** `destructive` turns it to the danger colour, for a note about what went wrong that is not tied to the field's validity. */
  tone?: 'default' | 'destructive'
}) {
  return (
    <FieldDescriptionPrimitive
      className={cn('c-field-description m-0 text-sm leading-[1.5] tracking-[0]', tone === 'destructive' ? 'text-(--destructive)' : 'text-muted-foreground', fade, className)}
      {...props}
    />
  )
}

type FieldErrorProps = WithClassName<ComponentProps<typeof FieldErrorPrimitive>> & {
  /**
   * shadcn's: the errors of a form library (react-hook-form, TanStack Form). Each message shows once, a list when
   * there are several, and the error shows while there is one, whatever the field's own validity says.
   */
  errors?: Array<{ message?: string } | undefined>
}

function errorsContent(errors: FieldErrorProps['errors']): ReactNode {
  const messages = [...new Set((errors ?? []).map((error) => error?.message).filter((message): message is string => Boolean(message)))]
  if (messages.length === 0) return null
  if (messages.length === 1) return messages[0]
  return (
    <ul className="m-0 ms-4 flex list-disc flex-col gap-1 p-0">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  )
}

function FieldError({ className, errors, children, match, ...props }: FieldErrorProps) {
  const fromErrors = errors !== undefined && children === undefined ? errorsContent(errors) : undefined
  if (errors !== undefined && children === undefined && fromErrors === null) return null
  return (
    <FieldErrorPrimitive
      match={fromErrors === undefined ? match : (match ?? true)}
      className={cn(
        'c-field-error text-(--destructive) text-sm leading-[1.5] tracking-[0]',
        // After Keyframery's: an error opens its own height and the gap above it (520ms), rising 16px on the glide
        // curve (760ms) out of a 4px blur (520ms) as it fades in (420ms).
        '[interpolate-size:allow-keywords] [transition:height_calc(520ms*var(--motion-speed))_var(--ease-out),margin_calc(520ms*var(--motion-speed))_var(--ease-out),opacity_calc(420ms*var(--motion-speed))_var(--ease-out),translate_calc(760ms*var(--motion-speed))_var(--ease-glide),filter_calc(520ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none!',
        'starting:h-0 starting:translate-y-4 starting:opacity-0 starting:blur-[4px]',
        '[.c-field[data-orientation=vertical]>&]:starting:-mt-(--space-8) [.c-field-content>&]:starting:-mt-1 [.c-field-set>&]:starting:-mt-(--space-16)',
        className,
      )}
      {...props}
    >
      {fromErrors === undefined ? children : fromErrors}
    </FieldErrorPrimitive>
  )
}

function FieldSet({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldSetPrimitive>>) {
  return (
    <FieldSetPrimitive className={cn('c-field-set m-0 flex min-w-0 flex-col gap-(--space-16) border-0 p-0', className)} {...props} />
  )
}

type FieldLegendProps = WithClassName<ComponentProps<typeof FieldLegendPrimitive>> & {
  /** `default` is a heading's size; `label` is the size of a field's label, for a group of fields named like one. */
  size?: 'default' | 'label'
  /** shadcn's name for the same choice: `legend` (a heading's size) or `label`. */
  variant?: 'legend' | 'label'
}

function FieldLegend({ className, variant, size = variant === 'label' ? 'label' : 'default', ...props }: FieldLegendProps) {
  return (
    <FieldLegendPrimitive
      data-variant={size === 'label' ? 'label' : 'legend'}
      className={cn(
        'c-field-legend mb-1 p-0 text-foreground font-label leading-label [text-transform:var(--label-transform)]',
        size === 'label' ? 'text-sm tracking-(--tracking-label)' : 'text-subheading tracking-[calc(var(--tracking-label)-0.01em)]',
        fade,
        className,
      )}
      {...props}
    />
  )
}

function FieldGroup({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldGroupPrimitive>>) {
  return (
    // A container, as shadcn's, so a `responsive` Field inside turns to a row by the group's width.
    <FieldGroupPrimitive className={cn('@container/field-group flex w-full flex-col gap-(--space-24)', className)} {...props} />
  )
}

/** A line across the form, with optional words in the middle, like "Or continue with". */
function FieldSeparator({ className, children, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="field-separator"
      data-content={Boolean(children)}
      className={cn(
        'flex min-h-5 items-center gap-3 text-muted-foreground text-sm',
        "before:h-px before:flex-1 before:bg-border-muted before:content-[''] after:h-px after:flex-1 after:bg-border-muted after:content-['']",
        className,
      )}
      {...props}
    >
      {children && (
        <span data-slot="field-separator-content" className="flex-none">
          {children}
        </span>
      )}
    </div>
  )
}

/** A title for a field that isn't a label, like the name of a choice card. Its slot is a label's, as in shadcn. */
function FieldTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="field-label" className={cn('text-sm font-label leading-label', className)} {...props} />
}

export {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
}
export type { FieldErrorProps, FieldLabelProps, FieldLegendProps, FieldOrientation, FieldProps }
