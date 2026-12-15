import fs from 'node:fs';
import { createCatalogStore } from './store';

async function main() {
  const customPath = process.argv[2];
  const replaceAll = process.argv.includes('--replace');
  const markdown = customPath && !customPath.startsWith('--') ? fs.readFileSync(customPath, 'utf8') : undefined;

  const store = createCatalogStore();
  await store.init();
  const result = await store.importFromMarkdown(markdown, { replaceAll });
  const health = await store.getHealth();
  console.log(
    `[Seed OK] Driver=${health.driver} | Personagens=${result.charactersUpserted} (Total no BD: ${health.charactersCount}) | Habilidades=${result.skillsUpserted} (Total no BD: ${health.skillsCount}) | Fonte=${result.source}`
  );
  console.log('[Tiers]', health.tierCounts);
  await store.close();
}

main().catch((err) => {
  console.error('[Seed ERRO]', err);
  process.exit(1);
});
