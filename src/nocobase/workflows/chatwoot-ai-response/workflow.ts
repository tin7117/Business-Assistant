import { createRunInstruction, defineHandler, workflow, type ContextOf, type WorkflowSourceAst } from '@nocobase/app-plugin-workflow/dsl';
type Execute = (context: { input: { eventId: string; content: string; sessionId: string; employee: string; actorId: string; integrationId: string; chatwootConversationId: string } }, options: unknown) => Promise<{ reply: string }>;

const flow = workflow({
  key: 'chatwoot-ai-response',
  title: 'Chatwoot AI response',
  description: 'Processes one eligible social event with the configured native AI Employee (Phase 2A server-owned campus context and native principal role propagation).',
  input: { schema: { type: 'object', required: ['eventId', 'content', 'sessionId', 'employee', 'actorId', 'integrationId', 'chatwootConversationId'], properties: { eventId: { type: 'string' }, content: { type: 'string' }, sessionId: { type: 'string' }, employee: { type: 'string' }, actorId: { type: 'string' }, integrationId: { type: 'string' }, chatwootConversationId: { type: 'string' } } } },
}).addNode(createRunInstruction({ key: 'invokeAIEmployeeDataAware', title: 'Invoke AI Employee (data-source discovery enabled)', description: 'Invoke the configured AI Employee under the trusted execution actor.' }).run(defineHandler<Execute>('./server/execute')));

export interface FlowContext {
  input: ContextOf<typeof flow>['input'];
  parameters: ContextOf<typeof flow>['parameters'];
  nodeResults: ContextOf<typeof flow>['nodeResults'];
}

const definition: WorkflowSourceAst = flow.finalize();
export default definition;
