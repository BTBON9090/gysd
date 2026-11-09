import { ref, watch, nextTick, onBeforeUnmount, type Ref } from 'vue'
import '@/styles/fitting-tags.css'

/** Keep as many complete tags as fit, leaving room for the remaining-count tag. */
export function fittingTagCount(widths: number[], available: number, collapsedWidth = 46, gap = 6) {
  const total = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, widths.length - 1) * gap
  if (total <= available) return Math.max(1, widths.length)
  let used = 0
  let count = 0
  for (const width of widths) {
    if (used + width + gap + collapsedWidth > available) break
    used += width + gap
    count++
  }
  return Math.max(1, count)
}

export function useFittingTags(host: Ref<HTMLElement | null>, labels: () => string[]) {
  const limit = ref(1)
  let observer: ResizeObserver | undefined
  const measure = () => {
    const control = host.value?.querySelector<HTMLElement>('.fitting-tags')
    if (!control || !control.clientWidth) return
    const row = control.querySelector<HTMLElement>('.el-cascader__tags, .el-select__selection')
    const tag = control.querySelector<HTMLElement>('.el-tag__content') || control
    const context = document.createElement('canvas').getContext('2d')
    if (!context) return
    const font = getComputedStyle(tag)
    context.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`
    const rowStyle = row && getComputedStyle(row)
    const gap = rowStyle ? parseFloat(rowStyle.columnGap) || 6 : 6
    // Measure the actual selection row, not a parent section that may also contain buttons.
    const rowWidth = row ? row.clientWidth - parseFloat(rowStyle!.paddingLeft) - parseFloat(rowStyle!.paddingRight) : control.clientWidth - 38
    const search = control.querySelector<HTMLElement>('.el-cascader__search-input, .el-select__input')
    const searchStyle = search && getComputedStyle(search)
    const searchWidth = searchStyle ? Math.max(20, parseFloat(searchStyle.minWidth) || 0) + (parseFloat(searchStyle.marginLeft) || 0) + (parseFloat(searchStyle.marginRight) || 0) + gap : 0
    const available = Math.max(0, rowWidth - searchWidth)
    const selectedLabels = labels()
    const collapsedWidth = Math.ceil(context.measureText(`+ ${selectedLabels.length}`).width) + 22
    const maxTagWidth = Math.min(210, Math.max(40, available - (selectedLabels.length > 1 ? collapsedWidth + gap : 0)))
    control.style.setProperty('--fitting-tag-max-width', `${maxTagWidth}px`)
    const widths = selectedLabels.map(label => Math.min(maxTagWidth, Math.ceil(context.measureText(label).width) + 34))
    limit.value = fittingTagCount(widths, available, collapsedWidth, gap)
  }
  watch([host, labels], async () => {
    await nextTick()
    observer?.disconnect()
    measure()
    if (host.value) {
      observer = new ResizeObserver(measure)
      observer.observe(host.value)
      const control = host.value.querySelector<HTMLElement>('.fitting-tags')
      if (control) observer.observe(control)
    }
  }, { immediate: true, deep: true })
  onBeforeUnmount(() => observer?.disconnect())
  return limit
}
