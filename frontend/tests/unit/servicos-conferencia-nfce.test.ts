import { describe, expect, it, vi } from 'vitest'
import { conferirRelatorioNfce } from '../../servicos/nfce'

describe('servicos/nfce: conferência com a planilha', () => {
  it('faz POST /lojas/:id/nfce/conferencia com o File cru e o Content-Type do Excel', async () => {
    const api = vi.fn().mockResolvedValue('resposta')
    const planilha = new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], 'relatorio.xls') // File.type vazio
    expect(await conferirRelatorioNfce(api as never, 3, planilha)).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/lojas/3/nfce/conferencia', {
      method: 'POST',
      body: planilha,
      headers: { 'Content-Type': 'application/vnd.ms-excel' },
    })
  })
})
