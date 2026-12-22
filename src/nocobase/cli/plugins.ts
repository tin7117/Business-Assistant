import { defineCliPlugins, type AppCliPlugins } from '@nocobase/app-cli';
import aiEmployee from '@nocobase/app-plugin-ai-employee/cli';
import scheduler from '@nocobase/app-plugin-scheduler/cli';
import workflow from '@nocobase/app-plugin-workflow/cli';
import R3cTrigger from './r3c-trigger';
import { defineCliPlugin } from '@nocobase/app-cli';

// Array order is command registration order. A plugin contributes its commands
// by appearing in this list; removing its entry and its import removes them.
const cliPlugins: AppCliPlugins = defineCliPlugins([
  workflow,
  scheduler,
  aiEmployee,
  defineCliPlugin({
    packageName: '@business-assistant/app-plugin-chatwoot-bridge',
    topic: 'chatwoot-bridge',
    description: 'Development-only Chatwoot Bridge commands.',
    commands: { 'r3c-trigger': R3cTrigger },
  }),
]);

export default cliPlugins;
