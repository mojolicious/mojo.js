import cluster from 'node:cluster';
import mojo from '../../../src/core.ts';

const app = mojo();

app.onStop(async () => {
  console.log(`Stopped ${cluster.isPrimary ? 'primary' : 'worker'}`);
});

app.start();
