'use client'

import {
  FileInput as FileInputPrimitive,
  FileInputDropzone as FileInputDropzonePrimitive,
  FileInputItem as FileInputItemPrimitive,
  FileInputItemRemove as FileInputItemRemovePrimitive,
  FileInputList as FileInputListPrimitive,
  FileInputTrigger as FileInputTriggerPrimitive,
  formatFileSize,
} from '@ui-sdk/react/file-input'
import { createContext, use, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { buttonClass, type ButtonSize, type ButtonVariant } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

type WithClassName<P> = Omit<P, 'className'> & { className?: string }

const FilesContext = createContext<readonly File[] | null>(null)

type FileInputProps = WithClassName<ComponentProps<typeof FileInputPrimitive>>

/**
 * Holds the files someone chooses, drops or pastes, checks them against
 * `accept`, `maxFiles`, `maxSize`…, and submits them with a form when it has a
 * `name`. Wraps ui-sdk's File Input.
 *
 * An agent reads the files and can remove one or clear them all, like the
 * remove buttons do; choosing files from disk stays with the person, so an
 * agent's request to add files is canceled.
 */
function FileInput({ className, children, onValueChange, ...props }: FileInputProps) {
  return (
    <FileInputPrimitive
      className={cn(
        // A trigger with the chosen file's name beside it, the most common upload field, sits in a row.
        'grid min-w-0 gap-3 data-disabled:cursor-not-allowed has-[>.c-file-input-value]:flex has-[>.c-file-input-value]:flex-wrap has-[>.c-file-input-value]:items-center',
        className,
      )}
      onValueChange={(value, details) => {
        if (details.source === 'agent' && details.added.length > 0) {
          details.cancel()
          return
        }
        onValueChange?.(value, details)
      }}
      {...props}
    >
      {(state) => (
        <FilesContext value={state.value}>
          {typeof children === 'function' ? children(state) : children}
        </FilesContext>
      )}
    </FileInputPrimitive>
  )
}

type FileInputTriggerProps = WithClassName<ComponentProps<typeof FileInputTriggerPrimitive>> & {
  variant?: ButtonVariant
  size?: ButtonSize
}

/** Opens the system file picker. Styled as a Button (`outline` by default); inside a Field, the field's label names it. */
function FileInputTrigger({
  className,
  variant = 'outline',
  size = 'default',
  ...props
}: FileInputTriggerProps) {
  return (
    <FileInputTriggerPrimitive
      className={buttonClass({ variant, size, className: cn('data-invalid:border-(--destructive) aria-invalid:border-(--destructive)', className) })}
      {...props}
    />
  )
}

/** Takes dropped and pasted files. Keep a `FileInputTrigger` inside it for keyboard and screen reader users. */
function FileInputDropzone({
  className,
  size = 'default',
  ...props
}: WithClassName<ComponentProps<typeof FileInputDropzonePrimitive>> & {
  /** How much room it keeps around its content: `default` 24px, `sm` 16px, `xs` 8px (a zone that holds a message box). */
  size?: 'default' | 'sm' | 'xs'
}) {
  return (
    <FileInputDropzonePrimitive
      className={cn(
        'group/drop grid justify-items-center gap-(--space-8) border border-dashed border-border rounded-surface bg-transparent text-center text-muted-foreground text-sm leading-label',
        '[&>svg]:size-6 [&>svg]:text-(--icon) [&>svg]:[--icon-size:24px] data-disabled:opacity-40',
        'not-data-disabled:not-data-dragging:hover:border-muted-foreground',
        // After Keyframery's: files over it turn the dashed edge into a solid one in the accent, tint the zone, and ring
        // it (3px) over a soft shadow; its icon takes the accent too.
        'data-dragging:not-data-drag-reject:border-(--brand) data-dragging:border-solid data-drag-reject:border-(--destructive) data-dragging:not-data-drag-reject:[&>svg]:text-(--brand)',
        'not-data-[variant=overlay]:data-dragging:not-data-drag-reject:bg-[color-mix(in_srgb,var(--brand)_7%,transparent)] not-data-[variant=overlay]:data-drag-reject:bg-(--destructive-soft)',
        'not-data-[variant=overlay]:data-dragging:not-data-drag-reject:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_15%,transparent),0_10px_28px_-12px_rgb(0_0_0/0.25)] not-data-[variant=overlay]:data-drag-reject:shadow-[0_0_0_3px_color-mix(in_srgb,var(--destructive)_15%,transparent)]',
        // A page-wide zone shows only while files are over the window.
        'data-[variant=overlay]:pointer-events-none data-[variant=overlay]:fixed data-[variant=overlay]:inset-(--space-16) data-[variant=overlay]:z-50 data-[variant=overlay]:place-content-center data-[variant=overlay]:bg-overlay data-[variant=overlay]:text-foreground data-[variant=overlay]:not-data-dragging:hidden',
        // After Keyframery's: with files over it the zone lifts 6px and grows to 1.02 (460ms on the glide curve) and
        // its icon jumps 8px and grows to 1.1 (480ms on the bounce curve); colours change in 150ms.
        '[transition:translate_calc(460ms*var(--motion-speed))_var(--ease-glide),scale_calc(460ms*var(--motion-speed))_var(--ease-glide),border-color_calc(150ms*var(--motion-speed))_var(--ease-out),background-color_calc(150ms*var(--motion-speed))_var(--ease-out),box-shadow_calc(200ms*var(--motion-speed))_var(--ease-out)] motion-reduce:transition-none!',
        'not-data-[variant=overlay]:data-dragging:-translate-y-1.5 not-data-[variant=overlay]:data-dragging:scale-[1.02]',
        '[&>svg]:[transition:translate_calc(480ms*var(--motion-speed))_var(--ease-bounce),scale_calc(480ms*var(--motion-speed))_var(--ease-bounce),color_calc(150ms*var(--motion-speed))_var(--ease-out)] motion-reduce:[&>svg]:transition-none!',
        'not-data-[variant=overlay]:data-dragging:[&>svg]:-translate-y-2 not-data-[variant=overlay]:data-dragging:[&>svg]:scale-110',
        size === 'xs' ? 'p-(--space-8)' : size === 'sm' ? 'p-(--space-16)' : 'p-(--space-24)',
        className,
      )}
      {...props}
    />
  )
}

/** The chosen files, one `FileInputItem` each. Name it with `aria-label`. */
function FileInputList({
  className,
  children,
  ...props
}: WithClassName<ComponentProps<typeof FileInputListPrimitive>>) {
  return (
    <FileInputListPrimitive className={cn('grid min-w-0 gap-(--space-8) empty:hidden', className)} {...props}>
      {children ?? <FileInputItem />}
    </FileInputListPrimitive>
  )
}

/** One file. With no children it shows an icon, the name, the size and a remove button. */
function FileInputItem({
  className,
  children,
  tile = false,
  ...props
}: WithClassName<ComponentProps<typeof FileInputItemPrimitive>> & {
  /** A square tile with no padding, for a file shown as its own picture. */
  tile?: boolean
}) {
  return (
    <FileInputItemPrimitive className={cn(
        'flex min-h-(--item-height) min-w-0 items-center gap-(--space-8) py-1.5 pr-1.5 pl-3 border border-halo rounded-[var(--radius-sm)] bg-(--card) text-foreground text-sm leading-label',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ring)',
        // After Keyframery's: the files come in one after another, rising 8px out of a 4px blur, 420ms on the glide
        // curve, 32ms apart. Files added later join the end of the list: no more than 96ms late.
        'transition-[opacity,translate,filter] duration-[calc(420ms*var(--motion-speed))] ease-glide [transition-delay:calc((min(sibling-index(),4)-1)*32ms*var(--motion-speed))]',
        'starting:translate-y-2 starting:opacity-0 starting:blur-[4px] motion-reduce:transition-none',
        tile && 'relative block aspect-square min-h-0 overflow-hidden p-0',
        className,
      )} {...props}>
      {children ??
        (({ file }) => (
          <>
            {fileIcon}
            <span data-slot="file-input-item-name" className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
              {file.name}
            </span>{' '}
            <span data-slot="file-input-item-size" className="flex-none text-muted-foreground tabular-nums">
              {formatFileSize(file.size)}
            </span>
            <FileInputItemRemove />
          </>
        ))}
    </FileInputItemPrimitive>
  )
}

/** Removes its item's file. ui-sdk names it "Remove <file name>"; it shows a cross by default. */
function FileInputItemRemove({
  className,
  children,
  raised = false,
  ...props
}: WithClassName<ComponentProps<typeof FileInputItemRemovePrimitive>> & {
  /** On a solid surface with a shadow, to stay readable over a picture. */
  raised?: boolean
}) {
  return (
    <FileInputItemRemovePrimitive
      className={cn(
        'inline-flex size-7 flex-none cursor-pointer items-center justify-center p-0 border-0 rounded-pill bg-transparent text-muted-foreground [&_svg]:size-4 [&_svg]:[--icon-size:16px]',
        'not-data-disabled:hover:bg-accent not-data-disabled:hover:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40',
        'transition-[background-color,color] duration-[calc(150ms*var(--motion-speed))] ease-out motion-reduce:transition-none',
        raised && 'bg-popover shadow-popup',
        className,
      )}
      {...props}
    >
      {children ?? crossIcon}
    </FileInputItemRemovePrimitive>
  )
}

type FileInputValueProps = ComponentProps<'span'> & {
  /** What it says while no file is chosen. */
  placeholder?: ReactNode
}

/** The chosen file's name (or names, joined), beside a trigger; `placeholder` while there's none. */
function FileInputValue({
  className,
  placeholder = 'No file chosen',
  children,
  ...props
}: FileInputValueProps) {
  const files = use(FilesContext) ?? []
  const empty = files.length === 0
  return (
    <span
      data-slot="file-input-value"
      data-placeholder={empty ? '' : undefined}
      className={cn(
        // Text in the page, not an input's placeholder: it needs the readable secondary colour.
        'c-file-input-value min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-foreground text-sm leading-label data-placeholder:text-muted-foreground',
        className,
      )}
      {...props}
    >
      {children ?? (empty ? placeholder : files.map((file) => file.name).join(', '))}
    </span>
  )
}

const fileIcon = <Icon name="file" className="size-4 flex-none text-(--icon) [--icon-size:16px]" />

const crossIcon = <Icon name="x" />

export {
  createFileInputController,
  formatFileSize,
  relativePath,
} from '@ui-sdk/react/file-input'
export type {
  FileInputController,
  FileInputValueChangeDetails,
  FileRejection,
} from '@ui-sdk/react/file-input'
export {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  FileInputValue,
}
export type { FileInputProps, FileInputTriggerProps, FileInputValueProps }
