import { App } from 'aws-cdk-lib';
import { createBetaIdentity } from '../stacks/beta-identity';

const app = new App({ analyticsReporting: false });
createBetaIdentity(app, process.env.INVITE_SIGNUP === 'true');
app.synth();
