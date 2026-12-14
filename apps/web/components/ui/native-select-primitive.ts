import { createChange, definePrimitive } from '@ui-sdk/core'

type NativeSelectState = { value: string; disabled: boolean }

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()

const nativeSelect = definePrimitive({
  name: 'native-select',
  options: {},
  // Controlled, so the agent's snapshot reports it like a value.
  controlled: ['value'],
  state: (_options: object): NativeSelectState => ({ value: '', disabled: false }),
  api: (context) => {
    const change = createChange(context)
    let select: HTMLSelectElement | null = null
    // The options a person can pick: not disabled, and not the empty placeholder.
    const choices = () => (select ? [...select.options].filter((option) => !option.disabled && option.value !== '') : [])
    return {
      /** Picks an option by its value or its label, as choosing it in the list does. */
      setValue(wanted: string) {
        if (!select || select.disabled) throw new Error('This select is disabled.')
        const option =
          choices().find((candidate) => candidate.value === wanted) ??
          choices().find((candidate) => normalize(candidate.label) === normalize(wanted))
        if (!option) {
          throw new Error(`No option "${wanted}". The options: ${choices().map((candidate) => candidate.label).join(', ')}.`)
        }
        // React tracks a select's value through its own setter, so set it the way a choice does.
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, option.value)
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      },
      items: () => choices().map((option) => ({ value: option.value, label: option.label })),
      bind(el: HTMLSelectElement) {
        select = el
        context.store.set({ value: el.value, disabled: el.disabled })
        const changed = (event: Event) => change('value', el.value, { reason: 'select-change', event })
        el.addEventListener('change', changed)
        return () => {
          el.removeEventListener('change', changed)
          if (select === el) select = null
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      focus: 'native',
      state: (state) => ({ value: state.value, disabled: state.disabled }),
      bind: (el, { api }) => api.bind(el as HTMLSelectElement),
    }),
  }),
  agent: {
    actions: ['setValue'],
    items: (api) => api.items(),
  },
})

export { nativeSelect }
