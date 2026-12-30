import { Agent } from "agents";
import { PiHarness } from "agents/harness/pi";
import { createAI } from "agents/models/pi-ai";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, Harness } from "@earendil-works/pi-durable";

export class PiGrowthAgent extends Agent<Env> {
  ai = createAI({ binding: this.env.AI });
  registry = createRegistry();

  harness = new PiHarness({
    harness: ({ storage, context, instrument }) => {
      const models = createModels();
      models.setProvider(this.ai.provider);
      return Harness.open(
        storage,
        instrument({ models, registry: this.registry }),
        context
      );
    },
    defaults: {
      model: this.ai("@cf/deepseek-ai/deepseek-v4.1-flash-1214"),
      maxTurns: 12
    }
  });

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.registry.install({
      name: "oplerou-growth",
      sections: [{
        key: "commercial-mission",
        tag: false,
        render: () => "Tu es l'agent de développement commercial d'O’Plérou Studio. Priorités : licences Zouzoukwa, ventes de polices, produits de connaissance. Travaille en français. Documente les sources, distingue faits et hypothèses, conserve le contexte, ne prétends pas avoir exécuté une action non confirmée et ne contacte personne sans autorisation. Propose des résultats commerciaux mesurables."
      }]
    });
    this.lifecycle.use(this.harness);
  }

  async submitMission(prompt: string, operationId: string) {
    if (!prompt.trim() || !operationId.trim()) throw new Error("Mission and operation ID required");
    return this.harness.submit(prompt, { operationId });
  }

  async waitMission(operationId: string) {
    return this.harness.wait(operationId);
  }
}
