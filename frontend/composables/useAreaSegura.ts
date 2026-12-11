/** Recuos da área segura do aparelho (notch, Dynamic Island, indicador de início), em pixels. */
export function useAreaSegura() {
  const topo = ref(0)
  const base = ref(0)

  function medir() {
    // O CSS é o único que resolve env(); uma sonda invisível entrega o valor em px.
    const sonda = document.createElement('div')
    sonda.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)'
    document.body.appendChild(sonda)
    const estilo = window.getComputedStyle(sonda)
    topo.value = Number.parseFloat(estilo.paddingTop) || 0
    base.value = Number.parseFloat(estilo.paddingBottom) || 0
    sonda.remove()
  }

  onMounted(() => {
    medir()
    window.addEventListener('orientationchange', medir)
    window.addEventListener('resize', medir)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('orientationchange', medir)
    window.removeEventListener('resize', medir)
  })

  return { topo, base }
}
