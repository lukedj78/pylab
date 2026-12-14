export const popupSurface = 'rounded-surface border border-halo bg-popover text-sm text-foreground shadow-popup'

/**
 * Keyframery's select, menu, hover card and navigation menu: the popup grows from 0.86 out of a 6px blur and 8px from the side it opens
 * on, 380ms on the glide curve, and leaves in 150ms on the out curve (0.96, a 2px blur). Its rows follow,
 * each rising 8px out of a 4px blur, 420ms on the glide curve, 32ms after the one before. data-closed
 * outlasts the exit, so nothing flashes back if ui-sdk drops data-ending-style before unmounting.
 */
export const popupGrow = [
  'origin-(--transform-origin) [transition:opacity_calc(380ms*var(--motion-speed))_var(--ease-glide),scale_calc(380ms*var(--motion-speed))_var(--ease-glide),translate_calc(380ms*var(--motion-speed))_var(--ease-glide),filter_calc(380ms*var(--motion-speed))_var(--ease-glide)] motion-reduce:transition-none',
  'data-[side=bottom]:[--popup-from:0_-8px] data-[side=top]:[--popup-from:0_8px] data-[side=left]:[--popup-from:8px_0] data-[side=right]:[--popup-from:-8px_0]',
  'data-starting-style:[translate:var(--popup-from,0_0)] data-starting-style:scale-[0.86] data-starting-style:opacity-0 data-starting-style:blur-[6px]',
  'data-ending-style:scale-[0.96] data-ending-style:opacity-0 data-ending-style:blur-[2px] data-closed:scale-[0.96] data-closed:opacity-0 data-closed:blur-[2px]',
  'data-ending-style:[transition:opacity_calc(150ms*var(--motion-speed))_var(--ease-out),scale_calc(150ms*var(--motion-speed))_var(--ease-out),translate_calc(150ms*var(--motion-speed))_var(--ease-out),filter_calc(150ms*var(--motion-speed))_var(--ease-out)]',
].join(' ')

/** The rows of a popup list, one after another (see popupMotion). */
export const popupRows = [
  '*:transition-[opacity,translate,filter] *:duration-[calc(420ms*var(--motion-speed))] *:ease-glide *:[transition-delay:calc((min(sibling-index(),10)-1)*32ms*var(--motion-speed))]',
  'data-starting-style:*:translate-y-2 data-starting-style:*:opacity-0 data-starting-style:*:blur-[4px] data-starting-style:*:transition-none data-ending-style:*:[transition-delay:0ms]',
  'motion-reduce:*:transition-none',
].join(' ')

export const popupMotion = `${popupGrow} ${popupRows}`

/**
 * A popup whose rows sit inside a list (Combobox, Autocomplete, Trigger Menu): it grows like a menu, and the
 * list's rows come in one after another, as Keyframery's combobox does, not the list as one block.
 */
export const popupListMotion = [
  popupGrow,
  '[&_[role=listbox]>*]:transition-[opacity,translate,filter] [&_[role=listbox]>*]:duration-[calc(420ms*var(--motion-speed))] [&_[role=listbox]>*]:ease-glide',
  '[&_[role=listbox]>*]:[transition-delay:calc((min(sibling-index(),10)-1)*32ms*var(--motion-speed))]',
  'data-starting-style:[&_[role=listbox]>*]:translate-y-2 data-starting-style:[&_[role=listbox]>*]:opacity-0 data-starting-style:[&_[role=listbox]>*]:blur-[4px] data-starting-style:[&_[role=listbox]>*]:transition-none',
  'data-ending-style:[&_[role=listbox]>*]:[transition-delay:0ms] motion-reduce:[&_[role=listbox]>*]:transition-none',
].join(' ')

/**
 * One highlight that glides from row to row: a ::before anchored (CSS anchor positioning) to the
 * highlighted row, 260ms on the glide curve, fading in and out in 150ms; anchor-scope keeps a submenu's apart. The rows
 * name themselves the anchor with popupRowAnchor. Where anchors aren't supported, rows keep their own fill.
 */
export const popupHighlight = [
  "[anchor-scope:--kit-item] before:pointer-events-none before:absolute before:z-0 before:rounded-[var(--radius-sm)] before:bg-highlight before:opacity-0 before:content-['']",
  'before:[position-anchor:--kit-item] before:top-[anchor(top)] before:bottom-[anchor(bottom)] before:left-[anchor(left)] before:right-[anchor(right)]',
  'before:[transition:top_calc(260ms*var(--motion-speed))_var(--ease-glide),bottom_calc(260ms*var(--motion-speed))_var(--ease-glide),left_calc(260ms*var(--motion-speed))_var(--ease-glide),right_calc(260ms*var(--motion-speed))_var(--ease-glide),background-color_calc(260ms*var(--motion-speed))_var(--ease-glide),opacity_calc(150ms*var(--motion-speed))_var(--ease-out)] motion-reduce:before:transition-none',
  'has-data-highlighted:before:opacity-100 has-[[data-highlighted][data-destructive]]:before:bg-(--destructive-soft)',
].join(' ')

/** On a row: highlighted, it is the anchor the glide follows, and leaves the fill to it. */
export const popupRowAnchor =
  'relative z-1 data-highlighted:bg-highlight data-highlighted:text-highlight-foreground data-highlighted:[anchor-name:--kit-item] supports-[anchor-name:--kit-item]:data-highlighted:bg-transparent'

/**
 * A popover (after Keyframery's): it grows from 0.86 out of a 6px blur and 8px from its side, settling
 * with no overshoot, and leaves quicker and shallower (0.96, a 2px blur). Its sections cascade in.
 */
export const popoverMotion = [
  'origin-(--transform-origin) transition-[opacity,scale,translate,filter] duration-[calc(380ms*var(--motion-speed))] ease-glide motion-reduce:transition-none',
  'data-[side=bottom]:[--popup-from:0_-8px] data-[side=top]:[--popup-from:0_8px] data-[side=left]:[--popup-from:8px_0] data-[side=right]:[--popup-from:-8px_0]',
  'data-starting-style:[translate:var(--popup-from,0_0)] data-starting-style:scale-[0.86] data-starting-style:opacity-0 data-starting-style:blur-[6px]',
  'data-ending-style:scale-[0.96] data-ending-style:opacity-0 data-ending-style:blur-[2px] data-ending-style:duration-[calc(150ms*var(--motion-speed))] data-ending-style:ease-out',
  'data-closed:scale-[0.96] data-closed:opacity-0 data-closed:blur-[2px] data-closed:duration-[calc(150ms*var(--motion-speed))] data-closed:ease-out',
  // Its sections (not the arrow, not a close button) come in 40ms apart, after the first 40ms.
  '[&>*:not([data-slot$=-close],[data-slot$=-arrow])]:animate-[kit-cascade-in_calc(420ms*var(--motion-speed))_var(--ease-glide)_backwards]',
  '[&>*:not([data-slot$=-close],[data-slot$=-arrow])]:[animation-delay:calc(40ms*var(--motion-speed)*min(sibling-index(),10))] motion-reduce:[&>*]:animate-none!',
].join(' ')

/**
 * A tooltip (after Keyframery's): it grows from 0.7 out of a 4px blur and 8px from its side, on the pop
 * curve (bounce), and leaves quicker (0.9). One opened at once, the next in a group, skips it; a tooltip shared by
 * several triggers still slides from one to the next.
 */
export const tooltipMotion = [
  'origin-(--transform-origin) motion-reduce:transition-none',
  '[transition:opacity_calc(300ms*var(--motion-speed))_var(--ease-bounce),scale_calc(300ms*var(--motion-speed))_var(--ease-bounce),translate_calc(300ms*var(--motion-speed))_var(--ease-bounce),filter_calc(300ms*var(--motion-speed))_var(--ease-bounce),top_calc(260ms*var(--motion-speed))_var(--ease-glide),left_calc(260ms*var(--motion-speed))_var(--ease-glide)]',
  'data-[side=bottom]:[--popup-from:0_-8px] data-[side=top]:[--popup-from:0_8px] data-[side=left]:[--popup-from:8px_0] data-[side=right]:[--popup-from:-8px_0]',
  'data-starting-style:[translate:var(--popup-from,0_0)] data-starting-style:scale-[0.7] data-starting-style:opacity-0 data-starting-style:blur-[4px]',
  'data-ending-style:scale-[0.9] data-ending-style:opacity-0 data-ending-style:duration-[calc(150ms*var(--motion-speed))] data-ending-style:ease-out',
  'data-closed:scale-[0.9] data-closed:opacity-0 data-closed:duration-[calc(150ms*var(--motion-speed))] data-closed:ease-out',
  'data-instant:[transition:top_calc(260ms*var(--motion-speed))_var(--ease-glide),left_calc(260ms*var(--motion-speed))_var(--ease-glide)]',
].join(' ')

/**
 * A dialog's overlay (Dialog, AlertDialog), after Keyframery's: the dark and its blur fade in together in
 * 380ms and out in 180ms on the out curve (a blur left at full strength while the opacity falls lingers on
 * some GPUs). data-closed outlasts the exit: when ui-sdk drops data-ending-style a moment before removing the
 * overlay, it stays hidden instead of turning dark again for that moment.
 */
export const dialogOverlay = [
  'fixed inset-0 m-0 h-auto max-h-none w-auto max-w-none border-0 p-0 bg-overlay backdrop-blur-kit',
  'transition-[opacity,backdrop-filter] duration-[calc(380ms*var(--motion-speed))] ease-out motion-reduce:transition-none',
  'data-starting-style:opacity-0 data-starting-style:backdrop-blur-none data-ending-style:opacity-0 data-ending-style:backdrop-blur-none',
  'data-closed:opacity-0 data-closed:backdrop-blur-none data-closed:duration-[calc(180ms*var(--motion-speed))]',
].join(' ')

/**
 * A dialog (Dialog, AlertDialog), after Keyframery's, measured frame by frame: it glides up from 24px below,
 * growing from 0.9 out of an 8px blur, 420ms on the glide curve; it leaves in 180ms on the out curve, 8px
 * down, to 0.96 and a 4px blur. Its parts follow a beat behind, one after another: the nth part 40ms × n
 * late, rising 8px out of a 4px blur. A form wrapping the whole dialog cascades its own parts instead; the
 * close button stays put.
 */
export const dialogSurfaceMotion = [
  'transition-[opacity,scale,translate,filter] duration-[calc(420ms*var(--motion-speed))] ease-glide motion-reduce:transition-none',
  'data-starting-style:translate-y-6 data-starting-style:scale-[0.9] data-starting-style:opacity-0 data-starting-style:blur-[8px]',
  'data-ending-style:translate-y-2 data-ending-style:scale-[0.96] data-ending-style:opacity-0 data-ending-style:blur-[4px]',
  'data-closed:translate-y-2 data-closed:scale-[0.96] data-closed:opacity-0 data-closed:blur-[4px] data-closed:duration-[calc(180ms*var(--motion-speed))] data-closed:ease-out',
].join(' ')

/** A dialog's parts, one after another (see dialogMotion). */
export const dialogCascade = [
  '[&>*:not(form,[data-slot$=-close])]:animate-[kit-cascade-in_calc(420ms*var(--motion-speed))_var(--ease-glide)_backwards] [&>*:not(form,[data-slot$=-close])]:[animation-delay:calc(40ms*var(--motion-speed)*min(sibling-index(),10))]',
  '[&>form>*]:animate-[kit-cascade-in_calc(420ms*var(--motion-speed))_var(--ease-glide)_backwards] [&>form>*]:[animation-delay:calc(40ms*var(--motion-speed)*min(sibling-index(),10))]',
  'motion-reduce:[&>*]:animate-none! motion-reduce:[&>form>*]:animate-none!',
].join(' ')

export const dialogMotion = `${dialogSurfaceMotion} ${dialogCascade}`

/**
 * A sheet or drawer (Sheet, Drawer), after Keyframery's. ui-sdk's drawer slides the panel and dims the
 * overlay itself (it follows a finger), so their curve is ui-sdk's. On top: the panel's parts come in one
 * after another, rising 8px out of a 4px blur on the glide curve, the first 60ms after it opens and 40ms
 * apart (the grip and the close button stay put); and a panel with another opened from it steps back, 4%
 * for each (--drawer-stack, which ui-sdk eases as they open and drag).
 */
export const drawerMotion = [
  // The things inside the header, body and footer come in one by one (not the sections whole), starting while the
  // panel is still sliding so the last ones land after it: 12px up out of a 5px blur, 560ms on the glide curve, like a
  // card's parts. The header's from 160ms, 50ms apart; the body's from 260ms; the footer's from 380ms, 40ms apart.
  '[&>:is(.c-drawer-header,.c-drawer-body,.c-drawer-footer,.c-sheet-header,.c-sheet-body,.c-sheet-footer)>*]:[--kit-rise-y:12px] [&>:is(.c-drawer-header,.c-drawer-body,.c-drawer-footer,.c-sheet-header,.c-sheet-body,.c-sheet-footer)>*]:[--kit-rise-blur:5px]',
  '[&>:is(.c-drawer-header,.c-sheet-header)>*]:animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc((110ms+50ms*min(sibling-index(),6))*var(--motion-speed))_backwards]',
  '[&>:is(.c-drawer-body,.c-sheet-body)>*]:animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc((210ms+50ms*min(sibling-index(),8))*var(--motion-speed))_backwards]',
  '[&>:is(.c-drawer-footer,.c-sheet-footer)>*]:animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc((340ms+40ms*min(sibling-index(),4))*var(--motion-speed))_backwards]',
  // Anything else placed straight in the panel comes in as a whole, the same way, one after another.
  '[&>*:not([data-slot$=-close],[data-grip],.c-drawer-header,.c-drawer-body,.c-drawer-footer,.c-sheet-header,.c-sheet-body,.c-sheet-footer)]:animate-[kit-cascade-in_calc(420ms*var(--motion-speed))_var(--ease-glide)_calc((120ms+40ms*min(sibling-index(),10))*var(--motion-speed))_backwards]',
  'motion-reduce:[&>*]:animate-none! motion-reduce:[&>*>*]:animate-none!',
  // Only while a panel opened from inside it is open: a scale, even of 1, puts the panel on a layer of its
  // own and its text is then drawn softer.
  'has-[[data-slot=drawer-content][data-open]]:scale-[calc(1-var(--drawer-stack,0)*0.04)]',
].join(' ')

/**
 * A hover card's content, once the card has started to grow (popupGrow): a picture (an avatar, an image) pops from
 * 0.6 (420ms, bounce, 60ms in), then its words and controls rise 6px out of a 3px blur, 420ms on the glide curve,
 * 40ms apart from 80ms, whatever wraps them.
 */
export const hoverCardContentMotion = [
  '[&_:is([data-slot=avatar],img)]:[--kit-pop-from:0.6] [&_:is([data-slot=avatar],img)]:animate-[kit-pop_calc(420ms*var(--motion-speed))_var(--ease-bounce)_calc(60ms*var(--motion-speed))_backwards]',
  '[&_:is(p,h2,h3,h4,dl,ul,[data-slot=button],[data-slot=badge])]:[--kit-rise-y:6px] [&_:is(p,h2,h3,h4,dl,ul,[data-slot=button],[data-slot=badge])]:[--kit-rise-blur:3px]',
  '[&_:is(p,h2,h3,h4,dl,ul,[data-slot=button],[data-slot=badge])]:animate-[kit-rise_calc(420ms*var(--motion-speed))_var(--ease-glide)_calc((40ms+40ms*min(sibling-index(),8))*var(--motion-speed))_backwards]',
  'motion-reduce:[&_*]:animate-none!',
].join(' ')

/**
 * A popup presented as a sheet (`presentation="sheet"`, or `"auto"` on a small touch screen): ui-sdk slides it up from
 * the bottom and moves it while it's dragged, so it is drawn as the Drawer is (the screen's width, the feature radius on
 * its top corners, the grip) and drops the popup's own grow, which would fight the SDK's movement.
 */
export const sheetPresentation = [
  // ui-sdk places the sheet itself (position, left, right and top inline): the popup only lets go of its own insets.
  'data-[presentation=sheet]:bottom-auto data-[presentation=sheet]:m-0',
  'data-[presentation=sheet]:h-auto data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:max-h-[85dvh] data-[presentation=sheet]:overflow-y-auto',
  'data-[presentation=sheet]:rounded-t-(--radius-feature) data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:border-x-0 data-[presentation=sheet]:border-b-0 data-[presentation=sheet]:pt-2 data-[presentation=sheet]:pb-[max(var(--space-24),env(safe-area-inset-bottom))]',
  // Its side padding a share of the screen past 560px, as the Drawer's: a sheet asked for on a wide screen keeps a readable column.
  'data-[presentation=sheet]:px-[max(var(--space-24),(100%_-_560px)_/_2)]',
  'data-[presentation=sheet]:scale-100! data-[presentation=sheet]:blur-none! data-[presentation=sheet]:opacity-100!',
].join(' ')

/** The sheet's grip, as on the Drawer: put it first in the content; it shows only while the popup is a sheet. */
export const sheetGrip =
  'hidden h-1 w-10 justify-self-center self-center flex-none rounded-pill bg-border my-(--space-8) mx-auto in-data-[presentation=sheet]:block'

/**
 * The grip drawn by the popup itself (an ::after on top), for a popup whose children are its rows (a menu) and can't
 * take a grip element. Shown only while it is a sheet; the content leaves room for it.
 */
export const sheetGripAfter = [
  "data-[presentation=sheet]:pt-6 data-[presentation=sheet]:after:absolute data-[presentation=sheet]:after:top-2.5 data-[presentation=sheet]:after:start-1/2 data-[presentation=sheet]:after:-translate-x-1/2 rtl:data-[presentation=sheet]:after:translate-x-1/2",
  "data-[presentation=sheet]:after:h-1 data-[presentation=sheet]:after:w-10 data-[presentation=sheet]:after:rounded-pill data-[presentation=sheet]:after:bg-border data-[presentation=sheet]:after:content-['']",
].join(' ')
