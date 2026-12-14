import { OverlayHost } from '@ui-sdk/react/overlays'
import {
  createToaster,
  Toast as ToastPrimitive,
  ToastAction as ToastActionPrimitive,
  ToastClose as ToastClosePrimitive,
  ToastDescription as ToastDescriptionPrimitive,
  ToastRegion as ToastRegionPrimitive,
  ToastTitle as ToastTitlePrimitive,
  toast as sdkToast,
  type ToastRegionProps,
  type ToastType,
} from '@ui-sdk/react/toast'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'
import { Icon, type IconName } from '@/components/ui/icon'

// The region: as tall as the front toast, or the whole stack while it's open. --c-toast-dir is -1 on the
// bottom (the stack grows up) and 1 on the top.
const toasterClass = [
  'fixed inset-auto m-0 h-(--toast-front-height) w-[min(400px,calc(100vw-2*var(--space-16)))] overflow-visible border-0 bg-transparent p-0 text-foreground',
  '[--c-toast-dir:-1] [--c-toast-gap:12px] data-[side=top]:[--c-toast-dir:1] data-[side=top]:top-6 data-[side=bottom]:bottom-[calc(var(--space-24)+var(--keyboard-inset,0px))]',
  'data-[align=end]:end-6 data-[align=start]:start-6 data-[align=center]:inset-x-0 data-[align=center]:mx-auto',
  'data-expanded:h-[calc(var(--toast-stack-height)+(var(--toast-count)-1)*var(--c-toast-gap))]',
  'transition-[height] duration-[calc(380ms*var(--motion-speed))] ease-out motion-reduce:transition-none',
  '[&_[data-slot=toast-list]]:m-0 [&_[data-slot=toast-list]]:list-none [&_[data-slot=toast-list]]:p-0',
].join(' ')

// A toast, stacked behind the newer ones (smaller and a step further each) until the stack opens. After
// Keyframery's: the newest comes in from beyond its edge at 0.9, out of a 4px blur, moving and scaling on the
// glide curve in 560ms (fading in 280ms); the stack opens and closes on the same curve, and a toast behind
// another keeps its content out of sight. It leaves fading and blurring in 200ms, a little smaller.
const toastClass = [
  'absolute inset-x-0 z-[calc(100-var(--toast-index))] box-border grid h-(--toast-height) grid-cols-[auto_1fr_auto] items-start overflow-hidden p-4 select-none',
  // .tone-danger on error toasts turns --halo red.
  'rounded-surface border border-halo bg-popover text-foreground shadow-popup text-sm leading-label',
  'in-data-[side=bottom]:bottom-0 in-data-[side=top]:top-0 not-data-front:not-data-expanded:h-(--toast-front-height)',
  '[--y:calc(var(--toast-index)*var(--c-toast-gap)*var(--c-toast-dir))] [translate:var(--toast-swipe-x,0px)_calc(var(--y)+var(--toast-swipe-y,0px))] [scale:calc(1-var(--toast-index)*0.05)]',
  'data-expanded:[--y:calc(var(--c-toast-dir)*(var(--toast-offset)+var(--toast-index)*var(--c-toast-gap)))] data-expanded:[scale:1]',
  '[transition:translate_calc(560ms*var(--motion-speed))_var(--ease-glide),scale_calc(560ms*var(--motion-speed))_var(--ease-glide),height_calc(380ms*var(--motion-speed))_var(--ease-out),opacity_calc(280ms*var(--motion-speed))_var(--ease-out),filter_calc(280ms*var(--motion-speed))_var(--ease-out)]',
  '*:transition-[opacity,scale] *:duration-[calc(300ms*var(--motion-speed))] *:ease-bounce not-data-front:not-data-expanded:*:opacity-0',
  'data-starting-style:opacity-0 data-starting-style:blur-[4px] data-starting-style:data-front:[--y:calc(-110%*var(--c-toast-dir))] data-starting-style:data-front:[scale:0.9]',
  'data-ending-style:opacity-0 data-ending-style:blur-[3px] data-ending-style:not-data-swiping:[scale:0.94]',
  'data-ending-style:[transition:translate_calc(220ms*var(--motion-speed))_var(--ease-out),scale_calc(200ms*var(--motion-speed))_var(--ease-out),opacity_calc(200ms*var(--motion-speed))_var(--ease-out),filter_calc(200ms*var(--motion-speed))_var(--ease-out)]',
  'data-swiping:transition-none motion-reduce:[transition:opacity_calc(280ms*var(--motion-speed))_var(--ease-out)]! motion-reduce:*:transition-none',
].join(' ')

// After Keyframery's: the icon grows from half its size on the bounce curve (480ms, after 100ms) and its strokes draw
// themselves (260ms on the out curve, after 260ms), as the toast lands. Not the loading spinner, which turns.
const iconMotion = [
  '[--kit-pop-from:0.5] animate-[kit-pop-now_calc(480ms*var(--motion-speed))_var(--ease-bounce)_calc(100ms*var(--motion-speed))_backwards]',
  '[&_:is(path,line,circle,polyline,rect)]:animate-[kit-stroke-draw_calc(260ms*var(--motion-speed))_var(--ease-out)_calc(260ms*var(--motion-speed))_backwards]',
  'motion-reduce:animate-none! motion-reduce:[&_*]:animate-none!',
].join(' ')

const iconClass = [
  'col-start-1 me-4 mt-px size-[18px]! text-muted-foreground',
  'in-data-[type=success]:text-(--icon) in-data-[type=info]:text-(--icon) in-data-[type=warning]:text-foreground in-data-[type=error]:text-(--destructive)',
].join(' ')

type ToasterProps = Omit<ToastRegionProps, 'toaster' | 'children' | 'className'> & {
  className?: string
  /** A Close button on every toast, as shadcn's Toaster draws it (on by default); `false` leaves only its actions. */
  closeButton?: boolean
}

const iconNames: Partial<Record<ToastType, IconName>> = {
  success: 'check',
  error: 'circle-alert',
  warning: 'circle-alert',
  info: 'info',
}

function ToastIcon({ type }: { type?: ToastType }) {
  if (type === 'loading') {
    return <Icon name="loader-circle" className={cn(iconClass, 'animate-[kit-progress-spin_0.9s_linear_infinite] motion-reduce:animate-none')} />
  }
  const name = type && iconNames[type]
  if (!name) return null
  return <Icon name={name} className={cn(iconClass, iconMotion)} />
}

type Styled<P> = Omit<P, 'className'> & { className?: string }

// The parts, as shadcn exports them, in the kit's look: compose your own toast inside a ToastRegion (or the Toaster's
// region) with them. The Toaster below draws its toasts from the same parts.

/** Where the toasts stack: the bottom end of the screen by default. */
function ToastRegion({ className, side = 'bottom', align = 'end', ...props }: Styled<ComponentProps<typeof ToastRegionPrimitive>>) {
  return <ToastRegionPrimitive side={side} align={align} {...agentHidden} className={cn(toasterClass, className)} {...props} />
}

/** One toast. An error one takes the danger tone. */
function Toast({ className, ...props }: Styled<ComponentProps<typeof ToastPrimitive>>) {
  return <ToastPrimitive className={cn(toastClass, 'data-[type=error]:tone-danger', className)} {...props} />
}

/** shadcn's row inside a toast: its icon, words, action and close side by side, across the toast's columns. */
function ToastContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="toast-content" className={cn('col-span-full flex min-w-0 items-center gap-3', className)} {...props} />
}

function ToastTitle({ className, ...props }: Styled<ComponentProps<typeof ToastTitlePrimitive>>) {
  return <ToastTitlePrimitive className={cn('font-label', className)} {...props} />
}

function ToastDescription({ className, ...props }: Styled<ComponentProps<typeof ToastDescriptionPrimitive>>) {
  return <ToastDescriptionPrimitive className={cn('text-muted-foreground leading-body', className)} {...props} />
}

/** The toast's action: a small outline button by default, as shadcn's. */
function ToastAction({ className, render = <Button variant="outline" size="sm" />, ...props }: Styled<ComponentProps<typeof ToastActionPrimitive>>) {
  return <ToastActionPrimitive render={render} className={cn('shrink-0', className)} {...props} />
}

/** Closes the toast: a small ghost X named "Close toast" by default, as shadcn's. */
function ToastClose({
  className,
  children,
  render = <Button variant="ghost" size="icon-sm" />,
  ...props
}: Styled<ComponentProps<typeof ToastClosePrimitive>>) {
  return (
    <ToastClosePrimitive
      aria-label={children ? undefined : 'Close toast'}
      render={render}
      className={cn('shrink-0 text-muted-foreground not-data-disabled:hover:text-foreground', className)}
      {...props}
    >
      {children ?? <Icon name="x" />}
    </ToastClosePrimitive>
  )
}

// The region drops its name while it's empty, so agents get no unnamed entry.
const agentHidden: Record<string, string> = { 'data-agent-hidden': '' }

function Toaster({ className, closeButton = true, ...props }: ToasterProps) {
  return (
    <OverlayHost
      toast={{
        side: 'bottom',
        align: 'end',
        ...agentHidden,
        ...props,
        className: cn(toasterClass, className),
        children: (item) => (
          <Toast>
            <ToastIcon type={item.type} />
            <div className="col-start-2 grid min-w-0 gap-[3px]">
              <ToastTitle />
              <ToastDescription />
            </div>
            {(item.cancel || item.action || closeButton) && (
              <div className="col-start-3 ms-4 flex gap-2 self-center">
                {item.cancel && (
                  <ToastClose
                    action={item.cancel.onCancel}
                    render={<Button variant="ghost" size="sm" />}
                  >
                    {item.cancel.label}
                  </ToastClose>
                )}
                {item.action && (
                  <ToastAction render={<Button size="sm" />} />
                )}
                {closeButton && <ToastClose />}
              </div>
            )}
          </Toast>
        ),
      }}
    />
  )
}

type ToastMessage = Parameters<typeof sdkToast>[0]
type ToastOptions = NonNullable<Parameters<typeof sdkToast>[1]>

/** shadcn's (Base UI's) options for `toast.add`. */
type ToastAddOptions = {
  id?: string
  title?: ReactNode
  description?: ReactNode
  type?: ToastType
  /** How long it shows, in ms. */
  timeout?: number
  priority?: 'low' | 'high'
  /** An action button: its label as children, and what it does as onClick. */
  actionProps?: { children: ReactNode; onClick?: () => void }
  onClose?: () => void
}

/**
 * The toast call. Both APIs work:
 * - Sonner's, which shadcn used for years: `toast('Saved')`, `toast.success(...)`,
 *   `toast.promise(save(), { loading, success, error })`, `toast.dismiss(id)`.
 * - shadcn's current one, after Base UI: `toast.add({ title, description, type })`
 *   returns an id, `toast.close(id)` closes it, and `toast.promise` is shared.
 */
const toast = Object.assign(
  (message: ToastMessage, options?: ToastOptions) => sdkToast(message, options),
  {
    success: (message: ToastMessage, options?: ToastOptions) => sdkToast.success(message, options),
    error: (message: ToastMessage, options?: ToastOptions) => sdkToast.error(message, options),
    info: (message: ToastMessage, options?: ToastOptions) => sdkToast.info(message, options),
    warning: (message: ToastMessage, options?: ToastOptions) => sdkToast.warning(message, options),
    loading: (message: ToastMessage, options?: ToastOptions) => sdkToast.loading(message, options),
    promise: ((...args: Parameters<typeof sdkToast.promise>) =>
      sdkToast.promise(...args)) as typeof sdkToast.promise,
    update: (id: string, options: ToastMessage | ToastOptions) => sdkToast.update(id, options),
    dismiss: (id?: string) => sdkToast.dismiss(id),
    toasts: () => sdkToast.toasts(),
    subscribe: (listener: () => void) => sdkToast.subscribe(listener),
    add({ timeout, priority, actionProps, onClose, ...options }: ToastAddOptions) {
      return sdkToast({
        ...options,
        duration: timeout,
        priority: priority === 'high' ? 'assertive' : priority === 'low' ? 'polite' : undefined,
        action: actionProps
          ? { label: actionProps.children, onAction: () => actionProps.onClick?.() }
          : undefined,
        onDismiss: onClose ? () => onClose() : undefined,
      } as ToastOptions)
    },
    close: (id?: string) => sdkToast.dismiss(id),
  },
)

export {
  createToaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  Toaster,
  ToastRegion,
  ToastTitle,
  toast,
}
export type { ToastAddOptions, ToasterProps }
