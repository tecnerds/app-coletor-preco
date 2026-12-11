import type { ExecutorTransacao } from '../service/transacao.js';
import type { Banco } from './banco.js';

export class TransacaoSqlite implements ExecutorTransacao {
  constructor(private readonly banco: Banco) {}

  executar<T>(operacao: () => T): T {
    this.banco.exec('BEGIN;');
    try {
      const resultado = operacao();
      this.banco.exec('COMMIT;');
      return resultado;
    } catch (erro) {
      this.banco.exec('ROLLBACK;');
      throw erro;
    }
  }
}
