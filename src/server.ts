import { Agent, routeAgentRequest } from "agents";
export { PiGrowthAgent } from "./pi-agent";

// Retained solely for the existing v1 Durable Object binding.
export class ChatAgent extends Agent<Env> {}

export default {
  async fetch(request: Request, env: Env) {
    return (await routeAgentRequest(request, env)) ?? new Response("Not found", { status: 404 });
  }
} satisfies ExportedHandler<Env>;
