'use client'

import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { buttonClass, type ButtonSize, type ButtonVariant } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { popupHighlight, popupMotion, popupRowAnchor, popupSurface, sheetGripAfter, sheetPresentation } from '@/components/ui/popup'

// Tailwind trial (21/11). The `c-dropdown-menu…` names carry no style: they stay as hooks other
// stylesheets target (header-01). The popup and the rows no longer use the shared .c-popup and .c-item,
// which the other menus and lists still use until their turn.
const popupClass = [
  'c-dropdown-menu m-0 flex max-h-(--available-height) max-w-(--available-width) min-w-[min(max(var(--anchor-width,0px),224px),var(--available-width))] flex-col gap-0.5 overflow-y-auto p-2',
  popupSurface,
  'leading-label focus:outline-none',
  popupMotion,
  popupHighlight,
  // On a phone, with presentation="auto" on the DropdownMenu (or "sheet"), a sheet from the bottom with a grip.
  sheetPresentation,
  sheetGripAfter,
].join(' ')
// Tailwind only generates classes written out whole in the source: never build one from pieces.
const itemClass = [
  'flex min-h-(--item-height,34px) cursor-default items-center gap-2 p-[var(--item-padding,6px_10px)] outline-none select-none',
  // As shadcn's: the menu is as wide as its trigger (224px at least), so a long item wraps; its shortcut doesn't.
  'rounded-[var(--radius-sm)] text-sm leading-label font-regular [&_[data-slot=menu-shortcut]]:whitespace-nowrap',
  popupRowAnchor,
  'data-disabled:cursor-not-allowed data-disabled:opacity-40 data-pending:cursor-progress',
  '[&_[data-slot=menu-shortcut]]:ms-auto [&_[data-slot=menu-shortcut]]:ps-6 [&_[data-slot=menu-shortcut]]:text-caption [&_[data-slot=menu-shortcut]]:tracking-[0.02em] [&_[data-slot=menu-shortcut]]:text-(--subtle-foreground)',
  // Shortcuts and chevrons dim against the highlight; icons and indicators take its text colour.
  'data-highlighted:[&_[data-slot=menu-shortcut]]:text-[color-mix(in_srgb,var(--highlight-foreground)_62%,transparent)]',
  'data-highlighted:[&_.c-dropdown-menu-chevron]:text-[color-mix(in_srgb,var(--highlight-foreground)_62%,transparent)]',
  'data-highlighted:[&_.c-dropdown-menu-indicator]:text-current data-highlighted:[&_.c-dropdown-menu-icon]:text-current',
  'data-destructive:text-(--destructive) data-destructive:[&_[data-slot=menu-shortcut]]:text-[inherit] data-destructive:[&_[data-slot=menu-shortcut]]:opacity-80',
  'data-destructive:data-highlighted:bg-(--destructive-soft) supports-[anchor-name:--kit-item]:data-destructive:data-highlighted:bg-transparent data-destructive:data-highlighted:text-(--destructive)',
].join(' ')
const glyphClass = 'inline-flex size-4 flex-none [&_svg]:size-full'
// shadcn's `inset`: a row with no icon lines up with the rows that have one. An empty glyph-wide spacer, so the
// indent follows each design's item padding and gap.
const insetClass = "data-inset:before:size-4 data-inset:before:flex-none data-inset:before:content-['']"


type Styled<T> = Omit<T, 'className'> & { className?: string }
type StyledWithChildren<T> = Omit<T, 'className' | 'children'> & {
  className?: string
  children?: ReactNode
}

const DropdownMenu = Menu
const DropdownMenuSub = MenuSub

/**
 * The button that opens the menu. Bare by default, as shadcn's (pass `render` or your own classes); a `variant` and
 * `size` dress it as a Button, like `variant="outline"` or a split button's arrow. `null` is the same as none.
 */
function DropdownMenuTrigger({
  className,
  variant,
  size = 'default',
  tall = false,
  ...props
}: Styled<ComponentProps<typeof MenuTrigger>> & {
  variant?: ButtonVariant | null
  size?: ButtonSize
  /** The trigger holds two lines (a name and an email): it grows to fit them instead of keeping the control height. */
  tall?: boolean
}) {
  return (
    <MenuTrigger
      className={cn(
        variant == null ? undefined : buttonClass({ variant, size }),
        tall && 'h-auto py-2',
        // Open, an outlined trigger takes the selection colours; a filled one looks pressed.
        variant === 'outline' && 'data-open:not-data-disabled:border-(--brand) data-open:not-data-disabled:bg-selected data-open:not-data-disabled:text-selected-foreground',
        variant === 'default' && 'data-open:not-data-disabled:bg-[color-mix(in_srgb,var(--primary)_86%,var(--background))]',
        className,
      )}
      {...props}
    />
  )
}

function DropdownMenuContent({
  className,
  side = 'bottom',
  sideOffset = 4,
  align = 'start',
  alignOffset = 0,
  ...props
}: Styled<ComponentProps<typeof MenuContent>>) {
  return (
    <MenuContent
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      className={cn(popupClass, 'w-(--anchor-width)', className)}
      {...props}
    />
  )
}

function DropdownMenuSubContent({
  className,
  side = 'end',
  sideOffset = 0,
  align = 'start',
  alignOffset = -3,
  ...props
}: Styled<ComponentProps<typeof MenuSubContent>>) {
  return (
    <MenuSubContent
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      className={cn(popupClass, className)}
      {...props}
    />
  )
}

function DropdownMenuGroup({
  className,
  ...props
}: Styled<ComponentProps<typeof MenuGroup>>) {
  return (
    <MenuGroup className={cn('flex flex-col gap-0.5', className)} {...props} />
  )
}

function DropdownMenuLabel({
  className,
  variant = 'default',
  inset,
  ...props
}: Styled<ComponentProps<typeof MenuGroupLabel>> & {
  /** `identity` heads the menu with who it is for: an avatar beside a name and a line under it, in the text's own case. */
  variant?: 'default' | 'identity'
  /** As shadcn's: indented to line up with the text of rows that have an icon. */
  inset?: boolean
}) {
  return (
    <MenuGroupLabel
      data-inset={inset || undefined}
      className={cn(
        // Inset, it takes the rows' own inline padding and the same spacer, so it lines up in every design.
        "data-inset:flex data-inset:gap-2 data-inset:p-(--item-padding,6px_10px) data-inset:pt-2 data-inset:pb-1 data-inset:before:size-4 data-inset:before:flex-none data-inset:before:content-['']",
        'px-2.5 pt-2 pb-1 text-caption font-label text-muted-foreground',
        variant === 'identity'
          ? 'flex items-center gap-2.5'
          : '[letter-spacing:var(--tracking-label)] [text-transform:var(--label-transform)]',
        className,
      )}
      {...props}
    />
  )
}

type ItemSpacing = 'default' | 'roomy'

function DropdownMenuItem({
  className,
  spacing = 'default',
  inset,
  variant = 'default',
  destructive,
  ...props
}: Styled<ComponentProps<typeof MenuItem>> & {
  /** `roomy` puts 12px between the parts of a row (an icon tile, a two-line label) instead of 8px. */
  spacing?: ItemSpacing
  /** As shadcn's: indented to line up with the text of rows that have an icon. */
  inset?: boolean
  /** As shadcn's: `destructive` is a dangerous row, like Delete (ui-sdk's own `destructive` does the same). */
  variant?: 'default' | 'destructive'
}) {
  return (
    <MenuItem
      data-inset={inset || undefined}
      data-variant={variant}
      destructive={destructive ?? (variant === 'destructive' || undefined)}
      className={cn(itemClass, insetClass, spacing === 'roomy' && 'gap-3', className)}
      {...props}
    />
  )
}

type ItemIconTone = 'default' | 'destructive' | 'brand' | 'muted' | 'subtle'
const iconTones: Record<ItemIconTone, string> = {
  default: '',
  destructive: 'text-(--destructive)',
  brand: 'text-(--brand)',
  muted: 'text-muted-foreground',
  subtle: 'text-(--subtle-foreground)',
}

function DropdownMenuItemIcon({
  className,
  boxed = false,
  tone = 'default',
  ...props
}: Styled<ComponentProps<typeof MenuItemIcon>> & {
  /** The icon sits in a 34px tile with a 1px edge, for a row that is about its icon (a format, a tool). */
  boxed?: boolean
  /** The icon's own colour, for a row whose icon carries meaning (a priority); the row's highlight still recolours it. */
  tone?: ItemIconTone
}) {
  return (
    <MenuItemIcon
      className={cn(
        'c-dropdown-menu-icon text-(--icon)',
        glyphClass,
        boxed && 'size-[34px] box-border rounded-sm border border-border p-2',
        iconTones[tone],
        className,
      )}
      {...props}
    />
  )
}

function DropdownMenuCheckboxItem({
  className,
  children,
  hideIndicator = false,
  spacing = 'default',
  inset,
  value,
  ...props
}: Omit<StyledWithChildren<ComponentProps<typeof MenuCheckboxItem>>, 'value'> & {
  /** `roomy` puts 12px between the parts of a row instead of 8px. */
  spacing?: ItemSpacing
  /** Leave the check mark out, for a row that shows its state another way (a switch drawn in it). */
  hideIndicator?: boolean
  /** As shadcn's. The row already keeps its check's place, so it lines up either way. */
  inset?: boolean
  /** What the row reports to `onCheckedChange`; as in shadcn, one of its own when left out. */
  value?: string
}) {
  const id = useId()
  return (
    <MenuCheckboxItem
      value={value ?? id}
      data-inset={inset || undefined}
      className={cn(itemClass, spacing === 'roomy' && 'gap-3', className)}
      {...props}
    >
      {!hideIndicator && (
        <MenuItemIndicator
          keepMounted
          className={cn(
            'c-dropdown-menu-indicator text-(--icon) data-unchecked:invisible',
            // After Keyframery's: the check draws its stroke as the menu opens and as the row is checked (260ms, 100ms
            // on), as Select's and Combobox's do. The indicator stays mounted, so the stroke follows the checked state.
            '[&_svg_:is(path,polyline)]:[stroke-dasharray:30] [&_svg_:is(path,polyline)]:[stroke-dashoffset:30] data-checked:[&_svg_:is(path,polyline)]:[stroke-dashoffset:0] data-checked:[&_svg_:is(path,polyline)]:starting:[stroke-dashoffset:30]',
            'data-checked:[&_svg_:is(path,polyline)]:[transition:stroke-dashoffset_calc(260ms*var(--motion-speed))_var(--ease-out)_calc(100ms*var(--motion-speed))] motion-reduce:[&_svg_*]:transition-none!',
            glyphClass,
          )}
        >
          <Icon name="check" />
        </MenuItemIndicator>
      )}
      {children}
    </MenuCheckboxItem>
  )
}

function DropdownMenuRadioGroup<T extends string = string>({
  className,
  ...props
}: Styled<ComponentProps<typeof MenuRadioGroup<T>>>) {
  return (
    <MenuRadioGroup
      className={cn(
        'flex flex-col gap-0.5',
        // Where anchors work, the group draws the dot itself on the checked item's indicator, so the dot
        // slides from the old choice to the new one instead of blinking out and in.
        '[anchor-scope:--kit-radio] supports-[anchor-name:--kit-radio]:after:absolute supports-[anchor-name:--kit-radio]:after:content-[""]',
        // The same circle the indicator draws, as a mask, so the dot renders exactly as it did.
        'after:[position-anchor:--kit-radio] after:top-[anchor(top)] after:left-[anchor(left)] after:size-4',
        'after:[mask:url(data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iNSIvPjwvc3ZnPg==)_center/100%_no-repeat]',
        // kit-settle flips --kit-settled to 1 once the menu and its rows have settled (700ms): the dot is placed a frame after the
        // menu appears and flies in from the corner, so until then it stays hidden (below) and the row's own shows.
        'animate-[kit-settle_0s_calc(700ms*var(--motion-speed))_both] motion-reduce:animate-none',
        'after:pointer-events-none after:z-1 after:bg-(--icon) after:transition-[top,left,background-color] after:ease-glide after:duration-[calc(260ms*var(--motion-speed))] motion-reduce:after:transition-none',
        'has-[[data-checked][data-highlighted]]:after:bg-(--highlight-foreground) not-has-data-checked:after:hidden',
        // While the menu opens, the row's own dot shows (it rises with the row; an anchored dot can't follow a
        // moving row), then hands over to this one in the same place.
        'after:opacity-(--kit-settled)',
        className,
      )}
      {...props}
    />
  )
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: StyledWithChildren<ComponentProps<typeof MenuRadioItem>> & {
  /** As shadcn's. The row already keeps its dot's place, so it lines up either way. */
  inset?: boolean
}) {
  return (
    <MenuRadioItem
      data-inset={inset || undefined}
      className={cn(itemClass, className)}
      {...props}
    >
      <MenuItemIndicator
        keepMounted
        className={cn(
          'c-dropdown-menu-indicator text-(--icon) data-unchecked:invisible data-checked:[anchor-name:--kit-radio]',
          'supports-[anchor-name:--kit-radio]:[&>svg]:opacity-[calc(1-var(--kit-settled))]',
          glyphClass,
        )}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <circle cx="12" cy="12" r="5" />
        </svg>
      </MenuItemIndicator>
      {children}
    </MenuRadioItem>
  )
}

function DropdownMenuSubTrigger({
  className,
  children,
  inset,
  ...props
}: StyledWithChildren<ComponentProps<typeof MenuSubTrigger>> & {
  /** As shadcn's: indented to line up with the text of rows that have an icon. */
  inset?: boolean
}) {
  return (
    <MenuSubTrigger
      data-inset={inset || undefined}
      className={cn(itemClass, insetClass, 'data-open:not-data-highlighted:bg-accent', className)}
      {...props}
    >
      {children}
      <Icon name="chevron-right" className={cn('c-dropdown-menu-chevron ms-auto text-muted-foreground rtl:-scale-x-100', glyphClass)} />
    </MenuSubTrigger>
  )
}

/**
 * The keys of an item's shortcut, at the end of the row, as in shadcn:
 * `<DropdownMenuShortcut>⌘T</DropdownMenuShortcut>`. Hidden from screen readers.
 * An item's own `shortcut="mod+t"` prop shows the platform's keys on its own
 * (⌘T or Ctrl+T) and names them in `aria-keyshortcuts`, so use one or the other.
 * Either way it's a hint: the app (or a data menu's `items`) runs the shortcut.
 */
function DropdownMenuShortcut({
  className,
  ...props
}: Styled<ComponentProps<typeof MenuShortcut>>) {
  return (
    <MenuShortcut
      className={cn(className)}
      {...props}
    />
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: Styled<ComponentProps<typeof MenuSeparator>>) {
  return (
    <MenuSeparator
      className={cn('-mx-2 my-1.5 h-px bg-border-muted', className)}
      {...props}
    />
  )
}

export type { ItemIconTone }
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
}
