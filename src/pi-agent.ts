import { Agent, type Connection, type ConnectionContext, type WSMessage } from "agents";
import { PiHarness } from "agents/harness/pi";
import { createAI } from "agents/models/pi-ai";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, Harness } from "@earendil-works/pi-durable";

type Message = { id: string; role: "user" | "assistant"; text: string; status: "pending" | "done" | "error" };

export class PiGrowthAgent extends Agent<Env> {
  ai = createAI({ binding: this.env.AI });
  registry = createRegistry();
  harness = new PiHarness({
    harness: ({ storage, context, instrument }) => {
      const models = createModels();
      models.setProvider(this.ai.provider);
      return Harness.open(storage, instrument({ models, registry: this.registry }), context);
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
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS growth_messages (id TEXT PRIMARY KEY, role TEXT NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL)");
  }

  private save(m: Message) {
    this.ctx.storage.sql.exec("INSERT INTO growth_messages (id,role,text,status,created) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET text=excluded.text,status=excluded.status", m.id, m.role, m.text, m.status, Date.now());
  }

  private history(): Message[] {
    return this.ctx.storage.sql.exec<Message>("SELECT id,role,text,status FROM growth_messages ORDER BY created,rowid LIMIT 500").toArray();
  }

  onConnect(connection: Connection, _ctx: ConnectionContext) {
    connection.send(JSON.stringify({ type: "history", messages: this.history() }));
  }

  async onMessage(connection: Connection, raw: WSMessage) {
    if (typeof raw !== "string") return;
    let data: { type?: string; id?: string; text?: string };
    try { data = JSON.parse(raw); } catch { return; }
    if (data.type !== "submit" || !data.id || !data.text?.trim() || data.text.length > 20000) return;
    const id = data.id;
    const user: Message = { id, role: "user", text: data.text.trim(), status: "done" };
    const answer: Message = { id: id + ":answer", role: "assistant", text: "", status: "pending" };
    if (!this.history().some(m => m.id === id)) {
      this.save(user);
      this.save(answer);
      this.broadcast(JSON.stringify({ type: "message", message: user }));
      this.broadcast(JSON.stringify({ type: "message", message: answer }));
    }
    try {
      const receipt = await this.harness.submit(user.text, { operationId: id });
      const result = await this.harness.wait(receipt.operationId);
      answer.text = result.text ?? result.reason ?? "Aucune réponse.";
      answer.status = result.status === "done" ? "done" : "error";
    } catch (error) {
      answer.text = error instanceof Error ? error.message : String(error);
      answer.status = "error";
    }
    this.save(answer);
    this.broadcast(JSON.stringify({ type: "message", message: answer }));
  }
}
