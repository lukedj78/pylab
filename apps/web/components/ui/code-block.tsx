'use client'

import { useEffect, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button, type ButtonProps } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

const barClass = 'flex shrink-0 items-center gap-2 min-w-0 px-3 [[data-size=sm]>&]:px-2.5 text-muted-foreground [[data-variant=destructive]>&]:text-(--destructive)'

/**
 * Code, terminal output, a log or a diff. `size="sm"` is for tool output inside a Trace. `variant="soft"` tints the
 * panel in the design's soft brand colour, for the one example to notice; its edge stays the block's own.
 * `variant="muted"` sets it on the page's surface, for a program's output beside the code that made it.
 * `variant="inverted"` sets a command in the page's ink, for the one to copy on a light page.
 */
function CodeBlock({
  variant = 'default',
  size = 'default',
  tone = 'default',
  className,
  ...props
}: ComponentProps<'div'> & {
  variant?: 'default' | 'destructive' | 'soft' | 'muted' | 'inverted'
  size?: 'default' | 'sm'
  /** `status`: a diff's added lines in the success tone instead of the selection's, as against a reference solution. */
  tone?: 'default' | 'status'
}) {
  return (
    <div
      data-slot="code-block"
      data-variant={variant}
      data-tone={tone === 'default' ? undefined : tone}
      data-size={size}
      className={cn(
        'c-code-block relative flex flex-col w-full min-w-0 overflow-hidden border border-halo rounded-[min(var(--radius-input),var(--radius-surface))] bg-(--card) text-foreground text-sm',
        'has-[>.c-code-block-content:focus-visible]:outline-2 has-[>.c-code-block-content:focus-visible]:outline-offset-2 has-[>.c-code-block-content:focus-visible]:outline-(--ring)',
        'data-[size=sm]:text-caption data-[variant=destructive]:border-(--destructive) data-[variant=destructive]:text-(--destructive) data-[variant=soft]:bg-brand-soft',
        // Program output beside an editor: on the page's own surface, a step back from the code.
        'data-[variant=muted]:[background:var(--page)]',
        // A command to copy on a light page, in the page's ink (an install band): the text in the canvas colour.
        'data-[variant=inverted]:border-transparent data-[variant=inverted]:bg-foreground data-[variant=inverted]:text-background',
        className,
      )}
      {...props}
    />
  )
}

/** A row above the code for its title and actions. */
function CodeBlockHeader({ className, ...props }: ComponentProps<'div'>) {
  // Tabs in the header (files, package managers) scroll sideways when the block is narrow, rather than run under the actions.
  return <div data-slot="code-block-header" className={cn('c-code-block-header', barClass, 'pt-3 [[data-size=sm]>&]:pt-2.5 [&>.c-tabs-list]:min-w-0 [&>.c-tabs-list]:overflow-x-auto [&>.c-tabs-list]:[scrollbar-width:none]', className)} {...props} />
}

/** The file name or the command. */
function CodeBlockTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="code-block-title" className={cn('min-w-0 overflow-hidden text-foreground font-[family-name:var(--font-sans)] font-label text-ellipsis whitespace-nowrap [[data-variant=destructive]>.c-code-block-header>&]:text-(--destructive)', className)} {...props} />
}

/**
 * Buttons for the block; without a header they float in its corner and show on hover or focus. `shown="always"`: in
 * the corner and always in sight, as a one-line command beside its Copy (People's developers portal, P4).
 */
function CodeBlockActions({ shown = 'hover', className, ...props }: ComponentProps<'div'> & { shown?: 'hover' | 'always' }) {
  return <div data-slot="code-block-actions" className={cn(
        'flex shrink-0 items-center gap-1 ms-auto',
        // Without a header, the actions float in the corner and show on hover or focus. The button's fill beats its variant's, as the unlayered rule did.
        '[.c-code-block>&]:absolute [.c-code-block>&]:top-2 [.c-code-block>&]:end-2 [.c-code-block>&]:z-1 [.c-code-block>&]:opacity-0 [.c-code-block>&_button]:bg-(--background)!',
        '[.c-code-block>&]:[transition:opacity_calc(150ms*var(--motion-speed))_var(--ease-out)]',
        '[.c-code-block:is(:hover,:focus-within)>&]:opacity-100 pointer-coarse:[.c-code-block>&]:opacity-100!',
        shown === 'always' && '[.c-code-block>&]:opacity-100!',
        className,
      )} {...props} />
}

/** Copies `value` and says so, to the eye and to screen readers. */
function CodeBlockCopyButton({
  value,
  variant = 'ghost',
  size = 'icon-xs',
  className,
  onClick,
  labels = { copy: 'Copy', copied: 'Copied' },
  showLabel = false,
  ...props
}: ButtonProps & {
  value: string
  labels?: { copy: string; copied: string }
  /** The words beside the icon ("Copy", then "Copied"), for a button that says what it does (P4). */
  showLabel?: boolean
}) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timeout)
  }, [copied])

  return (
    <>
      <Button
        data-slot="code-block-copy-button"
        data-copied={copied || undefined}
        variant={variant}
        size={size}
        aria-label={copied ? labels.copied : labels.copy}
        className={className}
        onClick={(...args: Parameters<NonNullable<ButtonProps['onClick']>>) => {
          onClick?.(...args)
          navigator.clipboard
            ?.writeText(value)
            .then(() => setCopied(true))
            .catch(() => {})
        }}
        {...props}
      >
        {/* After Keyframery's: both icons share one cell; the one shown springs in from half its size out of a 2px blur
            (420ms, bounce), the other fades away quickly (160ms). */}
        <span className="grid [&>*]:[grid-area:1/1] [&>*]:[transition:opacity_calc(160ms*var(--motion-speed))_var(--ease-out),scale_calc(160ms*var(--motion-speed))_var(--ease-out),filter_calc(160ms*var(--motion-speed))_var(--ease-out)] [&>[data-shown]]:[transition:opacity_calc(420ms*var(--motion-speed))_var(--ease-bounce),scale_calc(420ms*var(--motion-speed))_var(--ease-bounce),filter_calc(420ms*var(--motion-speed))_var(--ease-bounce)] [&>:not([data-shown])]:opacity-0 [&>:not([data-shown])]:scale-50 [&>:not([data-shown])]:blur-[2px] motion-reduce:[&>*]:transition-none!">
          <span className="inline-grid" data-shown={copied ? undefined : ''}>
            <Icon name="copy" />
          </span>
          <span className="inline-grid" data-shown={copied ? '' : undefined}>
            <Icon name="check" />
          </span>
        </span>
        {showLabel && (copied ? labels.copied : labels.copy)}
      </Button>
      <span aria-live="polite" className="sr-only">
        {copied ? labels.copied : ''}
      </span>
    </>
  )
}

/**
 * The code itself, focusable so it scrolls from the keyboard. `wrap` wraps long
 * lines, `lineNumbers` numbers a string's lines from `startLine`. `lineNumbers="split"`
 * is a diff as in a pull request: two columns, the old line's number and the new
 * one's, given on each `CodeBlockLine` (`oldNumber`, `newNumber`).
 */
function CodeBlockContent({
  wrap = false,
  lineNumbers = false,
  startLine = 1,
  className,
  children,
  ...props
}: ComponentProps<'pre'> & { wrap?: boolean; lineNumbers?: boolean | 'split'; startLine?: number }) {
  let body: ReactNode = children
  if (lineNumbers === true && typeof children === 'string') {
    body = children
      .replace(/\n$/, '')
      .split('\n')
      .map((line, index) => <CodeBlockLine key={index}>{line}</CodeBlockLine>)
  }
  return (
    <pre
      data-slot="code-block-content"
      data-wrap={wrap || undefined}
      data-numbered={lineNumbers === 'split' ? 'split' : lineNumbers ? 'line' : undefined}
      dir="ltr"
      tabIndex={0}
      className={cn(
        // A container for its notes: they span the visible width, not the code's scrolled one.
        '@container/code c-code-block-content min-w-0 min-h-0 m-0 p-3 [[data-size=sm]>&]:p-2.5 overflow-auto outline-none font-[family-name:var(--font-mono)] leading-[1.6] text-start [scrollbar-width:thin] [scrollbar-color:var(--scroll-thumb)_transparent]',
        '[.c-code-block:has(>.c-code-block-header)>&]:pt-2 [.c-code-block:has(>.c-code-block-footer)>&]:pb-2 data-wrap:whitespace-pre-wrap data-wrap:[overflow-wrap:anywhere]',
        className,
      )}
      {...props}
    >
      {/* The line numbers count from startLine. */}
      <code
        data-slot="code-block-code"
        style={{ '--code-start': startLine - 1 } as CSSProperties}
        className="[counter-reset:line_var(--code-start)] grid content-start min-w-max [font:inherit] [[data-numbered=line]>&]:grid-cols-[auto_1fr] [[data-numbered=split]>&]:grid-cols-[auto_auto_1fr] [[data-wrap]>&]:min-w-0">
        {body}
      </code>
    </pre>
  )
}

/**
 * One line, marked `added`, `removed` or `highlighted` in a diff, or `error` for what a program wrote to stderr. In a split diff it takes `oldNumber` and
 * `newNumber` (an added line has only the new, a removed one only the old). `action` is a control for the line,
 * like adding a note there: it shows over the numbers on hover or focus.
 */
function CodeBlockLine({
  variant = 'default',
  oldNumber,
  newNumber,
  action,
  className,
  children,
  ...props
}: ComponentProps<'span'> & { variant?: 'default' | 'added' | 'removed' | 'highlighted' | 'error'; oldNumber?: number; newNumber?: number; action?: ReactNode }) {
  const split = oldNumber !== undefined || newNumber !== undefined
  // A number is for the eye: not read out with the code, not selected, not copied.
  const number = (side: 'old' | 'new', value: number | undefined) => (
    <span
      data-slot="code-block-line-number"
      data-side={side}
      aria-hidden="true"
      className="min-w-[1.5rem] text-end text-muted-foreground select-none [transition:color_calc(200ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none"
    >
      {value ?? ''}
    </span>
  )
  // An empty line holds a newline, so copying a selection keeps blank lines.
  const empty = children === undefined || children === null || children === '' || (Array.isArray(children) && children.length === 0)
  return (
    <span data-slot="code-block-line" data-variant={variant} className={cn(
        'group/line',
        // After Keyframery's: the lines slide in from 10px before them out of a 3px blur, 460ms on the glide curve,
        // the first 60ms after the block shows and each 18ms after the one above.
        '[--kit-rise-blur:3px] [--kit-rise-x:-10px] [--kit-rise-y:0px] animate-[kit-rise_calc(460ms*var(--motion-speed))_var(--ease-glide)_backwards] [animation-delay:calc((60ms+(min(sibling-index(),16)-1)*18ms)*var(--motion-speed))] motion-reduce:animate-none!',
        'relative block -mx-3 px-3 [[data-size=sm]_&]:-mx-2.5 [[data-size=sm]_&]:px-2.5',
        '[[data-numbered=line]_&]:grid [[data-numbered=line]_&]:col-span-2 [[data-numbered=line]_&]:grid-cols-subgrid [[data-numbered=line]_&]:gap-x-3 [[data-numbered=line]_&]:[counter-increment:line]',
        '[[data-numbered=line]_&]:before:content-[counter(line)] [[data-numbered=line]_&]:before:min-w-[1.5rem] [[data-numbered=line]_&]:before:text-muted-foreground [[data-numbered=line]_&]:before:text-end [[data-numbered=line]_&]:before:select-none',
        // The number of the line under the pointer comes up to the text colour (200ms), as Keyframery's.
        '[[data-numbered=line]_&]:before:[transition:color_calc(200ms*var(--motion-speed))_var(--ease-out)] [[data-numbered=line]_&]:hover:before:text-foreground motion-reduce:before:transition-none',
        // A split diff: the old and new numbers, then the code, on the block's three columns.
        '[[data-numbered=split]_&]:grid [[data-numbered=split]_&]:col-span-3 [[data-numbered=split]_&]:grid-cols-subgrid [[data-numbered=split]_&]:gap-x-3 [[data-numbered=split]_&]:hover:[&>[data-slot=code-block-line-number]]:text-foreground',
        'after:absolute after:top-0 after:start-1 after:text-muted-foreground after:select-none',
        "data-[variant=added]:bg-selected data-[variant=highlighted]:bg-selected data-[variant=added]:after:content-['+']",
        "data-[variant=removed]:bg-(--destructive-soft) data-[variant=removed]:after:content-['−'] data-[variant=removed]:after:text-(--destructive)",
        'data-[variant=error]:text-(--destructive)',
        // tone="status": a diff against a reference, where an added line is earned, in the success tone.
        "[[data-tone=status]_&]:data-[variant=added]:bg-(--success-soft) [[data-tone=status]_&]:data-[variant=added]:after:text-(--success)",
        className,
      )} {...props}>
      {split && number('old', oldNumber)}
      {split && number('new', newNumber)}
      {action && (
        // Over the numbers, shown when the line is hovered or holds the focus; never part of the copied code.
        <span data-slot="code-block-line-action" className="absolute top-1/2 start-0.5 z-1 -translate-y-1/2 select-none opacity-0 group-hover/line:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100 [transition:opacity_calc(150ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none">
          {action}
        </span>
      )}
      <span data-slot="code-block-line-content">{empty ? '\n' : children}</span>
    </span>
  )
}

/**
 * A row between two lines that isn't code: a note, its replies, a field to write one. It spans the whole block,
 * isn't a line (the numbering goes on past it) and stays out of the code's selection and copy.
 */
function CodeBlockAnnotation({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block-annotation"
      className={cn(
        // As wide as the block shows (not as the code's longest line) and still while the code scrolls sideways.
        'sticky start-0 col-span-full w-[100cqw] my-1 px-3 py-2 rounded-[var(--radius-sm)] border border-border-muted bg-(--page) text-foreground text-sm font-[family-name:var(--font-sans)] leading-normal whitespace-normal select-none',
        className,
      )}
      {...props}
    />
  )
}

/** A row under the code, like an exit code or a line count. */
function CodeBlockFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="code-block-footer" className={cn('c-code-block-footer', barClass, 'pb-3 [[data-size=sm]>&]:pb-2.5', className)} {...props} />
}

export {
  CodeBlock,
  CodeBlockActions,
  CodeBlockAnnotation,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFooter,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
}
