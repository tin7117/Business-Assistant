import { createRunInstruction, defineHandler, workflow, type ContextOf, type WorkflowSourceAst } from '@nocobase/app-plugin-workflow/dsl';
type Execute = (context: { input: { eventId: string; content: string; sessionId: string; employee: string; actorId: string } }, options: unknown) => Promise<{ reply: string }>;

const flow = workflow({
  key: 'chatwoot-ai-response',
  title: 'Chatwoot AI response',
  description: 'Processes one eligible social event with the configured native AI Employee (runtime handler revision 2).',
  input: { schema: { type: 'object', required: ['eventId', 'content', 'sessionId', 'employee', 'actorId'], properties: { eventId: { type: 'string' }, content: { type: 'string' }, sessionId: { type: 'string' }, employee: { type: 'string' }, actorId: { type: 'string' } } } },
}).addNode(createRunInstruction({ key: 'invokeAIEmployee', title: 'Invoke AI Employee', description: 'Invoke the configured AI Employee under the trusted execution actor.' }).run(defineHandler<Execute>('./server/execute')));

export interface FlowContext {
  input: ContextOf<typeof flow>['input'];
  parameters: ContextOf<typeof flow>['parameters'];
  nodeResults: ContextOf<typeof flow>['nodeResults'];
}

const definition: WorkflowSourceAst = flow.finalize();
export default definition;
