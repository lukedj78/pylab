import { createCn } from 'cn/config'

const cn = createCn({
  extend: {
    theme: {
      color: [
        'page', 'background', 'foreground', 'card', 'popover', 'overlay', 'header', 'muted-foreground', 'subtle-foreground',
        'link', 'icon', 'border', 'border-muted', 'halo', 'ring', 'brand', 'brand-foreground', 'brand-soft', 'primary',
        'primary-foreground', 'destructive', 'destructive-foreground', 'destructive-soft', 'success', 'success-foreground',
        'success-soft', 'warning', 'warning-foreground', 'warning-soft', 'info', 'info-foreground', 'info-soft', 'violet', 'violet-foreground', 'violet-soft', 'accent', 'selected', 'selected-foreground', 'active',
        'active-foreground', 'highlight', 'highlight-foreground', 'checked', 'checked-foreground', 'track', 'track-border',
        'chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5',
      ],
      text: ['caption', 'sm', 'body', 'subheading', 'heading-sm', 'heading', 'heading-lg', 'display'],
      radius: ['pill', 'input', 'surface', 'feature', 'sm', 'check', 'day'],
      shadow: ['popup', 'glow', 'brand'],
      leading: ['body', 'label', 'display'],
      tracking: ['body', 'label', 'display', 'eyebrow', 'credit'],
      'font-weight': ['regular', 'control', 'label', 'heading', 'display'],
      font: ['sans', 'display', 'mono', 'eyebrow', 'credit'],
      ease: ['kit', 'out', 'glide', 'bounce'],
      blur: ['backdrop'],
    },
  },
})

export { cn }
