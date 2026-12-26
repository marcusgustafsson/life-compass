import { App } from 'aws-cdk-lib';
import { createHost } from '../stacks/host';
import { createPublisher } from '../stacks/publisher';
const app = new App({ analyticsReporting: false });
createHost(app);
createPublisher(app);
app.synth();
