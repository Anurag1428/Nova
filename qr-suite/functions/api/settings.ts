import { AirtableProxyEnv, handleSettingsRequest } from '../../server/airtableProxy';

interface PagesContext {
  request: Request;
  env: AirtableProxyEnv;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleSettingsRequest(context.request, context.env);
}
