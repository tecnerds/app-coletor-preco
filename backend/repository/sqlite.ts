// Código de erro estendido do SQLite para violação de restrição UNIQUE.
const SQLITE_CONSTRAINT_UNIQUE = 2067;

export function ehViolacaoUnica(erro: unknown): boolean {
  return (
    typeof erro === 'object' && erro !== null && 'errcode' in erro && erro.errcode === SQLITE_CONSTRAINT_UNIQUE
  );
}
