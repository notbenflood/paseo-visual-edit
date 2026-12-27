import { defineRpc } from '@getpaseo/plugin';
import { z } from 'zod';
const Workspace = z.object({ workspaceId: z.string().min(1).max(200) });
export const startRpc=defineRpc({name:'visualedit.start',input:Workspace.extend({trustedLocal:z.literal(true),targetPort:z.number().int().min(1024).max(65535)}),output:z.object({url:z.string()})});
export const stopRpc=defineRpc({name:'visualedit.stop',input:Workspace,output:z.object({stopped:z.boolean()})});
