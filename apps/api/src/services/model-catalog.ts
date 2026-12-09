import { Router } from 'express';
import { DatabaseClient, ModelBindingRepository } from '@multi-agent/database';
import { MagpieSetupClient, type MagpieSetup } from './magpie-setup';
import { configuredMagpieGateway } from './runtimes/magpie';

export function createModelCatalogRoutes(db: DatabaseClient, magpie: Pick<MagpieSetup, 'list'> = new MagpieSetupClient()): Router {
  const router = Router();
  const repository = new ModelBindingRepository(db.getPool());
  router.get('/', async (_req, res, next) => {
    try {
      const bindings = await repository.findAll();
      // Existing bindings stay usable when management access is unavailable.
      const catalog = await magpie.list().catch(() => null);
      const used = new Set<string>();
      const gateway = configuredMagpieGateway();
      const options = (catalog?.models ?? []).map((model) => {
        const binding = bindings.find((item) => item.magpieModelId === model.id && item.magpieGatewayUrl === gateway);
        if (binding) used.add(binding.id);
        const provider = catalog?.connections.find((item) => item.id === model.providerId);
        return {
          id: `model:${model.id}`, bindingId: binding?.id,
          name: binding?.name ?? `${provider?.name ?? model.providerId} · ${model.name}`,
          magpieModelId: model.id
        };
      });
      options.push(...bindings.filter((binding) => !used.has(binding.id)).map((binding) => ({
        id: `binding:${binding.id}`, bindingId: binding.id, name: binding.name, magpieModelId: binding.magpieModelId
      })));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ options, catalogUnavailable: catalog === null });
    } catch (error) { next(error); }
  });
  return router;
}
