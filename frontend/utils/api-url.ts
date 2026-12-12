export function resolverApiUrl(valor: string | undefined): string {
  const configurado = valor?.trim()
  return configurado || 'http://localhost:8000'
}
