export type NivelLog = 'info' | 'warn' | 'error' | 'fatal';

export function registrarLog(
  nivel: NivelLog,
  evento: string,
  campos: Record<string, unknown> = {},
): void {
  const linha = JSON.stringify({
    ...campos,
    timestamp: new Date().toISOString(),
    level: nivel,
    event: evento,
  });

  if (nivel === 'warn') {
    console.warn(linha);
  } else if (nivel === 'error' || nivel === 'fatal') {
    console.error(linha);
  } else {
    console.log(linha);
  }
}

export function descreverErro(erro: unknown): {
  errorName: string;
  errorMessage: string;
  stack?: string;
} {
  if (erro instanceof Error) {
    return {
      errorName: erro.name,
      errorMessage: erro.message,
      ...(erro.stack ? { stack: erro.stack } : {}),
    };
  }

  return {
    errorName: 'UnknownError',
    errorMessage: 'Falha com um valor que não é uma instância de Error',
  };
}
