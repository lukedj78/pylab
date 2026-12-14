'use client'

import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { python } from '@codemirror/lang-python'
import { bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { Compartment, EditorSelection, EditorState, Prec, RangeSet, StateEffect, StateField, type Extension } from '@codemirror/state'
import {
  Decoration,
  drawSelection,
  EditorView,
  gutterLineClass,
  GutterMarker,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as placeholderText,
} from '@codemirror/view'
import { classHighlighter } from '@lezer/highlight'
import { createParts } from '@ui-sdk/react/primitive'
import { useEffect, useEffectEvent, useId, useImperativeHandle, useMemo, useRef, useState, type ComponentProps, type ReactElement, type ReactNode, type Ref } from 'react'
import { cn } from '@/lib/cn'
import { codeEditorAgent, type CodeEditorEdits, type CodeEditorReport } from '@/components/ui/code-editor-primitive'

const AgentRoot = createParts(codeEditorAgent, { root: 'div' }).Root as unknown as (
  props: ComponentProps<'div'> & Record<string, unknown>,
) => ReactElement

/** What a page can do with the editor from outside: move the cursor to a traceback's line, read or replace the code. */
type CodeEditorHandle = {
  focus: () => void
  /** Puts the cursor at the start of a line (1-based), scrolls to it and focuses the editor. */
  goToLine: (line: number) => void
  getValue: () => string
  setValue: (value: string) => void
}

type CodeEditorLabels = {
  /** Read out with the editor, after its name: how Tab behaves and how to leave. */
  keys: string
  /** Read out when a paste is refused (`allowPaste={false}`). */
  pasteBlocked: string
}

const defaultLabels: CodeEditorLabels = {
  keys: 'Tab indents. To leave the editor, press Escape, then Tab. Command or Control and Enter runs the code.',
  pasteBlocked: 'Pasting is turned off here.',
}

type CodeEditorProps = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange' | 'ref'> & {
  value?: string
  defaultValue?: string
  /** Every edit, with who made it (`details.source` is `"agent"` for an agent's). */
  onValueChange?: (value: string, details: { reason: string; source?: string; cancel: () => void }) => void
  /** `python` (the default) colours Python; `plain` colours nothing. More languages: pass them in `extensions`. */
  language?: 'python' | 'plain'
  /** Shown, and focusable, but not editable: a solution, a past attempt. */
  readOnly?: boolean
  /** Not editable and not focusable, dimmed: while the code runs or before the exercise opens. */
  disabled?: boolean
  /** `false` refuses paste and drop, as an exam does; `onPasteBlocked` hears each refusal. */
  allowPaste?: boolean
  onPasteBlocked?: () => void
  /** The 1-based line a traceback points to: its number and its row turn to the danger tone. */
  errorLine?: number | null
  /** Command or Control and Enter. */
  onRun?: () => void
  placeholder?: string
  /** Lines of height before it scrolls; it grows to them from `minLines`. */
  minLines?: number
  maxLines?: number
  /** The file's name, in a row above the code. */
  title?: ReactNode
  /** Under the code, inside its frame: a `RunBar`. */
  children?: ReactNode
  /** More CodeMirror extensions, after the kit's. */
  extensions?: Extension[]
  labels?: Partial<CodeEditorLabels>
  ref?: Ref<CodeEditorHandle>
}

const setErrorLine = StateEffect.define<number | null>()

class ErrorMarker extends GutterMarker {
  override elementClass = 'cm-error-gutter'
}
const errorMarker = new ErrorMarker()

const lineStart = (state: EditorState, line: number | null) =>
  line !== null && Number.isInteger(line) && line >= 1 && line <= state.doc.lines ? state.doc.line(line).from : null

const errorLineField = StateField.define<number | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(setErrorLine)) return effect.value
    return value
  },
  provide: (field) => [
    EditorView.decorations.compute([field, 'doc'], (state) => {
      const from = lineStart(state, state.field(field))
      return from === null ? Decoration.none : Decoration.set([Decoration.line({ class: 'cm-error-line' }).range(from)])
    }),
    gutterLineClass.compute([field, 'doc'], (state) => {
      const from = lineStart(state, state.field(field))
      return from === null ? RangeSet.empty : RangeSet.of([errorMarker.range(from)])
    }),
  ],
})

const accessOf = (readOnly: boolean, disabled: boolean) => [EditorState.readOnly.of(readOnly || disabled), EditorView.editable.of(!disabled)]

const replaceAll = (view: EditorView | null, next: string, userEvent?: string) =>
  view?.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next }, userEvent })

// The design's tokens, read as Tailwind classes on the root: CodeMirror's own parts are reached by their classes.
const surfaceClass = [
  'c-code-editor relative flex min-w-0 w-full flex-col overflow-hidden border border-halo rounded-(--radius-surface) bg-(--card) text-foreground',
  'font-[family-name:var(--font-mono)] text-sm leading-[1.6] tracking-[0]',
  'not-data-disabled:has-[.cm-content:focus-visible]:border-(--brand) has-[.cm-editor.cm-focused]:outline-2 has-[.cm-editor.cm-focused]:outline-offset-2 has-[.cm-editor.cm-focused]:outline-(--ring)',
  'data-disabled:[&>[data-slot=code-editor-host]]:opacity-40 data-disabled:cursor-not-allowed data-readonly:[background:var(--page)]',
  '[&_.cm-editor]:outline-none! [&_.cm-editor]:bg-transparent [&_.cm-scroller]:font-[inherit] [&_.cm-scroller]:leading-[inherit] [&_.cm-scroller]:[scrollbar-width:thin] [&_.cm-scroller]:[scrollbar-color:var(--scroll-thumb)_transparent]',
  '[&_.cm-content]:py-3 [&_.cm-content]:caret-(--foreground) [&_.cm-line]:px-3',
  '[&_.cm-gutters]:border-none! [&_.cm-gutters]:bg-transparent! [&_.cm-gutters]:text-(--subtle-foreground)! [&_.cm-gutters]:select-none',
  '[&_.cm-lineNumbers_.cm-gutterElement]:min-w-8 [&_.cm-lineNumbers_.cm-gutterElement]:ps-3 [&_.cm-lineNumbers_.cm-gutterElement]:pe-1 [&_.cm-lineNumbers_.cm-gutterElement]:tabular-nums',
  '[&_.cm-activeLine]:bg-transparent! [&_.cm-activeLineGutter]:bg-transparent! [&_.cm-focused_.cm-activeLine]:bg-(--brand-soft)! [&_.cm-focused_.cm-activeLineGutter]:bg-(--brand-soft)!',
  '[&_.cm-selectionBackground]:bg-(--selected)! [&_.cm-focused_.cm-selectionBackground]:bg-(--selected)! [&_.cm-cursor]:border-s-2 [&_.cm-cursor]:border-(--foreground)',
  '[&_.cm-matchingBracket]:bg-(--highlight) [&_.cm-matchingBracket]:text-(--highlight-foreground) [&_.cm-nonmatchingBracket]:text-(--destructive)',
  '[&_.cm-placeholder]:text-(--subtle-foreground)',
  // The line a traceback points to: its number in the danger tone and heavier, so it reads without colour too.
  '[&_.cm-error-gutter]:text-(--destructive)! [&_.cm-error-gutter]:font-label',
  // Syntax, from the status tones: keywords violet, strings success, numbers warning, comments subtle, names the ink.
  '[&_.tok-keyword]:text-(--violet) [&_.tok-keyword]:font-label [&_.tok-string]:text-(--success) [&_.tok-string2]:text-(--success) [&_.tok-number]:text-(--warning) [&_.tok-bool]:text-(--warning) [&_.tok-atom]:text-(--warning)',
  '[&_.tok-comment]:text-(--subtle-foreground) [&_.cm-activeLine_.tok-comment]:text-muted-foreground [&_.tok-variableName]:text-foreground [&_.tok-definition]:text-(--link) [&_.tok-propertyName]:text-foreground [&_.tok-className]:text-foreground',
  '[&_.tok-operator]:text-(--muted-foreground) [&_.tok-punctuation]:text-(--muted-foreground) [&_.tok-invalid]:text-(--destructive)',
].join(' ')

/**
 * Where people write code: CodeMirror 6 on the kit's tokens, Python by default. Line numbers, the active line on the
 * brand's soft tint, the line a traceback points to in the danger tone (`errorLine`), Command or Control and Enter
 * for `onRun`, `allowPaste={false}` for an exam. `title` names the file above the code; a `RunBar` as its child sits
 * under the code, inside the same frame. Tab indents; Escape then Tab leaves. An agent replaces, appends to
 * or empties the code through the group this renders, named like the editor (`aria-label`).
 */
function CodeEditor({
  value,
  defaultValue,
  onValueChange,
  language = 'python',
  readOnly = false,
  disabled = false,
  allowPaste = true,
  onPasteBlocked,
  errorLine = null,
  onRun,
  placeholder,
  minLines = 6,
  maxLines = 24,
  extensions,
  labels: labelsProp,
  title,
  children,
  className,
  style,
  ref,
  'aria-label': label,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  ...props
}: CodeEditorProps) {
  const labels = { ...defaultLabels, ...labelsProp }
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const reportRef = useRef<CodeEditorReport | null>(null)
  const liveRef = useRef<HTMLSpanElement>(null)
  const hintId = useId()
  const [compartments] = useState(() => ({ access: new Compartment(), language: new Compartment(), aria: new Compartment(), more: new Compartment() }))
  const [first] = useState(() => value ?? defaultValue ?? '')

  const ariaAttrs = useMemo(
    () => ({
      ...(label ? { 'aria-label': label } : {}),
      ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}),
      'aria-describedby': [hintId, describedBy].filter(Boolean).join(' '),
      ...(readOnly ? { 'aria-readonly': 'true' } : {}),
      ...(disabled ? { 'aria-disabled': 'true', tabindex: '-1' } : {}),
    }),
    [label, labelledBy, describedBy, hintId, readOnly, disabled],
  )

  const run = useEffectEvent(() => {
    if (!onRun) return false
    onRun()
    return true
  })
  const refusePaste = useEffectEvent((event: Event) => {
    if (allowPaste) return false
    event.preventDefault()
    onPasteBlocked?.()
    if (liveRef.current) liveRef.current.textContent = labels.pasteBlocked
    return true
  })
  // What the view starts with; every prop after that reaches it through its own effect below.
  const initial = useEffectEvent(() =>
    EditorState.create({
      doc: first,
      extensions: [
        Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => run() }])),
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        indentUnit.of('    '),
        EditorState.tabSize.of(4),
        syntaxHighlighting(classHighlighter),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.domEventHandlers({ paste: (event) => refusePaste(event), drop: (event) => refusePaste(event) }),
        errorLineField.init(() => errorLine),
        EditorView.theme({
          '&': { maxHeight: `calc(${maxLines} * 1.6em + 24px)` },
          '.cm-content, .cm-gutter': { minHeight: `calc(${minLines} * 1.6em + 24px)` },
        }),
        placeholder ? placeholderText(placeholder) : [],
        compartments.language.of(language === 'python' ? python() : []),
        compartments.access.of(accessOf(readOnly, disabled)),
        compartments.aria.of(EditorView.contentAttributes.of(ariaAttrs)),
        compartments.more.of(extensions ?? []),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          const agent = update.transactions.some((transaction) => transaction.isUserEvent('agent'))
          reportRef.current?.(update.state.doc.toString(), agent ? 'agent' : 'input-change')
        }),
      ],
    }),
  )

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const view = new EditorView({ parent: host, state: initial() })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: compartments.access.reconfigure(accessOf(readOnly, disabled)) })
  }, [compartments, readOnly, disabled])
  useEffect(() => {
    viewRef.current?.dispatch({ effects: compartments.aria.reconfigure(EditorView.contentAttributes.of(ariaAttrs)) })
  }, [compartments, ariaAttrs])
  useEffect(() => {
    viewRef.current?.dispatch({ effects: compartments.language.reconfigure(language === 'python' ? python() : []) })
  }, [compartments, language])
  useEffect(() => {
    viewRef.current?.dispatch({ effects: compartments.more.reconfigure(extensions ?? []) })
  }, [compartments, extensions])
  useEffect(() => {
    viewRef.current?.dispatch({ effects: setErrorLine.of(errorLine) })
  }, [errorLine])
  // A controlled value the doc doesn't hold yet (a reset, a refused edit) replaces it.
  useEffect(() => {
    const view = viewRef.current
    if (!view || value === undefined || value === view.state.doc.toString()) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
  }, [value])

  const [edits] = useState<CodeEditorEdits>(() => ({
    read: () => viewRef.current?.state.doc.toString() ?? first,
    replace: (next) => replaceAll(viewRef.current, next, 'agent'),
    append: (text) => {
      const view = viewRef.current
      if (!view) return
      const doc = view.state.doc
      const glue = doc.length && doc.line(doc.lines).length ? '\n' : ''
      view.dispatch({ changes: { from: doc.length, insert: glue + text }, userEvent: 'agent' })
    },
  }))
  const [connect] = useState(() => (report: CodeEditorReport) => {
    reportRef.current = report
  })

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    goToLine: (line) => {
      const view = viewRef.current
      if (!view) return
      const from = lineStart(view.state, line)
      if (from === null) return
      view.dispatch({ selection: EditorSelection.cursor(from), effects: EditorView.scrollIntoView(from, { y: 'center' }) })
      view.focus()
    },
    getValue: () => viewRef.current?.state.doc.toString() ?? first,
    setValue: (next) => replaceAll(viewRef.current, next),
  }))

  return (
    <AgentRoot
      aria-label={label}
      aria-labelledby={labelledBy}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      readOnly={readOnly}
      disabled={disabled}
      getEdits={() => edits}
      connect={connect}
      data-slot="code-editor"
      className={cn(surfaceClass, className)}
      style={style}
      {...props}
    >
      {title !== undefined && (
        <div data-slot="code-editor-title" className="px-3 py-2 border-b border-halo text-caption text-muted-foreground truncate">
          {title}
        </div>
      )}
      <div ref={hostRef} data-slot="code-editor-host" dir="ltr" className="min-h-0 min-w-0 flex-1 [&>.cm-editor]:h-full">
        {/* Until CodeMirror mounts (and on the server), the code as text, so the box doesn't jump. */}
        <pre aria-hidden="true" className="m-0 py-3 ps-14 pe-3 whitespace-pre [font:inherit] only:block not-only:hidden">
          {first || ' '}
        </pre>
      </div>
      <span id={hintId} className="sr-only">
        {labels.keys}
      </span>
      <span ref={liveRef} aria-live="polite" className="sr-only" />
      {children}
    </AgentRoot>
  )
}

export { CodeEditor }
export type { CodeEditorHandle, CodeEditorLabels, CodeEditorProps }
