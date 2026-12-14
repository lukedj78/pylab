'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

/**
 * False on the first paint and true a moment later, for a `data-settled` attribute: an animation that runs 0s until
 * then and its real length after plays on a change, not on load. An animated custom property (--kit-settled) can't do
 * this: Chrome drops any animation declaration that reads one.
 */
function useSettled(delay = 700) {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), delay)
    return () => clearTimeout(timer)
  }, [delay])
  return settled
}

const never = () => () => {}

/**
 * True for a part mounted once the page has been up a moment (`delay` ms since it started to load), false for one that
 * came with the page or its hydration: an entrance gated on it plays when something is added, not on load.
 */
function usePageSettled(delay = 700) {
  return useSyncExternalStore(never, () => performance.now() > delay, () => false)
}

export { usePageSettled, useSettled }
