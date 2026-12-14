export const fieldFocus = [
  'outline-0 outline-offset-[10px] outline-(--ring) motion-reduce:transition-none!',
  '[transition:outline-offset_calc(160ms*var(--motion-speed))_var(--ease-out),outline-width_calc(160ms*var(--motion-speed))_var(--ease-out),outline-color_0s_linear_calc(160ms*var(--motion-speed)),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),background-color_calc(150ms*var(--motion-speed))_var(--ease-out)]',
  'focus-visible:outline-2 focus-visible:outline-offset-2',
  'focus-visible:[transition:outline-offset_calc(900ms*var(--motion-speed))_var(--ease-glide),outline-width_calc(900ms*var(--motion-speed))_var(--ease-glide),outline-color_calc(700ms*var(--motion-speed))_var(--ease-out),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),background-color_calc(150ms*var(--motion-speed))_var(--ease-out)]',
].join(' ')

/** The same ring on a group (InputGroup), drawn while the input inside it has keyboard focus. */
export const fieldGroupFocus = [
  'outline-0 outline-offset-[10px] outline-(--ring) motion-reduce:transition-none!',
  '[transition:outline-offset_calc(160ms*var(--motion-speed))_var(--ease-out),outline-width_calc(160ms*var(--motion-speed))_var(--ease-out),outline-color_0s_linear_calc(160ms*var(--motion-speed)),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),background-color_calc(150ms*var(--motion-speed))_var(--ease-out)]',
  'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2',
  'has-[input:focus-visible]:[transition:outline-offset_calc(900ms*var(--motion-speed))_var(--ease-glide),outline-width_calc(900ms*var(--motion-speed))_var(--ease-glide),outline-color_calc(700ms*var(--motion-speed))_var(--ease-out),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),background-color_calc(150ms*var(--motion-speed))_var(--ease-out)]',
].join(' ')

/** A field's edge: the line, darker under the pointer, the accent with focus, the danger colour when invalid. */
export const fieldEdge = [
  'border border-border bg-transparent text-foreground',
  'not-data-disabled:not-data-readonly:not-focus-visible:hover:border-muted-foreground focus-visible:not-data-readonly:not-data-invalid:not-aria-invalid:border-(--brand)',
  'data-readonly:border-border-muted data-readonly:bg-accent data-disabled:cursor-not-allowed data-disabled:opacity-40',
  'data-invalid:border-(--destructive) aria-invalid:border-(--destructive) data-invalid:outline-(--destructive) aria-invalid:outline-(--destructive)',
].join(' ')

/** The kit's single-line input. No vertical padding: exactly the control height, like the button beside it. */
export const inputClass = [
  'c-input m-0 min-h-(--control-height) w-full min-w-0 appearance-none px-5 py-0 rounded-[var(--radius-input)]',
  '[font-family:inherit] text-body font-regular leading-label placeholder:text-(--subtle-foreground) placeholder:opacity-100',
  '[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none',
  fieldEdge,
  fieldFocus,
].join(' ')

/** A field with addons around its input (Input's group, Password Input, Number Input). */
export const inputGroupClass = [
  'c-input-group flex min-h-(--control-height) w-full min-w-0 cursor-text items-center gap-2 px-5 rounded-[var(--radius-input)] border border-border bg-transparent text-foreground text-body',
  'not-data-disabled:not-data-readonly:hover:border-muted-foreground has-[input:focus-visible]:border-(--brand) data-readonly:border-border-muted data-readonly:bg-accent data-disabled:cursor-not-allowed data-disabled:opacity-40',
  'has-[input:is([data-invalid],[aria-invalid=true])]:border-(--destructive) has-[input:is([data-invalid],[aria-invalid=true])]:outline-(--destructive)',
  fieldGroupFocus,
  '[&>svg]:size-[18px] [&>svg]:flex-none [&>svg]:text-muted-foreground',
  // The input inside gives its edge, padding and ring to the group.
  '[&_.c-input]:min-h-0 [&_.c-input]:flex-1 [&_.c-input]:rounded-none [&_.c-input]:border-0! [&_.c-input]:bg-transparent! [&_.c-input]:px-0 [&_.c-input]:py-2 [&_.c-input]:outline-none! [&_.c-input]:data-disabled:opacity-100!',
  '[&>.c-input-group-button:first-child]:-ms-3.5 [&>.c-input-group-button:last-child]:-me-3.5',
].join(' ')

/** A small round button inside a group's edge (clear, show password, step). */
export const inputGroupButtonClass = [
  'c-input-group-button inline-grid size-[30px] flex-none cursor-pointer place-items-center rounded-pill border border-transparent bg-transparent p-0 text-muted-foreground [font-family:inherit] [&_svg]:size-4',
  'not-data-disabled:not-disabled:hover:bg-accent not-data-disabled:not-disabled:hover:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40 disabled:cursor-not-allowed disabled:opacity-40',
  'transition-[color,background-color] duration-[calc(150ms*var(--motion-speed))] ease-out motion-reduce:transition-none!',
].join(' ')

/**
 * The clear button, after Keyframery's: it pops in turning as text appears (300ms on the bounce curve, the
 * fade in 200ms), and gives a little under a press.
 */
export const inputClearMotion = [
  '[transition:scale_calc(300ms*var(--motion-speed))_var(--ease-bounce),rotate_calc(300ms*var(--motion-speed))_var(--ease-bounce),opacity_calc(200ms*var(--motion-speed))_var(--ease-out),color_calc(150ms*var(--motion-speed))_var(--ease-out),background-color_calc(150ms*var(--motion-speed))_var(--ease-out)]',
  'starting:scale-50 starting:-rotate-45 starting:opacity-0 active:scale-[0.85] motion-reduce:transition-none!',
].join(' ')
