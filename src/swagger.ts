import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import { SWAGGER_CSS, SWAGGER_FAVICON } from './swagger-theme';

export const SWAGGER_PATH = 'api/docs';

/**
 * Swagger is on by default outside production. In production it is only
 * served when SWAGGER_ENABLED=true (optionally protected by SWAGGER_USER /
 * SWAGGER_PASSWORD basic auth).
 */
export function isSwaggerEnabled(): boolean {
  const flag = process.env.SWAGGER_ENABLED;
  if (flag !== undefined) return flag === 'true';
  return process.env.NODE_ENV !== 'production';
}

/** Sorted list of the tags actually used by operations (from controller names). */
function collectTags(document: OpenAPIObject): void {
  const tags = new Set<string>();
  for (const item of Object.values(document.paths)) {
    for (const op of Object.values(item)) {
      if (op && typeof op === 'object' && 'responses' in op) {
        for (const tag of (op as { tags?: string[] }).tags ?? []) tags.add(tag);
      }
    }
  }
  document.tags = [...tags].sort().map((name) => ({ name }));
}

export function setupSwagger(app: INestApplication): void {
  if (!isSwaggerEnabled()) return;

  // Friendly aliases: /swagger, /docs and /api/swagger all lead to the docs.
  app.use(
    ['/swagger', '/docs', '/api/swagger'],
    (_req: unknown, res: { redirect: (status: number, url: string) => void }) =>
      res.redirect(302, `/${SWAGGER_PATH}`),
  );

  const user = process.env.SWAGGER_USER;
  const password = process.env.SWAGGER_PASSWORD;
  if (user && password) {
    const expected =
      'Basic ' + Buffer.from(`${user}:${password}`).toString('base64');
    app.use(
      [`/${SWAGGER_PATH}`, `/${SWAGGER_PATH}-json`],
      (
        req: { headers: { authorization?: string } },
        res: {
          setHeader: (k: string, v: string) => void;
          status: (c: number) => { send: (b: string) => void };
        },
        next: () => void,
      ) => {
        if (req.headers.authorization === expected) return next();
        res.setHeader('WWW-Authenticate', 'Basic realm="Assetilo API docs"');
        res.status(401).send('Authentication required');
      },
    );
  }

  const config = new DocumentBuilder()
    .setTitle('Assetilo API')
    .setDescription(
      [
        'REST API for Assetilo.',
        '',
        '**How to log in from this page**',
        '1. `POST /api/auth/email` with `{ "email": "you@example.com" }`. A 10-character code is emailed to you.',
        '2. `POST /api/auth/verify` with `{ "email": "...", "code": "..." }`. This sets the `accessToken` cookie, so later requests from this page are authenticated automatically.',
        '3. Click **Authorize** and set **organization** to your organization slug (sent as `X-Organization-Slug`).',
        '',
        'Calling from another client instead? Send the token as **bearer** (`Authorization: Bearer <token>`).',
        'In production, write requests (POST/PUT/PATCH/DELETE) also need **csrf**: the value of the `XSRF-TOKEN` cookie, sent as `X-CSRF-Token`.',
      ].join('\n'),
    )
    .setVersion(process.env.npm_package_version || '1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'bearer',
    )
    .addCookieAuth('accessToken', { type: 'apiKey', in: 'cookie' }, 'cookie')
    .addApiKey(
      { type: 'apiKey', in: 'header', name: 'X-Organization-Slug' },
      'organization',
    )
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-CSRF-Token' }, 'csrf')
    .addSecurityRequirements('bearer')
    .addSecurityRequirements('organization')
    .addSecurityRequirements('csrf')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  collectTags(document);

  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    jsonDocumentUrl: `${SWAGGER_PATH}-json`,
    customSiteTitle: 'Assetilo API Reference',
    customCss: SWAGGER_CSS,
    customfavIcon: SWAGGER_FAVICON,
    swaggerOptions: {
      persistAuthorization: true,
      withCredentials: true,
      docExpansion: 'none',
      filter: true,
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
      displayRequestDuration: true,
      tryItOutEnabled: true,
      defaultModelsExpandDepth: 0,
      syntaxHighlight: { theme: 'monokai' },
    },
  });
}
