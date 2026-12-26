// Android: the app signed with these keys may open this website's links (platform/links.ts; which ones is in
// AndroidManifest.xml). ANDROID_CERT_SHA256: the signing certificate's SHA-256 fingerprints, comma separated.
import { createFileRoute } from '@tanstack/react-router';
import { APP_ID } from '../../platform/links';

export const Route = createFileRoute('/.well-known/assetlinks.json')({
  server: {
    handlers: {
      GET: () => {
        const certs = (process.env.ANDROID_CERT_SHA256 ?? '').split(',').map((c) => c.trim()).filter(Boolean);
        if (!certs.length) return new Response('not set up\n', { status: 404 });
        return Response.json([
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: certs },
          },
        ]);
      },
    },
  },
});
