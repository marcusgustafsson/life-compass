import { App } from 'aws-cdk-lib';
import { createFrontendStack } from '../stacks/frontend';
const app = new App({ analyticsReporting: false });
for (const stage of ['dev', 'prod']) createFrontendStack(app, stage);
app.synth();
