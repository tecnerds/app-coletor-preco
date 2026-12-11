import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'

function simularAreaSegura(topo: string, base: string) {
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({ paddingTop: topo, paddingBottom: base } as CSSStyleDeclaration)
}

async function montar() {
  let area!: ReturnType<typeof useAreaSegura>
  const Componente = defineComponent({
    setup() {
      area = useAreaSegura()
      return () => h('div')
    },
  })
  const wrapper = await mountSuspended(Componente)
  return { area, wrapper }
}

describe('useAreaSegura', () => {
  afterEach(() => vi.restoreAllMocks())

  it('mede os recuos de topo e de base em pixels ao montar', async () => {
    simularAreaSegura('59px', '34px')
    const { area } = await montar()
    expect([area.topo.value, area.base.value]).toEqual([59, 34])
  })

  it('sem safe-area (valor vazio ou inválido) fica em zero', async () => {
    simularAreaSegura('', 'abc')
    const { area } = await montar()
    expect([area.topo.value, area.base.value]).toEqual([0, 0])
  })

  it('mede de novo ao girar a tela', async () => {
    simularAreaSegura('59px', '34px')
    const { area } = await montar()
    simularAreaSegura('0px', '21px')
    window.dispatchEvent(new Event('orientationchange'))
    expect([area.topo.value, area.base.value]).toEqual([0, 21])
  })

  it('remove o ouvinte ao desmontar', async () => {
    simularAreaSegura('59px', '34px')
    const { area, wrapper } = await montar()
    wrapper.unmount()
    simularAreaSegura('1px', '2px')
    window.dispatchEvent(new Event('orientationchange'))
    expect([area.topo.value, area.base.value]).toEqual([59, 34])
  })
})
