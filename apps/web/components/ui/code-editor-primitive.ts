// What an agent can do with a Code Editor, the same things a person can: replace the code, type at the
// end, and empty it. The editor itself is CodeMirror's content-editable, which the bridge can't see, so
// the kit registers this group around it, named like the editor, and reports each edit with who made it.
import { createChange, definePrimitive } from '@ui-sdk/core'

type Report = (value: string, reason: string, event?: Event) => void

type CodeEditorEdits = {
  read: () => string
  replace: (value: string) => void
  append: (text: string) => void
}

type CodeEditorAgentOptions = {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string, details: unknown) => void
  getEdits?: () => CodeEditorEdits | null
  /** Hands the editor a way to report each change, with the event behind it. */
  connect?: (report: Report) => void
  readOnly?: boolean
  disabled?: boolean
}

type CodeEditorAgentState = { value: string; readOnly: boolean; disabled: boolean }

const codeEditorAgent = definePrimitive({
  name: 'code-editor',
  options: {
    value: 'string',
    defaultValue: 'string',
    onValueChange: 'callback',
    getEdits: 'action',
    connect: 'callback',
    readOnly: 'boolean',
    disabled: 'boolean',
  },
  controlled: ['value'],
  state: (options: CodeEditorAgentOptions): CodeEditorAgentState => ({
    value: options.value ?? options.defaultValue ?? '',
    readOnly: !!options.readOnly,
    disabled: !!options.disabled,
  }),
  sync: (options) => ({
    readOnly: !!options.readOnly,
    disabled: !!options.disabled,
    ...(options.value !== undefined ? { value: options.value } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const writable = () => {
      const edits = context.options().getEdits?.()
      const { readOnly, disabled } = context.store.get()
      if (!edits || readOnly || disabled) throw new Error('This editor is read-only now.')
      return edits
    }
    const report: Report = (value, reason, event) => {
      if (value !== context.store.get().value) change('value', value, { reason, event })
    }
    return {
      /** Replaces the whole code, as selecting it all and typing does. */
      setValue(value: string) {
        writable().replace(String(value))
        return true
      },
      /** Types text at the end of the code, on a new line when the last one isn't empty. */
      insert(text: string) {
        writable().append(String(text))
        return true
      },
      /** Empties the editor. */
      clear() {
        writable().replace('')
        return true
      },
      bindRoot() {
        context.store.set({ value: context.options().getEdits?.()?.read() ?? '' })
        context.options().connect?.(report)
        return () => {}
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: 'group',
      focus: { none: 'The editor inside takes focus; the group only names what an agent can do with it.' },
      state: (state) => ({ value: state.value, readOnly: state.readOnly, disabled: state.disabled }),
      attrs: (state) => ({
        'data-disabled': state.disabled ? '' : undefined,
        'data-readonly': state.readOnly ? '' : undefined,
      }),
      bind: (_el, { api }) => api.bindRoot(),
    }),
  }),
  agent: {
    actions: ['setValue', 'insert', 'clear'],
  },
})

export { codeEditorAgent }
export type { CodeEditorEdits, Report as CodeEditorReport }
