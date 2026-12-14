import {
  Input as InputPrimitive,
  InputClear as InputClearPrimitive,
  InputGroup as InputGroupPrimitive,
} from '@ui-sdk/react/input'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { inputClass, inputClearMotion, inputGroupButtonClass, inputGroupClass } from '@/components/ui/control'
import { Icon } from '@/components/ui/icon'

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

type InputSize = 'xs' | 'sm' | 'default' | 'lg'

// Button's heights, so a field and a button of one size line up side by side.
const sizeClass: Record<InputSize, string> = {
  xs: 'min-h-6 px-2.5 text-caption',
  sm: 'min-h-8 px-3.5 text-sm',
  default: '',
  lg: 'min-h-12 px-6',
}

type InputAppearance = 'default' | 'filled'

// Filled: the soft fill with no edge until focus; an invalid field still shows its edge.
const appearanceClass: Record<InputAppearance, string> = {
  default: '',
  filled:
    'bg-card not-data-invalid:not-aria-invalid:border-transparent! not-data-invalid:not-aria-invalid:focus-visible:border-border!',
}

/**
 * The kit's text field. `size` matches Button's: `xs`, `sm`, `default`, `lg`; a number is the HTML `size` (its width in
 * characters), as shadcn's Input passes it on. `appearance="filled"` gives it a fill and no edge until focus; `pill`
 * rounds its ends fully.
 */
function Input({
  className,
  size = 'default',
  appearance = 'default',
  pill = false,
  ...props
}: Omit<WithClassName<ComponentProps<typeof InputPrimitive>>, 'size'> & {
  size?: InputSize | number
  appearance?: InputAppearance
  pill?: boolean
}) {
  const step = typeof size === 'number' ? 'default' : size
  return (
    <InputPrimitive
      data-size={step}
      size={typeof size === 'number' ? size : undefined}
      className={cn(inputClass, sizeClass[step], appearanceClass[appearance], pill && 'rounded-pill', className)}
      {...props}
    />
  )
}

function InputGroup({
  className,
  ...props
}: WithClassName<ComponentProps<typeof InputGroupPrimitive>>) {
  return (
    <InputGroupPrimitive
      className={cn(inputGroupClass, className)}
      {...props}
    />
  )
}

function InputGroupText({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('flex-none whitespace-nowrap text-muted-foreground', className)} {...props} />
}

function ClearIcon() {
  return <Icon name="x" />
}

function InputClear({
  className,
  children,
  ...props
}: WithClassName<ComponentProps<typeof InputClearPrimitive>>) {
  return (
    <InputClearPrimitive
      className={cn(inputGroupButtonClass, '', inputClearMotion, className)}
      {...props}
    >
      {children ?? <ClearIcon />}
    </InputClearPrimitive>
  )
}

export { Input, InputClear, InputGroup, InputGroupText }

export type { InputAppearance, InputSize }
