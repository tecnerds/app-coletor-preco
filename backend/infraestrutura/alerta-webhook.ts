import { registrarLog } from './log.js';

export interface AlertaWebhook {
  event: string;
  severity: 'critical';
  message: string;
  requestId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  errorType?: string;
}

export async function enviarAlertaWebhook(
  webhookUrl: string | undefined,
  alerta: AlertaWebhook,
): Promise<void> {
  if (!webhookUrl) return;

  try {
    const resposta = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...alerta, timestamp: new Date().toISOString() }),
      signal: AbortSignal.timeout(3_000),
    });

    if (!resposta.ok) {
      registrarLog('error', 'alert.webhook_delivery_failed', {
        alertEvent: alerta.event,
        statusCode: resposta.status,
      });
    }
  } catch (erro) {
    registrarLog('error', 'alert.webhook_delivery_failed', {
      alertEvent: alerta.event,
      errorName: erro instanceof Error ? erro.name : 'UnknownError',
    });
  }
}
