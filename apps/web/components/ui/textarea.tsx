import { Textarea as TextareaPrimitive } from '@ui-sdk/react/textarea'
import { cva } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { fieldEdge, fieldFocus } from '@/components/ui/control'

type TextareaVariant = 'default' | 'code' | 'underlined' | 'bare'
type TextareaIconSide = 'start' | 'end'

type TextareaProps = Omit<
  ComponentProps<typeof TextareaPrimitive>,
  'className'
> & {
  variant?: TextareaVariant
  /** Leaves room on this side for an icon laid over the field. */
  iconSide?: TextareaIconSide
  className?: string
}

const textareaVariants = cva(
  [
    'c-textarea m-0 block w-full resize-y font-regular',
    'data-readonly:resize-none data-disabled:resize-none',
    fieldFocus,
  ],
  {
    variants: {
      variant: {
        default: [
          'max-h-80 min-h-16 px-4 py-3 rounded-[min(var(--radius-input),var(--radius-surface))]',
          '[font-family:inherit] text-body leading-body placeholder:text-(--subtle-foreground) placeholder:opacity-100',
          fieldEdge,
        ],
        // Code (JSON, a config): monospaced caption type on the soft fill, inside a quiet edge and the small radius.
        // Its height is its rows, with no minimum. The edge stays put under the pointer and with focus, which shows
        // as the field's ring; it turns to the danger colour when invalid.
        code: [
          'p-4 rounded-sm border border-border-muted bg-accent text-foreground font-mono text-caption leading-[1.55]',
          'data-disabled:cursor-not-allowed data-disabled:opacity-40',
          'data-invalid:border-(--destructive) aria-invalid:border-(--destructive) data-invalid:outline-(--destructive) aria-invalid:outline-(--destructive)',
        ],
        // Underlined: a tinted face and only a bottom line, so the box still reads in designs whose surface matches
        // the page. Under the pointer the line darkens; with focus the whole edge takes the accent.
        underlined: [
          'max-h-80 min-h-16 px-4 py-3 rounded-[min(var(--radius-input),var(--radius-surface))] rounded-b-none',
          '[font-family:inherit] text-body leading-body placeholder:text-(--subtle-foreground) placeholder:opacity-100',
          fieldEdge,
          'border-transparent border-b-border bg-accent not-focus-visible:hover:border-b-muted-foreground',
        ],
        // Bare: no edge, fill, shadow or ring of its own, for a box inside a frame that draws them (a message box in a
        // drop zone).
        bare: [
          'max-h-80 px-(--space-8) py-3 border-0 bg-transparent text-foreground shadow-none outline-none!',
          '[font-family:inherit] text-body leading-body placeholder:text-(--subtle-foreground) placeholder:opacity-100',
          'data-disabled:cursor-not-allowed data-disabled:opacity-40',
        ],
      },
      iconSide: { start: 'ps-10', end: 'pe-10' },
    },
    defaultVariants: { variant: 'default' },
  },
)

// As shadcn's, it grows with its text from 64px (`min-h-16`); here up to 320px, then it scrolls. ui-sdk's `autoResize`
// does what shadcn's `field-sizing: content` does, in every browser. Given `rows`, or as the code variant, it keeps
// the height of its rows instead.
function Textarea({
  variant,
  iconSide,
  rows,
  autoResize = variant !== 'code' && rows === undefined,
  className,
  ...props
}: TextareaProps) {
  return (
    <TextareaPrimitive
      autoResize={autoResize}
      rows={rows}
      data-variant={variant}
      className={cn(textareaVariants({ variant, iconSide }), className)}
      {...props}
    />
  )
}

export { Textarea }
export type { TextareaIconSide, TextareaProps, TextareaVariant }
