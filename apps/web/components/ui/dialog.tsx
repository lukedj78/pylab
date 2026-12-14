'use client'

// After shadcn's ui-sdk base (registry/bases/ui-sdk/ui/dialog.tsx): its parts, props and defaults, with the kit's
// classes where shadcn has its cn-* placeholders. Kit additions: DialogTrigger's variant and size, DialogContent's
// closeLabel (the close button's name, in the page's language) and padding, DialogFooter's ruled, and CloseIcon.
import {
  DialogBackdrop as DialogBackdropPrimitive,
  DialogClose as DialogClosePrimitive,
  DialogContent as DialogContentPrimitive,
  DialogDescription as DialogDescriptionPrimitive,
  Dialog,
  DialogTitle as DialogTitlePrimitive,
  DialogTrigger as DialogTriggerPrimitive,
} from '@ui-sdk/react/dialog'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button, buttonClass, type ButtonSize, type ButtonVariant } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { dialogMotion, dialogOverlay, sheetGrip, sheetPresentation } from '@/components/ui/popup'

// Names like c-dialog-x and c-dialog-header carry no style: they are hooks blocks restyle the dialog by. Its fields
// are the kit's own, as on any page.

type Styled<P> = Omit<P, 'className'> & { className?: string }

function CloseIcon() {
  return <Icon name="x" />
}

/** The trigger. With a `variant` it is drawn as a button (as DropdownMenuTrigger is): one agent entry, no Button inside. */
function DialogTrigger({
  className,
  variant,
  size = 'default',
  ...props
}: Styled<ComponentProps<typeof DialogTriggerPrimitive>> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <DialogTriggerPrimitive className={cn(variant && buttonClass({ variant, size }), className)} {...props} />
}

function DialogOverlay({
  className,
  ...props
}: Styled<ComponentProps<typeof DialogBackdropPrimitive>>) {
  return (
    <DialogBackdropPrimitive
      className={cn(dialogOverlay, className)}
      {...props}
    />
  )
}

type DialogContentProps = Omit<
  Styled<ComponentProps<typeof DialogContentPrimitive>>,
  'children'
> & {
  children?: ReactNode
  showCloseButton?: boolean
  closeLabel?: string
  /**
   * `none` is a flush dialog: no padding and no gap, for a header, a scrolling body and a footer that each take the
   * full width (DialogHeader and DialogFooter pad themselves then; the body pads itself).
   */
  padding?: 'default' | 'none'
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = 'Close',
  padding = 'default',
  ...props
}: DialogContentProps) {
  return (
    <>
      <DialogOverlay />
      <DialogContentPrimitive
        data-padding={padding}
        className={cn(
          'fixed inset-0 m-auto grid h-fit max-h-[calc(100dvh-2*var(--space-16))] w-[min(520px,calc(100%-2*var(--space-16)))]',
          padding === 'none' ? 'gap-0 p-0' : 'gap-6 p-8 max-[480px]:p-6',
          // text-start: drawn where it is placed, it would otherwise take that place's alignment.
          'overflow-y-auto rounded-surface border border-halo bg-popover text-start text-body text-foreground shadow-popup',
          // Room beside the title for the close button (32px and a gap).
          padding === 'default' && 'has-[>.c-dialog-x]:[&>.c-dialog-header]:pe-10',
          // The kit's dialog motion (popup.ts), after Keyframery's.
          dialogMotion,
          // On a phone, with presentation="auto" (or "sheet"), a sheet from the bottom with the Drawer's grip.
          sheetPresentation,
          // A flush dialog's parts pad themselves, 16px from a phone's edges once it is a sheet.
          padding === 'none' && 'data-[presentation=sheet]:px-0',
          className,
        )}
        {...props}
      >
        <div data-slot="dialog-grip" aria-hidden="true" className={sheetGrip} />
        {children}
        {showCloseButton && (
          <DialogClosePrimitive
            aria-label={closeLabel}
            className="c-dialog-x"
            render={
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-(--space-16) end-(--space-16) size-8 min-h-8 text-muted-foreground not-data-disabled:hover:bg-accent not-data-disabled:hover:text-foreground not-data-disabled:hover:no-underline"
              />
            }
          >
            <CloseIcon />
          </DialogClosePrimitive>
        )}
      </DialogContentPrimitive>
    </>
  )
}

function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  // In a flush dialog (padding="none") the header pads itself, with room at the end for the close button.
  return (
    <div
      data-slot="dialog-header"
      className={cn('c-dialog-header grid gap-2 in-data-[padding=none]:ps-8 in-data-[padding=none]:pe-16 in-data-[padding=none]:pt-6 in-data-[padding=none]:pb-4 in-data-[presentation=sheet]:in-data-[padding=none]:ps-4 in-data-[presentation=sheet]:in-data-[padding=none]:pe-12 in-data-[presentation=sheet]:in-data-[padding=none]:pt-2', className)}
      {...props}
    />
  )
}

/**
 * `ruled`: in a flush dialog, a hairline over the footer, which then pads 16px above and below (board R1x).
 * `showCloseButton` adds a Close button at the end, as shadcn's footer does.
 */
function DialogFooter({
  className,
  ruled = false,
  showCloseButton = false,
  closeLabel = 'Close',
  children,
  ...props
}: ComponentProps<'div'> & { ruled?: boolean; showCloseButton?: boolean; closeLabel?: string }) {
  return (
    <div
      data-slot="dialog-footer"
      data-ruled={ruled || undefined}
      className={cn(
        'flex flex-wrap justify-end gap-2 in-data-[padding=none]:px-8 in-data-[padding=none]:pt-4 in-data-[padding=none]:pb-6',
        'data-ruled:border-t data-ruled:border-border-muted in-data-[padding=none]:data-ruled:pb-4 in-data-[presentation=sheet]:in-data-[padding=none]:px-4',
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && <DialogClosePrimitive render={<Button variant="outline" />}>{closeLabel}</DialogClosePrimitive>}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: Styled<ComponentProps<typeof DialogTitlePrimitive>>) {
  return (
    <DialogTitlePrimitive
      className={cn('subheading', className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: Styled<ComponentProps<typeof DialogDescriptionPrimitive>>) {
  return (
    <DialogDescriptionPrimitive
      className={cn('text-sm leading-body text-muted-foreground', className)}
      {...props}
    />
  )
}

const DialogClose = DialogClosePrimitive

export {
  CloseIcon,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
  DialogTrigger,
}
export type { DialogContentProps }
