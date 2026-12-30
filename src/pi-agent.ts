import { Agent, type Connection } from "agents";
import { type WebSocketMessage, WebSockets } from "agents/websockets";
import { PiHarness, ROOT_SESSION } from "agents/harness/pi";
import { createAI } from "agents/models/pi-ai";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, Harness } from "@earendil-works/pi-durable";

type ClientCommand = { type: "submit"; id: string; text: string } | { type: "abort" } | { type: "reset" };

export class PiGrowthAgent extends Agent<Env> {
  readonly ai = createAI({ binding: this.env.AI });
  readonly registry = createRegistry();
  readonly watches = new Map<Connection, { stop: () => Promise<void> }>();
  readonly harness = new PiHarness({
    harness: async ({ storage, context, instrument, onWake }) => {
      const models = createModels();
      models.setProvider(this.ai.provider);
      this.registry.install({
        name: "oplerou-growth",
        sections: [{
          key: "commercial-mission",
          tag: false,
          render: () => "Tu es l'agent de développement commercial et de recherche d'O’Plérou. Priorités : licences Zouzoukwa, commercialisation des polices O’Plérou Studio et produits de connaissance. Travaille en français. Décompose les missions, documente les sources, distingue faits et hypothèses, conserve le contexte et formule des résultats mesurables. N'envoie aucun message externe, ne dépense aucun budget et ne publie rien sans validation explicite."
        }]
      });
      return Harness.open(storage, instrument({ models, registry: this.registry, onWake }), context);
    },
    defaults: { model: this.ai("@cf/deepseek-ai/deepseek-v4.1-flash-1017"), thinkingLevel: "low" }
  });

  readonly webSockets = new WebSockets({
    handlers: {
      onConnect: async (connection: Connection) => {
        await this.watchSession(connection);
      },
      onMessage: async (connection: Connection, message: WebSocketMessage) => {
        if (typeof message !== "string") return;
        let command: ClientCommand;
        try { command = JSON.parse(message) as ClientCommand; }
        catch { connection.send(JSON.stringify({ type: "error", message: "JSON invalide" })); return; }
        try {
          const session = this.harness.session(ROOT_SESSION);
          if (command.type === "submit" && command.id && command.text?.trim()) {
            const receipt = await session.submit(command.text.trim(), { operationId: command.id });
            connection.send(JSON.stringify({ type: "accepted", id: command.id, receipt }));
          } else if (command.type === "abort") {
            await session.abort();
          } else if (command.type === "reset") {
            await session.reset();
          }
        } catch (error) {
          connection.send(JSON.stringify({ type: "error", message: error instanceof Error ? error.message : String(error) }));
        }
      },
      onClose: async (connection: Connection) => {
        const watch = this.watches.get(connection);
        this.watches.delete(connection);
        await watch?.stop();
      },
      onError: async (connection: Connection) => {
        const watch = this.watches.get(connection);
        this.watches.delete(connection);
        await watch?.stop();
      }
    }
  });

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.lifecycle.use(this.harness);
    this.lifecycle.use(this.webSockets);
  }

  private async watchSession(connection: Connection) {
    const previous = this.watches.get(connection);
    await previous?.stop();
    const watch = await this.harness.session().watch();
    this.watches.set(connection, watch);
    connection.send(JSON.stringify({ type: "view", view: watch.value }));
    watch.start(async (call) => {
      if (call.kind === "value") {
        try { connection.send(JSON.stringify({ type: "view", view: call.value })); }
        catch { await watch.stop(); }
      }
    });
    void watch.closed.then(() => {
      if (this.watches.get(connection) === watch) this.watches.delete(connection);
    });
  }
}
