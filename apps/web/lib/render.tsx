import type { RenderProp } from '@ui-sdk/react/primitive'
import { cloneElement, createElement, isValidElement } from 'react'
import { cn } from '@/lib/cn'

/**
 * Renders `tag` with `props`, or what `render` makes of them, the way shadcn's `render` prop (ui-sdk's
 * `RenderProp`, in place of `asChild`) swaps the element:
 * - an element, `<Item render={<a href="/settings" />}>`: the props are merged in; the element's own props win,
 *   class names join, and its children replace the part's;
 * - a function, `<Item render={(props) => <Link {...props} href="/settings" />}>`: it gets the part's props and
 *   returns the element.
 */
function renderAs(
  tag: string,
  render: RenderProp | undefined,
  props: Record<string, unknown> & { className?: string },
) {
  if (typeof render === 'function') return render(props, {})
  if (render && isValidElement(render)) {
    const own = render.props as Record<string, unknown> & { className?: string }
    return cloneElement(render, {
      ...props,
      ...own,
      className: cn(props.className, own.className),
      children: own.children ?? props.children,
    } as Record<string, unknown>)
  }
  return createElement(tag, props)
}

export { renderAs }
export type { RenderProp }
