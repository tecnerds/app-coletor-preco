/** Executa uma operação de forma atômica: ou tudo é gravado, ou nada. Implementada na infraestrutura. */
export interface ExecutorTransacao {
  executar<T>(operacao: () => T): T;
}
