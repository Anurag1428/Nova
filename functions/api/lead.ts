import { AirtableProxyEnv, handleLeadRequest } from '../../server/airtableProxy';

interface PagesContext {
  request: Request;
  env: AirtableProxyEnv;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleLeadRequest(context.request, context.env);
}
