import { config } from './config.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(config.port, () => {
  console.log(`SkillBridge API listening on http://localhost:${config.port} (OIDC_MODE=${config.oidcMode})`);
});
