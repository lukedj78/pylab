export const enterCard = 'animate-[kit-card-in_calc(520ms*var(--motion-speed))_var(--ease-glide)_backwards] motion-reduce:animate-none!'

/** A card's parts, 12px up out of a 5px blur, 560ms on the glide curve, each on its own beat. */
export const enterCardHeader = '[--kit-rise-blur:5px] [--kit-rise-y:12px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(70ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterCardTitle = '[--kit-rise-blur:5px] [--kit-rise-y:12px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(110ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterCardContent = '[--kit-rise-blur:5px] [--kit-rise-y:12px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(140ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterCardDescription = '[--kit-rise-blur:5px] [--kit-rise-y:12px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(170ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterCardFooter = '[--kit-rise-blur:5px] [--kit-rise-y:12px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(210ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterCardAction = '[--kit-rise-blur:5px] [--kit-rise-y:12px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(230ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'

/** An empty state: its picture pops from 0.6 out of a 4px blur (560ms, bounce), then its words rise 10px out of 6px. */
export const enterEmptyMedia = '[--kit-pop-blur:4px] [--kit-pop-from:0.6] animate-[kit-pop_calc(560ms*var(--motion-speed))_var(--ease-bounce)_backwards] motion-reduce:animate-none!'
export const enterEmptyTitle = '[--kit-rise-blur:6px] [--kit-rise-y:10px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(110ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterEmptyDescription = '[--kit-rise-blur:6px] [--kit-rise-y:10px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(170ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterEmptyContent = '[--kit-rise-blur:6px] [--kit-rise-y:10px] animate-[kit-rise_calc(560ms*var(--motion-speed))_var(--ease-glide)_calc(230ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'

/** An alert's words rise 6px out of a 4px blur, 480ms on the glide curve (its icon pops: alert.tsx). */
export const enterAlertTitle = '[--kit-rise-blur:4px] [--kit-rise-y:6px] animate-[kit-rise_calc(480ms*var(--motion-speed))_var(--ease-glide)_calc(110ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterAlertDescription = '[--kit-rise-blur:4px] [--kit-rise-y:6px] animate-[kit-rise_calc(480ms*var(--motion-speed))_var(--ease-glide)_calc(170ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'
export const enterAlertAction = '[--kit-rise-blur:4px] [--kit-rise-y:6px] animate-[kit-rise_calc(480ms*var(--motion-speed))_var(--ease-glide)_calc(200ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'

/** A row of content (Item): 10px up out of a 5px blur, 520ms on the glide curve. */
export const enterItem = '[--kit-rise-blur:5px] [--kit-rise-y:10px] animate-[kit-rise_calc(520ms*var(--motion-speed))_var(--ease-glide)_backwards] motion-reduce:animate-none!'

/** A note (Marker): its words rise 6px out of a 4px blur (480ms); its icon pops from 0.5 a beat later (460ms, bounce). */
export const enterMarkerContent = '[--kit-rise-blur:4px] [--kit-rise-y:6px] animate-[kit-rise_calc(480ms*var(--motion-speed))_var(--ease-glide)_backwards] motion-reduce:animate-none!'
export const enterMarkerIcon = '[--kit-pop-from:0.5] animate-[kit-pop_calc(460ms*var(--motion-speed))_var(--ease-bounce)_calc(60ms*var(--motion-speed))_backwards] motion-reduce:animate-none!'

/** A badge pops from 0.6, 380ms on the bounce curve. */
export const enterBadge = '[--kit-pop-from:0.6] animate-[kit-pop_calc(380ms*var(--motion-speed))_var(--ease-bounce)_backwards] motion-reduce:animate-none!'

/** A spinner pops from 0.4 out of a 2px blur, 420ms on the bounce curve. */
export const enterSpinner = '[--kit-pop-blur:2px] [--kit-pop-from:0.4] animate-[kit-pop_calc(420ms*var(--motion-speed))_var(--ease-bounce)_backwards] motion-reduce:animate-none!'

/** A separator draws itself from its middle, 720ms on the glide curve. */
export const enterSeparator = 'data-[orientation=horizontal]:animate-[kit-draw-x_calc(720ms*var(--motion-speed))_var(--ease-glide)_backwards] data-[orientation=vertical]:animate-[kit-draw-y_calc(720ms*var(--motion-speed))_var(--ease-glide)_backwards] motion-reduce:animate-none!'
