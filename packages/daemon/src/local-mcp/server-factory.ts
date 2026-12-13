import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ProjectConfig, ProjectPermissions } from '@wmc/shared';
import type { z } from 'zod';
import type { BoardService } from '../board/index.js';
import type { ToolAuditor } from '../logging/index.js';
import type { PluginHost } from '../plugins/index.js';
import type { ProjectService } from '../projects/index.js';
import { registerLocalBoardTools } from './board-tools/index.js';
import { readOptionalStringArg, toErrorToolResult, toSuccessToolResult } from './tool-result.js';

const LOCAL_MCP_SERVER_NAME = 'web-mcp-coder-local-control';
const LOCAL_MCP_SERVER_VERSION = '0.1.0';
const EMPTY_TOOL_SCHEMA: z.ZodRawShape = {};

export interface LocalMcpDeps {
  readonly pluginHost: PluginHost;
  readonly auditor: ToolAuditor;
  readonly projectService?: ProjectService | undefined;
  readonly boardService?: BoardService | undefined;
}

interface LocalProjectSummary {
  readonly alias: string;
  readonly description: string;
  readonly permissions: ProjectPermissions;
  readonly commandTimeoutMs: number;
}

async function listEnabledProjects(deps: LocalMcpDeps): Promise<ProjectConfig[]> {
  if (deps.projectService !== undefined) {
    return deps.projectService.list(true);
  }
  const firstPlugin = deps.pluginHost.listSummaries()[0];
  if (firstPlugin === undefined) {
    return [];
  }
  const ctx = deps.pluginHost.getPluginContext(firstPlugin.id);
  const allProjects = await ctx.listProjects();
  return allProjects.filter((project) => project.enabled);
}

function registerDiagnosticProjectTool(server: McpServer, deps: LocalMcpDeps): void {
  server.registerTool(
    'wmc_list_enabled_projects',
    {
      description: '列出当前已启用的受管项目别名、简介与权限档位，供本机主 Agent 发现可用项目',
      inputSchema: EMPTY_TOOL_SCHEMA,
    },
    async (args: Record<string, unknown>): Promise<CallToolResult> => {
      try {
        const result = await deps.auditor.execute(
          {
            source: 'local-control-mcp',
            projectAlias: null,
            toolName: 'wmc_list_enabled_projects',
            targetSummary: 'enabled projects',
            args,
          },
          async () => {
            const enabled = await listEnabledProjects(deps);
            const projects: LocalProjectSummary[] = enabled.map((project) => ({
              alias: project.alias,
              description: project.description,
              permissions: project.permissions,
              commandTimeoutMs: project.commandTimeoutMs,
            }));
            return {
              value: { projects, count: projects.length },
              resultSummary: `返回 ${projects.length} 个已启用项目`,
            };
          },
        );
        return toSuccessToolResult(result);
      } catch (err: unknown) {
        return toErrorToolResult(err);
      }
    },
  );
}

function registerPluginLocalTools(server: McpServer, deps: LocalMcpDeps): void {
  for (const { pluginId, tool } of deps.pluginHost.getLocalMcpTools()) {
    if (tool.target !== 'local') {
      continue;
    }

    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.inputSchema,
      },
      async (args: Record<string, unknown>): Promise<CallToolResult> => {
        try {
          const projectAlias = readOptionalStringArg(args, 'project');
          const sessionId = readOptionalStringArg(args, 'sessionId');
          const targetSummary =
            projectAlias ?? readOptionalStringArg(args, 'provider') ?? tool.name;

          const result = await deps.auditor.execute(
            {
              source: 'local-control-mcp',
              projectAlias,
              toolName: tool.name,
              targetSummary,
              args,
              sessionId,
            },
            async () => {
              const pluginCtx = deps.pluginHost.getPluginContext(pluginId);
              const value = await tool.handler(args, pluginCtx);
              return {
                value,
                resultSummary: `本地插件工具 ${tool.name} 执行成功`,
              };
            },
          );
          return toSuccessToolResult(result);
        } catch (err: unknown) {
          return toErrorToolResult(err);
        }
      },
    );
  }
}

/**
 * 装配内部控制端口上的本地主控 MCP Server：挂载内置项目发现工具、协作看板工具及所有已启用插件的 local 工具。
 */
export function createLocalMcpServer(deps: LocalMcpDeps): McpServer {
  const server = new McpServer({
    name: LOCAL_MCP_SERVER_NAME,
    version: LOCAL_MCP_SERVER_VERSION,
  });

  registerDiagnosticProjectTool(server, deps);
  if (deps.boardService !== undefined) {
    registerLocalBoardTools(server, deps.boardService, deps.auditor);
  }
  registerPluginLocalTools(server, deps);

  return server;
}

/**
 * 以无状态 Streamable HTTP 方式处理单次本地主控 MCP Web Standard Request。
 */
export async function handleLocalMcpWebRequest(
  req: Request,
  deps: LocalMcpDeps,
): Promise<Response> {
  const server = createLocalMcpServer(deps);
  const transport = new WebStandardStreamableHTTPServerTransport({});
  await server.connect(transport);
  return transport.handleRequest(req);
}
