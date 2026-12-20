/**
 * Local development server: runs the same Lambda handlers on http://localhost:3001
 * without Docker. For a full local AWS run use `sam build && sam local start-api`.
 */
import { createServer } from 'node:http';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { chatHandler, placesHandler, planHandler, reportsHandler, speakHandler, tripsHandler } from '../backend/src/handlers/api';

const PORT = Number(process.env.PORT ?? 3001);

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const event = {
    rawPath: url.pathname,
    body: chunks.length ? Buffer.concat(chunks).toString() : undefined,
    isBase64Encoded: false,
    queryStringParameters: Object.fromEntries(url.searchParams),
    requestContext: { http: { method: req.method ?? 'GET', path: url.pathname } },
  } as unknown as APIGatewayProxyEventV2;

  const started = Date.now();
  let result;
  if (req.method === 'OPTIONS') result = { statusCode: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }, body: '' };
  else if (url.pathname === '/plan' && req.method === 'POST') result = await planHandler(event);
  else if (url.pathname === '/places' && req.method === 'GET') result = await placesHandler(event);
  else if (url.pathname === '/speak' && req.method === 'POST') result = await speakHandler(event);
  else if (url.pathname === '/chat' && req.method === 'POST') result = await chatHandler(event);
  else if (url.pathname === '/reports') result = await reportsHandler(event);
  else if (url.pathname === '/trips' || url.pathname.startsWith('/trips/')) result = await tripsHandler(event);
  else result = { statusCode: 404, headers: { 'Content-Type': 'application/json' }, body: '{"error":"not found"}' };

  res.writeHead(result.statusCode ?? 200, result.headers as Record<string, string>);
  res.end(result.body ?? '');
  console.log(`${req.method} ${url.pathname} -> ${result.statusCode} in ${Date.now() - started} ms`);
});

server.listen(PORT, () => console.log(`WinterWise API on http://localhost:${PORT}`));
