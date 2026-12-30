import { createWorkersAI } from "workers-ai-provider";
import { callable, routeAgentRequest } from "agents";
import { AIChatAgent, type OnChatMessageOptions } from "@cloudflare/ai-chat";
import { convertToModelMessages, pruneMessages, stepCountIs, streamText } from "ai";

export class ChatAgent extends AIChatAgent<Env> {
  maxPersistedMessages = 100;
  chatRecovery = true;
  waitForMcpConnections = true;

  onStart() {
    this.mcp.configureOAuthCallback({
      customHandler: (result) => {
        if (result.authSuccess) {
          return new Response("<script>window.close();</script>", {
            headers: { "content-type": "text/html" },
            status: 200
          });
        }
        return new Response("Authentication failed. Please retry.", {
          headers: { "content-type": "text/plain" }, status: 400
        });
      }
    });
  }

  @callable()
  async addServer(name: string, url: string) {
    return await this.addMcpServer(name, url);
  }

  @callable()
  async removeServer(serverId: string) {
    await this.removeMcpServer(serverId);
  }

  async onChatMessage(_onFinish: unknown, options?: OnChatMessageOptions) {
    const workersai = createWorkersAI({
      binding: this.env.AI,
      gateway: { id: "plexus-gateway" }
    });
    const result = streamText({
      model: workersai("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        sessionAffinity: this.sessionAffinity
      }),
      system: `Tu es l'agent de développement commercial et de communication d'O’Plérou Studio. Travaille en français par défaut. Priorités : licences Zouzoukwa, commercialisation des polices O’Plérou Studio et produits de connaissance. Recherche des opportunités concrètes, documente tes sources, distingue faits et hypothèses, et conserve le contexte des missions. Utilise les outils disponibles lorsque nécessaire. Ne prétends jamais avoir effectué une action non confirmée. Prépare les communications et demandes d'approbation sans envoi autonome. Privilégie les résultats commerciaux mesurables.`,
      messages: pruneMessages({
        messages: await convertToModelMessages(this.messages),
        toolCalls: "before-last-2-messages",
        reasoning: "before-last-message"
      }),
      tools: this.mcp.getAITools(),
      stopWhen: stepCountIs(8),
      abortSignal: options?.abortSignal
    });
    return result.toUIMessageStreamResponse();
  }
}

export default {
  async fetch(request: Request, env: Env) {
    return (await routeAgentRequest(request, env)) || new Response("Not found", { status: 404 });
  }
} satisfies ExportedHandler<Env>;
