'use client'

import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from '@ui-sdk/react/drawer'
import { createContext, use, useLayoutEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button, buttonClass, type ButtonSize, type ButtonVariant } from '@/components/ui/button'
import { CloseIcon } from '@/components/ui/dialog'
import { drawerMotion } from '@/components/ui/popup'

// The `c-sheet…` names stay as hooks: blocks restyle the sheet by them.

type Styled<P> = Omit<P, 'className'> & { className?: string }

type SheetProps = ComponentProps<typeof Drawer> & {
  /**
   * The side it comes from on a phone (under 768px): `bottom` turns a panel beside the page into a sheet from the
   * bottom, with its grip, as phones expect. Without it the sheet keeps `side` everywhere.
   */
  phoneSide?: 'top' | 'bottom'
}

const PHONE = '(max-width: 767.98px)'
const subscribePhone = (change: () => void) => {
  const query = window.matchMedia(PHONE)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

/** Whether the screen is a phone's width. The server, which can't know, says no. */
function usePhone(enabled: boolean) {
  return useSyncExternalStore(
    enabled ? subscribePhone : () => () => {},
    () => enabled && window.matchMedia(PHONE).matches,
    () => false,
  )
}

type SheetSide = NonNullable<ComponentProps<typeof Drawer>['side']>

// shadcn puts `side` on SheetContent; the drawer under the sheet takes it on its root. The content hands it up.
const ContentSide = createContext<(side: SheetSide | undefined) => void>(() => {})

/** The sheet, a Drawer that comes from `side` (here or on SheetContent, as shadcn's) and can be dragged shut. */
function Sheet({ side = 'right', phoneSide, ...props }: SheetProps) {
  const phone = usePhone(phoneSide !== undefined)
  const [contentSide, setContentSide] = useState<SheetSide>()
  return (
    <ContentSide value={setContentSide}>
      <Drawer side={phone && phoneSide ? phoneSide : (contentSide ?? side)} {...props} />
    </ContentSide>
  )
}

/** The trigger. With a `variant` it is drawn as a button (as DropdownMenuTrigger is): one agent entry, no Button inside. */
function SheetTrigger({
  className,
  variant,
  size = 'default',
  ...props
}: Styled<ComponentProps<typeof DrawerTrigger>> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <DrawerTrigger className={cn(variant && buttonClass({ variant, size }), className)} {...props} />
}
const SheetClose = DrawerClose

function SheetOverlay({
  className,
  ...props
}: Styled<ComponentProps<typeof DrawerBackdrop>>) {
  return (
    <DrawerBackdrop
      className={cn(
        // The drawer sets its opacity as it slides (--drawer-dim): only the look is drawn here.
        'fixed inset-0 m-0 h-auto max-h-none w-auto max-w-none border-0 p-0 bg-overlay backdrop-blur-kit',
        className,
      )}
      {...props}
    />
  )
}

type SheetContentProps = Omit<Styled<ComponentProps<typeof DrawerContent>>, 'children'> & {
  children?: ReactNode
  /** The side it comes from, as shadcn writes it; the same as `side` on Sheet, and it wins over it. */
  side?: SheetSide
  showCloseButton?: boolean
  closeLabel?: string
  /** Dims the page behind. Off for a sheet that sits beside a page still in use (`modal={false}`). */
  showOverlay?: boolean
  /**
   * A sheet that holds a whole page (a record over its list on a phone): no padding of its own, its sections bring
   * theirs and run edge to edge; from the bottom it rises to 40px under the top, its footer docked under the body.
   */
  fill?: boolean
}

function SheetContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = 'Close',
  showOverlay = true,
  fill = false,
  side,
  ...props
}: SheetContentProps) {
  const setSide = use(ContentSide)
  // Before paint, so the sheet opens from the right side the first time.
  useLayoutEffect(() => {
    setSide(side)
    return () => setSide(undefined)
  }, [side, setSide])
  return (
    <>
      {showOverlay && <SheetOverlay />}
      <DrawerContent
        className={cn(
          'c-sheet relative flex flex-col gap-6 border-0 border-halo bg-popover p-8 text-body text-foreground shadow-popup max-[480px]:p-6 [--c-sheet-radius:var(--radius-surface)]',
          'data-[side=left]:h-full data-[side=left]:w-[min(440px,calc(100vw_-_var(--space-48)))] data-[side=right]:h-full data-[side=right]:w-[min(440px,calc(100vw_-_var(--space-48)))]',
          'data-[side=top]:max-h-[85dvh] data-[side=top]:w-full data-[side=bottom]:max-h-[85dvh] data-[side=bottom]:w-full',
          // Only the edge that faces the page is drawn and rounded.
          'data-[side=right]:rounded-l-(--c-sheet-radius) data-[side=right]:border-l data-[side=left]:rounded-r-(--c-sheet-radius) data-[side=left]:border-r',
          'data-[side=top]:rounded-b-(--c-sheet-radius) data-[side=top]:border-b data-[side=bottom]:rounded-t-(--c-sheet-radius) data-[side=bottom]:border-t',
          // Room beside the title for the close button (32px and a gap).
          'has-[>.c-sheet-x]:[&>.c-sheet-header]:pe-10',
          fill && [
            'gap-0 p-0 max-[480px]:p-0 data-[side=bottom]:max-h-[calc(100dvh-40px)] data-[side=top]:max-h-[calc(100dvh-40px)]',
            '[&>.c-sheet-body]:m-0 [&>.c-sheet-body]:gap-0 [&>.c-sheet-body]:p-0 [&>.c-sheet-body]:pt-8',
            '[&>.c-sheet-footer]:p-4 [&>.c-sheet-footer]:shadow-popup',
          ],
          drawerMotion,
          className,
        )}
        // A sheet that holds a page opens on its top, not on its first control.
        initialFocus={fill ? 'content' : undefined}
        {...props}
      >
        {/* Shown only from the top or bottom, where the sheet is dragged up or down, as on the Drawer. */}
        <div
          className={cn(
            'c-sheet-grip absolute start-1/2 hidden h-1 w-10 -translate-x-1/2 rounded-pill bg-border rtl:translate-x-1/2',
            // After Keyframery's: it stretches while the sheet is dragged (380ms on the glide curve).
            'transition-[width,background-color] duration-[calc(380ms*var(--motion-speed))] ease-glide in-data-dragging:w-16 in-data-dragging:bg-muted-foreground motion-reduce:transition-none',
            '[.c-sheet[data-side=bottom]>&]:top-2.5 [.c-sheet[data-side=bottom]>&]:block [.c-sheet[data-side=top]>&]:bottom-2.5 [.c-sheet[data-side=top]>&]:block',
          )}
          data-grip=""
          aria-hidden="true"
        />
        {children}
        {showCloseButton && (
          <DrawerClose
            aria-label={closeLabel}
            className="c-sheet-x"
            render={<Button variant="ghost" size="icon" className="absolute top-(--space-24) end-(--space-24) size-8 min-h-8 text-muted-foreground not-data-disabled:hover:bg-accent not-data-disabled:hover:text-foreground" />}
          >
            <CloseIcon />
          </DrawerClose>
        )}
      </DrawerContent>
    </>
  )
}

function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="sheet-header" className={cn('c-sheet-header grid gap-2', className)} {...props} />
}

function SheetBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('c-sheet-body -m-1.5 grid min-h-0 flex-1 content-start gap-6 overflow-y-auto p-1.5', className)} {...props} />
}

function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="sheet-footer" className={cn('c-sheet-footer mt-auto flex flex-col gap-2 pt-6', className)} {...props} />
}

function SheetTitle({ className, ...props }: Styled<ComponentProps<typeof DrawerTitle>>) {
  return (
    <DrawerTitle
      className={cn('subheading', className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: Styled<ComponentProps<typeof DrawerDescription>>) {
  return (
    <DrawerDescription
      className={cn('text-sm leading-body text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetTitle,
  SheetTrigger,
}
export type { SheetContentProps, SheetProps }
