---
name: mcp-builder
description: Build an MCP server (Model Context Protocol) that gives an AI tools for an API or service; tạo MCP server, công cụ cho AI
---
1. **Study the API**: main resources, auth, rate limits, pagination. Choose the few workflows the AI really needs.
2. **Stack**: TypeScript (`@modelcontextprotocol/sdk`) or Python (FastMCP). Transport: stdio for local tools, streamable HTTP for remote ones.
3. **Tool design**:
   - clear names with a prefix (`github_create_issue`), short descriptions saying when to use them;
   - strict input schemas (zod/pydantic) with field descriptions and limits;
   - mark read-only tools (`readOnlyHint`), destructive ones (`destructiveHint`);
   - concise, readable results; paginate and truncate large output; helpful error messages that say how to fix the call.
4. Secrets from environment variables, never in tool arguments.
5. Test with the MCP Inspector (`npx @modelcontextprotocol/inspector`) and a few realistic questions.

Adapted from Anthropic's mcp-builder skill (Apache-2.0).
