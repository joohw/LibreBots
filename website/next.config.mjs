import { fileURLToPath } from "node:url";

export default {
  output: "export",
  trailingSlash: true,
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
};



