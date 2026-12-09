import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Verify public availability, not just the publisher's exit code. No credentials.
for (const packageName of ['core', 'ui']) {
  const local = JSON.parse(await readFile(new URL(`../packages/${packageName}/package.json`, import.meta.url), 'utf8'));
  let verified = false;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const url = `https://registry.npmjs.org/${encodeURIComponent(local.name)}/${local.version}`;
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`Registry HTTP ${response.status}`);
      const remote = await response.json();
      if (remote.name !== local.name || remote.version !== local.version) throw new Error('Registry manifest mismatch');
      const tarballUrl = new URL(remote.dist.tarball);
      if (tarballUrl.protocol !== 'https:' || tarballUrl.hostname !== 'registry.npmjs.org') throw new Error('Unexpected tarball origin');
      const tarball = await fetch(tarballUrl, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!tarball.ok) throw new Error(`Tarball HTTP ${tarball.status}`);
      const bytes = Buffer.from(await tarball.arrayBuffer());
      const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
      if (integrity !== remote.dist.integrity) throw new Error('Tarball integrity mismatch');
      console.log(`Verified public package and integrity: ${local.name}@${local.version}`);
      verified = true; break;
    } catch (error) {
      console.log(`${local.name}@${local.version}: attempt ${attempt}/6: ${error.message}`);
      if (attempt < 6) await new Promise(resolve => setTimeout(resolve, 10000));
    }
  }
  if (!verified) throw new Error(`Public availability not verified for ${local.name}@${local.version}`);
}
